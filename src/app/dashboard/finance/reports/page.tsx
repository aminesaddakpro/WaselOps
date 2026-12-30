import type { Metadata } from "next";
import Link from "next/link";
import { Download } from "lucide-react";
import { requirePermission, can } from "@/lib/auth/context";
import { getPeriodReports, parseGranularity } from "@/lib/queries/finance";
import { PageHeader } from "@/components/ui/layout";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Table, THead, TBody, TR, TH, TD } from "@/components/ui/table";
import { ReportBars } from "@/components/charts/finance-charts";
import { formatMoney, formatPercent } from "@/lib/money";

export const metadata: Metadata = { title: "Rapports financiers" };

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ g?: string }>;
}) {
  const ctx = await requirePermission("finance:read");
  const sp = await searchParams;
  const granularity = parseGranularity(sp.g);
  const reports = await getPeriodReports(ctx.business.id, granularity, 12);

  const totalCollected = reports.reduce((a, r) => a + r.summary.codCollected, 0);
  const totalProfit = reports.reduce((a, r) => a + r.summary.netProfit, 0);
  const totalOrders = reports.reduce((a, r) => a + r.summary.orderCount, 0);
  const delivered = reports.reduce((a, r) => a + r.summary.deliveredCount, 0);
  const finished = delivered + reports.reduce((a, r) => a + r.summary.returnedCount, 0);
  const money = (v: number) => formatMoney(v, ctx.business.currency);

  return (
    <div>
      <PageHeader
        breadcrumbs={[
          { label: "Finances", href: "/dashboard/finance" },
          { label: "Rapports" },
        ]}
        title="Rapports financiers"
        description="Synthèse par période, calculée à partir des mêmes règles que le tableau de bord financier."
        actions={
          can(ctx, "reports:export") ? (
            <Button asChild variant="secondary">
              <a href={`/api/finance/reports/export?g=${granularity}`} download>
                <Download className="size-4" /> Exporter CSV
              </a>
            </Button>
          ) : null
        }
      />

      <div className="mb-4 flex gap-1 rounded-[10px] border border-[var(--border)] bg-[var(--surface-muted)] p-1">
        {[
          { id: "daily", label: "Quotidien" },
          { id: "weekly", label: "Hebdomadaire" },
          { id: "monthly", label: "Mensuel" },
        ].map((t) => (
          <Link
            key={t.id}
            href={`?g=${t.id}`}
            aria-current={granularity === t.id ? "page" : undefined}
            className={`rounded-[7px] px-3 py-1.5 text-[12.5px] font-medium transition-colors ${
              granularity === t.id ? "bg-[var(--surface)] shadow-sm" : "text-[var(--foreground-muted)] hover:text-[var(--foreground)]"
            }`}
          >
            {t.label}
          </Link>
        ))}
      </div>

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-[12px] border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
          <p className="text-[11.5px] text-[var(--foreground-muted)]">COD encaissé (12 périodes)</p>
          <p className="mt-1 text-[20px] font-semibold tabular">{money(totalCollected)}</p>
        </div>
        <div className="rounded-[12px] border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
          <p className="text-[11.5px] text-[var(--foreground-muted)]">Bénéfice net</p>
          <p className={`mt-1 text-[20px] font-semibold tabular ${totalProfit >= 0 ? "text-success-600" : "text-danger-600"}`}>
            {money(totalProfit)}
          </p>
        </div>
        <div className="rounded-[12px] border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
          <p className="text-[11.5px] text-[var(--foreground-muted)]">Commandes</p>
          <p className="mt-1 text-[20px] font-semibold tabular">{totalOrders}</p>
        </div>
        <div className="rounded-[12px] border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
          <p className="text-[11.5px] text-[var(--foreground-muted)]">Taux de livraison</p>
          <p className="mt-1 text-[20px] font-semibold tabular">
            {finished > 0 ? formatPercent((delivered / finished) * 100) : "—"}
          </p>
        </div>
      </div>

      <Card className="mb-4">
        <CardHeader>
          <div>
            <CardTitle>Encaissements et bénéfice</CardTitle>
            <CardDescription>Comparaison période par période</CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <ReportBars data={reports.map((r) => ({ label: r.label, collected: r.summary.codCollected, profit: r.summary.netProfit }))} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Détail par période</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <THead>
              <TR className="hover:bg-transparent">
                <TH>Période</TH>
                <TH className="text-end">Cmd.</TH>
                <TH className="text-end hidden sm:table-cell">Livrées</TH>
                <TH className="text-end hidden sm:table-cell">Retours</TH>
                <TH className="text-end">COD encaissé</TH>
                <TH className="text-end hidden md:table-cell">Coûts</TH>
                <TH className="text-end hidden md:table-cell">Dépenses</TH>
                <TH className="text-end">Bénéfice</TH>
                <TH className="text-end hidden lg:table-cell">Taux livr.</TH>
              </TR>
            </THead>
            <TBody>
              {reports.map((r) => (
                <TR key={r.key}>
                  <TD className="text-[12.5px] font-medium">{r.label}</TD>
                  <TD className="text-end tabular text-[12.5px]">{r.summary.orderCount}</TD>
                  <TD className="text-end tabular text-[12.5px] text-success-600 hidden sm:table-cell">{r.summary.deliveredCount}</TD>
                  <TD className="text-end tabular text-[12.5px] text-danger-600 hidden sm:table-cell">{r.summary.returnedCount}</TD>
                  <TD className="text-end tabular text-[12.5px]">{money(r.summary.codCollected)}</TD>
                  <TD className="text-end tabular text-[12.5px] text-[var(--foreground-muted)] hidden md:table-cell">
                    {money(r.summary.productCosts + r.summary.shippingCosts)}
                  </TD>
                  <TD className="text-end tabular text-[12.5px] text-[var(--foreground-muted)] hidden md:table-cell">
                    {money(r.summary.totalExpenses)}
                  </TD>
                  <TD className={`text-end tabular text-[12.5px] font-semibold ${r.summary.netProfit >= 0 ? "text-success-600" : "text-danger-600"}`}>
                    {money(r.summary.netProfit)}
                  </TD>
                  <TD className="text-end tabular text-[12px] hidden lg:table-cell">{r.summary.deliveredCount + r.summary.returnedCount > 0 ? formatPercent(r.summary.deliverySuccessRate, 0) : "—"}</TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
