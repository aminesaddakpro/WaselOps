"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { can, requireAuthApi } from "@/lib/auth/context";
import { destroyOtherSessions } from "@/lib/auth/session";
import { ORDER_STATUS_META } from "@/lib/domain/order-status";
import { formatMoney } from "@/lib/money";
import { orderWhere, phoneSearch } from "@/lib/queries/orders";

/** Work in another shop. Only shops listed in the verified context can be chosen. */
export async function switchBusinessAction(businessId: string): Promise<{ ok: boolean; message?: string }> {
  const ctx = await requireAuthApi();
  const target = ctx.businesses.find((b) => b.id === businessId);
  if (!target) return { ok: false, message: "Boutique inaccessible." };
  await prisma.session.update({ where: { id: ctx.sessionId }, data: { activeBusinessId: target.id } });
  return { ok: true, message: `Boutique active : ${target.name}.` };
}

export async function signOutOtherDevicesAction(): Promise<{ ok: boolean; message?: string }> {
  const ctx = await requireAuthApi();
  const closed = await destroyOtherSessions(ctx.user.id, ctx.sessionId);
  revalidatePath("/dashboard/profile");
  return { ok: true, message: closed ? `${closed} autre(s) appareil(s) déconnecté(s).` : "Aucun autre appareil connecté." };
}

export type SearchHit = { label: string; detail: string | null; href: string; group: string };

/** Orders, customers and products matching a text, limited to what the role may read. */
export async function globalSearchAction(query: string): Promise<SearchHit[]> {
  const ctx = await requireAuthApi();
  const q = String(query).trim().slice(0, 100);
  if (q.length < 2) return [];
  const businessId = ctx.business.id;
  const text = { contains: q, mode: "insensitive" as const };

  const [orders, customers, products] = await Promise.all([
    can(ctx, "orders:read")
      ? prisma.order.findMany({
          where: orderWhere(businessId, { q }),
          orderBy: { createdAt: "desc" },
          take: 5,
          select: { id: true, reference: true, status: true, total: true, currency: true, customer: { select: { name: true } } },
        })
      : [],
    can(ctx, "customers:read")
      ? prisma.customer.findMany({
          where: { businessId, OR: [{ name: text }, { phone: { contains: phoneSearch(q) ?? q } }] },
          orderBy: { updatedAt: "desc" },
          take: 4,
          select: { id: true, name: true, phone: true, city: true },
        })
      : [],
    can(ctx, "products:read")
      ? prisma.product.findMany({
          where: { businessId, OR: [{ name: text }, { sku: text }] },
          orderBy: { name: "asc" },
          take: 4,
          select: { id: true, name: true, sku: true, stock: true },
        })
      : [],
  ]);

  return [
    ...orders.map((o) => ({
      label: `${o.reference} · ${o.customer.name}`,
      detail: `${ORDER_STATUS_META[o.status].label} · ${formatMoney(o.total, o.currency)}`,
      href: `/dashboard/orders/${o.id}`,
      group: "Commande",
    })),
    ...customers.map((c) => ({
      label: c.name,
      detail: `${c.phone} · ${c.city}`,
      href: `/dashboard/customers/${c.id}`,
      group: "Client",
    })),
    ...products.map((p) => ({
      label: p.name,
      detail: `${p.sku} · ${p.stock} en stock`,
      href: `/dashboard/products?q=${encodeURIComponent(p.sku)}`,
      group: "Produit",
    })),
  ];
}
