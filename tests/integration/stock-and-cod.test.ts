import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createTestFixtures, resetDatabase, testPrisma } from "./helpers";
import { changeOrderStatus, createOrder, deleteOrder, recordConfirmation, updateOrder } from "@/lib/domain/orders";
import { deleteRemittance, getOutstandingCod, recordRemittance } from "@/lib/domain/remittances";
import type { OrderInput } from "@/lib/validation";

type Fixture = Awaited<ReturnType<typeof createTestFixtures>>["a"];
let a: Fixture;
let b: Fixture;

beforeEach(async () => {
  await resetDatabase();
  ({ a, b } = await createTestFixtures());
});
afterAll(async () => {
  await resetDatabase();
  await testPrisma.$disconnect();
});

const actor = (fx: Fixture) => ({ businessId: fx.business.id, actorId: fx.user.id, actorName: fx.user.name });

function data(overrides: Partial<OrderInput> = {}): OrderInput {
  return {
    customerName: "Client Test",
    customerPhone: "0612345678",
    customerEmail: "",
    city: "Casablanca",
    address: "Rue 1",
    notes: "",
    internalNotes: "",
    source: "MANUAL",
    shippingFee: 2500,
    discount: 0,
    deliveryConfigId: null,
    status: "CONFIRMED",
    items: [{ productId: null, name: "Article", sku: null, quantity: 1, unitPrice: 10000, unitCost: 4000 }],
    ...overrides,
  };
}

const makeProduct = (fx: Fixture, stock: number) =>
  testPrisma.product.create({
    data: { businessId: fx.business.id, name: "Montre", sku: `M-${Math.random()}`, price: 10000, cost: 4000, stock },
  });
const line = (productId: string, quantity: number): OrderInput["items"] => [
  { productId, name: "Montre", sku: null, quantity, unitPrice: 10000, unitCost: 0 },
];
const stockOf = async (id: string) => (await testPrisma.product.findUniqueOrThrow({ where: { id } })).stock;

async function deliver(fx: Fixture, orderId: string) {
  for (const toStatus of ["READY_FOR_SHIPMENT", "SHIPPED", "DELIVERED"] as const) {
    await changeOrderStatus({ ...actor(fx), orderId, toStatus });
  }
}

describe("stock", () => {
  it("does not invent units when an oversold order is cancelled", async () => {
    const product = await makeProduct(a, 2);
    const { order, shortages } = await createOrder({ ...actor(a), data: data({ items: line(product.id, 5) }) });
    expect(shortages).toEqual([{ name: "Montre", requested: 5, taken: 2 }]);
    expect(await stockOf(product.id)).toBe(0);

    await changeOrderStatus({ ...actor(a), orderId: order.id, toStatus: "CANCELLED" });
    expect(await stockOf(product.id)).toBe(2);
  });

  it("puts the goods back in stock once when a parcel is returned, even if the order is then deleted", async () => {
    const product = await makeProduct(a, 10);
    const { order } = await createOrder({ ...actor(a), data: data({ items: line(product.id, 3) }) });
    for (const toStatus of ["READY_FOR_SHIPMENT", "SHIPPED", "RETURNED"] as const) {
      await changeOrderStatus({ ...actor(a), orderId: order.id, toStatus });
    }
    expect(await stockOf(product.id)).toBe(10);
    await deleteOrder({ ...actor(a), orderId: order.id });
    expect(await stockOf(product.id)).toBe(10);
  });

  it("does not restock goods that were delivered when the order is deleted", async () => {
    const product = await makeProduct(a, 10);
    const { order } = await createOrder({ ...actor(a), data: data({ items: line(product.id, 3) }) });
    await deliver(a, order.id);
    await deleteOrder({ ...actor(a), orderId: order.id });
    expect(await stockOf(product.id)).toBe(7);
  });

  it("follows the quantity when an order is edited", async () => {
    const product = await makeProduct(a, 10);
    const { order } = await createOrder({ ...actor(a), data: data({ items: line(product.id, 3) }) });
    await updateOrder({ ...actor(a), orderId: order.id, data: data({ items: line(product.id, 5) }) });
    expect(await stockOf(product.id)).toBe(5);
    await updateOrder({ ...actor(a), orderId: order.id, data: data({ items: line(product.id, 1) }) });
    expect(await stockOf(product.id)).toBe(9);
  });

  it("never sells the last unit twice when two orders arrive together", async () => {
    const product = await makeProduct(a, 1);
    await Promise.all(
      ["0611111111", "0622222222"].map((customerPhone) =>
        createOrder({ ...actor(a), data: data({ customerPhone, items: line(product.id, 1) }) }),
      ),
    );
    const taken = await testPrisma.orderItem.aggregate({ where: { productId: product.id }, _sum: { stockTaken: true } });
    expect(taken._sum.stockTaken).toBe(1);
    expect(await stockOf(product.id)).toBe(0);
  });

  it("explains the current stock with its movements", async () => {
    const product = await makeProduct(a, 10);
    const { order } = await createOrder({ ...actor(a), data: data({ items: line(product.id, 4) }) });
    await changeOrderStatus({ ...actor(a), orderId: order.id, toStatus: "CANCELLED" });
    const moves = await testPrisma.stockMovement.findMany({ where: { productId: product.id }, orderBy: { createdAt: "asc" } });
    expect(moves.map((m) => [m.reason, m.delta, m.balance])).toEqual([
      ["ORDER", -4, 6],
      ["CANCELLATION", 4, 10],
    ]);
  });
});

