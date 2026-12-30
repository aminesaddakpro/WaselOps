import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { testPrisma, resetDatabase, createTestFixtures } from "./helpers";
import { createOrder, changeOrderStatus, deleteOrder } from "@/lib/domain/orders";
import { getUsage, assertCanCreateOrder, LimitError } from "@/lib/domain/usage";

describe("order lifecycle", () => {
  let fx: Awaited<ReturnType<typeof createTestFixtures>>["a"];

  beforeAll(async () => {
    await resetDatabase();
    fx = (await createTestFixtures()).a;
  });

  afterAll(async () => {
    await resetDatabase();
    await testPrisma.$disconnect();
  });

  const baseData = (overrides: Partial<Parameters<typeof createOrder>[0]["data"]> = {}) => ({
    customerName: "Client Test",
    customerPhone: `07${String(Math.floor(Math.random() * 100000000)).padStart(8, "0")}`,
    customerEmail: "",
    city: "Casablanca",
    address: "Rue 1",
    notes: "",
    internalNotes: "",
    source: "MANUAL" as const,
    shippingFee: 2500,
    discount: 0,
    deliveryConfigId: null,
    status: "NEW" as const,
    items: [{ productId: null, name: "Article", sku: null, quantity: 2, unitPrice: 10000, unitCost: 4000 }],
    ...overrides,
  });

  it("creates an order with server-computed totals and a sequential reference", async () => {
    const { order } = await createOrder({
      businessId: fx.business.id,
      actorId: fx.user.id,
      actorName: fx.user.name,
      data: baseData(),
    });

    expect(order.reference).toMatch(/^WS-\d{4}-\d{5}$/);
    expect(order.subtotal).toBe(20000);
    expect(order.total).toBe(22500);
    expect(order.codAmount).toBe(22500);
    expect(order.status).toBe("NEW");
    expect(order.items).toHaveLength(1);
  });

  it("creates a customer automatically and reuses it on the next order", async () => {
    const phone = "0611112222";
    const first = await createOrder({
      businessId: fx.business.id,
      actorId: fx.user.id,
      actorName: fx.user.name,
      data: baseData({ customerPhone: phone }),
    });
    const second = await createOrder({
      businessId: fx.business.id,
      actorId: fx.user.id,
      actorName: fx.user.name,
      data: baseData({ customerPhone: phone, customerName: "Nom Modifié" }),
    });

    expect(second.order.customerId).toBe(first.order.customerId);
    const customers = await testPrisma.customer.findMany({
      where: { businessId: fx.business.id, phone },
    });
    expect(customers).toHaveLength(1);
  });

  it("writes an activity event for creation", async () => {
    const { order } = await createOrder({
      businessId: fx.business.id,
      actorId: fx.user.id,
      actorName: fx.user.name,
      data: baseData(),
    });
    const events = await testPrisma.orderEvent.findMany({ where: { orderId: order.id } });
    expect(events.some((e) => e.toStatus === "NEW")).toBe(true);
  });

  it("records COD as collected on delivery", async () => {
    const { order } = await createOrder({
      businessId: fx.business.id,
      actorId: fx.user.id,
      actorName: fx.user.name,
      data: baseData({ status: "CONFIRMED" }),
    });

    await changeOrderStatus({
      businessId: fx.business.id,
      orderId: order.id,
      toStatus: "READY_FOR_SHIPMENT",
      actorId: fx.user.id,
      actorName: fx.user.name,
    });
    await changeOrderStatus({
      businessId: fx.business.id,
      orderId: order.id,
      toStatus: "SHIPPED",
      actorId: fx.user.id,
      actorName: fx.user.name,
    });
    await changeOrderStatus({
      businessId: fx.business.id,
      orderId: order.id,
      toStatus: "DELIVERED",
      actorId: fx.user.id,
      actorName: fx.user.name,
    });

    const delivered = await testPrisma.order.findUnique({ where: { id: order.id } });
    expect(delivered?.status).toBe("DELIVERED");
    expect(delivered?.codCollectedAt).not.toBeNull();
    expect(delivered?.codCollectedAmount).toBe(order.total);
  });

  it("clears collected COD when a delivered order becomes a return", async () => {
    const { order } = await createOrder({
      businessId: fx.business.id,
      actorId: fx.user.id,
      actorName: fx.user.name,
      data: baseData({ status: "CONFIRMED" }),
    });

    for (const status of ["READY_FOR_SHIPMENT", "SHIPPED", "IN_TRANSIT", "OUT_FOR_DELIVERY", "DELIVERED", "RETURNED"] as const) {
      await changeOrderStatus({
        businessId: fx.business.id,
        orderId: order.id,
        toStatus: status,
        actorId: fx.user.id,
        actorName: fx.user.name,
      });
    }

    const returned = await testPrisma.order.findUnique({ where: { id: order.id } });
    expect(returned?.status).toBe("RETURNED");
    expect(returned?.codCollectedAt).toBeNull();
    expect(returned?.codCollectedAmount).toBe(0);
  });

  it("rejects invalid transitions", async () => {
    const { order } = await createOrder({
      businessId: fx.business.id,
      actorId: fx.user.id,
      actorName: fx.user.name,
      data: baseData(),
    });

    await expect(
      changeOrderStatus({
        businessId: fx.business.id,
        orderId: order.id,
        toStatus: "DELIVERED",
        actorId: fx.user.id,
        actorName: fx.user.name,
      }),
    ).rejects.toThrow(/Transition invalide/);
  });

  it("credits stock back when an order is deleted", async () => {
    const product = await testPrisma.product.create({
      data: { businessId: fx.business.id, name: "Stocké", sku: `SKU-${Date.now()}`, price: 1000, cost: 400, stock: 10 },
    });

    const { order } = await createOrder({
      businessId: fx.business.id,
      actorId: fx.user.id,
      actorName: fx.user.name,
      data: baseData({
        items: [{ productId: product.id, name: "Stocké", sku: product.sku, quantity: 3, unitPrice: 1000, unitCost: 400 }],
      }),
    });

    const afterCreate = await testPrisma.product.findUnique({ where: { id: product.id } });
    expect(afterCreate?.stock).toBe(7);

    await deleteOrder({
      businessId: fx.business.id,
      orderId: order.id,
      actorId: fx.user.id,
      actorName: fx.user.name,
    });

    const afterDelete = await testPrisma.product.findUnique({ where: { id: product.id } });
    expect(afterDelete?.stock).toBe(10);
  });
});

