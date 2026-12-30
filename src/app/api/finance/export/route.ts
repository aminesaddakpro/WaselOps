import { EXPENSE_CATEGORY_LABELS } from "@/lib/domain/finance";
import { amount, csvExport } from "@/lib/export-route";
import { resolveRange } from "@/lib/queries/dashboard";
import { getFinanceOverview } from "@/lib/queries/finance";
import { businessDayKey } from "@/lib/utils";

export const GET = csvExport("reports:export", async (ctx, params) => {
  const range = resolveRange(params.get("range"), params.get("from"), params.get("to"));
  const { summary, days } = await getFinanceOverview(ctx.business.id, range);
  const currency = ctx.business.currency;

  return {
    name: "finances",
    rows: [
      ["Rapport financier WaselOps", `${businessDayKey(range.from)} au ${businessDayKey(range.to)}`],
      [],
      ["Indicateur", `Valeur (${currency})`],
      ["COD encaissé", amount(summary.codCollected)],
      ["CA livré", amount(summary.deliveredRevenue)],
      ["COD à recevoir", amount(summary.outstandingCod)],
      ["Coûts produits", amount(summary.productCosts)],
      ["Frais de livraison", amount(summary.shippingCosts)],
      ...Object.entries(summary.expensesByCategory).map(([category, value]) => [
        `Dépenses ${EXPENSE_CATEGORY_LABELS[category as keyof typeof EXPENSE_CATEGORY_LABELS]}`,
        amount(value),
      ]),
      ["Bénéfice net", amount(summary.netProfit)],
      [],
      ["Date", `Encaissé (${currency})`, `Coûts (${currency})`, `Bénéfice (${currency})`],
      ...days.map((d) => [d.date, amount(d.collected), amount(d.costs), amount(d.profit)]),
    ],
  };
});
