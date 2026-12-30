import "server-only";
import type { Prisma, PrismaClient, Role } from "@prisma/client";
import { prisma } from "@/lib/db";
import { ROLE_PERMISSIONS, type Permission } from "@/lib/auth/rbac";

type Tx = Prisma.TransactionClient | PrismaClient;

/**
 * Generate the next human-readable order reference for a business, e.g. "WS-2026-00142".
 * Uses an atomic increment on Business.orderSeq so concurrent creations never collide.
 * Must be called inside the same transaction that inserts the order.
 */
export async function nextOrderReference(tx: Tx, businessId: string): Promise<string> {
  const business = await tx.business.update({
    where: { id: businessId },
    data: { orderSeq: { increment: 1 } },
    select: { orderSeq: true },
  });
  const year = new Date().getFullYear();
  return `WS-${year}-${String(business.orderSeq).padStart(5, "0")}`;
}

export async function nextInvoiceNumber(tx: Tx): Promise<string> {
  // Serialise invoice numbering for the duration of the transaction: counting rows would hand the
  // same number to two shops paying at the same moment.
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(727401)`;
  const prefix = `INV-${new Date().getFullYear()}-`;
  const rows = await tx.$queryRaw<{ last: number | null }[]>`
    SELECT MAX(CAST(SUBSTRING("invoiceNumber" FROM LENGTH(${prefix}) + 1) AS INTEGER)) AS last
    FROM "Payment"
    WHERE "invoiceNumber" ~ ('^' || ${prefix} || '[0-9]{1,9}$')`;
  return `${prefix}${String((rows[0]?.last ?? 0) + 1).padStart(5, "0")}`;
}

export async function logActivity(
  tx: Tx,
  input: {
    businessId?: string | null;
    actorId?: string | null;
    actorName?: string | null;
    action: string;
    entityType: string;
    entityId?: string | null;
    metadata?: Prisma.InputJsonValue;
    ipAddress?: string | null;
    userAgent?: string | null;
  },
): Promise<void> {
  await tx.activityLog.create({
    data: {
      businessId: input.businessId ?? null,
      actorId: input.actorId ?? null,
      actorName: input.actorName ?? null,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId ?? null,
      metadata: input.metadata,
      ipAddress: input.ipAddress ?? null,
      userAgent: input.userAgent?.slice(0, 400) ?? null,
    },
  });
}

export async function notify(
  tx: Tx,
  input: {
    userId: string;
    businessId?: string | null;
    type: string;
    title: string;
    body?: string;
    link?: string;
  },
): Promise<void> {
  await tx.notification.create({
    data: {
      userId: input.userId,
      businessId: input.businessId ?? null,
      type: input.type,
      title: input.title,
      body: input.body ?? null,
      link: input.link ?? null,
    },
  });
}

/** Notify the active members of a business, or only those whose role holds `permission`. */
export async function notifyBusinessMembers(
  tx: Tx,
  businessId: string,
  input: { type: string; title: string; body?: string; link?: string; excludeUserId?: string; permission?: Permission },
): Promise<void> {
  const roles = input.permission
    ? (Object.keys(ROLE_PERMISSIONS) as Role[]).filter((r) => ROLE_PERMISSIONS[r].has(input.permission!))
    : undefined;
  const members = await tx.businessMember.findMany({
    where: { businessId, isActive: true, userId: { not: input.excludeUserId }, role: roles ? { in: roles } : undefined },
    select: { userId: true },
  });
  if (members.length === 0) return;
  await tx.notification.createMany({
    data: members.map((m) => ({
      userId: m.userId,
      businessId,
      type: input.type,
      title: input.title,
      body: input.body ?? null,
      link: input.link ?? null,
    })),
  });
}

export { prisma };
