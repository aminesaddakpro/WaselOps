import "server-only";
import { prisma } from "@/lib/db";
import { computeFinance, orderCosts, ORDER_FINANCE_SELECT, type FinanceSummary } from "@/lib/domain/finance";
import {
  businessDayEnd,
  businessDayKey,
  businessDayKeys,
  businessDayStart,
  formatDayKey,
  formatMonthKey,
  shiftDayKey,
} from "@/lib/utils";
import type { ExpenseCategory } from "@prisma/client";

export type FinanceRange = { from: Date; to: Date };

export async function getFinanceOverview(businessId: string, range: FinanceRange) {
  const [orders, expenses] = await Promise.all([
    prisma.order.findMany({
      where: { businessId, placedAt: { gte: range.from, lte: range.to } },
      select: { ...ORDER_FINANCE_SELECT, placedAt: true },
    }),
    prisma.expense.findMany({
      where: { businessId, incurredAt: { gte: range.from, lte: range.to } },
      select: { category: true, amount: true, incurredAt: true },
    }),
  ]);

  const summary = computeFinance(orders, expenses);

  // Daily series, built with the same rules as the summary so that its days add up to the total.
  const days = businessDayKeys(range.from, range.to).map((date) => ({ date, collected: 0, costs: 0, profit: 0, orders: 0 }));
  const byDate = new Map(days.map((d) => [d.date, d]));

  for (const o of orders) {
    const day = byDate.get(businessDayKey(o.placedAt));
    if (!day) continue;
    const costs = orderCosts(o);
    day.orders += 1;
    if (o.codCollectedAt) day.collected += o.codCollectedAmount;
    day.costs += costs.product + costs.shipping;
  }
  for (const e of expenses) {
    const day = byDate.get(businessDayKey(e.incurredAt));
    if (day) day.costs += e.amount;
  }
  for (const d of days) d.profit = d.collected - d.costs;

  return { summary, days };
}

/** Summary of the period of the same length just before `range`, for "vs previous period". */
export async function getPreviousSummary(businessId: string, range: FinanceRange): Promise<FinanceSummary> {
  const to = new Date(range.from.getTime() - 1);
  const from = new Date(range.from.getTime() - (range.to.getTime() - range.from.getTime()));
  return summarise(businessId, { from, to });
}

async function summarise(businessId: string, range: FinanceRange): Promise<FinanceSummary> {
  const [orders, expenses] = await Promise.all([
    prisma.order.findMany({
      where: { businessId, placedAt: { gte: range.from, lte: range.to } },
      select: ORDER_FINANCE_SELECT,
    }),
    prisma.expense.findMany({
      where: { businessId, incurredAt: { gte: range.from, lte: range.to } },
      select: { category: true, amount: true },
    }),
  ]);
  return computeFinance(orders, expenses);
}

export async function getExpenses(businessId: string, range?: FinanceRange) {
  return prisma.expense.findMany({
    where: {
      businessId,
      ...(range ? { incurredAt: { gte: range.from, lte: range.to } } : {}),
    },
    orderBy: { incurredAt: "desc" },
    take: 200,
    include: { order: { select: { id: true, reference: true } } },
  });
}

export async function getProductProfitability(businessId: string, range: FinanceRange) {
  const rows = await prisma.orderItem.findMany({
    where: { order: { businessId, placedAt: { gte: range.from, lte: range.to }, status: { in: ["DELIVERED", "RETURNED"] } } },
    select: { name: true, productId: true, quantity: true, unitCost: true, lineTotal: true, order: { select: { status: true } } },
  });

  const map = new Map<string, { name: string; quantity: number; returned: number; revenue: number; cost: number }>();
  for (const r of rows) {
    const key = r.productId ?? r.name;
    const entry = map.get(key) ?? { name: r.name, quantity: 0, returned: 0, revenue: 0, cost: 0 };
    if (r.order.status === "DELIVERED") {
      entry.quantity += r.quantity;
      entry.revenue += r.lineTotal;
      entry.cost += r.unitCost * r.quantity;
    } else entry.returned += r.quantity;
    map.set(key, entry);
  }

  return Array.from(map.values())
    .map((v) => ({
      ...v,
      profit: v.revenue - v.cost,
      margin: v.revenue > 0 ? ((v.revenue - v.cost) / v.revenue) * 100 : 0,
      returnRate: (v.returned / Math.max(1, v.quantity + v.returned)) * 100,
    }))
    .sort((a, b) => b.profit - a.profit);
}

