import type { Metadata } from "next";
import Link from "next/link";
import { Wallet, TrendingUp, TrendingDown, CircleDollarSign, Receipt, Plus, Download } from "lucide-react";
import { requirePermission, can } from "@/lib/auth/context";
import { getCityPerformance, getFinanceOverview, getProductProfitability } from "@/lib/queries/finance";
import { resolveRange } from "@/lib/queries/dashboard";
import { PageHeader, InfoBanner } from "@/components/ui/layout";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { StatCard } from "@/components/dashboard/stat-card";
import { RangePicker } from "@/components/dashboard/range-picker";
import { MetricRow } from "@/components/dashboard/stat-card";
import { Table, THead, TBody, TR, TH, TD, TableEmpty } from "@/components/ui/table";
import { ProfitChart } from "@/components/charts/finance-charts";
import { EXPENSE_CATEGORY_LABELS } from "@/lib/domain/finance";
import { formatMoney, formatPercent } from "@/lib/money";

export const metadata: Metadata = { title: "Finances" };

export default async function FinancePage({
  searchParams,
}: {
  searchParams: Promise<{ range?: string; from?: string; to?: string }>;
}) {
  const ctx = await requirePermission("finance:read");
  const sp = await searchParams;
  const range = resolveRange(sp.range, sp.from, sp.to);
  const preset = range.preset;
  const currency = ctx.business.currency;
  const money = (v: number) => formatMoney(v, currency);

  const [{ summary, days }, products, cities] = await Promise.all([
    getFinanceOverview(ctx.business.id, range),
    getProductProfitability(ctx.business.id, range),
    getCityPerformance(ctx.business.id, range),
  ]);

  return (
    <div>
      <PageHeader
        breadcrumbs={[{ label: "Tableau de bord", href: "/dashboard" }, { label: "Finances" }]}
        title="Finances"
        description="Votre rentabilité réelle : COD encaissé, coûts produits, livraison et publicité. Aucune commande en cours n'est comptée comme revenue."
        actions={
          <>
            <RangePicker value={preset} from={sp.from} to={sp.to} />
            <Button asChild variant="secondary">
              <Link href="/dashboard/finance/expenses">
                <Receipt className="size-4" /> Dépenses
              </Link>
            </Button>
            <Button asChild variant="secondary">
              <Link href="/dashboard/finance/cod">
                <CircleDollarSign className="size-4" /> Versements COD
              </Link>
            </Button>
            {can(ctx, "reports:export") ? (
              <Button asChild variant="secondary">
                <a href={`/api/finance/export?${new URLSearchParams({ range: preset, ...(sp.from && { from: sp.from }), ...(sp.to && { to: sp.to }) })}`} download>
                  <Download className="size-4" /> CSV
                </a>
              </Button>
            ) : null}
          </>
        }
      />

      <div className="mb-4">
        <InfoBanner tone="neutral" title="Modèle de calcul">
          Bénéfice net = COD encaissé − coûts produits (commandes livrées) − frais de livraison (livrées + retours) − dépenses
          enregistrées. Les commandes en attente ou en transit ne sont jamais comptées comme revenus.
          {summary.estimatedShippingCount > 0
            ? ` Pour ${summary.estimatedShippingCount} commande(s), le prix du transporteur est inconnu : les frais facturés au client servent d'estimation. Renseignez vos tarifs dans les paramètres de livraison.`
            : ""}
        </InfoBanner>
      </div>

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="COD encaissé" value={money(summary.codCollected)} icon={CircleDollarSign} tone="cyan" hint={range.label} />
        <StatCard label="CA livré" value={money(summary.deliveredRevenue)} icon={TrendingUp} tone="success" />
        <StatCard label="COD à recevoir" value={money(summary.outstandingCod)} icon={Wallet} tone="warning" hint="livré, pas encore versé" href="/dashboard/finance/cod" />
        <StatCard
          label="Bénéfice net"
          value={money(summary.netProfit)}
          icon={summary.netProfit >= 0 ? TrendingUp : TrendingDown}
          tone={summary.netProfit >= 0 ? "success" : "danger"}
          hint={`marge ${formatPercent(summary.profitMargin)}`}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <div>
              <CardTitle>Encaissements, coûts et bénéfice</CardTitle>
              <CardDescription>Jour par jour sur la période</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <ProfitChart data={days} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Compte de résultat</CardTitle>
          </CardHeader>
          <CardContent className="space-y-0.5">
            <MetricRow currency={currency} label="COD encaissé" value={summary.codCollected} />
            <MetricRow currency={currency} label="Coûts produits" value={summary.productCosts} sign="minus" />
            <MetricRow currency={currency} label="Frais de livraison" value={summary.shippingCosts} sign="minus" />
            <MetricRow currency={currency} label="dont retours" value={summary.returnShippingCosts} hint="inclus" />
            <MetricRow currency={currency} label="Dépenses enregistrées" value={summary.totalExpenses} sign="minus" />
            <MetricRow currency={currency} label="Bénéfice net" value={summary.netProfit} emphasis />
            <div className="mt-3 space-y-1 border-t border-[var(--border)] pt-3 text-[12px] text-[var(--foreground-muted)]">
              <div className="flex justify-between">
                <span>Commandes</span>
                <span className="tabular">{summary.orderCount}</span>
              </div>
              <div className="flex justify-between">
                <span>Taux de livraison</span>
                <span className="tabular">{formatPercent(summary.deliverySuccessRate)}</span>
              </div>
              <div className="flex justify-between">
                <span>Taux de retour</span>
                <span className="tabular">{formatPercent(summary.returnRate)}</span>
              </div>
              <div className="flex justify-between">
                <span>Panier moyen</span>
                <span className="tabular">{money(summary.averageOrderValue)}</span>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="mt-4 grid items-start gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Dépenses par catégorie</CardTitle>
              <CardDescription>Sur la période sélectionnée</CardDescription>
            </div>
            <Button asChild variant="ghost" size="sm">
              <Link href="/dashboard/finance/expenses">
                <Plus className="size-3.5" /> Ajouter
              </Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-2">
            {Object.entries(summary.expensesByCategory).every(([, v]) => v === 0) ? (
              <p className="py-6 text-center text-[12.5px] text-[var(--foreground-muted)]">
                Aucune dépense enregistrée sur la période. Ajoutez la publicité pour un bénéfice net exact.
              </p>
            ) : (
              Object.entries(summary.expensesByCategory)
                .filter(([, v]) => v > 0)
                .sort(([, a], [, b]) => b - a)
                .map(([cat, value]) => (
                  <div key={cat} className="flex items-center justify-between gap-3">
                    <span className="text-[12.5px] text-[var(--foreground-muted)]">
                      {EXPENSE_CATEGORY_LABELS[cat as keyof typeof EXPENSE_CATEGORY_LABELS]}
                    </span>
                    <span className="tabular text-[12.5px] font-medium">{money(value)}</span>
                  </div>
                ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Rentabilité par produit</CardTitle>
              <CardDescription>Marge sur les commandes livrées et part des unités retournées</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <THead>
                <TR className="hover:bg-transparent">
                  <TH>Produit</TH>
                  <TH className="text-end">Qté</TH>
                  <TH className="text-end">CA</TH>
                  <TH className="text-end">Marge</TH>
                  <TH className="text-end">Retours</TH>
                </TR>
              </THead>
              <TBody>
                {products.length === 0 ? (
                  <TableEmpty colSpan={5}>Aucune vente terminée sur la période.</TableEmpty>
                ) : (
                  products.slice(0, 8).map((p) => (
                    <TR key={p.name}>
                      <TD className="max-w-[180px] truncate text-[12.5px] font-medium">{p.name}</TD>
                      <TD className="text-end tabular text-[12.5px]">{p.quantity}</TD>
                      <TD className="text-end tabular text-[12.5px]">{money(p.revenue)}</TD>
                      <TD className="text-end tabular text-[12.5px]">
                        <span className={p.profit >= 0 ? "text-success-600" : "text-danger-600"}>{money(p.profit)}</span>
                      </TD>
                      <TD className={`text-end tabular text-[12.5px] ${p.returnRate >= 30 ? "font-medium text-danger-600" : "text-[var(--foreground-muted)]"}`}>
                        {formatPercent(p.returnRate, 0)}
                      </TD>
                    </TR>
                  ))
                )}
              </TBody>
            </Table>
          </CardContent>
        </Card>
      </div>

      <Card className="mt-4">
        <CardHeader>
          <div>
            <CardTitle>Performance par ville</CardTitle>
            <CardDescription>D&apos;où reviennent vos colis, sur les commandes livrées ou retournées</CardDescription>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <THead>
              <TR className="hover:bg-transparent">
                <TH>Ville</TH>
                <TH className="text-end">Colis terminés</TH>
                <TH className="text-end">Livrés</TH>
                <TH className="text-end">Retournés</TH>
                <TH className="text-end">Taux de retour</TH>
              </TR>
            </THead>
            <TBody>
              {cities.length === 0 ? (
                <TableEmpty colSpan={5}>Aucun colis terminé sur la période.</TableEmpty>
              ) : (
                cities.slice(0, 12).map((c) => (
                  <TR key={c.city}>
                    <TD className="text-[12.5px] font-medium">{c.city}</TD>
                    <TD className="text-end tabular text-[12.5px]">{c.finished}</TD>
                    <TD className="text-end tabular text-[12.5px]">{c.delivered}</TD>
                    <TD className="text-end tabular text-[12.5px]">{c.returned}</TD>
                    <TD className={`text-end tabular text-[12.5px] ${c.returnRate >= 30 ? "font-medium text-danger-600" : ""}`}>
                      {formatPercent(c.returnRate, 0)}
                    </TD>
                  </TR>
                ))
              )}
            </TBody>
          </Table>
        </CardContent>
      </Card>

      <div className="mt-4 flex justify-end">
        <Button asChild variant="secondary">
          <Link href="/dashboard/finance/reports">Voir les rapports détaillés</Link>
        </Button>
      </div>
    </div>
  );
}
