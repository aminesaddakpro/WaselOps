import { describe, it, expect } from "vitest";
import { computeFinance } from "@/lib/domain/finance";
import type { ExpenseCategory } from "@prisma/client";

type Order = Parameters<typeof computeFinance>[0][number];

function order(overrides: Partial<Order> = {}): Order {
  return {
    status: "DELIVERED",
    total: 34900,
    shippingFee: 2500,
    codCollectedAmount: 34900,
    codCollectedAt: new Date(),
    items: [{ quantity: 1, unitCost: 14500 }],
    ...overrides,
  };
}

function expenses(list: { category: ExpenseCategory; amount: number }[]) {
  return list;
}

describe("financial model", () => {
  it("computes delivered revenue and collected COD identically when everything is collected", () => {
    const s = computeFinance([order()], expenses([]));
    expect(s.deliveredRevenue).toBe(34900);
    expect(s.codCollected).toBe(34900);
    expect(s.outstandingCod).toBe(0);
  });

  it("never counts pending or in-transit orders as collected revenue", () => {
    const inTransit = order({ status: "IN_TRANSIT", codCollectedAt: null, codCollectedAmount: 0 });
    const s = computeFinance([inTransit], expenses([]));
    expect(s.codCollected).toBe(0);
    expect(s.deliveredRevenue).toBe(0);
    expect(s.grossSales).toBe(34900);
  });

  it("counts COD as outstanding when delivered but not yet collected", () => {
    const delivered = order({ codCollectedAt: null, codCollectedAmount: 0 });
    const s = computeFinance([delivered], expenses([]));
    expect(s.outstandingCod).toBe(34900);
    expect(s.codCollected).toBe(0);
  });

  it("subtracts product costs only for delivered orders", () => {
    const s = computeFinance(
      [
        order({ items: [{ quantity: 2, unitCost: 10000 }] }),
        order({ status: "IN_TRANSIT", items: [{ quantity: 5, unitCost: 10000 }], codCollectedAt: null, codCollectedAmount: 0 }),
      ],
      expenses([]),
    );
    expect(s.productCosts).toBe(20000);
  });

  it("charges shipping both ways on returns (no revenue)", () => {
    const returned = order({ status: "RETURNED", codCollectedAt: null, codCollectedAmount: 0 });
    const s = computeFinance([returned], expenses([]));
    expect(s.shippingCosts).toBe(2500);
    expect(s.returnShippingCosts).toBe(2500);
    expect(s.deliveredRevenue).toBe(0);
    expect(s.codCollected).toBe(0);
    expect(s.netProfit).toBe(-2500);
  });

  it("excludes cancelled orders from every total", () => {
    const cancelled = order({ status: "CANCELLED", codCollectedAt: null, codCollectedAmount: 0 });
    const s = computeFinance([cancelled], expenses([]));
    expect(s.grossSales).toBe(0);
    expect(s.shippingCosts).toBe(0);
    expect(s.cancelledCount).toBe(1);
  });

  it("clears collected COD when an order is returned to avoid double counting", () => {
    const s = computeFinance(
      [order({ status: "RETURNED", codCollectedAt: null, codCollectedAmount: 0 })],
      expenses([]),
    );
    expect(s.codCollected).toBe(0);
  });

  it("computes net profit as collected − product − shipping − expenses", () => {
    const s = computeFinance(
      [order()],
      expenses([
        { category: "ADVERTISING", amount: 5000 },
        { category: "PACKAGING", amount: 1000 },
        { category: "SALARY", amount: 0 },
      ]),
    );
    // 34900 − 14500 − 2500 − 6000 = 11900
    expect(s.netProfit).toBe(11900);
    expect(s.profitMargin).toBeCloseTo((11900 / 34900) * 100, 5);
  });

  it("computes delivery success and return rates over finished shipments only", () => {
    const s = computeFinance(
      [
        order(),
        order(),
        order({ status: "RETURNED", codCollectedAt: null, codCollectedAmount: 0 }),
        order({ status: "IN_TRANSIT", codCollectedAt: null, codCollectedAmount: 0 }),
      ],
      expenses([]),
    );
    expect(s.deliverySuccessRate).toBeCloseTo((2 / 3) * 100, 5);
    expect(s.returnRate).toBeCloseTo((1 / 3) * 100, 5);
  });

  it("handles the empty state without division by zero", () => {
    const s = computeFinance([], expenses([]));
    expect(s.netProfit).toBe(0);
    expect(s.profitMargin).toBe(0);
    expect(s.deliverySuccessRate).toBe(0);
    expect(s.averageOrderValue).toBe(0);
  });

  it("aggregates expenses by category", () => {
    const s = computeFinance([order()], expenses([
      { category: "ADVERTISING", amount: 3000 },
      { category: "ADVERTISING", amount: 2000 },
      { category: "SOFTWARE", amount: 1500 },
    ]));
    expect(s.expensesByCategory.ADVERTISING).toBe(5000);
    expect(s.expensesByCategory.SOFTWARE).toBe(1500);
    expect(s.totalExpenses).toBe(6500);
  });
});
