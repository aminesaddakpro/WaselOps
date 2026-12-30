/** Server actions called the way the browser calls them: a session cookie and untrusted arguments. */
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Role } from "@prisma/client";

const jar = vi.hoisted(() => new Map<string, string>());
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { name, value: jar.get(name)! } : undefined),
    set: (name: string, value: string) => void jar.set(name, value),
    delete: (name: string) => void jar.delete(name),
  }),
  headers: async () => new Headers({ "user-agent": "vitest" }),
}));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
const server = vi.hoisted(() => ({ isProd: false }));
vi.mock("@/lib/env", async (original) => {
  const env = await original<typeof import("@/lib/env")>();
  return { ...env, get isProd() { return server.isProd; } };
});

import { createTestFixtures, resetDatabase, testPrisma } from "./helpers";
import { createSession } from "@/lib/auth/session";
import { getAuthContext } from "@/lib/auth/context";
import { changeMemberRoleAction, changePlanAction } from "@/app/dashboard/billing/actions";
import { saveProductAction } from "@/app/dashboard/catalog-actions";
import { globalSearchAction, switchBusinessAction } from "@/app/dashboard/session-actions";
import { changeStatusAction } from "@/app/dashboard/orders/actions";
import { createOrder, deleteOrder } from "@/lib/domain/orders";
import { getSubscription, getUsage } from "@/lib/domain/usage";

type Fixture = Awaited<ReturnType<typeof createTestFixtures>>["a"];
let a: Fixture;
let b: Fixture;

beforeEach(async () => {
  jar.clear();
  await resetDatabase();
  ({ a, b } = await createTestFixtures());
});
afterAll(async () => {
  await resetDatabase();
  await testPrisma.$disconnect();
});

const signIn = (userId: string) => createSession(userId);

async function addMember(fx: Fixture, role: Role) {
  const user = await testPrisma.user.create({ data: { email: `${role}-${Math.random()}@test.example`.toLowerCase(), name: role, passwordHash: "x" } });
  const member = await testPrisma.businessMember.create({ data: { businessId: fx.business.id, userId: user.id, role } });
  return { user, member };
}

describe("roles", () => {
  it("never lets the browser promote someone to owner", async () => {
    const { member } = await addMember(a, "ORDER_MANAGER");
    await signIn(a.user.id);
    expect((await changeMemberRoleAction(member.id, "OWNER")).ok).toBe(false);
    expect((await testPrisma.businessMember.findUniqueOrThrow({ where: { id: member.id } })).role).toBe("ORDER_MANAGER");
    expect((await changeMemberRoleAction(member.id, "ADMIN")).ok).toBe(true);
  });

  it("refuses the owner of another shop, and a confirmation agent", async () => {
    const { user, member } = await addMember(a, "CONFIRMATION_AGENT");
    await signIn(b.user.id);
    expect((await changeMemberRoleAction(member.id, "ADMIN")).ok).toBe(false);
    await signIn(user.id);
    await expect(changeMemberRoleAction(member.id, "ADMIN")).rejects.toThrow(/droits/);
  });

  it("refuses everything without a session", async () => {
    await expect(globalSearchAction("alpha")).rejects.toThrow(/Session/);
  });
});

describe("several shops", () => {
  it("switches between the user's own shops only", async () => {
    await testPrisma.businessMember.create({ data: { businessId: b.business.id, userId: a.user.id, role: "ADMIN" } });
    await signIn(a.user.id);
    expect((await getAuthContext())?.business.id).toBe(a.business.id);
    expect((await switchBusinessAction(b.business.id)).ok).toBe(true);
    const ctx = await getAuthContext();
    expect([ctx?.business.id, ctx?.role]).toEqual([b.business.id, "ADMIN"]);

    await signIn(b.user.id);
    expect((await switchBusinessAction(a.business.id)).ok).toBe(false);
    expect((await getAuthContext())?.business.id).toBe(b.business.id);
  });

  it("falls back to another shop when the chosen one is suspended", async () => {
    await testPrisma.businessMember.create({ data: { businessId: b.business.id, userId: a.user.id, role: "ADMIN" } });
    await testPrisma.business.update({ where: { id: a.business.id }, data: { isSuspended: true } });
    await signIn(a.user.id);
    expect((await getAuthContext())?.business.id).toBe(b.business.id);
  });
});

