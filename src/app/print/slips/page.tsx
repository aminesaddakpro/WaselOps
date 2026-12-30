import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requirePermission } from "@/lib/auth/context";
import { prisma } from "@/lib/db";
import { formatMoney } from "@/lib/money";
import { formatDate } from "@/lib/utils";
import { PrintButton } from "./print-button";

export const metadata: Metadata = { title: "Bordereaux" };

/** Printable delivery slips, two per A4 page. Opened from an order or from a selection of orders. */
export default async function SlipsPage({ searchParams }: { searchParams: Promise<{ ids?: string | string[] }> }) {
  const ctx = await requirePermission("orders:read");
  const ids = String((await searchParams).ids ?? "")
    .split(",")
    .filter(Boolean)
    .slice(0, 100);
  const orders = await prisma.order.findMany({
    where: { businessId: ctx.business.id, id: { in: ids } },
    orderBy: { reference: "asc" },
    select: {
      id: true,
      reference: true,
      placedAt: true,
      city: true,
      address: true,
      notes: true,
      codAmount: true,
      currency: true,
      trackingNumber: true,
      customer: { select: { name: true, phone: true } },
      items: { select: { id: true, name: true, sku: true, quantity: true } },
      deliveryConfig: { select: { label: true } },
    },
  });
  if (orders.length === 0) notFound();
  const shop = ctx.business;

  return (
    <main className="min-h-dvh bg-white text-black">
      <header className="mx-auto flex max-w-[190mm] items-center justify-between px-4 py-4 print:hidden">
        <p className="text-[14px]">
          {orders.length} bordereau{orders.length > 1 ? "x" : ""} à imprimer
        </p>
        <PrintButton />
      </header>
      {orders.map((o) => (
        <article
          key={o.id}
          className="mx-auto mb-4 flex min-h-[125mm] max-w-[190mm] break-inside-avoid flex-col border border-black p-6 print:mb-[8mm] print:w-full"
        >
          <div className="flex items-start justify-between gap-6 border-b border-black pb-3">
            <div className="text-[12px] leading-snug">
              <p className="text-[16px] font-bold">{shop.name}</p>
              <p>{[shop.address, shop.city].filter(Boolean).join(", ")}</p>
              <p>{shop.phone}</p>
            </div>
            <div className="text-end">
              <p className="font-mono text-[18px] font-bold">{o.reference}</p>
              <p className="text-[12px]">{formatDate(o.placedAt)}</p>
              {o.deliveryConfig ? <p className="text-[12px]">{o.deliveryConfig.label}</p> : null}
              {o.trackingNumber ? <p className="font-mono text-[14px]">{o.trackingNumber}</p> : null}
            </div>
          </div>

          <div className="grid grid-cols-[1fr_auto] gap-6 py-4">
            <div dir="auto">
              <p className="text-[12px]">Destinataire</p>
              <p className="text-[20px] font-bold">{o.customer.name}</p>
              <p className="text-[18px] font-bold tabular">{o.customer.phone}</p>
              <p className="mt-1 text-[15px]">{o.address ?? "Adresse à confirmer par téléphone"}</p>
              <p className="text-[18px] font-bold">{o.city}</p>
            </div>
            <div className="self-start border-2 border-black px-5 py-3 text-center">
              <p className="text-[12px]">Montant à encaisser</p>
              <p className="text-[26px] font-bold tabular">{formatMoney(o.codAmount, o.currency)}</p>
            </div>
          </div>

          <table className="w-full border-t border-black text-[13px]">
            <tbody>
              {o.items.map((i) => (
                <tr key={i.id} className="border-b border-black/30">
                  <td className="whitespace-nowrap py-1.5 pe-3 font-bold tabular">{i.quantity} ×</td>
                  <td className="w-full py-1.5">{i.name}</td>
                  <td className="whitespace-nowrap py-1.5 font-mono text-[11px]">{i.sku}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {o.notes ? <p className="mt-3 whitespace-pre-wrap text-[13px]">Note : {o.notes}</p> : null}
          <div className="mt-auto flex justify-between pt-6 text-[12px]">
            <span>Date de livraison : ____ / ____ / ______</span>
            <span>Signature : ______________________</span>
          </div>
        </article>
      ))}
    </main>
  );
}
