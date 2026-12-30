import "server-only";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { isConfirmationStatus, isOrderStatus } from "@/lib/domain/order-status";
import { normalizePhone } from "@/lib/phone";
import { businessDayEnd, businessDayStart } from "@/lib/utils";

/** Filters come straight from the URL: anything unknown is ignored rather than sent to Postgres. */
export type OrderFilters = {
  q?: string;
  status?: string;
  confirmation?: string;
  city?: string;
  provider?: string;
  from?: string;
  to?: string;
  sort?: string;
  page?: string | number;
};

export const ORDERS_PER_PAGE = 25;
export const MAX_EXPORT_ROWS = 10_000;

export const ORDER_SORTS = {
  recent: { label: "Plus récentes", orderBy: { createdAt: "desc" as const } },
  oldest: { label: "Plus anciennes", orderBy: { createdAt: "asc" as const } },
  amount_desc: { label: "Montant décroissant", orderBy: { total: "desc" as const } },
  amount_asc: { label: "Montant croissant", orderBy: { total: "asc" as const } },
  status: { label: "Statut", orderBy: { status: "asc" as const } },
} as const;

export function parsePage(value: string | number | undefined): number {
  const n = Math.trunc(Number(value ?? 1));
  return Number.isFinite(n) && n > 0 ? Math.min(n, 100_000) : 1;
}

/** Match a number however it is typed: "0612345678", "+212 612 34 56 78" or just "3456". */
export function phoneSearch(q: string): string | null {
  const digits = q.replace(/\D/g, "");
  if (digits.length < 4 || /[a-z]/i.test(q)) return null;
  return normalizePhone(q).replace(/^[+0]/, "");
}

export function orderWhere(businessId: string, filters: OrderFilters): Prisma.OrderWhereInput {
  const where: Prisma.OrderWhereInput = { businessId };

  const q = filters.q?.trim().slice(0, 100);
  if (q) {
    const phone = phoneSearch(q);
    where.OR = [
      { reference: { contains: q, mode: "insensitive" } },
      { customer: { name: { contains: q, mode: "insensitive" } } },
      { customer: { phone: { contains: phone ?? q } } },
      { trackingNumber: { contains: q, mode: "insensitive" } },
      { city: { contains: q, mode: "insensitive" } },
    ];
  }
  const statuses = (filters.status ?? "").split(",").filter(isOrderStatus);
  if (statuses.length) where.status = { in: statuses };
  if (filters.confirmation && isConfirmationStatus(filters.confirmation)) where.confirmationStatus = filters.confirmation;
  if (filters.city && filters.city !== "all") where.city = filters.city;
  if (filters.provider && filters.provider !== "all") where.deliveryConfigId = filters.provider;

  const from = filters.from ? businessDayStart(filters.from) : null;
  const to = filters.to ? businessDayEnd(filters.to) : null;
  if (from || to) where.placedAt = { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) };
  return where;
}

function orderSort(sort: string | undefined) {
  return (Object.hasOwn(ORDER_SORTS, sort ?? "") ? ORDER_SORTS[sort as keyof typeof ORDER_SORTS] : ORDER_SORTS.recent).orderBy;
}

export async function listOrders(businessId: string, filters: OrderFilters) {
  const where = orderWhere(businessId, filters);
  const total = await prisma.order.count({ where });
  const pageCount = Math.max(1, Math.ceil(total / ORDERS_PER_PAGE));
  const page = Math.min(parsePage(filters.page), pageCount);

  const [orders, cities, configs, statusCounts] = await Promise.all([
    prisma.order.findMany({
      where,
      orderBy: [orderSort(filters.sort), { id: "desc" }],
      skip: (page - 1) * ORDERS_PER_PAGE,
      take: ORDERS_PER_PAGE,
      select: {
        id: true,
        reference: true,
        status: true,
        confirmationStatus: true,
        total: true,
        codAmount: true,
        currency: true,
        city: true,
        trackingNumber: true,
        placedAt: true,
        createdAt: true,
        customer: { select: { id: true, name: true, phone: true } },
        items: { select: { name: true, quantity: true } },
        deliveryConfig: { select: { id: true, label: true } },
        shipments: { select: { id: true, status: true, isDemo: true }, take: 1, orderBy: { createdAt: "desc" } },
      },
    }),
    prisma.order.findMany({
      where: { businessId },
      select: { city: true },
      distinct: ["city"],
      orderBy: { city: "asc" },
      take: 200,
    }),
    prisma.deliveryConfiguration.findMany({
      where: { businessId },
      select: { id: true, label: true, provider: { select: { name: true } } },
    }),
    prisma.order.groupBy({ by: ["status"], where: { businessId }, _count: { _all: true } }),
  ]);

  return {
    orders,
    total,
    page,
    perPage: ORDERS_PER_PAGE,
    pageCount,
    cities: cities.map((c) => c.city),
    configs,
    statusCounts: Object.fromEntries(statusCounts.map((s) => [s.status, s._count._all])) as Record<string, number>,
  };
}