describe("cash on delivery", () => {
  const withCarrier = async (fx: Fixture, customerPhone = "0612345678") => {
    await testPrisma.deliveryConfiguration.update({ where: { id: fx.config.id }, data: { deliveryCost: 3500, returnCost: 1000 } });
    const { order } = await createOrder({ ...actor(fx), data: data({ customerPhone, deliveryConfigId: fx.config.id }) });
    await deliver(fx, order.id);
    return order;
  };

  it("does not count money the carrier still holds", async () => {
    const order = await withCarrier(a);
    const saved = await testPrisma.order.findUniqueOrThrow({ where: { id: order.id } });
    expect(saved.codCollectedAt).toBeNull();
    expect(saved.codCollectedAmount).toBe(0);
    expect(saved.deliveryCost).toBe(3500);
    expect((await getOutstandingCod(a.business.id)).total).toBe(12500);
  });

  it("marks the orders as collected when a payout is recorded, and reverts when it is deleted", async () => {
    const first = await withCarrier(a, "0611111111");
    const second = await withCarrier(a, "0622222222");
    const receivedAt = new Date("2026-03-10T10:00:00Z");
    const remittance = await recordRemittance({ ...actor(a), orderIds: [first.id, second.id], receivedAmount: 18000, receivedAt });
    expect(remittance.expectedAmount).toBe(25000);
    expect((await getOutstandingCod(a.business.id)).count).toBe(0);
    expect((await testPrisma.order.findUniqueOrThrow({ where: { id: first.id } })).codCollectedAt).toEqual(receivedAt);

    await expect(recordRemittance({ ...actor(a), orderIds: [first.id], receivedAmount: 1, receivedAt })).rejects.toThrow(/déjà été versées/);
    await expect(deleteOrder({ ...actor(a), orderId: first.id })).rejects.toThrow(/versement/);

    await deleteRemittance({ ...actor(a), remittanceId: remittance.id });
    expect((await getOutstandingCod(a.business.id)).count).toBe(2);
  });

  it("applies a delivery once when two people record it at the same moment", async () => {
    const { order } = await createOrder({ ...actor(a), data: data({ deliveryConfigId: a.config.id }) });
    await testPrisma.deliveryConfiguration.update({ where: { id: a.config.id }, data: { deliveryCost: 3500 } });
    for (const toStatus of ["READY_FOR_SHIPMENT", "SHIPPED"] as const) await changeOrderStatus({ ...actor(a), orderId: order.id, toStatus });
    await Promise.allSettled([1, 2, 3].map(() => changeOrderStatus({ ...actor(a), orderId: order.id, toStatus: "DELIVERED" })));
    const saved = await testPrisma.order.findUniqueOrThrow({ where: { id: order.id } });
    expect(saved.status).toBe("DELIVERED");
    expect(saved.deliveryCost).toBe(3500);
  });

  it("cannot pay out another shop's order", async () => {
    const order = await withCarrier(b);
    await expect(
      recordRemittance({ ...actor(a), orderIds: [order.id], receivedAmount: 12500, receivedAt: new Date() }),
    ).rejects.toThrow();
    expect((await getOutstandingCod(b.business.id)).count).toBe(1);
  });
});

describe("orders", () => {
  it("recognises a customer whatever way the number is written", async () => {
    const ids = new Set<string>();
    for (const customerPhone of ["0612345678", "+212 6 12 34 56 78", "00212612345678", "06-12-34-56-78"]) {
      ids.add((await createOrder({ ...actor(a), data: data({ customerPhone }) })).order.customerId);
    }
    expect(ids.size).toBe(1);
  });

  it("refuses a carrier and ignores a product that belong to another shop", async () => {
    await expect(createOrder({ ...actor(a), data: data({ deliveryConfigId: b.config.id }) })).rejects.toThrow(/Transporteur introuvable/);
    const foreign = await makeProduct(b, 5);
    const { order } = await createOrder({ ...actor(a), data: data({ items: line(foreign.id, 2) }) });
    expect(order.items[0].productId).toBeNull();
    expect(await stockOf(foreign.id)).toBe(5);
  });

  it("does not let a late confirmation call move a shipped order", async () => {
    const { order } = await createOrder({ ...actor(a), data: data() });
    for (const toStatus of ["READY_FOR_SHIPMENT", "SHIPPED"] as const) await changeOrderStatus({ ...actor(a), orderId: order.id, toStatus });
    await expect(recordConfirmation({ ...actor(a), orderId: order.id, outcome: "CANCELLED_BY_CUSTOMER" })).rejects.toThrow(/plus possible/);
  });

  it("stores Arabic names", async () => {
    const { order } = await createOrder({ ...actor(a), data: data({ customerName: "فاطمة الزهراء" }) });
    expect((await testPrisma.customer.findUniqueOrThrow({ where: { id: order.customerId } })).name).toBe("فاطمة الزهراء");
  });
});