describe("subscription limits", () => {
  let fx: Awaited<ReturnType<typeof createTestFixtures>>["a"];

  beforeAll(async () => {
    await resetDatabase();
    fx = (await createTestFixtures()).a;
    // The test plan allows 100 orders per period.
  });

  afterAll(async () => {
    await resetDatabase();
    await testPrisma.$disconnect();
  });

  it("counts orders in the current period from the database", async () => {
    const usage = await getUsage(fx.business.id);
    expect(usage.orderLimit).toBe(100);
    expect(usage.ordersThisPeriod).toBe(0);
    expect(usage.ordersRemaining).toBe(100);
  });

  it("blocks creation when the incoming batch exceeds the remaining allowance", async () => {
    await expect(assertCanCreateOrder(fx.business.id, 101)).rejects.toThrow(LimitError);
  });

  it("allows creation within the allowance", async () => {
    await expect(assertCanCreateOrder(fx.business.id, 10)).resolves.toBeUndefined();
  });

  it("reflects real orders in the usage count", async () => {
    await createOrder({
      businessId: fx.business.id,
      actorId: fx.user.id,
      actorName: fx.user.name,
      data: {
        customerName: "Usage",
        customerPhone: "0699998888",
        customerEmail: "",
        city: "Rabat",
        address: "",
        notes: "",
        internalNotes: "",
        source: "MANUAL",
        shippingFee: 0,
        discount: 0,
        deliveryConfigId: null,
        status: "NEW",
        items: [{ productId: null, name: "X", sku: null, quantity: 1, unitPrice: 1000, unitCost: 0 }],
      },
    });
    const usage = await getUsage(fx.business.id);
    expect(usage.ordersThisPeriod).toBe(1);
    expect(usage.ordersRemaining).toBe(99);
  });
});
