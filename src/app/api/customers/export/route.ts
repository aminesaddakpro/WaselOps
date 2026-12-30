import { amount, csvExport } from "@/lib/export-route";
import { exportCustomers } from "@/lib/queries/customers";
import { businessDayKey } from "@/lib/utils";

export const GET = csvExport("customers:export", async (ctx) => {
  const customers = await exportCustomers(ctx.business.id);
  return {
    name: "clients",
    rows: [
      ["Nom", "Téléphone", "Email", "Ville", "Adresse", "Commandes", "Livrées", "Retours", `Total dépensé (${ctx.business.currency})`, "Dernière commande", "Liste noire"],
      ...customers.map((c) => [
        c.name,
        c.phone,
        c.email,
        c.city,
        c.address,
        c.ordersCount,
        c.deliveredCount,
        c.returnedCount,
        amount(c.totalSpent),
        c.lastOrderAt ? businessDayKey(c.lastOrderAt) : "",
        c.isBlacklisted ? "oui" : "non",
      ]),
    ],
  };
});
