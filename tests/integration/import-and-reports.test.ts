import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createTestFixtures, resetDatabase, testPrisma } from "./helpers";
import { parseCsv } from "@/lib/csv";
import { importOrders, previewImport } from "@/lib/domain/order-import";
import { createOrder } from "@/lib/domain/orders";
import { getFinanceOverview } from "@/lib/queries/finance";
import { getConfirmationQueue } from "@/lib/queries/confirmation";
import { recordConfirmation } from "@/lib/domain/orders";

let a: Awaited<ReturnType<typeof createTestFixtures>>["a"];

beforeEach(async () => {
  await resetDatabase();
  a = (await createTestFixtures()).a;
});
afterAll(async () => {
  await resetDatabase();
  await testPrisma.$disconnect();
});

const actor = () => ({ businessId: a.business.id, actorId: a.user.id, actorName: a.user.name });
const FILE = [
  "Nom;Téléphone;Ville;Adresse;Produit;Quantité;Prix;Livraison",
  'Sara Alami;+212 612-345678;Rabat;"Rue 5; appt 2";Montre;2;149,50;25',
  "Omar;12;Fès;;Montre;1;100;0",
  "Hiba Tazi;0698765432;Fès;;Sac;1;;",
].join("\n");

describe("CSV import", () => {
  it("reads a French spreadsheet, uses the catalogue and reports the bad line", async () => {
    const watch = await testPrisma.product.create({
      data: { businessId: a.business.id, name: "Montre", sku: "MON", price: 20000, cost: 7000, stock: 10 },
    });
    const rows = await previewImport(a.business.id, parseCsv(FILE));
    expect(rows[0]).toMatchObject({ quantity: 2, unitPrice: 14950, shippingFee: 2500, address: "Rue 5; appt 2", matched: "Montre" });
    expect(rows.map((r) => Boolean(r.error))).toEqual([false, true, false]);

    const result = await importOrders({ ...actor(), rows });
    expect(result.imported).toBe(2);
    expect(result.errors).toHaveLength(1);
    expect((await testPrisma.product.findUniqueOrThrow({ where: { id: watch.id } })).stock).toBe(8);
    const item = await testPrisma.orderItem.findFirstOrThrow({ where: { productId: watch.id } });
    expect(item.unitCost).toBe(7000);

    const again = await previewImport(a.business.id, parseCsv(FILE));
    expect(again[0].duplicateOf).toMatch(/^WS-/);
  });

  it("checks again the rows sent back by the browser", async () => {
    const [row] = await previewImport(a.business.id, parseCsv(FILE));
    const result = await importOrders({ ...actor(), rows: [{ ...row, unitPrice: -5 }, { ...row, quantity: 1.5 }, null] });
    expect(result.imported).toBe(0);
    expect(result.errors).toHaveLength(3);
  });
});

describe("reports", () => {
  it("has daily figures that add up to the summary, late evening in Morocco included", async () => {
    // 23:30 UTC on 10 January is already 11 January in Casablanca.
    const placed = [new Date("2026-01-10T23:30:00Z"), new Date("2026-01-12T12:00:00Z")];
    for (const [i, placedAt] of placed.entries()) {
      const { order } = await createOrder({
        ...actor(),
        data: {
          customerName: "Client",
          customerPhone: `061111111${i}`,
          customerEmail: "",
          city: "Rabat",
          address: "",
          notes: "",
          internalNotes: "",
          source: "MANUAL",
          shippingFee: 2500,
          discount: 0,
          deliveryConfigId: null,
          status: "CONFIRMED",
          items: [{ productId: null, name: "X", sku: null, quantity: 1, unitPrice: 20000, unitCost: 5000 }],
        },
      });
      await testPrisma.order.update({
        where: { id: order.id },
        data: { placedAt, status: "DELIVERED", codCollectedAt: placedAt, codCollectedAmount: order.total },
      });
    }
    await testPrisma.expense.create({
      data: { businessId: a.business.id, category: "ADVERTISING", amount: 3000, incurredAt: new Date("2026-01-11T09:00:00Z") },
    });

    const { summary, days } = await getFinanceOverview(a.business.id, {
      from: new Date("2026-01-09T23:00:00Z"),
      to: new Date("2026-01-12T22:59:59Z"),
    });
    expect(days.reduce((s, d) => s + d.profit, 0)).toBe(summary.netProfit);
    expect(days.find((d) => d.date === "2026-01-11")?.orders).toBe(1);
  });
});

describe("confirmation queue", () => {
  it("hides a postponed order until the day the customer asked for", async () => {
    const { order } = await createOrder({
      ...actor(),
      data: {
        customerName: "Client",
        customerPhone: "0611111111",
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
        items: [{ productId: null, name: "X", sku: null, quantity: 1, unitPrice: 100, unitCost: 0 }],
      },
    });
    const postpone = (days: number) =>
      recordConfirmation({ ...actor(), orderId: order.id, outcome: "POSTPONED", postponedUntil: new Date(Date.now() + days * 86_400_000) });
    await postpone(3);
    expect(await getConfirmationQueue(a.business.id)).toMatchObject({ total: 0, postponed: 1 });
    await postpone(0);
    expect(await getConfirmationQueue(a.business.id)).toMatchObject({ total: 1, postponed: 0 });
  });
});
