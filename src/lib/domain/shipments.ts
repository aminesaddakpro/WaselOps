import "server-only";
import type { OrderStatus, Prisma, ShipmentStatus } from "@prisma/client";
import { prisma } from "@/lib/db";
import { decryptJson } from "@/lib/crypto";
import { getAdapter } from "@/lib/integrations/delivery/registry";
import { ProviderNotConfiguredError, type ProviderCredentials } from "@/lib/integrations/delivery/types";
import { ORDER_STATUS_META } from "@/lib/domain/order-status";
import { applyOrderStatus } from "@/lib/domain/orders";
import { logActivity, notifyBusinessMembers } from "@/lib/domain/records";

export class ShipmentError extends Error {}

/**
 * Create a shipment for an order through its configured provider adapter. The order must be at
 * least CONFIRMED; the shipment moves the order to READY_FOR_SHIPMENT (if allowed) so the two
 * records never drift.
 */
export async function createShipmentForOrder(input: {
  businessId: string;
  orderId: string;
  configId: string;
  actorId: string;
  actorName: string;
}) {
  const config = await prisma.deliveryConfiguration.findFirst({
    where: { id: input.configId, businessId: input.businessId, isActive: true },
    include: { provider: true },
  });
  if (!config) throw new ShipmentError("Transporteur introuvable pour cette boutique.");

  const order = await prisma.order.findFirst({
    where: { id: input.orderId, businessId: input.businessId },
    include: { customer: true },
  });
  if (!order) throw new ShipmentError("Commande introuvable.");
  if (order.status !== "CONFIRMED" && order.status !== "READY_FOR_SHIPMENT") {
    throw new ShipmentError(
      ["NEW", "PENDING_CONFIRMATION"].includes(order.status)
        ? "Confirmez d'abord la commande avec le client avant de créer l'expédition."
        : `Commande « ${ORDER_STATUS_META[order.status].label} » : impossible de créer une expédition.`,
    );
  }

  const adapter = getAdapter(config.provider.key);
  if (!adapter) throw new ShipmentError("Ce transporteur n'est pas disponible.");

  let credentials: ProviderCredentials | null = null;
  if (config.credentialsCipher) {
    try {
      credentials = decryptJson<ProviderCredentials>(config.credentialsCipher);
    } catch {
      throw new ShipmentError("Les identifiants du transporteur sont illisibles. Reconfigurez-les.");
    }
  }
  if (!adapter.isConfigured(credentials)) {
    throw new ShipmentError(
      `${adapter.name} n'est pas configuré. Ajoutez vos identifiants ou choisissez le mode démo / manuel.`,
    );
  }

  const existing = await prisma.shipment.findFirst({
    where: { orderId: order.id, businessId: input.businessId, status: { notIn: ["CANCELLED", "RETURNED"] } },
  });
  if (existing) {
    throw new ShipmentError("Une expédition existe déjà pour cette commande.");
  }

  let result;
  try {
    result = await adapter.createShipment(
      {
        orderReference: order.reference,
        customerName: order.customer.name,
        customerPhone: order.customer.phone,
        city: order.city,
        address: order.address,
        codAmount: order.codAmount,
      },
      credentials,
    );
  } catch (error) {
    if (error instanceof ProviderNotConfiguredError) throw new ShipmentError(error.message);
    throw new ShipmentError((error as Error).message || "Le transporteur a refusé la demande.");
  }

  const shipment = await prisma.$transaction(async (tx) => {
    const created = await tx.shipment.create({
      data: {
        businessId: input.businessId,
        orderId: order.id,
        configId: config.id,
        providerKey: config.provider.key,
        providerName: adapter.name,
        trackingNumber: result.trackingNumber || null,
        externalId: result.externalId,
        status: result.status,
        isDemo: result.isDemo,
        lastEventAt: new Date(),
        events: {
          create: result.events.map((e) => ({
            status: e.status,
            message: e.message,
            location: e.location ?? null,
            occurredAt: e.occurredAt,
          })),
        },
      },
    });

    await tx.order.update({
      where: { id: order.id },
      data: {
        deliveryConfigId: config.id,
        trackingNumber: result.trackingNumber || null,
      },
    });
    if (order.status === "CONFIRMED") {
      await applyOrderStatus(tx, {
        businessId: input.businessId,
        orderId: order.id,
        toStatus: "READY_FOR_SHIPMENT",
        actorId: input.actorId,
        actorName: input.actorName,
      });
    }

    await tx.orderEvent.create({
      data: {
        orderId: order.id,
        businessId: input.businessId,
        type: "SHIPMENT",
        message: `Expédition créée chez ${adapter.name}${result.trackingNumber ? ` · ${result.trackingNumber}` : ""}${result.isDemo ? " (mode démo)" : ""}`,
        actorId: input.actorId,
        actorName: input.actorName,
      },
    });

    await logActivity(tx, {
      businessId: input.businessId,
      actorId: input.actorId,
      actorName: input.actorName,
      action: "shipment.created",
      entityType: "Shipment",
      entityId: created.id,
      metadata: { order: order.reference, provider: adapter.key, isDemo: result.isDemo },
    });

    await notifyBusinessMembers(tx, input.businessId, {
      type: "shipment.created",
      title: `Expédition créée · ${order.reference}`,
      body: `${adapter.name}${result.isDemo ? " (démo)" : ""}`,
      link: `/dashboard/orders/${order.id}`,
      excludeUserId: input.actorId,
      permission: "delivery:read",
    });

    return created;
  });

  return { shipment, isDemo: result.isDemo };
}

