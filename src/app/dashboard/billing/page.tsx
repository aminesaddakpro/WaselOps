import type { Metadata } from "next";
import { CreditCard, Check, AlertTriangle } from "lucide-react";
import type { PaymentStatus } from "@prisma/client";
import { requirePermission, can } from "@/lib/auth/context";
import { prisma } from "@/lib/db";
import { PageHeader, InfoBanner, EmptyState } from "@/components/ui/layout";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Table, THead, TBody, TR, TH, TD, TableEmpty } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { formatMoney } from "@/lib/money";
import { formatDate } from "@/lib/utils";
import { billingMode } from "@/lib/integrations/payments";
import { getSubscription, getUsage } from "@/lib/domain/usage";
import { FEATURE_LABELS, planFeatures, type PlanFeature } from "@/lib/domain/plans";
import { PlanSwitcher } from "@/components/billing/plan-switcher";

export const metadata: Metadata = { title: "Abonnement" };

const PAYMENT_STATUS: Record<PaymentStatus, { label: string; tone: "green" | "red" | "amber" | "grey" }> = {
  PAID: { label: "Payé", tone: "green" },
  FAILED: { label: "Échoué", tone: "red" },
  REFUNDED: { label: "Remboursé", tone: "grey" },
  PENDING: { label: "En attente", tone: "amber" },
};

