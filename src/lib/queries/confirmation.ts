import "server-only";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { customerRisk } from "@/lib/domain/risk";
import { getCustomerHistory } from "@/lib/queries/orders";
import { businessDayEnd, businessDayKey } from "@/lib/utils";

export const QUEUE_PAGE = 50;

/** Orders to call now. Postponed ones come back on the day the customer asked for. */
export function confirmationQueueWhere(businessId: string, now = new Date()): Prisma.OrderWhereInput {
  return {
    businessId,
    status: { in: ["NEW", "PENDING_CONFIRMATION"] },
    OR: [{ postponedUntil: null }, { postponedUntil: { lte: businessDayEnd(businessDayKey(now))! } }],
  };
}

export async function getConfirmationQueue(businessId: string) {
  const where = confirmationQueueWhere(businessId);
  const [orders, total, postponed, outcomes, attempts] = await Promise.all([
    prisma.order.findMany({
      where,
      orderBy: { createdAt: "asc" },
      take: QUEUE_PAGE,
      select: {
        id: true,
        reference: true,
        confirmationStatus: true,
        codAmount: true,
        currency: true,
        city: true,
        address: true,
        createdAt: true,
        postponedUntil: true,
        customerId: true,
        customer: { select: { name: true, phone: true, isBlacklisted: true } },
        items: { select: { name: true, quantity: true } },
      },
    }),
    prisma.order.count({ where }),
    prisma.order.count({
      where: {
        businessId,
        status: { in: ["NEW", "PENDING_CONFIRMATION"] },
        postponedUntil: { gt: businessDayEnd(businessDayKey(new Date()))! },
      },
    }),
    prisma.order.groupBy({ by: ["confirmationStatus"], where: { businessId }, _count: { _all: true } }),
    prisma.confirmationAttempt.findMany({
      where: { businessId },
      orderBy: { createdAt: "desc" },
      take: 12,
      select: { id: true, orderId: true, outcome: true, notes: true, createdAt: true, user: { select: { name: true } } },
    }),
  ]);

  const [history, tries, attemptOrders] = await Promise.all([
    getCustomerHistory(businessId, [...new Set(orders.map((o) => o.customerId))]),
    prisma.confirmationAttempt.groupBy({
      by: ["orderId"],
      where: { businessId, orderId: { in: orders.map((o) => o.id) } },
      _count: { _all: true },
    }),
    // Attempts have no relation to the order: a deleted order leaves its attempts behind.
    prisma.order.findMany({
      where: { businessId, id: { in: attempts.map((a) => a.orderId) } },
      select: { id: true, reference: true },
    }),
  ]);
  const triesByOrder = new Map(tries.map((t) => [t.orderId, t._count._all]));
  const references = new Map(attemptOrders.map((o) => [o.id, o.reference]));
  const count = (status: string) => outcomes.find((o) => o.confirmationStatus === status)?._count._all ?? 0;
  const confirmed = count("CONFIRMED");
  const refused = count("CANCELLED_BY_CUSTOMER") + count("WRONG_NUMBER");

  return {
    total,
    postponed,
    confirmed,
    refused,
    /** Share of confirmed orders among those with a final answer. Null when there is none yet. */
    rate: confirmed + refused > 0 ? (confirmed / (confirmed + refused)) * 100 : null,
    orders: orders.map((o) => ({
      ...o,
      attempts: triesByOrder.get(o.id) ?? 0,
      risk: customerRisk({
        ...(history.get(o.customerId) ?? { delivered: 0, returned: 0 }),
        isBlacklisted: o.customer.isBlacklisted,
      }),
    })),
    attempts: attempts.map((a) => ({ ...a, reference: references.get(a.orderId) ?? null })),
  };
}