/**
 * Poll the provider for the latest state and append the events we do not have yet. An event is
 * identified by its status, message and minute, so repeated syncs are idempotent.
 */
export async function syncShipment(input: {
  businessId: string;
  shipmentId: string;
  actorId: string;
  actorName: string;
}) {
  const shipment = await prisma.shipment.findFirst({
    where: { id: input.shipmentId, businessId: input.businessId },
    include: { config: true, order: true, events: true },
  });
  if (!shipment) throw new ShipmentError("Expédition introuvable.");

  const adapter = getAdapter(shipment.providerKey);
  if (!adapter) throw new ShipmentError("Transporteur indisponible.");
  if (!adapter.capabilities.tracking) {
    throw new ShipmentError("Ce transporteur ne propose pas de suivi automatique. Mettez à jour le statut manuellement.");
  }
  if (!shipment.trackingNumber) throw new ShipmentError("Aucun numéro de suivi à synchroniser.");

  let credentials: ProviderCredentials | null = null;
  if (shipment.config?.credentialsCipher) {
    try {
      credentials = decryptJson<ProviderCredentials>(shipment.config.credentialsCipher);
    } catch {
      throw new ShipmentError("Les identifiants du transporteur sont illisibles. Reconfigurez-les.");
    }
  }
  if (["DELIVERED", "RETURNED", "CANCELLED"].includes(shipment.status)) {
    throw new ShipmentError("Ce colis est clôturé : il n'y a plus rien à synchroniser.");
  }

  const state = await adapter.getShipmentState(shipment.trackingNumber, credentials, { createdAt: shipment.createdAt });
  if (!state) throw new ShipmentError("Le transporteur n'a renvoyé aucun état pour ce colis.");

  const identity = (e: { status: ShipmentStatus; message: string; occurredAt: Date }) =>
    `${e.status}|${e.message}|${Math.floor(e.occurredAt.getTime() / 60_000)}`;
  const known = new Set(shipment.events.map(identity));
  const fresh = state.events.filter((e) => !known.has(identity(e)));

  await prisma.$transaction(async (tx) => {
    if (fresh.length > 0) {
      await tx.shipmentEvent.createMany({
        data: fresh.map((e) => ({
          shipmentId: shipment.id,
          status: e.status,
          message: e.message,
          location: e.location ?? null,
          occurredAt: e.occurredAt,
        })),
      });
    }
    await tx.shipment.update({
      where: { id: shipment.id },
      data: { status: state.status, lastEventAt: new Date() },
    });

    await projectOntoOrder(tx, {
      businessId: input.businessId,
      orderId: shipment.orderId,
      from: shipment.order.status,
      status: state.status,
      actorId: input.actorId,
      actorName: input.actorName,
    });

    await logActivity(tx, {
      businessId: input.businessId,
      actorId: input.actorId,
      actorName: input.actorName,
      action: "shipment.synced",
      entityType: "Shipment",
      entityId: shipment.id,
      metadata: { newEvents: fresh.length, status: state.status },
    });
  });

  return { newEvents: fresh.length, status: state.status };
}

const FORWARD: Partial<Record<OrderStatus, OrderStatus[]>> = {
  READY_FOR_SHIPMENT: ["SHIPPED", "IN_TRANSIT", "OUT_FOR_DELIVERY", "DELIVERED", "RETURNED", "FAILED_DELIVERY"],
  SHIPPED: ["IN_TRANSIT", "OUT_FOR_DELIVERY", "DELIVERED", "RETURNED", "FAILED_DELIVERY"],
  IN_TRANSIT: ["OUT_FOR_DELIVERY", "DELIVERED", "RETURNED", "FAILED_DELIVERY"],
  OUT_FOR_DELIVERY: ["DELIVERED", "RETURNED", "FAILED_DELIVERY"],
  FAILED_DELIVERY: ["OUT_FOR_DELIVERY", "DELIVERED", "RETURNED"],
};

/** Move the order forward to match what the carrier reports; never backwards. */
async function projectOntoOrder(
  tx: Prisma.TransactionClient,
  input: { businessId: string; orderId: string; from: OrderStatus; status: ShipmentStatus; actorId: string; actorName: string },
) {
  const projected = orderStatusForShipment(input.status);
  if (!projected || !FORWARD[input.from]?.includes(projected)) return;
  await applyOrderStatus(tx, {
    businessId: input.businessId,
    orderId: input.orderId,
    toStatus: projected,
    actorId: input.actorId,
    actorName: input.actorName,
    note: `Mise à jour transporteur : ${ORDER_STATUS_META[projected].label}`,
    carrierUpdate: true,
  });
}

