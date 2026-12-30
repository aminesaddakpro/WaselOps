import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requirePlatformAdmin } from "@/lib/auth/context";
import { prisma } from "@/lib/db";
import { PageHeader } from "@/components/ui/layout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { formatMoney } from "@/lib/money";
import { formatDate, formatDateTime } from "@/lib/utils";
import { ROLE_LABELS } from "@/lib/auth/rbac";
import { SuspensionControl } from "@/components/admin/suspension-control";

export const metadata: Metadata = { title: "Détail boutique" };

export default async function AdminBusinessDetail({ params }: { params: Promise<{ id: string }> }) {
  await requirePlatformAdmin();
  const { id } = await params;

  const business = await prisma.business.findUnique({
    where: { id },
    include: {
      subscription: { include: { plan: true, payments: { orderBy: { createdAt: "desc" }, take: 5 } } },
      members: { include: { user: { select: { name: true, email: true } } } },
      _count: { select: { orders: true, customers: true, products: true } },
    },
  });
  if (!business) notFound();

  // Aggregate counters only: no customer PII is exposed to the platform admin by default.
  const revenue = await prisma.order.aggregate({
    where: { businessId: id, status: "DELIVERED" },
    _sum: { codCollectedAmount: true },
    _count: { _all: true },
  });

  const audits = await prisma.adminAuditLog.findMany({
    where: { targetType: "Business", targetId: id },
    orderBy: { createdAt: "desc" },
    take: 10,
  });

  return (
    <div>
      <PageHeader
        breadcrumbs={[{ label: "Boutiques", href: "/admin/businesses" }, { label: business.name }]}
        title={business.name}
        description={`${business.city ?? "—"} · inscrite le ${formatDate(business.createdAt)}`}
        actions={<SuspensionControl businessId={business.id} suspended={business.isSuspended} name={business.name} />}
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>Compte</CardTitle>
            <Badge tone={business.isSuspended ? "red" : "green"}>{business.isSuspended ? "Suspendue" : "Active"}</Badge>
          </CardHeader>
          <CardContent className="space-y-1.5 text-[12.5px]">
            <Row label="Slug" value={business.slug} />
            <Row label="Email" value={business.email ?? "—"} />
            <Row label="Téléphone" value={business.phone ?? "—"} />
            <Row label="Devise" value={business.currency} />
            <Row label="Commandes" value={String(business._count.orders)} />
            <Row label="Clients" value={String(business._count.customers)} />
            <Row label="Produits" value={String(business._count.products)} />
            {business.isSuspended && business.suspendedReason ? (
              <p className="mt-2 rounded-[8px] bg-danger-50 px-2.5 py-2 text-[11.5px] text-danger-700">
                Motif : {business.suspendedReason}
              </p>
            ) : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Abonnement</CardTitle>
            <Badge tone="outline">{business.subscription?.plan.name ?? "—"}</Badge>
          </CardHeader>
          <CardContent className="space-y-1.5 text-[12.5px]">
            <Row label="Statut" value={business.subscription?.status ?? "—"} />
            <Row label="Cycle" value={business.subscription?.billingCycle ?? "—"} />
            <Row label="Prix" value={business.subscription ? formatMoney(business.subscription.plan.priceMonthly) : "—"} />
            <Row label="Période actuelle" value={business.subscription ? `→ ${formatDate(business.subscription.currentPeriodEnd)}` : "—"} />
            <Row label="Paiements (5)" value={String(business.subscription?.payments.length ?? 0)} />
            <div className="mt-2 border-t border-[var(--border)] pt-2">
              <p className="text-[11px] uppercase tracking-wide text-[var(--foreground-muted)]">Activité (agrégée)</p>
              <Row label="Commandes livrées" value={String(revenue._count._all)} />
              <Row label="COD encaissé" value={formatMoney(revenue._sum.codCollectedAmount ?? 0, business.currency)} />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Équipe</CardTitle>
            <Badge tone="outline">{business.members.length}</Badge>
          </CardHeader>
          <CardContent className="space-y-2">
            {business.members.map((m) => (
              <div key={m.id} className="text-[12.5px]">
                <p className="font-medium">{m.user.name}</p>
                <p className="text-[11.5px] text-[var(--foreground-muted)]">
                  {m.user.email} · {ROLE_LABELS[m.role]}
                </p>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      <Card className="mt-4">
        <CardHeader>
          <CardTitle>Journal d&apos;administration</CardTitle>
        </CardHeader>
        <CardContent>
          {audits.length === 0 ? (
            <p className="text-[12.5px] text-[var(--foreground-muted)]">Aucune action administrative sur cette boutique.</p>
          ) : (
            <ul className="space-y-1.5 text-[12px]">
              {audits.map((a) => (
                <li key={a.id} className="flex justify-between gap-2">
                  <span>{a.action}</span>
                  <span className="text-ink-400">{formatDateTime(a.createdAt)}</span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3">
      <span className="text-[var(--foreground-muted)]">{label}</span>
      <span className="tabular text-end">{value}</span>
    </div>
  );
}
