import type { ExpenseCategory, Prisma } from "@prisma/client";

/**
 * FINANCIAL MODEL
 * ===============
 * All amounts are integer centimes. The model is deliberately conservative and documented so
 * that every number on the analytics page can be traced to database rows.
 *
 *   Gross sales      = sum(total) of orders NOT cancelled and NOT returned
 *                      (i.e. orders that still may become revenue).
 *   Delivered revenue= sum(total) of orders with status DELIVERED.
 *   COD collected    = sum(codCollectedAmount) of orders whose COD was actually collected
 *                      (codCollectedAt set). This is real cash received, not an estimate.
 *   Outstanding COD  = sum(total) of DELIVERED orders where codCollectedAt is null.
 *
 *   Product costs    = sum(unitCost * quantity) of items in DELIVERED orders.
 *   Shipping costs   = what the carrier charged for DELIVERED + RETURNED orders: Order.deliveryCost
 *                      when known, otherwise the fee charged to the customer as an estimate.
 *   Return costs     = the same, for RETURNED orders only (charged, no revenue).
 *   Advertising etc. = recorded Expense rows by category.
 *
 *   Net profit       = COD collected
 *                    − product costs (delivered)
 *                    − carrier shipping costs (delivered + returned)
 *                    − recorded expenses (advertising, packaging, salary, software, other)
 *
 * Rules:
 *  - Pending or in-transit COD orders are never counted as collected revenue.
 *  - Returned orders contribute no revenue but do contribute their shipping cost.
 *  - If COD was collected and the order later returned, codCollectedAmount is cleared by the
 *    status-change handler so nothing is double counted.
 */

export type FinanceSummary = {
  orderCount: number;
  deliveredCount: number;
  returnedCount: number;
  cancelledCount: number;
  grossSales: number;
  deliveredRevenue: number;
  codCollected: number;
  outstandingCod: number;
  productCosts: number;
  shippingCosts: number;
  returnShippingCosts: number;
  /** Finished orders whose carrier cost is unknown and therefore estimated. */
  estimatedShippingCount: number;
  expensesByCategory: Record<ExpenseCategory, number>;
  totalExpenses: number;
  netProfit: number;
  profitMargin: number;
  deliverySuccessRate: number;
  returnRate: number;
  averageOrderValue: number;
};

export const EXPENSE_CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  ADVERTISING: "Publicité",
  SHIPPING: "Livraison",
  PACKAGING: "Emballage",
  SALARY: "Salaires",
  SOFTWARE: "Logiciels",
  OTHER: "Autres",
};

export const EMPTY_EXPENSES: Record<ExpenseCategory, number> = {
  ADVERTISING: 0,
  SHIPPING: 0,
  PACKAGING: 0,
  SALARY: 0,
  SOFTWARE: 0,
  OTHER: 0,
};

type OrderForFinance = {
  status: string;
  total: number;
  shippingFee: number;
  deliveryCost?: number | null;
  codCollectedAmount: number;
  codCollectedAt: Date | null;
  items: { quantity: number; unitCost: number }[];
};

type ExpenseForFinance = { category: ExpenseCategory; amount: number };

/** Costs of one order. Only finished orders cost anything: open ones may still be cancelled. */
export function orderCosts(o: OrderForFinance): { product: number; shipping: number } {
  const finished = o.status === "DELIVERED" || o.status === "RETURNED";
  return {
    product: o.status === "DELIVERED" ? o.items.reduce((s, i) => s + i.unitCost * i.quantity, 0) : 0,
    shipping: finished ? (o.deliveryCost ?? o.shippingFee) : 0,
  };
}

/**
 * Pure calculation used by both the analytics page and the unit tests.
 */
export function computeFinance(orders: OrderForFinance[], expenses: ExpenseForFinance[]): FinanceSummary {
  const relevant = orders.filter((o) => o.status !== "CANCELLED" && o.status !== "RETURNED");
  const delivered = orders.filter((o) => o.status === "DELIVERED");
  const returned = orders.filter((o) => o.status === "RETURNED");
  const cancelled = orders.filter((o) => o.status === "CANCELLED");

  const sum = (rows: OrderForFinance[], pick: (o: OrderForFinance) => number) =>
    rows.reduce((acc, o) => acc + pick(o), 0);

  const grossSales = sum(relevant, (o) => o.total);
  const deliveredRevenue = sum(delivered, (o) => o.total);
  const codCollected = orders.reduce((acc, o) => acc + (o.codCollectedAt ? o.codCollectedAmount : 0), 0);
  const outstandingCod = sum(
    delivered.filter((o) => !o.codCollectedAt),
    (o) => o.total,
  );

  const productCosts = delivered.reduce(
    (acc, o) => acc + orderCosts(o).product,
    0,
  );
  const returnShippingCosts = sum(returned, (o) => orderCosts(o).shipping);
  const shippingCosts = sum(delivered, (o) => orderCosts(o).shipping) + returnShippingCosts;

  const expensesByCategory = { ...EMPTY_EXPENSES };
  for (const e of expenses) expensesByCategory[e.category] += e.amount;
  const totalExpenses = expenses.reduce((acc, e) => acc + e.amount, 0);

  const netProfit = codCollected - productCosts - shippingCosts - totalExpenses;
  const profitMargin = codCollected > 0 ? (netProfit / codCollected) * 100 : 0;

  const finished = delivered.length + returned.length;
  const deliverySuccessRate = finished > 0 ? (delivered.length / finished) * 100 : 0;
  const returnRate = finished > 0 ? (returned.length / finished) * 100 : 0;
  const averageOrderValue = relevant.length > 0 ? Math.round(grossSales / relevant.length) : 0;

  return {
    orderCount: orders.length,
    deliveredCount: delivered.length,
    returnedCount: returned.length,
    cancelledCount: cancelled.length,
    grossSales,
    deliveredRevenue,
    codCollected,
    outstandingCod,
    productCosts,
    shippingCosts,
    returnShippingCosts,
    estimatedShippingCount: [...delivered, ...returned].filter((o) => o.deliveryCost === null).length,
    expensesByCategory,
    totalExpenses,
    netProfit,
    profitMargin,
    deliverySuccessRate,
    returnRate,
    averageOrderValue,
  };
}

export const ORDER_FINANCE_SELECT = {
  status: true,
  total: true,
  shippingFee: true,
  deliveryCost: true,
  codCollectedAmount: true,
  codCollectedAt: true,
  items: { select: { quantity: true, unitCost: true } },
} satisfies Prisma.OrderSelect;
