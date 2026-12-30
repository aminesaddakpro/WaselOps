import "server-only";
import type { Prisma, StockMovementReason } from "@prisma/client";
import { notifyBusinessMembers } from "@/lib/domain/records";

type Tx = Prisma.TransactionClient;

/**
 * STOCK RULES
 * ===========
 *  - Product.stock never goes below zero. An order line takes what is available and remembers it in
 *    OrderItem.stockTaken; only that quantity is ever given back, so overselling cannot create
 *    phantom units on cancellation.
 *  - Every change writes a StockMovement, so the current figure can always be explained.
 *  - Product rows are locked (FOR UPDATE) in id order: concurrent orders cannot lose an update nor
 *    deadlock each other.
 */

type OrderRef = { businessId: string; orderId: string; reference: string; actorId?: string; actorName: string };

export type Shortage = { name: string; requested: number; taken: number };

async function lockStock(tx: Tx, businessId: string, productId: string) {
  const rows = await tx.$queryRaw<{ stock: number; name: string; lowStockThreshold: number }[]>`
    SELECT "stock", "name", "lowStockThreshold" FROM "Product"
    WHERE "id" = ${productId} AND "businessId" = ${businessId}
    FOR UPDATE`;
  return rows[0] ?? null;
}

/** Reserve stock for every line that has not taken its full quantity yet. */
export async function takeOrderStock(tx: Tx, ref: OrderRef, reason: StockMovementReason = "ORDER"): Promise<Shortage[]> {
  const items = await tx.orderItem.findMany({
    where: { orderId: ref.orderId, productId: { not: null } },
    orderBy: [{ productId: "asc" }, { id: "asc" }],
    select: { id: true, productId: true, name: true, quantity: true, stockTaken: true },
  });

  const shortages: Shortage[] = [];
  for (const item of items) {
    const wanted = item.quantity - item.stockTaken;
    if (wanted <= 0) continue;
    const product = await lockStock(tx, ref.businessId, item.productId!);
    if (!product) continue;

    const taken = Math.min(product.stock, wanted);
    if (taken < wanted) shortages.push({ name: item.name, requested: item.quantity, taken: item.stockTaken + taken });
    if (taken === 0) continue;

    const balance = product.stock - taken;
    await tx.product.update({ where: { id: item.productId! }, data: { stock: balance } });
    await tx.orderItem.update({ where: { id: item.id }, data: { stockTaken: item.stockTaken + taken } });
    await tx.stockMovement.create({
      data: {
        businessId: ref.businessId,
        productId: item.productId!,
        reason,
        delta: -taken,
        balance,
        orderId: ref.orderId,
        orderReference: ref.reference,
        actorName: ref.actorName,
      },
    });

    if (balance <= product.lowStockThreshold && product.stock > product.lowStockThreshold) {
      await notifyBusinessMembers(tx, ref.businessId, {
        type: "stock.low",
        title: balance === 0 ? `Rupture de stock : ${product.name}` : `Stock faible : ${product.name}`,
        body: balance === 0 ? "Il ne reste aucune unité." : `Il reste ${balance} unité(s).`,
        link: "/dashboard/products",
        permission: "products:write",
      });
    }
  }
  return shortages;
}

/** Give back exactly what the order had taken. Safe to call twice. */
export async function releaseOrderStock(tx: Tx, ref: OrderRef, reason: StockMovementReason): Promise<void> {
  const items = await tx.orderItem.findMany({
    where: { orderId: ref.orderId, productId: { not: null }, stockTaken: { gt: 0 } },
    orderBy: [{ productId: "asc" }, { id: "asc" }],
    select: { id: true, productId: true, stockTaken: true },
  });
  for (const item of items) {
    const product = await lockStock(tx, ref.businessId, item.productId!);
    await tx.orderItem.update({ where: { id: item.id }, data: { stockTaken: 0 } });
    if (!product) continue;
    const balance = product.stock + item.stockTaken;
    await tx.product.update({ where: { id: item.productId! }, data: { stock: balance } });
    await tx.stockMovement.create({
      data: {
        businessId: ref.businessId,
        productId: item.productId!,
        reason,
        delta: item.stockTaken,
        balance,
        orderId: ref.orderId,
        orderReference: ref.reference,
        actorName: ref.actorName,
      },
    });
  }
}

/** Manual correction, by a delta or to an absolute quantity. Returns the new balance. */
export async function adjustStock(
  tx: Tx,
  input: { businessId: string; productId: string; actorName: string; note?: string } & ({ delta: number } | { setTo: number }),
): Promise<number | null> {
  const product = await lockStock(tx, input.businessId, input.productId);
  if (!product) return null;
  const balance = Math.max(0, "setTo" in input ? input.setTo : product.stock + input.delta);
  const delta = balance - product.stock;
  if (delta === 0) return balance;
  await tx.product.update({ where: { id: input.productId }, data: { stock: balance } });
  await tx.stockMovement.create({
    data: {
      businessId: input.businessId,
      productId: input.productId,
      reason: "ADJUSTMENT",
      delta,
      balance,
      note: input.note ?? null,
      actorName: input.actorName,
    },
  });
  return balance;
}