describe("search", () => {
  it("only finds what belongs to the shop and what the role may read", async () => {
    for (const fx of [a, b]) {
      await testPrisma.product.create({ data: { businessId: fx.business.id, name: `Zellige ${fx.business.name}`, sku: "ZEL" } });
      await testPrisma.customer.create({ data: { businessId: fx.business.id, name: `Zellige ${fx.business.name}`, phone: "0612345678", city: "Fès" } });
    }
    await signIn(a.user.id);
    const hits = await globalSearchAction("zellige");
    expect(hits.map((h) => h.group).sort()).toEqual(["Client", "Produit"]);
    expect(hits.every((h) => h.label.includes("Alpha"))).toBe(true);
    expect((await globalSearchAction("+212 6 12 34 56 78")).map((h) => h.group)).toEqual(["Client"]);
  });
});

describe("products", () => {
  const form = (fields: Record<string, string>) => {
    const f = new FormData();
    for (const [k, v] of Object.entries({ name: "Sac", sku: "SAC", price: "149,50", cost: "60", stock: "5", lowStockThreshold: "2", ...fields })) f.set(k, v);
    return f;
  };

  it("reads French prices and can switch a product off", async () => {
    await signIn(a.user.id);
    expect(await saveProductAction(null, { ok: false }, form({ isActive: "on" }))).toMatchObject({ ok: true });
    const created = await testPrisma.product.findFirstOrThrow({ where: { businessId: a.business.id } });
    expect([created.price, created.isActive]).toEqual([14950, true]);
    expect(await saveProductAction(created.id, { ok: false }, form({ stockAtOpen: "5" }))).toMatchObject({ ok: true });
    expect((await testPrisma.product.findUniqueOrThrow({ where: { id: created.id } })).isActive).toBe(false);
  });

  it("keeps units sold while the edit form was open", async () => {
    await signIn(a.user.id);
    const product = await testPrisma.product.create({ data: { businessId: a.business.id, name: "Sac", sku: "SAC", stock: 3 } });
    // The form was opened at 5 units and left unchanged; two were sold meanwhile.
    await saveProductAction(product.id, { ok: false }, form({ stockAtOpen: "5", stock: "5" }));
    expect((await testPrisma.product.findUniqueOrThrow({ where: { id: product.id } })).stock).toBe(3);
  });
});

describe("subscription", () => {
  it("refuses a plan too small for the team", async () => {
    await testPrisma.subscriptionPlan.create({ data: { code: "SOLO", name: "Solo", memberLimit: 1 } });
    await addMember(a, "ADMIN");
    await signIn(a.user.id);
    expect(await changePlanAction("SOLO", "MONTHLY")).toMatchObject({ ok: false });
  });

  it("falls back to the free plan once a cancelled period is over", async () => {
    const free = await testPrisma.subscriptionPlan.create({ data: { code: "FREE", name: "Free" } });
    const end = new Date(Date.now() - 86_400_000);
    await testPrisma.subscription.update({ where: { businessId: a.business.id }, data: { cancelAtPeriodEnd: true, currentPeriodEnd: end } });
    expect(await getSubscription(a.business.id)).toMatchObject({ planId: free.id, cancelAtPeriodEnd: false, currentPeriodStart: end });
  });

  it("falls back to the free plan when a renewal is not paid, after a few days", async () => {
    const free = await testPrisma.subscriptionPlan.create({ data: { code: "FREE", name: "Free" } });
    const endedDaysAgo = (days: number) =>
      testPrisma.subscription.update({ where: { businessId: a.business.id }, data: { currentPeriodEnd: new Date(Date.now() - days * 86_400_000) } });
    await endedDaysAgo(2);
    expect((await getSubscription(a.business.id))?.planId).toBe(a.plan.id);
    await endedDaysAgo(4);
    expect((await getSubscription(a.business.id))?.planId).toBe(free.id);
  });

  it("keeps the order count when orders are deleted or the plan changes", async () => {
    await signIn(a.user.id);
    const first = await newOrder();
    await newOrder();
    await deleteOrder({ businessId: a.business.id, orderId: first.id, actorId: a.user.id, actorName: "Owner" });
    expect((await getUsage(a.business.id)).ordersThisPeriod).toBe(2);
    expect((await getUsage(b.business.id)).ordersThisPeriod).toBe(0);

    expect((await changePlanAction(a.plan.code, "ANNUAL")).ok).toBe(true);
    expect((await getUsage(a.business.id)).ordersThisPeriod).toBe(2);
  });

  it("refuses the current plan, and a plan that is not public", async () => {
    await signIn(a.user.id);
    expect(await changePlanAction(a.plan.code, "MONTHLY")).toMatchObject({ ok: false, message: expect.stringContaining("déjà actif") });
    await testPrisma.subscriptionPlan.create({ data: { code: "HIDDEN", name: "Hidden", orderLimit: -1, isPublic: false } });
    expect((await changePlanAction("HIDDEN", "MONTHLY")).ok).toBe(false);
  });

  it("does not give paid plans for free on a production server", async () => {
    await signIn(a.user.id);
    await testPrisma.subscriptionPlan.create({ data: { code: "PAID", name: "Paid", priceMonthly: 9900, priceYearly: 99000 } });
    await testPrisma.subscriptionPlan.create({ data: { code: "FREE", name: "Free" } });
    server.isProd = true;
    try {
      expect((await changePlanAction("PAID", "MONTHLY")).ok).toBe(false);
      expect((await changePlanAction("FREE", "MONTHLY")).ok).toBe(true);
    } finally {
      server.isProd = false;
    }
  });
});

