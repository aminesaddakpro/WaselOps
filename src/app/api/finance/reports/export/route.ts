import { amount, csvExport } from "@/lib/export-route";
import { getPeriodReports, parseGranularity } from "@/lib/queries/finance";

export const GET = csvExport("reports:export", async (ctx, params) => {
  const granularity = parseGranularity(params.get("g"));
  const reports = await getPeriodReports(ctx.business.id, granularity, 12);
  const c = ctx.business.currency;

  return {
    name: `rapports-${granularity}`,
    rows: [
      [
        "Période",
        "Commandes",
        "Livrées",
        "Retours",
        `CA livré (${c})`,
        `COD encaissé (${c})`,
        `Coûts produits (${c})`,
        `Livraison (${c})`,
        `Dépenses (${c})`,
        `Bénéfice net (${c})`,
        "Taux livraison (%)",
        "Taux retour (%)",
      ],
      ...reports.map((r) => [
        r.label,
        r.summary.orderCount,
        r.summary.deliveredCount,
        r.summary.returnedCount,
        amount(r.summary.deliveredRevenue),
        amount(r.summary.codCollected),
        amount(r.summary.productCosts),
        amount(r.summary.shippingCosts),
        amount(r.summary.totalExpenses),
        amount(r.summary.netProfit),
        r.summary.deliverySuccessRate.toFixed(1),
        r.summary.returnRate.toFixed(1),
      ]),
    ],
  };
});
