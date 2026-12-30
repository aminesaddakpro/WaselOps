import "server-only";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { parsePage, phoneSearch } from "@/lib/queries/orders";

export const CUSTOMERS_PER_PAGE = 25;

export const CUSTOMER_SEGMENTS = ["all", "repeat", "new", "risk", "blacklist"] as const;
export type CustomerSegment = (typeof CUSTOMER_SEGMENTS)[number];

export function parseSegment(value: string | undefined): CustomerSegment {
  return CUSTOMER_SEGMENTS.find((s) => s === value) ?? "all";
}

export type CustomerRow = {
  id: string;
  name: string;
  phone: string;
  email: string | null;
  city: string;
  address: string | null;
  notes: string | null;
  tags: string[];
  isBlacklisted: boolean;
  createdAt: Date;
  ordersCount: number;
  deliveredCount: number;
  returnedCount: number;
  totalSpent: number;
  lastOrderAt: Date | null;
};

const SEGMENT_FILTER: Record<CustomerSegment, Prisma.Sql> = {
  all: Prisma.sql`TRUE`,
  repeat: Prisma.sql`COALESCE(s."deliveredCount", 0) >= 2`,
  new: Prisma.sql`COALESCE(s."deliveredCount", 0) = 0`,
  risk: Prisma.sql`COALESCE(s."returnedCount", 0) > 0`,
  blacklist: Prisma.sql`c."isBlacklisted"`,
};

const SEGMENT_ORDER: Record<CustomerSegment, Prisma.Sql> = {
  all: Prisma.sql`c."updatedAt" DESC`,
  repeat: Prisma.sql`s."deliveredCount" DESC`,
  new: Prisma.sql`c."createdAt" DESC`,
  risk: Prisma.sql`s."returnedCount" DESC`,
  blacklist: Prisma.sql`c."name" ASC`,
};

const escapeLike = (s: string) => s.replace(/[\\%_]/g, (m) => `\\${m}`);

/** The counting happens in Postgres: a shop with 50 000 customers still loads 25 rows. */
function customersFrom(businessId: string, segment: CustomerSegment, q?: string): Prisma.Sql {
  const search = q?.trim().slice(0, 100);
  const like = search ? `%${escapeLike(search)}%` : null;
  const phone = search ? `%${escapeLike(phoneSearch(search) ?? search)}%` : null;
  return Prisma.sql`
    FROM "Customer" c
    LEFT JOIN (
      SELECT "customerId",
        COUNT(*)::int AS "ordersCount",
        COUNT(*) FILTER (WHERE "status" = 'DELIVERED')::int AS "deliveredCount",
        COUNT(*) FILTER (WHERE "status" = 'RETURNED')::int AS "returnedCount",
        COALESCE(SUM(CASE WHEN "codCollectedAt" IS NOT NULL THEN "codCollectedAmount" ELSE "total" END)
          FILTER (WHERE "status" = 'DELIVERED'), 0)::float8 AS "totalSpent",
        MAX("placedAt") AS "lastOrderAt"
      FROM "Order" WHERE "businessId" = ${businessId} GROUP BY "customerId"
    ) s ON s."customerId" = c."id"
    WHERE c."businessId" = ${businessId} AND ${SEGMENT_FILTER[segment]}
    ${like ? Prisma.sql`AND (c."name" ILIKE ${like} OR c."phone" LIKE ${phone} OR c."city" ILIKE ${like} OR c."email" ILIKE ${like})` : Prisma.empty}`;
}

function fetchCustomers(from: Prisma.Sql, segment: CustomerSegment, limit: number, offset: number) {
  return prisma.$queryRaw<CustomerRow[]>`
    SELECT c."id", c."name", c."phone", c."email", c."city", c."address", c."notes", c."tags", c."isBlacklisted", c."createdAt",
      COALESCE(s."ordersCount", 0) AS "ordersCount",
      COALESCE(s."deliveredCount", 0) AS "deliveredCount",
      COALESCE(s."returnedCount", 0) AS "returnedCount",
      COALESCE(s."totalSpent", 0) AS "totalSpent",
      s."lastOrderAt"
    ${from} ORDER BY ${SEGMENT_ORDER[segment]}, c."id" LIMIT ${limit} OFFSET ${offset}`;
}

export async function listCustomers(businessId: string, filters: { segment?: string; q?: string; page?: string }) {
  const segment = parseSegment(filters.segment);
  const from = customersFrom(businessId, segment, filters.q);
  const [{ total }] = await prisma.$queryRaw<{ total: number }[]>`SELECT COUNT(*)::int AS total ${from}`;
  const pageCount = Math.max(1, Math.ceil(total / CUSTOMERS_PER_PAGE));
  const page = Math.min(parsePage(filters.page), pageCount);
  const customers = await fetchCustomers(from, segment, CUSTOMERS_PER_PAGE, (page - 1) * CUSTOMERS_PER_PAGE);
  return { customers, total, page, pageCount, segment };
}

export async function countCustomerSegments(businessId: string) {
  const [row] = await prisma.$queryRaw<{ all: number; repeat: number; risk: number; blacklist: number }[]>`
    SELECT COUNT(*)::int AS "all",
      COUNT(*) FILTER (WHERE ${SEGMENT_FILTER.repeat})::int AS "repeat",
      COUNT(*) FILTER (WHERE ${SEGMENT_FILTER.risk})::int AS "risk",
      COUNT(*) FILTER (WHERE ${SEGMENT_FILTER.blacklist})::int AS "blacklist"
    ${customersFrom(businessId, "all")}`;
  return row;
}

export async function exportCustomers(businessId: string) {
  return fetchCustomers(customersFrom(businessId, "all"), "all", 50_000, 0);
}

export async function getCustomerDetail(businessId: string, customerId: string) {
  return prisma.customer.findFirst({
    where: { id: customerId, businessId },
    include: {
      orders: {
        orderBy: { placedAt: "desc" },
        select: {
          id: true,
          reference: true,
          status: true,
          total: true,
          codCollectedAmount: true,
          codCollectedAt: true,
          placedAt: true,
          city: true,
          items: { select: { name: true, quantity: true } },
        },
      },
    },
  });
}