/** Statuses a seller may set by hand on a shipment. */
export const MANUAL_SHIPMENT_STATUSES: ShipmentStatus[] = ["PICKED_UP", "IN_TRANSIT", "OUT_FOR_DELIVERY", "DELIVERED", "RETURNED", "FAILED"];

export async function setShipmentStatus(input: {
  businessId: string;
  shipmentId: string;
  status: ShipmentStatus;
  message?: string;
  actorId: string;
  actorName: string;
}) {
  if (!MANUAL_SHIPMENT_STATUSES.includes(input.status)) throw new ShipmentError("Statut d'expédition invalide.");
  await prisma.$transaction(async (tx) => {
    const shipment = await tx.shipment.findFirst({
      where: { id: input.shipmentId, businessId: input.businessId },
      include: { order: { select: { status: true } } },
    });
    if (!shipment) throw new ShipmentError("Expédition introuvable.");
    if (["DELIVERED", "RETURNED", "CANCELLED"].includes(shipment.status)) throw new ShipmentError("Ce colis est déjà clôturé.");
    const now = new Date();
    await tx.shipment.update({
      where: { id: shipment.id },
      data: {
        status: input.status,
        lastEventAt: now,
        events: { create: { status: input.status, message: input.message?.slice(0, 300) || "Mise à jour manuelle", occurredAt: now } },
      },
    });
    await projectOntoOrder(tx, { ...input, orderId: shipment.orderId, from: shipment.order.status });
    await logActivity(tx, {
      businessId: input.businessId,
      actorId: input.actorId,
      actorName: input.actorName,
      action: "shipment.status_updated",
      entityType: "Shipment",
      entityId: shipment.id,
      metadata: { status: input.status },
    });
  });
}

/** Cancel a parcel that has not been picked up, so the order can be edited or sent with another carrier. */
export async function cancelShipment(input: { businessId: string; shipmentId: string; actorId: string; actorName: string }) {
  const shipment = await prisma.shipment.findFirst({
    where: { id: input.shipmentId, businessId: input.businessId },
    include: { config: true },
  });
  if (!shipment) throw new ShipmentError("Expédition introuvable.");
  if (shipment.status !== "PENDING" && shipment.status !== "CREATED") {
    throw new ShipmentError("Le transporteur a déjà pris ce colis en charge : il ne peut plus être annulé ici.");
  }

  const adapter = getAdapter(shipment.providerKey);
  if (adapter?.cancelShipment) {
    let credentials: ProviderCredentials | null = null;
    try {
      if (shipment.config?.credentialsCipher) credentials = decryptJson<ProviderCredentials>(shipment.config.credentialsCipher);
    } catch {
      throw new ShipmentError("Les identifiants du transporteur sont illisibles. Reconfigurez-les.");
    }
    const accepted = await adapter.cancelShipment(shipment.trackingNumber ?? "", credentials).catch(() => false);
    if (!accepted) throw new ShipmentError("Le transporteur a refusé l'annulation.");
  }

  await prisma.$transaction(async (tx) => {
    const now = new Date();
    const { count } = await tx.shipment.updateMany({
      where: { id: shipment.id, status: shipment.status },
      data: { status: "CANCELLED", lastEventAt: now },
    });
    if (count === 0) throw new ShipmentError("L'expédition vient de changer. Rechargez la page.");
    await tx.shipmentEvent.create({
      data: { shipmentId: shipment.id, status: "CANCELLED", message: "Expédition annulée par le vendeur", occurredAt: now },
    });
    await tx.order.updateMany({ where: { id: shipment.orderId, businessId: input.businessId }, data: { trackingNumber: null } });
    await tx.orderEvent.create({
      data: {
        orderId: shipment.orderId,
        businessId: input.businessId,
        type: "SHIPMENT",
        message: `Expédition annulée chez ${shipment.providerName}`,
        actorId: input.actorId,
        actorName: input.actorName,
      },
    });
    await logActivity(tx, {
      businessId: input.businessId,
      actorId: input.actorId,
      actorName: input.actorName,
      action: "shipment.cancelled",
      entityType: "Shipment",
      entityId: shipment.id,
    });
  });
}

function orderStatusForShipment(status: ShipmentStatus): OrderStatus | null {
  switch (status) {
    case "PICKED_UP":
      return "SHIPPED";
    case "IN_TRANSIT":
      return "IN_TRANSIT";
    case "OUT_FOR_DELIVERY":
      return "OUT_FOR_DELIVERY";
    case "DELIVERED":
      return "DELIVERED";
    case "RETURNED":
      return "RETURNED";
    case "FAILED":
      return "FAILED_DELIVERY";
    default:
      return null;
  }
}