export type CityPerformance = { city: string; finished: number; delivered: number; returned: number; returnRate: number };

/** Delivery outcome per city: where parcels come back from. */
export async function getCityPerformance(businessId: string, range: FinanceRange): Promise<CityPerformance[]> {
  const groups = await prisma.order.groupBy({
    by: ["city", "status"],
    where: { businessId, placedAt: { gte: range.from, lte: range.to }, status: { in: ["DELIVERED", "RETURNED"] } },
    _count: { _all: true },
  });
  const map = new Map<string, CityPerformance>();
  for (const g of groups) {
    const row = map.get(g.city) ?? { city: g.city, finished: 0, delivered: 0, returned: 0, returnRate: 0 };
    row.finished += g._count._all;
    if (g.status === "DELIVERED") row.delivered += g._count._all;
    else row.returned += g._count._all;
    map.set(g.city, row);
  }
  return [...map.values()]
    .map((r) => ({ ...r, returnRate: (r.returned / r.finished) * 100 }))
    .sort((a, b) => b.finished - a.finished || a.city.localeCompare(b.city));
}

export type ReportGranularity = "daily" | "weekly" | "monthly";
export type ReportPeriod = { key: string; label: string; summary: FinanceSummary; from: Date; to: Date };

export function parseGranularity(value: string | null | undefined): ReportGranularity {
  return value === "daily" || value === "weekly" ? value : "monthly";
}

/** The last `count` periods ending with the current one, in the business timezone. */
export function reportPeriods(granularity: ReportGranularity, count = 12, now = new Date()) {
  const today = businessDayKey(now);
  const periods: { key: string; label: string; from: Date; to: Date }[] = [];
  const add = (key: string, label: string, first: string, last: string) =>
    periods.push({ key, label, from: businessDayStart(first)!, to: businessDayEnd(last)! });

  for (let i = count - 1; i >= 0; i--) {
    if (granularity === "daily") {
      const key = shiftDayKey(today, -i);
      add(key, formatDayKey(key), key, key);
    } else if (granularity === "weekly") {
      const weekday = new Date(`${today}T00:00:00Z`).getUTCDay() || 7;
      const monday = shiftDayKey(today, -(weekday - 1) - i * 7);
      add(monday, `S${isoWeek(monday)}`, monday, shiftDayKey(monday, 6));
    } else {
      const [y, m] = today.split("-").map(Number);
      const first = new Date(Date.UTC(y, m - 1 - i, 1)).toISOString().slice(0, 10);
      const last = new Date(Date.UTC(y, m - i, 0)).toISOString().slice(0, 10);
      add(first.slice(0, 7), formatMonthKey(first.slice(0, 7)), first, last);
    }
  }
  return periods;
}

export async function getPeriodReports(businessId: string, granularity: ReportGranularity, count = 12): Promise<ReportPeriod[]> {
  const periods = reportPeriods(granularity, count);
  const window = { gte: periods[0].from, lte: periods[periods.length - 1].to };

  // One query for the whole window, then split in memory.
  const [orders, expenses] = await Promise.all([
    prisma.order.findMany({ where: { businessId, placedAt: window }, select: { ...ORDER_FINANCE_SELECT, placedAt: true } }),
    prisma.expense.findMany({ where: { businessId, incurredAt: window }, select: { category: true, amount: true, incurredAt: true } }),
  ]);
  return periods.map((p) => ({
    ...p,
    summary: computeFinance(
      orders.filter((o) => o.placedAt >= p.from && o.placedAt <= p.to),
      expenses.filter((e) => e.incurredAt >= p.from && e.incurredAt <= p.to),
    ),
  }));
}

function isoWeek(dayKey: string): number {
  const d = new Date(`${dayKey}T00:00:00Z`);
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}

export function expenseTotals(expenses: { category: ExpenseCategory; amount: number }[]) {
  return expenses.reduce<Record<string, number>>((acc, e) => {
    acc[e.category] = (acc[e.category] ?? 0) + e.amount;
    return acc;
  }, {});
}
