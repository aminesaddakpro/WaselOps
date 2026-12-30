import "server-only";
import type { OrderStatus, Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { computeFinance, ORDER_FINANCE_SELECT } from "@/lib/domain/finance";
import { ORDER_STATUSES } from "@/lib/domain/order-status";
import { businessDayEnd, businessDayKey, businessDayKeys, businessDayStart, shiftDayKey } from "@/lib/utils";

export const RANGE_PRESETS = ["7d", "30d", "90d", "month", "custom"] as const;
export type RangePreset = (typeof RANGE_PRESETS)[number];

export type ResolvedRange = { preset: RangePreset; from: Date; to: Date; label: string };

/** Longest custom period: beyond it, the daily charts stop being readable. */
const MAX_DAYS = 731;

/**
 * Turn URL parameters into a period of whole business days. Unknown presets, impossible dates and
 * inverted bounds fall back to something sensible instead of crashing the page.
 */
export function resolveRange(preset?: string | null, from?: string | null, to?: string | null, now = new Date()): ResolvedRange {
  const today = businessDayKey(now);
  const last = (days: number) => ({ from: businessDayStart(shiftDayKey(today, 1 - days))!, to: now });

  switch (preset) {
    case "7d":
      return { preset, ...last(7), label: "7 derniers jours" };
    case "90d":
      return { preset, ...last(90), label: "90 derniers jours" };
    case "month":
      return { preset, from: businessDayStart(`${today.slice(0, 7)}-01`)!, to: now, label: "Ce mois" };
    case "custom": {
      let start = (from && businessDayStart(from) && from) || shiftDayKey(today, -29);
      let end = (to && businessDayStart(to) && to) || today;
      if (start > end) [start, end] = [end, start];
      const earliest = shiftDayKey(end, 1 - MAX_DAYS);
      if (start < earliest) start = earliest;
      return { preset, from: businessDayStart(start)!, to: businessDayEnd(end)!, label: "Période personnalisée" };
    }
    default:
      return { preset: "30d", ...last(30), label: "30 derniers jours" };
  }
}

export type DashboardData = Awaited<ReturnType<typeof getDashboardData>>;

export async function getDashboardData(businessId: string, range: { from: Date; to: Date }) {
  const where: Prisma.OrderWhereInput = { businessId, placedAt: { gte: range.from, lte: range.to } };

  const [orders, expenses, recentOrders, recentActivity, configs, topProducts] = await Promise.all([
    prisma.order.findMany({ where, select: { ...ORDER_FINANCE_SELECT, placedAt: true, deliveryConfigId: true } }),
    prisma.expense.findMany({
      where: { businessId, incurredAt: { gte: range.from, lte: range.to } },
      select: { category: true, amount: true },
    }),
    prisma.order.findMany({
      where: { businessId },
      orderBy: { createdAt: "desc" },
      take: 6,
      select: {
        id: true,
        reference: true,
        status: true,
        total: true,
        currency: true,
        city: true,
        createdAt: true,
        customer: { select: { name: true } },
      },
    }),
    prisma.activityLog.findMany({
      where: { businessId },
      orderBy: { createdAt: "desc" },
      take: 8,
      select: { id: true, action: true, actorName: true, entityType: true, createdAt: true },
    }),
    prisma.deliveryConfiguration.findMany({ where: { businessId }, select: { id: true, label: true } }),
    prisma.orderItem.groupBy({
      by: ["productId", "name"],
      where: { order: { ...where, status: "DELIVERED" } },
      _sum: { quantity: true, lineTotal: true },
      orderBy: { _sum: { quantity: "desc" } },
      take: 5,
    }),
  ]);

  const counts = Object.fromEntries(ORDER_STATUSES.map((s) => [s, 0])) as Record<OrderStatus, number>;
  const days = businessDayKeys(range.from, range.to).map((date) => ({ date, orders: 0, delivered: 0, revenue: 0, collected: 0 }));
  const byDate = new Map(days.map((d) => [d.date, d]));
  const providers = new Map(configs.map((c) => [c.id, { label: c.label, total: 0, delivered: 0, returned: 0 }]));

  for (const o of orders) {
    counts[o.status] += 1;

    const day = byDate.get(businessDayKey(o.placedAt));
    if (day) {
      day.orders += 1;
      if (o.status === "DELIVERED") {
        day.delivered += 1;
        day.revenue += o.total;
      }
      if (o.codCollectedAt) day.collected += o.codCollectedAmount;
    }

    const provider = o.deliveryConfigId ? providers.get(o.deliveryConfigId) : undefined;
    if (provider) {
      provider.total += 1;
      if (o.status === "DELIVERED") provider.delivered += 1;
      if (o.status === "RETURNED") provider.returned += 1;
    }
  }

  return {
    counts,
    finance: computeFinance(orders, expenses),
    days,
    recentOrders,
    recentActivity,
    providers: [...providers.values()].filter((p) => p.total > 0).sort((a, b) => b.total - a.total),
    topProducts: topProducts.map((p) => ({
      name: p.name,
      quantity: p._sum.quantity ?? 0,
      revenue: p._sum.lineTotal ?? 0,
    })),
  };
}
