import "server-only";
import type { Prisma, Subscription, SubscriptionPlan } from "@prisma/client";
import { prisma } from "@/lib/db";
import { isUnlimited } from "@/lib/domain/plans";

export class LimitError extends Error {
  code = "LIMIT_REACHED";
  constructor(message: string) {
    super(message);
  }
}

export type UsageSnapshot = {
  ordersThisPeriod: number;
  orderLimit: number;
  ordersRemaining: number | null;
  membersCount: number;
  memberLimit: number;
  periodStart: Date;
  periodEnd: Date;
  percentUsed: number;
};

/** Same day `months` later, clamped to the end of shorter months (31 January → 28 February). */
export function addMonths(date: Date, months: number): Date {
  const d = new Date(date);
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + months);
  const lastDay = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, lastDay));
  return d;
}

/**
 * The current quota month. Limits are "orders per month", so the window always lasts one month and
 * rolls forward from the day the shop subscribed, for annual plans too. The billing period is not used:
 * it starts again when the plan changes, which would give a new quota at every change.
 */
export function currentPeriod(subscription: { quotaStartedAt: Date } | null, now = new Date()) {
  const anchor = subscription?.quotaStartedAt ?? new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  let months = (now.getUTCFullYear() - anchor.getUTCFullYear()) * 12 + (now.getUTCMonth() - anchor.getUTCMonth());
  if (addMonths(anchor, months) > now) months -= 1;
  months = Math.max(0, months);
  return { start: addMonths(anchor, months), end: addMonths(anchor, months + 1) };
}

/** Time left for a renewal payment to arrive before a paid plan stops. */
const RENEWAL_GRACE_MS = 3 * 86_400_000;

/**
 * The shop's subscription as it stands today. It falls back to the free plan the first time it is read
 * after the end of the paid period: at once when its owner cancelled it, after a few days when the
 * renewal was not paid. A payment that renews the plan must move `currentPeriodEnd` forward.
 */
export async function getSubscription(
  businessId: string,
): Promise<(Subscription & { plan: SubscriptionPlan }) | null> {
  const subscription = await prisma.subscription.findUnique({ where: { businessId }, include: { plan: true } });
  if (!subscription) return null;
  const isPaid = subscription.plan.priceMonthly > 0 || subscription.plan.priceYearly > 0;
  if (!isPaid && !subscription.cancelAtPeriodEnd) return subscription;
  const grace = subscription.cancelAtPeriodEnd ? 0 : RENEWAL_GRACE_MS;
  if (subscription.currentPeriodEnd.getTime() + grace > Date.now()) return subscription;

  const free = await prisma.subscriptionPlan.findUnique({ where: { code: "FREE" } });
  if (!free) return subscription;
  const start = subscription.currentPeriodEnd;
  await prisma.subscription.updateMany({
    // Only if nothing changed meanwhile: a renewal may have just been recorded.
    where: { id: subscription.id, planId: subscription.planId, currentPeriodEnd: subscription.currentPeriodEnd },
    data: {
      planId: free.id,
      status: "ACTIVE",
      billingCycle: "MONTHLY",
      cancelAtPeriodEnd: false,
      currentPeriodStart: start,
      currentPeriodEnd: addMonths(start, 1),
    },
  });
  return prisma.subscription.findUnique({ where: { businessId }, include: { plan: true } });
}

/**
 * Counts orders created in the current quota month and compares them with the plan limit.
 * The count is always derived from the database — never cached in a counter column. Deleted orders
 * still count, otherwise deleting them would lift the limit.
 */
export async function getUsage(businessId: string): Promise<UsageSnapshot> {
  const subscription = await getSubscription(businessId);
  const { start, end } = currentPeriod(subscription);
  const [orders, deletedOrders, membersCount] = await Promise.all([
    prisma.order.count({ where: { businessId, createdAt: { gte: start, lt: end } } }),
    prisma.deletedOrder.count({ where: { businessId, orderCreatedAt: { gte: start, lt: end } } }),
    prisma.businessMember.count({ where: { businessId, isActive: true } }),
  ]);

  const ordersThisPeriod = orders + deletedOrders;
  const orderLimit = subscription?.plan.orderLimit ?? 50;
  const memberLimit = subscription?.plan.memberLimit ?? 1;
  const remaining = isUnlimited(orderLimit) ? null : Math.max(0, orderLimit - ordersThisPeriod);

  return {
    ordersThisPeriod,
    orderLimit,
    ordersRemaining: remaining,
    membersCount,
    memberLimit,
    periodStart: start,
    periodEnd: end,
    percentUsed: isUnlimited(orderLimit) ? 0 : Math.min(100, (ordersThisPeriod / Math.max(1, orderLimit)) * 100),
  };
}

export async function assertCanCreateOrder(businessId: string, incoming = 1): Promise<void> {
  const usage = await getUsage(businessId);
  if (usage.ordersRemaining !== null && incoming > usage.ordersRemaining) {
    throw new LimitError(
      usage.ordersRemaining === 0
        ? `Limite de ${usage.orderLimit} commandes atteinte pour cette période. Passez à un plan supérieur pour continuer.`
        : `Il reste ${usage.ordersRemaining} commande(s) dans votre plan pour cette période, vous en ajoutez ${incoming}.`,
    );
  }
}

export async function assertCanAddMember(businessId: string, tx: Prisma.TransactionClient = prisma): Promise<void> {
  const subscription = await getSubscription(businessId);
  const limit = subscription?.plan.memberLimit ?? 1;
  if (isUnlimited(limit)) return;
  const count = await tx.businessMember.count({ where: { businessId, isActive: true } });
  if (count >= limit) {
    throw new LimitError(`Votre plan autorise ${limit} utilisateur(s). Passez à un plan supérieur pour inviter davantage de membres.`);
  }
}

export function hasPlanFeature(plan: SubscriptionPlan | null | undefined, feature: string): boolean {
  if (!plan) return false;
  const raw = plan.features;
  return Array.isArray(raw) && raw.includes(feature);
}