const newOrder = async () =>
  (
    await createOrder({
      businessId: a.business.id,
      actorId: a.user.id,
      actorName: "Owner",
      data: {
        customerName: "Sara", customerPhone: "0612345678", customerEmail: "", city: "Rabat", address: "", notes: "", internalNotes: "",
        source: "MANUAL", status: "CONFIRMED", shippingFee: 0, discount: 0, deliveryConfigId: a.config.id,
        items: [{ productId: null, name: "X", sku: null, quantity: 1, unitPrice: 10000, unitCost: 0 }],
      },
    })
  ).order;

describe("a delivery recorded by mistake", () => {
  const deliver = async () => {
    await testPrisma.deliveryConfiguration.update({ where: { id: a.config.id }, data: { remitsCod: false, deliveryCost: 3500 } });
    const order = await newOrder();
    await testPrisma.shipment.create({ data: { businessId: a.business.id, orderId: order.id, configId: a.config.id, providerKey: "TEST", providerName: "Test", status: "CREATED" } });
    for (const s of ["READY_FOR_SHIPMENT", "SHIPPED", "DELIVERED"]) expect((await changeStatusAction(order.id, s)).ok).toBe(true);
    return order;
  };
  const read = (id: string) => testPrisma.order.findUniqueOrThrow({ where: { id }, include: { shipments: true } });

  it("is undone by the owner, with a reason, and its money goes away", async () => {
    await signIn(a.user.id);
    const order = await deliver();
    expect(await read(order.id)).toMatchObject({ codCollectedAmount: 10000, deliveryCost: 3500 });

    expect((await changeStatusAction(order.id, "OUT_FOR_DELIVERY")).ok).toBe(false);
    expect((await changeStatusAction(order.id, "OUT_FOR_DELIVERY", "Erreur de clic")).ok).toBe(true);
    const undone = await read(order.id);
    expect(undone).toMatchObject({ status: "OUT_FOR_DELIVERY", deliveredAt: null, codCollectedAt: null, codCollectedAmount: 0, deliveryCost: null });
    expect(undone.shipments[0].status).toBe("OUT_FOR_DELIVERY");

    expect((await changeStatusAction(order.id, "DELIVERED")).ok).toBe(true);
    expect(await read(order.id)).toMatchObject({ codCollectedAmount: 10000, deliveryCost: 3500 });
  });

  it("cannot be undone by an order manager, who can still record a return", async () => {
    await signIn(a.user.id);
    const order = await deliver();
    const { user } = await addMember(a, "ORDER_MANAGER");
    await signIn(user.id);
    expect((await changeStatusAction(order.id, "OUT_FOR_DELIVERY", "Erreur")).ok).toBe(false);
    expect((await changeStatusAction(order.id, "RETURNED")).ok).toBe(true);
    const returned = await read(order.id);
    expect(returned).toMatchObject({ status: "RETURNED", codCollectedAmount: 0 });
    expect(returned.shipments[0].status).toBe("RETURNED");
  });

  it("stays locked while its cash is part of a carrier payout", async () => {
    await signIn(a.user.id);
    const order = await deliver();
    const payout = await testPrisma.codRemittance.create({
      data: { businessId: a.business.id, carrierName: "Test", expectedAmount: 10000, receivedAmount: 10000, receivedAt: new Date() },
    });
    await testPrisma.order.update({ where: { id: order.id }, data: { codRemittanceId: payout.id } });
    expect((await changeStatusAction(order.id, "RETURNED")).message).toContain("versement");
  });
});
