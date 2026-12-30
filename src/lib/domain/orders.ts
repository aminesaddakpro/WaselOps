import "server-only";
import type { ConfirmationStatus, Order, OrderSource, OrderStatus, Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { logActivity, nextOrderReference, notifyBusinessMembers } from "@/lib/domain/records";
import {
  canTransition,
  isCorrection,
  CONFIRMATION_META,
  CREATABLE_STATUSES,
  isEditable,
  ORDER_STATUS_META,
  shipmentStatusForOrder,
} from "@/lib/domain/order-status";
import { releaseOrderStock, takeOrderStock, type Shortage } from "@/lib/domain/stock";
import { assertCanCreateOrder } from "@/lib/domain/usage";
import { formatMoney } from "@/lib/money";
import { normalizePhone, phoneVariants } from "@/lib/phone";
import type { OrderInput } from "@/lib/validation";

type Tx = Prisma.TransactionClient;

export class OrderError extends Error {
  code: string;
  constructor(message: string, code = "ORDER_ERROR") {
    super(message);
    this.code = code;
  }
}

/** Compute totals from items. All inputs in centimes. */
export function computeTotals(items: { quantity: number; unitPrice: number }[], shippingFee: number, discount: number) {
  const subtotal = items.reduce((acc, i) => acc + i.quantity * i.unitPrice, 0);
  const total = Math.max(0, subtotal + shippingFee - discount);
  return { subtotal, total, codAmount: total };
}

export type CreateOrderResult = {
  order: Prisma.OrderGetPayload<{ include: { items: true } }>;
  /** Lines for which the stock was insufficient. The order is accepted; the team is told. */
  shortages: Shortage[];
};

/** Amounts are integers in the database, whatever the caller sent. */
function roundedAmounts(data: OrderInput) {
  return {
    shippingFee: Math.round(data.shippingFee),
    discount: Math.round(data.discount),
    items: data.items.map((i) => ({ ...i, unitPrice: Math.round(i.unitPrice), unitCost: Math.round(i.unitCost) })),
  };
}

/** Find the customer by any spelling of their number, or create them with the canonical one. */
async function resolveCustomer(tx: Tx, businessId: string, data: OrderInput) {
  const matches = await tx.customer.findMany({
    where: { businessId, phone: { in: phoneVariants(data.customerPhone) } },
    select: { id: true, address: true },
    orderBy: { createdAt: "asc" },
    take: 1,
  });
  if (matches[0]) {
    if (!matches[0].address && data.address) {
      await tx.customer.update({ where: { id: matches[0].id }, data: { address: data.address } });
    }
    return matches[0].id;
  }
  const created = await tx.customer.create({
    data: {
      businessId,
      name: data.customerName.trim(),
      phone: normalizePhone(data.customerPhone),
      email: data.customerEmail || null,
      city: data.city.trim(),
      address: data.address || null,
    },
    select: { id: true },
  });
  return created.id;
}

/** A carrier id coming from a form must belong to the caller's shop. */
async function resolveCarrier(tx: Tx, businessId: string, configId: string | null | undefined): Promise<string | null> {
  if (!configId) return null;
  const config = await tx.deliveryConfiguration.findFirst({ where: { id: configId, businessId }, select: { id: true } });
  if (!config) throw new OrderError("Transporteur introuvable pour cette boutique.", "INVALID_CARRIER");
  return config.id;
}

/**
 * Turn form lines into order lines. Name, SKU and cost come from the catalogue when the line points
 * to a real product; `knownCosts` keeps the cost already frozen on the order when it is edited.
 */
async function buildItems(
  tx: Tx,
  businessId: string,
  items: ReturnType<typeof roundedAmounts>["items"],
  knownCosts: Map<string, number> = new Map(),
) {
  const ids = items.map((i) => i.productId).filter((v): v is string => Boolean(v));
  const products = ids.length
    ? await tx.product.findMany({ where: { id: { in: ids }, businessId }, select: { id: true, name: true, sku: true, cost: true } })
    : [];
  const byId = new Map(products.map((p) => [p.id, p]));
  return items.map((item) => {
    const product = item.productId ? byId.get(item.productId) : undefined;
    return {
      productId: product?.id ?? null,
      name: product?.name ?? item.name,
      sku: product?.sku ?? item.sku ?? null,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      unitCost: product ? (knownCosts.get(product.id) ?? product.cost) : item.unitCost,
      lineTotal: item.quantity * item.unitPrice,
    };
  });
}

function shortageMessage(shortages: Shortage[]): string {
  return `Stock insuffisant : ${shortages.map((s) => `${s.name} (${s.taken}/${s.requested})`).join(", ")}`;
}

/**
 * Create an order: resolves or creates the customer (scoped to the business), snapshots product
 * costs, assigns a reference, reserves stock, records history and notifies the team. Runs in one
 * transaction so a failure never leaves a partial order.
 */
export async function createOrder(input: {
  businessId: string;
  actorId: string;
  actorName: string;
  data: OrderInput;
  source?: OrderSource;
  /** Bulk callers (CSV import) check the limit once and send one summary notification. */
  bulk?: boolean;
}): Promise<CreateOrderResult> {
  const { businessId, actorId, actorName, data } = input;
  if (!CREATABLE_STATUSES.includes(data.status)) {
    throw new OrderError("Une nouvelle commande ne peut pas démarrer à ce statut.", "INVALID_STATUS");
  }
  if (!input.bulk) await assertCanCreateOrder(businessId, 1);

  const amounts = roundedAmounts(data);
  const totals = computeTotals(amounts.items, amounts.shippingFee, amounts.discount);
  const confirmed = data.status === "CONFIRMED";

  return prisma.$transaction(async (tx) => {
    const customerId = await resolveCustomer(tx, businessId, data);
    const deliveryConfigId = await resolveCarrier(tx, businessId, data.deliveryConfigId);
    const items = await buildItems(tx, businessId, amounts.items);
    const business = await tx.business.findUniqueOrThrow({ where: { id: businessId }, select: { currency: true } });
    const reference = await nextOrderReference(tx, businessId);

    const created = await tx.order.create({
      data: {
        businessId,
        reference,
        customerId,
        status: data.status,
        confirmationStatus: confirmed ? "CONFIRMED" : "UNCONFIRMED",
        source: input.source ?? data.source,
        city: data.city.trim(),
        address: data.address || null,
        notes: data.notes || null,
        internalNotes: data.internalNotes || null,
        subtotal: totals.subtotal,
        shippingFee: amounts.shippingFee,
        discount: amounts.discount,
        total: totals.total,
        codAmount: totals.codAmount,
        currency: business.currency,
        deliveryConfigId,
        confirmedAt: confirmed ? new Date() : null,
        createdById: actorId,
        items: { create: items },
      },
    });

    const shortages = await takeOrderStock(tx, { businessId, orderId: created.id, reference, actorId, actorName });

    await tx.orderEvent.createMany({
      data: [
        {
          orderId: created.id,
          businessId,
          type: "STATUS_CHANGE",
          toStatus: created.status,
          message: `Commande créée (${ORDER_STATUS_META[created.status].label})`,
          actorId,
          actorName,
        },
        ...(shortages.length
          ? [{ orderId: created.id, businessId, type: "NOTE", message: shortageMessage(shortages), actorId, actorName }]
          : []),
      ],
    });

    await logActivity(tx, {
      businessId,
      actorId,
      actorName,
      action: "order.created",
      entityType: "Order",
      entityId: created.id,
      metadata: { reference: created.reference, total: created.total },
    });

    if (!input.bulk) {
      await notifyBusinessMembers(tx, businessId, {
        type: "order.created",
        title: `Nouvelle commande ${created.reference}`,
        body: `${data.customerName} · ${data.city} · ${formatMoney(totals.total, business.currency)}`,
        link: `/dashboard/orders/${created.id}`,
        excludeUserId: actorId,
        permission: "orders:read",
      });
    }

    const order = await tx.order.findUniqueOrThrow({ where: { id: created.id }, include: { items: true } });
    return { order, shortages };
  });
}

/** Edit an order that has not left the warehouse. Totals and stock are recomputed server-side. */
export async function updateOrder(input: {
  businessId: string;
  orderId: string;
  actorId: string;
  actorName: string;
  data: OrderInput;
}): Promise<{ shortages: Shortage[] }> {
  const { businessId, orderId, actorId, actorName, data } = input;
  const amounts = roundedAmounts(data);
  const totals = computeTotals(amounts.items, amounts.shippingFee, amounts.discount);

  return prisma.$transaction(async (tx) => {
    const existing = await tx.order.findFirst({
      where: { id: orderId, businessId },
      include: { items: true, shipments: { where: { status: { notIn: ["CANCELLED", "RETURNED"] } }, select: { id: true } } },
    });
    if (!existing) throw new OrderError("Commande introuvable.", "NOT_FOUND");
    if (!isEditable(existing.status)) {
      throw new OrderError("Cette commande est déjà expédiée ou clôturée : elle ne peut plus être modifiée.", "LOCKED");
    }
    if (existing.shipments.length > 0 && totals.codAmount !== existing.codAmount) {
      throw new OrderError("Le transporteur connaît déjà le montant à encaisser. Annulez l'expédition avant de changer le total.", "LOCKED");
    }

    const customerId = await resolveCustomer(tx, businessId, data);
    const deliveryConfigId = existing.shipments.length
      ? existing.deliveryConfigId
      : await resolveCarrier(tx, businessId, data.deliveryConfigId);
    const knownCosts = new Map(existing.items.filter((i) => i.productId).map((i) => [i.productId!, i.unitCost]));
    const items = await buildItems(tx, businessId, amounts.items, knownCosts);

    const quantities = (rows: { productId: string | null; quantity: number }[]) =>
      JSON.stringify(rows.filter((r) => r.productId).map((r) => [r.productId, r.quantity]).sort());
    const sameStock = quantities(existing.items) === quantities(items);
    const ref = { businessId, orderId, reference: existing.reference, actorId, actorName };

    // Lock the order first so a concurrent status change cannot interleave with the stock moves.
    const locked = await tx.order.updateMany({
      where: { id: orderId, businessId, status: existing.status },
      data: {
        customerId,
        city: data.city.trim(),
        address: data.address || null,
        notes: data.notes || null,
        internalNotes: data.internalNotes || null,
        source: data.source,
        subtotal: totals.subtotal,
        shippingFee: amounts.shippingFee,
        discount: amounts.discount,
        total: totals.total,
        codAmount: totals.codAmount,
        deliveryConfigId,
      },
    });
    if (locked.count === 0) throw new OrderError("La commande vient d'être modifiée. Rechargez la page.", "CONFLICT");

    const taken = new Map<string, number>();
    if (sameStock) {
      for (const i of existing.items) if (i.productId) taken.set(i.productId, (taken.get(i.productId) ?? 0) + i.stockTaken);
    } else {
      await releaseOrderStock(tx, ref, "ORDER_EDIT");
    }
    await tx.orderItem.deleteMany({ where: { orderId } });
    for (const item of items) {
      const available = item.productId ? (taken.get(item.productId) ?? 0) : 0;
      const stockTaken = Math.min(available, item.quantity);
      if (item.productId) taken.set(item.productId, available - stockTaken);
      await tx.orderItem.create({ data: { ...item, orderId, stockTaken } });
    }
    const shortages = sameStock ? [] : await takeOrderStock(tx, ref, "ORDER_EDIT");

    const totalChange =
      existing.total === totals.total
        ? ""
        : ` · total ${formatMoney(existing.total, existing.currency)} → ${formatMoney(totals.total, existing.currency)}`;
    await tx.orderEvent.create({
      data: {
        orderId,
        businessId,
        type: "NOTE",
        message: `Commande modifiée${totalChange}${shortages.length ? ` · ${shortageMessage(shortages)}` : ""}`,
        actorId,
        actorName,
      },
    });
    await logActivity(tx, {
      businessId,
      actorId,
      actorName,
      action: "order.updated",
      entityType: "Order",
      entityId: orderId,
      metadata: { reference: existing.reference, total: totals.total },
    });
    return { shortages };
  });
}

type StatusChange = {
  businessId: string;
  orderId: string;
  toStatus: OrderStatus;
  actorId: string;
  actorName: string;
  note?: string;
  /** The actor may undo a delivery recorded by mistake (`orders:correct`). */
  allowCorrection?: boolean;
};

/**
 * The single place where an order changes status. Everything that must stay in step with the status
 * (timestamps, stock, COD, carrier cost, shipment, history, notifications) happens here, whether the
 * change comes from the order page, the confirmation queue or a carrier update.
 *
 * `carrierUpdate` skips the manual transition table: a carrier may report "delivered" without ever
 * having reported "in transit". The caller is responsible for only moving forward.
 */
export async function applyOrderStatus(tx: Tx, input: StatusChange & { carrierUpdate?: boolean }): Promise<Order> {
  const { businessId, orderId, toStatus, actorId, actorName, note } = input;

  const existing = await tx.order.findFirst({
    where: { id: orderId, businessId },
    include: { deliveryConfig: { select: { remitsCod: true, deliveryCost: true, returnCost: true } } },
  });
  if (!existing) throw new OrderError("Commande introuvable.", "NOT_FOUND");
  const { deliveryConfig: carrier, ...current } = existing;
  if (current.status === toStatus) return current;
  if (!input.carrierUpdate && !canTransition(current.status, toStatus)) {
    throw new OrderError(
      `Transition invalide : ${ORDER_STATUS_META[current.status].label} vers ${ORDER_STATUS_META[toStatus].label}.`,
      "INVALID_TRANSITION",
    );
  }

  const correction = isCorrection(current.status, toStatus);
  if (correction && !input.allowCorrection) {
    throw new OrderError("Seuls le propriétaire et les administrateurs peuvent annuler une livraison.", "FORBIDDEN");
  }
  if (correction && !note?.trim()) throw new OrderError("Indiquez pourquoi la livraison est annulée.", "NOTE_REQUIRED");
  if (current.status === "DELIVERED" && current.codRemittanceId) {
    throw new OrderError("Cette commande fait partie d'un versement transporteur : annulez d'abord le versement.", "LOCKED");
  }

  const now = new Date();
  const data: Prisma.OrderUncheckedUpdateManyInput = { status: toStatus };
  /** Parcel costs add up: a parcel returned once and shipped again was paid for twice. */
  const addCost = (rate: number | null | undefined) => {
    if (rate !== null && rate !== undefined) data.deliveryCost = (current.deliveryCost ?? 0) + rate;
  };

  switch (toStatus) {
    case "NEW":
    case "PENDING_CONFIRMATION":
      data.confirmationStatus = "UNCONFIRMED";
      data.confirmedAt = null;
      data.cancelledAt = null;
      data.postponedUntil = null;
      break;
    case "CONFIRMED":
      data.confirmationStatus = "CONFIRMED";
      data.confirmedAt = now;
      data.postponedUntil = null;
      break;
    case "READY_FOR_SHIPMENT":
      data.shippedAt = null;
      data.returnedAt = null;
      if (!current.confirmedAt) {
        data.confirmationStatus = "CONFIRMED";
        data.confirmedAt = now;
      }
      break;
    case "SHIPPED":
      data.shippedAt = now;
      break;
    case "IN_TRANSIT":
    case "OUT_FOR_DELIVERY":
      if (!current.shippedAt) data.shippedAt = now;
      break;
    case "DELIVERED":
      if (!current.shippedAt) data.shippedAt = now;
      data.deliveredAt = now;
      addCost(carrier?.deliveryCost);
      // Delivered is not the same as paid: a carrier that cashes the COD owes it to the shop until
      // a remittance is recorded. Without such a carrier, the seller collected the cash in person.
      if (!carrier?.remitsCod) {
        data.codCollectedAt = now;
        data.codCollectedAmount = current.codAmount;
      }
      break;
    case "RETURNED":
      data.returnedAt = now;
      data.codCollectedAt = null;
      data.codCollectedAmount = 0;
      addCost(carrier?.returnCost);
      break;
    case "CANCELLED":
      data.cancelledAt = now;
      data.postponedUntil = null;
      data.codCollectedAt = null;
      data.codCollectedAmount = 0;
      break;
    default:
      break;
  }
  if (correction) {
    // The delivery never happened: neither did its cash, nor its price.
    data.deliveredAt = null;
    data.codCollectedAt = null;
    data.codCollectedAmount = 0;
    if (current.deliveryCost !== null && carrier?.deliveryCost) {
      data.deliveryCost = current.deliveryCost > carrier.deliveryCost ? current.deliveryCost - carrier.deliveryCost : null;
    }
  }

  // Conditional on what we just read: of two simultaneous changes, one wins, one is refused.
  const { count } = await tx.order.updateMany({
    where: { id: orderId, businessId, status: current.status, codRemittanceId: current.codRemittanceId },
    data,
  });
  if (count === 0) throw new OrderError("La commande vient d'être modifiée. Rechargez la page.", "CONFLICT");

  const ref = { businessId, orderId, reference: current.reference, actorId, actorName };
  let shortages: Shortage[] = [];
  if (toStatus === "CANCELLED") await releaseOrderStock(tx, ref, "CANCELLATION");
  else if (toStatus === "RETURNED") await releaseOrderStock(tx, ref, "RETURN");
  else if (current.status === "CANCELLED" || current.status === "RETURNED") shortages = await takeOrderStock(tx, ref);

  await tx.orderEvent.create({
    data: {
      orderId,
      businessId,
      type: "STATUS_CHANGE",
      fromStatus: current.status,
      toStatus,
      message:
        (note || `Statut : ${ORDER_STATUS_META[current.status].label} → ${ORDER_STATUS_META[toStatus].label}`) +
        (shortages.length ? ` · ${shortageMessage(shortages)}` : ""),
      actorId,
      actorName,
    },
  });

  if (!input.carrierUpdate) await projectOntoShipment(tx, businessId, orderId, current.status, toStatus);

  await logActivity(tx, {
    businessId,
    actorId,
    actorName,
    action: "order.status_changed",
    entityType: "Order",
    entityId: orderId,
    metadata: { from: current.status, to: toStatus, reference: current.reference },
  });

  if (toStatus === "DELIVERED" || toStatus === "RETURNED" || toStatus === "FAILED_DELIVERY") {
    await notifyBusinessMembers(tx, businessId, {
      type: `order.${toStatus.toLowerCase()}`,
      title: `Commande ${current.reference} : ${ORDER_STATUS_META[toStatus].label}`,
      body: note || undefined,
      link: `/dashboard/orders/${orderId}`,
      excludeUserId: actorId,
      permission: "orders:read",
    });
  }

  return tx.order.findUniqueOrThrow({ where: { id: orderId } });
}

/** Keep the open shipment in step when the seller moves the order by hand. */
async function projectOntoShipment(tx: Tx, businessId: string, orderId: string, fromStatus: OrderStatus, toStatus: OrderStatus) {
  const status = toStatus === "READY_FOR_SHIPMENT" ? null : shipmentStatusForOrder(toStatus);
  if (!status) return;
  const shipment = await tx.shipment.findFirst({
    // Leaving "delivered" reopens the parcel that was delivered.
    where: { orderId, businessId, status: { notIn: fromStatus === "DELIVERED" ? ["CANCELLED", "RETURNED"] : ["CANCELLED", "RETURNED", "DELIVERED"] } },
    orderBy: { createdAt: "desc" },
    select: { id: true, status: true },
  });
  if (!shipment || shipment.status === status) return;
  const now = new Date();
  await tx.shipment.update({
    where: { id: shipment.id },
    data: {
      status,
      lastEventAt: now,
      events: { create: { status, message: `${ORDER_STATUS_META[toStatus].label} (saisie manuelle)`, occurredAt: now } },
    },
  });
}

/** Apply a status change with validation, history, side effects and notifications. */
export async function changeOrderStatus(input: StatusChange): Promise<Order> {
  return prisma.$transaction((tx) => applyOrderStatus(tx, input));
}

const CONFIRMABLE: OrderStatus[] = ["NEW", "PENDING_CONFIRMATION", "CONFIRMED", "READY_FOR_SHIPMENT"];

/** Record a confirmation call. The outcome moves the order when it should, never past shipping. */
export async function recordConfirmation(input: {
  businessId: string;
  orderId: string;
  outcome: ConfirmationStatus;
  notes?: string;
  actorId: string;
  actorName: string;
  channel?: "MANUAL" | "WHATSAPP" | "SMS" | "CALL";
  /** When the customer asked to be called back (POSTPONED only). */
  postponedUntil?: Date | null;
}): Promise<void> {
  const { businessId, orderId, outcome, notes, actorId, actorName } = input;

  await prisma.$transaction(async (tx) => {
    const order = await tx.order.findFirst({ where: { id: orderId, businessId } });
    if (!order) throw new OrderError("Commande introuvable.", "NOT_FOUND");
    if (!CONFIRMABLE.includes(order.status)) {
      throw new OrderError(
        `Commande « ${ORDER_STATUS_META[order.status].label} » : la confirmation n'est plus possible.`,
        "LOCKED",
      );
    }

    await tx.confirmationAttempt.create({
      data: { orderId, businessId, userId: actorId, channel: input.channel ?? "MANUAL", outcome, notes: notes || null },
    });

    const label = CONFIRMATION_META[outcome].label;
    const until = outcome === "POSTPONED" ? (input.postponedUntil ?? null) : null;
    await tx.orderEvent.create({
      data: {
        orderId,
        businessId,
        type: "CONFIRMATION",
        message: `Confirmation : ${label}${notes ? ` — ${notes}` : ""}`,
        actorId,
        actorName,
      },
    });

    if (outcome === "CONFIRMED" && (order.status === "NEW" || order.status === "PENDING_CONFIRMATION")) {
      await applyOrderStatus(tx, { businessId, orderId, toStatus: "CONFIRMED", actorId, actorName });
    } else if (outcome === "CANCELLED_BY_CUSTOMER") {
      await applyOrderStatus(tx, { businessId, orderId, toStatus: "CANCELLED", actorId, actorName, note: "Annulée par le client" });
    }
    await tx.order.update({ where: { id: orderId }, data: { confirmationStatus: outcome, postponedUntil: until } });

    await logActivity(tx, {
      businessId,
      actorId,
      actorName,
      action: "order.confirmation",
      entityType: "Order",
      entityId: orderId,
      metadata: { outcome },
    });
  });
}

export async function addOrderNote(input: {
  businessId: string;
  orderId: string;
  message: string;
  actorId: string;
  actorName: string;
}): Promise<void> {
  const order = await prisma.order.findFirst({ where: { id: input.orderId, businessId: input.businessId }, select: { id: true } });
  if (!order) throw new OrderError("Commande introuvable.", "NOT_FOUND");
  await prisma.orderEvent.create({
    data: {
      orderId: input.orderId,
      businessId: input.businessId,
      type: "NOTE",
      message: input.message.trim().slice(0, 2000),
      actorId: input.actorId,
      actorName: input.actorName,
    },
  });
}

/** What the carrier really charged, once known. Null goes back to the estimate. */
export async function setDeliveryCost(input: {
  businessId: string;
  orderId: string;
  cost: number | null;
  actorId: string;
  actorName: string;
}): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const { count } = await tx.order.updateMany({
      where: { id: input.orderId, businessId: input.businessId, status: { in: ["DELIVERED", "RETURNED"] } },
      data: { deliveryCost: input.cost },
    });
    if (count === 0) throw new OrderError("Le coût se saisit une fois le colis livré ou retourné.", "LOCKED");
    const order = await tx.order.findUniqueOrThrow({ where: { id: input.orderId }, select: { currency: true } });
    await tx.orderEvent.create({
      data: {
        orderId: input.orderId,
        businessId: input.businessId,
        type: "PAYMENT",
        message:
          input.cost === null
            ? "Coût de livraison réel retiré"
            : `Coût de livraison réel : ${formatMoney(input.cost, order.currency)}`,
        actorId: input.actorId,
        actorName: input.actorName,
      },
    });
  });
}