export default async function BillingPage() {
  const ctx = await requirePermission("billing:read");
  const mode = billingMode();

  const [subscription, plans, usage] = await Promise.all([
    getSubscription(ctx.business.id),
    prisma.subscriptionPlan.findMany({
      where: { isActive: true, isPublic: true },
      orderBy: { sortOrder: "asc" },
    }),
    getUsage(ctx.business.id),
  ]);

  const payments = await prisma.payment.findMany({
    where: { businessId: ctx.business.id },
    orderBy: { createdAt: "desc" },
    take: 20,
  });

  const currentPlan = subscription?.plan;
  const canManage = can(ctx, "billing:manage");
  const isPaid = (currentPlan?.priceMonthly ?? 0) > 0;
  const isAnnual = subscription?.billingCycle === "ANNUAL";

  return (
    <div>
      <PageHeader
        breadcrumbs={[{ label: "Tableau de bord", href: "/dashboard" }, { label: "Abonnement" }]}
        title="Abonnement"
        description="Votre plan, votre utilisation et votre historique de facturation."
      />

      <div className="mb-4">
        <InfoBanner
          tone={mode.mode === "live" ? "info" : "warning"}
          title={mode.label}
          icon={<AlertTriangle className="size-4" />}
        >
          {mode.mode === "test"
            ? "Aucune passerelle de paiement réelle n'est configurée. Les changements de plan créent des paiements de TEST clairement identifiés — aucun montant n'est débité."
            : mode.mode === "closed"
              ? "Le paiement en ligne n'est pas encore disponible : seul le plan gratuit peut être choisi. Contactez le support pour un plan payant."
              : "Passerelle de paiement active : les changements de plan passent par le prestataire."}
        </InfoBanner>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Plan {currentPlan?.name ?? "Free"}</CardTitle>
              <CardDescription>
                {subscription && !isPaid
                  ? `Compteur de commandes remis à zéro le ${formatDate(usage.periodEnd)}`
                  : subscription
                  ? subscription.cancelAtPeriodEnd
                    ? `Renouvellement annulé — actif jusqu'au ${formatDate(subscription.currentPeriodEnd)}`
                    : mode.mode === "live"
                      ? `Renouvellement le ${formatDate(subscription.currentPeriodEnd)}`
                      : `Actif jusqu'au ${formatDate(subscription.currentPeriodEnd)}, sans renouvellement automatique`
                  : "Aucun abonnement actif"}
              </CardDescription>
            </div>
            <Badge tone={subscription?.status === "ACTIVE" ? (subscription.cancelAtPeriodEnd ? "amber" : "green") : "grey"}>
              {subscription?.status === "ACTIVE" ? (subscription.cancelAtPeriodEnd ? "En fin de période" : "Actif") : "Inactif"}
            </Badge>
          </CardHeader>
          <CardContent>
            <dl className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-[10px] bg-[var(--surface-muted)] px-3.5 py-3">
                <dt className="text-[11.5px] text-[var(--foreground-muted)]">{isAnnual && isPaid ? "Prix annuel" : "Prix mensuel"}</dt>
                <dd className="mt-0.5 text-[17px] font-semibold tabular">
                  {!currentPlan ? "—" : isPaid ? formatMoney(isAnnual ? currentPlan.priceYearly : currentPlan.priceMonthly) : "Gratuit"}
                </dd>
              </div>
              <div className="rounded-[10px] bg-[var(--surface-muted)] px-3.5 py-3">
                <dt className="text-[11.5px] text-[var(--foreground-muted)]">Commandes ce mois</dt>
                <dd className="mt-0.5 text-[17px] font-semibold tabular">
                  {usage.ordersThisPeriod}
                  <span className="text-[12px] font-normal text-[var(--foreground-muted)]">
                    {" "}
                    / {usage.orderLimit < 0 ? "∞" : usage.orderLimit}
                  </span>
                </dd>
              </div>
              <div className="rounded-[10px] bg-[var(--surface-muted)] px-3.5 py-3">
                <dt className="text-[11.5px] text-[var(--foreground-muted)]">Utilisateurs</dt>
                <dd className="mt-0.5 text-[17px] font-semibold tabular">
                  {usage.membersCount}
                  <span className="text-[12px] font-normal text-[var(--foreground-muted)]">
                    {" "}
                    / {usage.memberLimit < 0 ? "∞" : usage.memberLimit}
                  </span>
                </dd>
              </div>
            </dl>

            {currentPlan ? (
              <div className="mt-4">
                <p className="mb-2 text-[11.5px] font-semibold uppercase tracking-wide text-[var(--foreground-muted)]">
                  Fonctionnalités incluses
                </p>
                <ul className="grid gap-1.5 sm:grid-cols-2">
                  {planFeatures(currentPlan).map((f: PlanFeature) => (
                    <li key={f} className="flex items-center gap-2 text-[12.5px]">
                      <Check className="size-3.5 shrink-0 text-success-600" />
                      {FEATURE_LABELS[f]}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </CardContent>
        </Card>

        <Card className="self-start">
          <CardHeader>
            <CardTitle>Historique de facturation</CardTitle>
            <CreditCard className="size-4 text-[var(--foreground-muted)]" />
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <THead>
                <TR className="hover:bg-transparent">
                  <TH>Facture</TH>
                  <TH>Statut</TH>
                  <TH className="text-end">Montant</TH>
                </TR>
              </THead>
              <TBody>
                {payments.length === 0 ? (
                  <TableEmpty colSpan={3}>
                    <span className="text-[12.5px]">Aucune facture pour le moment.</span>
                  </TableEmpty>
                ) : (
                  payments.map((p) => (
                    <TR key={p.id}>
                      <TD>
                        <span className="font-mono text-[12px]">{p.invoiceNumber}</span>
                        <span className="block text-[11px] text-ink-400">{formatDate(p.createdAt)}</span>
                      </TD>
                      <TD>
                        <Badge tone={PAYMENT_STATUS[p.status].tone}>{PAYMENT_STATUS[p.status].label}</Badge>
                        {p.provider === "TEST" ? (
                          <span className="mt-0.5 block text-[10px] font-semibold text-warning-600">TEST</span>
                        ) : null}
                      </TD>
                      <TD className="text-end tabular text-[12.5px]">{formatMoney(p.amount)}</TD>
                    </TR>
                  ))
                )}
              </TBody>
            </Table>
          </CardContent>
        </Card>
      </div>

      {canManage ? (
        <div className="mt-6">
          <h2 className="mb-3 text-[15px] font-semibold">Changer de plan</h2>
          <PlanSwitcher
            plans={plans.map((p) => ({
              code: p.code,
              name: p.name,
              description: p.description ?? "",
              priceMonthly: p.priceMonthly,
              priceYearly: p.priceYearly,
              orderLimit: p.orderLimit,
              memberLimit: p.memberLimit,
              features: planFeatures(p),
            }))}
            currentCode={currentPlan?.code ?? "FREE"}
            currentCycle={subscription?.billingCycle ?? "MONTHLY"}
            cancelAtPeriodEnd={subscription?.cancelAtPeriodEnd ?? false}
            periodEnd={subscription ? formatDate(subscription.currentPeriodEnd) : null}
            mode={mode.mode}
          />
        </div>
      ) : (
        <div className="mt-6">
          <EmptyState title="Lecture seule" description="Seul le propriétaire peut gérer l'abonnement." />
        </div>
      )}
    </div>
  );
}
