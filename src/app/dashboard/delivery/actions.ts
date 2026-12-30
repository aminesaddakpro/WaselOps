"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requirePermissionApi } from "@/lib/auth/context";
import { SHIPMENT_STATUS_META } from "@/lib/domain/order-status";
import { OrderError } from "@/lib/domain/orders";
import { logActivity } from "@/lib/domain/records";
import {
  cancelShipment,
  createShipmentForOrder,
  MANUAL_SHIPMENT_STATUSES,
  setShipmentStatus,
  ShipmentError,
  syncShipment,
} from "@/lib/domain/shipments";

export type DeliveryState = { ok: boolean; message?: string };

function failure(scope: string, error: unknown, fallback: string): DeliveryState {
  if (error instanceof ShipmentError || error instanceof OrderError) return { ok: false, message: error.message };
  console.error(`[${scope}]`, error);
  return { ok: false, message: fallback };
}

const refresh = () => revalidatePath("/dashboard", "layout");

export async function createShipmentAction(orderId: string, configId: string): Promise<DeliveryState> {
  const ctx = await requirePermissionApi("delivery:write");
  try {
    const res = await createShipmentForOrder({
      businessId: ctx.business.id,
      orderId,
      configId,
      actorId: ctx.user.id,
      actorName: ctx.user.name,
    });
    refresh();
    const tracking = res.shipment.trackingNumber ? ` · ${res.shipment.trackingNumber}` : "";
    return { ok: true, message: `Expédition ${res.isDemo ? "démo " : ""}créée${tracking}` };
  } catch (error) {
    return failure("createShipmentAction", error, "Impossible de créer l'expédition.");
  }
}

export async function syncShipmentAction(shipmentId: string): Promise<DeliveryState> {
  const ctx = await requirePermissionApi("delivery:write");
  try {
    const res = await syncShipment({ businessId: ctx.business.id, shipmentId, actorId: ctx.user.id, actorName: ctx.user.name });
    refresh();
    return {
      ok: true,
      message:
        res.newEvents > 0
          ? `Suivi mis à jour : ${SHIPMENT_STATUS_META[res.status].label}.`
          : `Aucune nouveauté : ${SHIPMENT_STATUS_META[res.status].label}.`,
    };
  } catch (error) {
    return failure("syncShipmentAction", error, "Synchronisation impossible.");
  }
}

export async function setShipmentStatusAction(shipmentId: string, status: string, message?: string): Promise<DeliveryState> {
  const ctx = await requirePermissionApi("delivery:write");
  const target = MANUAL_SHIPMENT_STATUSES.find((s) => s === status);
  if (!target) return { ok: false, message: "Statut d'expédition invalide." };
  try {
    await setShipmentStatus({
      businessId: ctx.business.id,
      shipmentId,
      status: target,
      message: message?.trim(),
      actorId: ctx.user.id,
      actorName: ctx.user.name,
    });
    refresh();
    return { ok: true, message: `Colis : ${SHIPMENT_STATUS_META[target].label}.` };
  } catch (error) {
    return failure("setShipmentStatusAction", error, "Impossible de mettre à jour le colis.");
  }
}

export async function cancelShipmentAction(shipmentId: string): Promise<DeliveryState> {
  const ctx = await requirePermissionApi("delivery:write");
  try {
    await cancelShipment({ businessId: ctx.business.id, shipmentId, actorId: ctx.user.id, actorName: ctx.user.name });
    refresh();
    return { ok: true, message: "Expédition annulée." };
  } catch (error) {
    return failure("cancelShipmentAction", error, "Impossible d'annuler l'expédition.");
  }
}

export async function updateTrackingAction(orderId: string, tracking: string): Promise<DeliveryState> {
  const ctx = await requirePermissionApi("delivery:write");
  const order = await prisma.order.findFirst({ where: { id: orderId, businessId: ctx.business.id }, select: { id: true } });
  if (!order) return { ok: false, message: "Commande introuvable." };

  const clean = tracking.trim().slice(0, 80);
  await prisma.$transaction(async (tx) => {
    await tx.order.update({ where: { id: orderId }, data: { trackingNumber: clean || null } });
    const shipment = await tx.shipment.findFirst({
      where: { orderId, businessId: ctx.business.id, status: { not: "CANCELLED" } },
      orderBy: { createdAt: "desc" },
    });
    if (shipment) await tx.shipment.update({ where: { id: shipment.id }, data: { trackingNumber: clean || null } });
    await tx.orderEvent.create({
      data: {
        orderId,
        businessId: ctx.business.id,
        type: "SHIPMENT",
        message: clean ? `Numéro de suivi enregistré : ${clean}` : "Numéro de suivi retiré",
        actorId: ctx.user.id,
        actorName: ctx.user.name,
      },
    });
    await logActivity(tx, {
      businessId: ctx.business.id,
      actorId: ctx.user.id,
      actorName: ctx.user.name,
      action: "shipment.tracking_updated",
      entityType: "Order",
      entityId: orderId,
      metadata: { tracking: clean },
    });
  });
  refresh();
  return { ok: true, message: clean ? "Numéro de suivi enregistré." : "Numéro de suivi retiré." };
}
