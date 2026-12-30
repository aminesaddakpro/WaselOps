import type { Metadata } from "next";
import { requirePermission, can } from "@/lib/auth/context";
import { getOutstandingCod, listRemittances } from "@/lib/domain/remittances";
import { PageHeader } from "@/components/ui/layout";
import { StatCard } from "@/components/dashboard/stat-card";
import { CodRemittances } from "@/components/finance/cod-remittances";
import { formatMoney } from "@/lib/money";
import { daysBetween } from "@/lib/utils";

export const metadata: Metadata = { title: "Versements COD" };

export default async function CodPage() {
  const ctx = await requirePermission("finance:read");
  const [outstanding, remittances] = await Promise.all([getOutstandingCod(ctx.business.id), listRemittances(ctx.business.id)]);
  const oldest = outstanding.groups.reduce<Date | null>((min, g) => (g.oldest && (!min || g.oldest < min) ? g.oldest : min), null);
  const withheld = remittances.reduce((a, r) => a + r.expectedAmount - r.receivedAmount, 0);
  const money = (v: number) => formatMoney(v, ctx.business.currency);

  return (
    <div>
      <PageHeader
        breadcrumbs={[{ label: "Finances", href: "/dashboard/finance" }, { label: "Versements COD" }]}
        title="Versements COD"
        description="L'argent que vos transporteurs ont encaissé pour vous et doivent encore vous reverser. Cochez les commandes couvertes par chaque versement reçu."
      />
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="À recevoir" value={money(outstanding.total)} tone="warning" />
        <StatCard label="Commandes concernées" value={String(outstanding.count)} />
        <StatCard label="Plus ancienne" value={oldest ? `${daysBetween(oldest, new Date())} j` : "—"} hint={oldest ? "depuis la livraison" : undefined} />
        <StatCard label="Retenu par les transporteurs" value={money(withheld)} hint="sur les 50 derniers versements" />
      </div>
      <CodRemittances
        canWrite={can(ctx, "finance:write")}
        groups={outstanding.groups.map((g) => ({
          key: g.configId ?? "none",
          label: g.label,
          orders: g.orders.map((o) => ({
            id: o.id,
            reference: o.reference,
            customer: o.customer.name,
            city: o.city,
            tracking: o.trackingNumber,
            amount: o.codAmount,
            deliveredAt: o.deliveredAt,
          })),
        }))}
        remittances={remittances.map((r) => ({
          id: r.id,
          carrierName: r.carrierName,
          reference: r.reference,
          expectedAmount: r.expectedAmount,
          receivedAmount: r.receivedAmount,
          receivedAt: r.receivedAt,
          note: r.note,
          orders: r._count.orders,
        }))}
      />
    </div>
  );
}