/** Every order matching the filters, not just the page on screen. */
export async function exportOrders(businessId: string, filters: OrderFilters) {
  return prisma.order.findMany({
    where: orderWhere(businessId, filters),
    orderBy: [orderSort(filters.sort), { id: "desc" }],
    take: MAX_EXPORT_ROWS,
    select: {
      reference: true,
      placedAt: true,
      city: true,
      address: true,
      notes: true,
      source: true,
      status: true,
      confirmationStatus: true,
      total: true,
      codAmount: true,
      codCollectedAt: true,
      codCollectedAmount: true,
      trackingNumber: true,
      customer: { select: { name: true, phone: true } },
      items: { select: { name: true, quantity: true } },
      deliveryConfig: { select: { label: true } },
    },
  });
}

export async function getOrderDetail(businessId: string, orderId: string) {
  return prisma.order.findFirst({
    where: { id: orderId, businessId },
    include: {
      customer: true,
      items: true,
      events: { orderBy: { createdAt: "desc" } },
      shipments: {
        orderBy: { createdAt: "desc" },
        include: { events: { orderBy: { occurredAt: "desc" } } },
      },
      // Explicit fields: the encrypted carrier credentials must never travel to a page.
      deliveryConfig: {
        select: { id: true, label: true, remitsCod: true, deliveryCost: true, returnCost: true, provider: { select: { name: true, isDemo: true } } },
      },
      codRemittance: { select: { id: true, reference: true, receivedAt: true } },
      expenses: true,
    },
  });
}

/** Finished orders of a customer, used to assess the return risk before shipping. */
export async function getCustomerHistory(businessId: string, customerIds: string[]) {
  const groups = customerIds.length
    ? await prisma.order.groupBy({
        by: ["customerId", "status"],
        where: { businessId, customerId: { in: customerIds }, status: { in: ["DELIVERED", "RETURNED"] } },
        _count: { _all: true },
      })
    : [];
  const map = new Map<string, { delivered: number; returned: number }>();
  for (const g of groups) {
    const row = map.get(g.customerId) ?? { delivered: 0, returned: 0 };
    if (g.status === "DELIVERED") row.delivered = g._count._all;
    else row.returned = g._count._all;
    map.set(g.customerId, row);
  }
  return map;
}

export async function getCarriers(businessId: string) {
  return prisma.deliveryConfiguration.findMany({
    where: { businessId, isActive: true },
    orderBy: [{ isDefault: "desc" }, { label: "asc" }],
    select: { id: true, label: true, isDefault: true, provider: { select: { key: true, name: true, isDemo: true } } },
  });
}

export async function getOrderFormData(businessId: string) {
  const [products, configs, customers] = await Promise.all([
    prisma.product.findMany({
      where: { businessId, isActive: true },
      orderBy: { name: "asc" },
      select: { id: true, name: true, sku: true, price: true, cost: true, stock: true },
    }),
    getCarriers(businessId),
    prisma.customer.findMany({
      where: { businessId },
      orderBy: { updatedAt: "desc" },
      take: 200,
      select: { id: true, name: true, phone: true, city: true, address: true },
    }),
  ]);
  return { products, configs, customers };
}
