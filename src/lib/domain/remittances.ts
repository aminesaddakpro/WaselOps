import "server-only";
import { prisma } from "@/lib/db";
import { logActivity } from "@/lib/domain/records";
import { OrderError } from "@/lib/domain/orders";
import { formatMoney } from "@/lib/money";

/**
 * COD REMITTANCES
 * ===============
 * Carriers collect the cash and pay it back in batches. Recording a payout marks the orders it
 * covers as collected, on the date the money arrived. The amount received may be lower than the sum
 * of the orders because carriers deduct their fees: the gap is kept on the remittance for checking,
 * and is not booked as an expense, since carrier fees are already counted per order.
 */

export async function getOutstandingCod(businessId: string) {
  const orders = await prisma.order.findMany({
    where: { businessId, status: "DELIVERED", codCollectedAt: null },
    orderBy: { deliveredAt: "asc" },
    select: {
      id: true,
      reference: true,
      codAmount: true,
      city: true,
      deliveredAt: true,
      trackingNumber: true,
      customer: { select: { name: true } },
      deliveryConfig: { select: { id: true, label: true } },
    },
  });

  const groups = new Map<string, { configId: string | null; label: string; total: number; oldest: Date | null; orders: typeof orders }>();
  for (const o of orders) {
    const key = o.deliveryConfig?.id ?? "none";
    const g = groups.get(key) ?? {
      configId: o.deliveryConfig?.id ?? null,
      label: o.deliveryConfig?.label ?? "Sans transporteur",
      total: 0,
      oldest: o.deliveredAt,
      orders: [],
    };
    g.total += o.codAmount;
    g.orders.push(o);
    groups.set(key, g);
  }
  return {
    total: orders.reduce((a, o) => a + o.codAmount, 0),
    count: orders.length,
    groups: [...groups.values()].sort((a, b) => b.total - a.total),
  };
}

export async function listRemittances(businessId: string) {
  return prisma.codRemittance.findMany({
    where: { businessId },
    orderBy: [{ receivedAt: "desc" }, { createdAt: "desc" }],
    take: 50,
    include: { _count: { select: { orders: true } } },
  });
}

export async function recordRemittance(input: {
  businessId: string;
  actorId: string;
  actorName: string;
  orderIds: string[];
  receivedAmount: number;
  receivedAt: Date;
  reference?: string;
  note?: string;
}) {
  const ids = [...new Set(input.orderIds)];
  if (ids.length === 0) throw new OrderError("Sélectionnez au moins une commande.");

  return prisma.$transaction(async (tx) => {
    const orders = await tx.order.findMany({
      where: { id: { in: ids }, businessId: input.businessId, status: "DELIVERED", codCollectedAt: null },
      select: { id: true, codAmount: true, currency: true, deliveryConfig: { select: { id: true, label: true } } },
    });
    if (orders.length !== ids.length) {
      throw new OrderError("Certaines commandes ont déjà été versées ou ne sont plus livrées. Rechargez la page.", "CONFLICT");
    }
    const carriers = new Set(orders.map((o) => o.deliveryConfig?.id ?? null));
    if (carriers.size > 1) throw new OrderError("Un versement ne concerne qu'un seul transporteur.");

    const carrier = orders[0].deliveryConfig;
    const expectedAmount = orders.reduce((a, o) => a + o.codAmount, 0);
    const remittance = await tx.codRemittance.create({
      data: {
        businessId: input.businessId,
        deliveryConfigId: carrier?.id ?? null,
        carrierName: carrier?.label ?? "Sans transporteur",
        reference: input.reference || null,
        expectedAmount,
        receivedAmount: input.receivedAmount,
        note: input.note || null,
        receivedAt: input.receivedAt,
        createdById: input.actorId,
        createdByName: input.actorName,
      },
    });

    for (const o of orders) {
      const { count } = await tx.order.updateMany({
        where: { id: o.id, businessId: input.businessId, codCollectedAt: null },
        data: { codCollectedAt: input.receivedAt, codCollectedAmount: o.codAmount, codRemittanceId: remittance.id },
      });
      if (count === 0) throw new OrderError("Une commande vient d'être versée ailleurs. Rechargez la page.", "CONFLICT");
    }
    await tx.orderEvent.createMany({
      data: orders.map((o) => ({
        orderId: o.id,
        businessId: input.businessId,
        type: "PAYMENT",
        message: `COD reversé par ${remittance.carrierName} : ${formatMoney(o.codAmount, o.currency)}${input.reference ? ` (${input.reference})` : ""}`,
        actorId: input.actorId,
        actorName: input.actorName,
      })),
    });
    await logActivity(tx, {
      businessId: input.businessId,
      actorId: input.actorId,
      actorName: input.actorName,
      action: "remittance.recorded",
      entityType: "CodRemittance",
      entityId: remittance.id,
      metadata: { orders: orders.length, expectedAmount, receivedAmount: input.receivedAmount },
    });
    return remittance;
  });
}

/** Undo a payout entered by mistake: its orders go back to "to be received". */
export async function deleteRemittance(input: { businessId: string; remittanceId: string; actorId: string; actorName: string }) {
  await prisma.$transaction(async (tx) => {
    const remittance = await tx.codRemittance.findFirst({
      where: { id: input.remittanceId, businessId: input.businessId },
      include: { orders: { select: { id: true } } },
    });
    if (!remittance) throw new OrderError("Versement introuvable.", "NOT_FOUND");
    await tx.order.updateMany({
      where: { codRemittanceId: remittance.id, businessId: input.businessId },
      data: { codCollectedAt: null, codCollectedAmount: 0, codRemittanceId: null },
    });
    await tx.orderEvent.createMany({
      data: remittance.orders.map((o) => ({
        orderId: o.id,
        businessId: input.businessId,
        type: "PAYMENT",
        message: "Versement transporteur annulé : COD à nouveau à recevoir",
        actorId: input.actorId,
        actorName: input.actorName,
      })),
    });
    await tx.codRemittance.delete({ where: { id: remittance.id } });
    await logActivity(tx, {
      businessId: input.businessId,
      actorId: input.actorId,
      actorName: input.actorName,
      action: "remittance.deleted",
      entityType: "CodRemittance",
      entityId: remittance.id,
      metadata: { orders: remittance.orders.length },
    });
  });
}
