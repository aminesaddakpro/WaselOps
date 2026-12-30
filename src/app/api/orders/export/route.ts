import { CONFIRMATION_META, ORDER_SOURCE_LABELS, ORDER_STATUS_META } from "@/lib/domain/order-status";
import { amount, csvExport } from "@/lib/export-route";
import { exportOrders } from "@/lib/queries/orders";
import { formatDateTime } from "@/lib/utils";

export const GET = csvExport("orders:export", async (ctx, params) => {
  const orders = await exportOrders(ctx.business.id, Object.fromEntries(params));
  const c = ctx.business.currency;

  return {
    name: "commandes",
    rows: [
      [
        "Référence",
        "Date",
        "Client",
        "Téléphone",
        "Ville",
        "Adresse",
        "Produits",
        "Quantité",
        "Statut",
        "Confirmation",
        `Montant (${c})`,
        `COD (${c})`,
        `COD encaissé (${c})`,
        "Transporteur",
        "N° de suivi",
        "Source",
        "Notes",
      ],
      ...orders.map((o) => [
        o.reference,
        formatDateTime(o.placedAt),
        o.customer.name,
        o.customer.phone,
        o.city,
        o.address,
        o.items.map((i) => `${i.quantity}× ${i.name}`).join(" | "),
        o.items.reduce((a, i) => a + i.quantity, 0),
        ORDER_STATUS_META[o.status].label,
        CONFIRMATION_META[o.confirmationStatus].label,
        amount(o.total),
        amount(o.codAmount),
        amount(o.codCollectedAt ? o.codCollectedAmount : 0),
        o.deliveryConfig?.label,
        o.trackingNumber,
        ORDER_SOURCE_LABELS[o.source],
        o.notes,
      ]),
    ],
  };
});
