import "server-only";
import { prisma } from "@/lib/db";

/**
 * Tenant guard: asserts that a business-owned record belongs to the caller's business.
 * Every server action touching a business-owned entity goes through this before writing.
 * This is defence in depth — queries also filter by businessId.
 */
export class TenantViolationError extends Error {
  constructor(entity: string) {
    super(`${entity} introuvable.`);
    this.name = "TenantViolationError";
  }
}

type OwnedModel =
  | "order"
  | "customer"
  | "product"
  | "category"
  | "expense"
  | "shipment"
  | "deliveryConfiguration"
  | "businessMember"
  | "payment";

export async function assertOwned(model: OwnedModel, id: string, businessId: string): Promise<void> {
  const record = await (prisma[model] as unknown as {
    findFirst: (args: { where: { id: string; businessId: string }; select: { id: true } }) => Promise<{ id: string } | null>;
  }).findFirst({ where: { id, businessId }, select: { id: true } });
  if (!record) throw new TenantViolationError(model);
}

export async function findOwnedOrder(orderId: string, businessId: string) {
  return prisma.order.findFirst({ where: { id: orderId, businessId } });
}

export async function findOwnedCustomer(customerId: string, businessId: string) {
  return prisma.customer.findFirst({ where: { id: customerId, businessId } });
}
