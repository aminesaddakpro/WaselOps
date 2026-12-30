import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { testPrisma, resetDatabase, createTestFixtures } from "./helpers";
import { createOrder, changeOrderStatus, recordConfirmation, OrderError } from "@/lib/domain/orders";

describe("tenant isolation", () => {
  let a: Awaited<ReturnType<typeof createTestFixtures>>["a"];
  let b: Awaited<ReturnType<typeof createTestFixtures>>["b"];

  beforeAll(async () => {
    await resetDatabase();
    ({ a, b } = await createTestFixtures());
  });

  afterAll(async () => {
    await resetDatabase();
    await testPrisma.$disconnect();
  });

  async function seedOrders() {
    const orderA = await createOrder({
      businessId: a.business.id,
      actorId: a.user.id,
      actorName: a.user.name,
      data: {
        customerName: "Client Alpha",
        customerPhone: `060000000${Math.floor(Math.random() * 9)}`,
        customerEmail: "",
        city: "Casablanca",
        address: "Rue A",
        notes: "",
        internalNotes: "",
        source: "MANUAL",
        shippingFee: 2500,
        discount: 0,
        deliveryConfigId: null,
        status: "NEW",
        items: [{ productId: null, name: "Produit A", sku: null, quantity: 1, unitPrice: 10000, unitCost: 4000 }],
      },
    });
    return orderA.order;
  }

  it("does not let business B change the status of an order from business A", async () => {
    const orderA = await seedOrders();
    await expect(
      changeOrderStatus({
        businessId: b.business.id,
        orderId: orderA.id,
        toStatus: "CONFIRMED",
        actorId: b.user.id,
        actorName: b.user.name,
      }),
    ).rejects.toThrow(OrderError);

    const unchanged = await testPrisma.order.findUnique({ where: { id: orderA.id } });
    expect(unchanged?.status).toBe("NEW");
  });

  it("does not let business B confirm an order from business A", async () => {
    const orderA = await seedOrders();
    await expect(
      recordConfirmation({
        businessId: b.business.id,
        orderId: orderA.id,
        outcome: "CONFIRMED",
        actorId: b.user.id,
        actorName: b.user.name,
      }),
    ).rejects.toThrow(OrderError);
  });

  it("returns no orders for a business when queried with another business id", async () => {
    const orderA = await seedOrders();
    const fromB = await testPrisma.order.findMany({ where: { businessId: b.business.id } });
    expect(fromB).toHaveLength(0);
    const fromA = await testPrisma.order.findMany({ where: { businessId: a.business.id } });
    expect(fromA.map((o) => o.id)).toContain(orderA.id);
  });

  it("reuses a customer only within the same business", async () => {
    const phone = `06${Date.now() % 100000000}`.padEnd(10, "0").slice(0, 10);

    await createOrder({
      businessId: a.business.id,
      actorId: a.user.id,
      actorName: a.user.name,
      data: {
        customerName: "Client Partagé",
        customerPhone: phone,
        customerEmail: "",
        city: "Casablanca",
        address: "",
        notes: "",
        internalNotes: "",
        source: "MANUAL",
        shippingFee: 0,
        discount: 0,
        deliveryConfigId: null,
        status: "NEW",
        items: [{ productId: null, name: "X", sku: null, quantity: 1, unitPrice: 1000, unitCost: 400 }],
      },
    });
    await createOrder({
      businessId: b.business.id,
      actorId: b.user.id,
      actorName: b.user.name,
      data: {
        customerName: "Client Partagé",
        customerPhone: phone,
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
        items: [{ productId: null, name: "X", sku: null, quantity: 1, unitPrice: 1000, unitCost: 400 }],
      },
    });

    const customersWithPhone = await testPrisma.customer.findMany({ where: { phone } });
    expect(customersWithPhone).toHaveLength(2);
    const businessIds = new Set(customersWithPhone.map((c) => c.businessId));
    expect(businessIds.has(a.business.id)).toBe(true);
    expect(businessIds.has(b.business.id)).toBe(true);
  });
});