export async function deleteOrder(input: { businessId: string; orderId: string; actorId: string; actorName: string }) {
  await prisma.$transaction(async (tx) => {
    const order = await tx.order.findFirst({
      where: { id: input.orderId, businessId: input.businessId },
      select: { id: true, reference: true, status: true, codRemittanceId: true, createdAt: true },
    });
    if (!order) throw new OrderError("Commande introuvable.", "NOT_FOUND");
    if (order.codRemittanceId) {
      throw new OrderError("Cette commande fait partie d'un versement transporteur : supprimez d'abord le versement.", "LOCKED");
    }

    // Delivered goods are gone: only an order still holding its parcel gives stock back.
    if (order.status !== "DELIVERED") {
      await releaseOrderStock(
        tx,
        { businessId: input.businessId, orderId: order.id, reference: order.reference, actorName: input.actorName },
        "ORDER_DELETED",
      );
    }
    await tx.confirmationAttempt.deleteMany({ where: { orderId: order.id, businessId: input.businessId } });
    await tx.order.delete({ where: { id: order.id } });
    // Keeps the order in the monthly quota: deleting must not give room for new ones.
    await tx.deletedOrder.create({
      data: { businessId: input.businessId, reference: order.reference, orderCreatedAt: order.createdAt },
    });
    await logActivity(tx, {
      businessId: input.businessId,
      actorId: input.actorId,
      actorName: input.actorName,
      action: "order.deleted",
      entityType: "Order",
      entityId: order.id,
      metadata: { reference: order.reference },
    });
  });
}
