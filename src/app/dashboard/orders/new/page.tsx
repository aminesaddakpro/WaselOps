import type { Metadata } from "next";
import { requirePermission } from "@/lib/auth/context";
import { prisma } from "@/lib/db";
import { getOrderFormData } from "@/lib/queries/orders";
import { PageHeader } from "@/components/ui/layout";
import { OrderForm } from "@/components/orders/order-form";

export const metadata: Metadata = { title: "Nouvelle commande" };

export default async function NewOrderPage({ searchParams }: { searchParams: Promise<{ customer?: string }> }) {
  const ctx = await requirePermission("orders:write");
  const { customer: customerId } = await searchParams;
  const [{ products, configs, customers }, prefill] = await Promise.all([
    getOrderFormData(ctx.business.id),
    typeof customerId === "string"
      ? prisma.customer.findFirst({
          where: { id: customerId, businessId: ctx.business.id },
          select: { id: true, name: true, phone: true, city: true, address: true },
        })
      : null,
  ]);

  return (
    <div>
      <PageHeader
        breadcrumbs={[
          { label: "Tableau de bord", href: "/dashboard" },
          { label: "Commandes", href: "/dashboard/orders" },
          { label: "Nouvelle" },
        ]}
        title="Nouvelle commande"
        description="Le stock est réservé dès l'enregistrement et le total à encaisser est calculé automatiquement."
      />
      <OrderForm mode="create" products={products} configs={configs} customers={customers} prefill={prefill} />
    </div>
  );
}
