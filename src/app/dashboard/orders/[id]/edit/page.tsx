import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { requirePermission } from "@/lib/auth/context";
import { getOrderDetail, getOrderFormData } from "@/lib/queries/orders";
import { PageHeader } from "@/components/ui/layout";
import { OrderForm } from "@/components/orders/order-form";
import { isEditable } from "@/lib/domain/order-status";

export const metadata: Metadata = { title: "Modifier la commande" };

export default async function EditOrderPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requirePermission("orders:write");
  const { id } = await params;
  const [order, formData] = await Promise.all([getOrderDetail(ctx.business.id, id), getOrderFormData(ctx.business.id)]);
  if (!order) notFound();
  if (!isEditable(order.status)) redirect(`/dashboard/orders/${order.id}`);

  return (
    <div>
      <PageHeader
        breadcrumbs={[
          { label: "Commandes", href: "/dashboard/orders" },
          { label: order.reference, href: `/dashboard/orders/${order.id}` },
          { label: "Modifier" },
        ]}
        title={`Modifier ${order.reference}`}
        description="Le statut ne se modifie pas ici : utilisez les actions de la fiche pour garder un historique cohérent."
      />
      <OrderForm
        mode="edit"
        products={formData.products}
        configs={formData.configs}
        customers={formData.customers}
        initial={{
          id: order.id,
          source: order.source,
          city: order.city,
          address: order.address,
          notes: order.notes,
          internalNotes: order.internalNotes,
          shippingFee: order.shippingFee,
          discount: order.discount,
          deliveryConfigId: order.deliveryConfigId,
          customer: { name: order.customer.name, phone: order.customer.phone, email: order.customer.email },
          items: order.items.map((i) => ({
            productId: i.productId,
            name: i.name,
            sku: i.sku,
            quantity: i.quantity,
            unitPrice: i.unitPrice,
            unitCost: i.unitCost,
          })),
        }}
      />
    </div>
  );
}
