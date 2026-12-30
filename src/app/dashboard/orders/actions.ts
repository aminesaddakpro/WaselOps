"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { can, requirePermissionApi, type AuthContext } from "@/lib/auth/context";
import { isConfirmationStatus, isOrderStatus } from "@/lib/domain/order-status";
import {
  addOrderNote,
  applyOrderStatus,
  changeOrderStatus,
  createOrder,
  deleteOrder,
  OrderError,
  recordConfirmation,
  setDeliveryCost,
  updateOrder,
} from "@/lib/domain/orders";
import { customerRisk, type CustomerRisk } from "@/lib/domain/risk";
import type { Shortage } from "@/lib/domain/stock";
import { LimitError } from "@/lib/domain/usage";
import { confirmationMessage } from "@/lib/confirmation-message";
import { getMessagingAdapter, type MessageChannel } from "@/lib/integrations/messaging";
import { formatMoney, parseMoneyInput, parseMoneyStrict } from "@/lib/money";
import { phoneVariants, toE164 } from "@/lib/phone";
import { getCustomerHistory } from "@/lib/queries/orders";
import { businessDayStart } from "@/lib/utils";
import { fieldErrors, orderSchema } from "@/lib/validation";

export type FormState = {
  ok: boolean;
  message?: string;
  errors?: Record<string, string>;
  orderId?: string;
  /** The action succeeded but the user should know something (stock shortage). */
  warning?: string;
};

function parseOrderForm(formData: FormData) {
  let items: unknown = [];
  try {
    items = JSON.parse(String(formData.get("items") ?? "[]"));
  } catch {
    items = [];
  }
  return orderSchema.safeParse({
    customerName: formData.get("customerName"),
    customerPhone: formData.get("customerPhone"),
    customerEmail: formData.get("customerEmail") ?? "",
    city: formData.get("city"),
    address: formData.get("address") ?? "",
    notes: formData.get("notes") ?? "",
    internalNotes: formData.get("internalNotes") ?? "",
    source: formData.get("source") ?? "MANUAL",
    // Typed in dirhams, stored in centimes. Item prices are already in centimes in `items`.
    shippingFee: parseMoneyInput(String(formData.get("shippingFee") ?? "")),
    discount: parseMoneyInput(String(formData.get("discount") ?? "")),
    deliveryConfigId: formData.get("deliveryConfigId") || null,
    status: formData.get("status") ?? "NEW",
    items,
  });
}

function failure(scope: string, error: unknown, fallback: string): FormState {
  if (error instanceof OrderError || error instanceof LimitError) return { ok: false, message: error.message };
  console.error(`[${scope}]`, error);
  return { ok: false, message: fallback };
}

function shortageWarning(shortages: Shortage[]): string | undefined {
  if (shortages.length === 0) return undefined;
  return `Stock insuffisant pour ${shortages.map((s) => `${s.name} (${s.taken} disponible sur ${s.requested})`).join(", ")}.`;
}

/** An order touches the lists, the counters in the shell, the finances and the stock. */
function refreshOrders() {
  revalidatePath("/dashboard", "layout");
}

const actor = (ctx: AuthContext) => ({ businessId: ctx.business.id, actorId: ctx.user.id, actorName: ctx.user.name });

export async function createOrderAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await requirePermissionApi("orders:write");
  const parsed = parseOrderForm(formData);
  if (!parsed.success) return { ok: false, message: "Corrigez les champs signalés.", errors: fieldErrors(parsed.error) };

  try {
    const { order, shortages } = await createOrder({ ...actor(ctx), data: parsed.data });
    refreshOrders();
    return { ok: true, orderId: order.id, warning: shortageWarning(shortages) };
  } catch (error) {
    return failure("createOrderAction", error, "Impossible de créer la commande. Réessayez.");
  }
}

export async function updateOrderAction(orderId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await requirePermissionApi("orders:write");
  const parsed = parseOrderForm(formData);
  if (!parsed.success) return { ok: false, message: "Corrigez les champs signalés.", errors: fieldErrors(parsed.error) };

  try {
    const { shortages } = await updateOrder({ ...actor(ctx), orderId, data: parsed.data });
    refreshOrders();
    return { ok: true, orderId, warning: shortageWarning(shortages) };
  } catch (error) {
    return failure("updateOrderAction", error, "Impossible d'enregistrer les modifications.");
  }
}

export async function changeStatusAction(orderId: string, status: string, note?: string): Promise<FormState> {
  const ctx = await requirePermissionApi("orders:write");
  if (!isOrderStatus(status)) return { ok: false, message: "Statut inconnu." };
  try {
    await changeOrderStatus({
      ...actor(ctx),
      orderId,
      toStatus: status,
      note: note?.trim().slice(0, 500) || undefined,
      allowCorrection: can(ctx, "orders:correct"),
    });
    refreshOrders();
    return { ok: true, message: "Statut mis à jour." };
  } catch (error) {
    return failure("changeStatusAction", error, "Impossible de changer le statut.");
  }
}

export async function bulkStatusAction(orderIds: string[], status: string): Promise<FormState> {
  const ctx = await requirePermissionApi("orders:write");
  if (!isOrderStatus(status)) return { ok: false, message: "Statut inconnu." };
  if (orderIds.length === 0) return { ok: false, message: "Aucune commande sélectionnée." };
  if (orderIds.length > 200) return { ok: false, message: "Maximum 200 commandes par action groupée." };

  let updated = 0;
  let skipped = 0;
  for (const orderId of new Set(orderIds)) {
    try {
      await changeOrderStatus({ ...actor(ctx), orderId, toStatus: status, note: undefined });
      updated += 1;
    } catch (error) {
      if (!(error instanceof OrderError)) console.error("[bulkStatusAction]", error);
      skipped += 1;
    }
  }
  refreshOrders();
  if (updated === 0) return { ok: false, message: "Aucune commande ne pouvait passer à ce statut." };
  return {
    ok: true,
    message: `${updated} commande(s) mise(s) à jour${skipped ? `, ${skipped} ignorée(s) (statut incompatible)` : ""}.`,
  };
}

export async function confirmationAction(
  orderId: string,
  outcome: string,
  notes?: string,
  /** Business day ("2026-12-31") on which a postponed customer should be called again. */
  callbackDay?: string,
): Promise<FormState> {
  const ctx = await requirePermissionApi("orders:confirm");
  if (!isConfirmationStatus(outcome) || outcome === "UNCONFIRMED") return { ok: false, message: "Résultat inconnu." };
  try {
    await recordConfirmation({
      ...actor(ctx),
      orderId,
      outcome,
      notes: notes?.trim().slice(0, 500),
      channel: "CALL",
      postponedUntil: callbackDay ? businessDayStart(callbackDay) : null,
    });
    refreshOrders();
    return { ok: true, message: "Confirmation enregistrée." };
  } catch (error) {
    return failure("confirmationAction", error, "Impossible d'enregistrer la confirmation.");
  }
}

/** Send the confirmation request through the configured provider. Never marks the order confirmed. */
export async function sendConfirmationMessageAction(orderId: string, channel: MessageChannel): Promise<FormState> {
  const ctx = await requirePermissionApi("orders:confirm");
  if (channel !== "WHATSAPP" && channel !== "SMS") return { ok: false, message: "Canal inconnu." };
  const order = await prisma.order.findFirst({
    where: { id: orderId, businessId: ctx.business.id },
    select: { reference: true, status: true, codAmount: true, currency: true, customer: { select: { name: true, phone: true } } },
  });
  if (!order) return { ok: false, message: "Commande introuvable." };

  const label = channel === "SMS" ? "SMS" : "WhatsApp";
  const adapter = getMessagingAdapter(channel);
  if (!adapter.isConfigured()) return { ok: false, message: `${label} n'est pas configuré sur ce serveur.` };
  const to = toE164(order.customer.phone);
  if (!to) return { ok: false, message: "Le numéro du client n'est pas valide." };

  const result = await adapter.send({
    channel,
    to,
    body: confirmationMessage({
      customerName: order.customer.name,
      businessName: ctx.business.name,
      reference: order.reference,
      total: formatMoney(order.codAmount, order.currency),
    }),
  });
  if (!result.ok) {
    console.error("[sendConfirmationMessageAction]", result.error);
    return { ok: false, message: `${label} a refusé l'envoi. Appelez le client ou réessayez.` };
  }

  await prisma.$transaction(async (tx) => {
    await tx.orderEvent.create({
      data: {
        orderId,
        businessId: ctx.business.id,
        type: "CONFIRMATION",
        message: `Demande de confirmation envoyée par ${label}`,
        actorId: ctx.user.id,
        actorName: ctx.user.name,
      },
    });
    if (order.status === "NEW") await applyOrderStatus(tx, { ...actor(ctx), orderId, toStatus: "PENDING_CONFIRMATION" });
  });
  refreshOrders();
  return { ok: true, message: `Message ${label} envoyé.` };
}

export async function addNoteAction(orderId: string, message: string): Promise<FormState> {
  const ctx = await requirePermissionApi("orders:write");
  if (!message.trim()) return { ok: false, message: "Note vide." };
  try {
    await addOrderNote({ ...actor(ctx), orderId, message });
    revalidatePath(`/dashboard/orders/${orderId}`);
    return { ok: true, message: "Note ajoutée." };
  } catch (error) {
    return failure("addNoteAction", error, "Impossible d'ajouter la note.");
  }
}

export async function deleteOrderAction(orderId: string): Promise<FormState> {
  const ctx = await requirePermissionApi("orders:delete");
  try {
    await deleteOrder({ ...actor(ctx), orderId });
    refreshOrders();
    return { ok: true, message: "Commande supprimée." };
  } catch (error) {
    return failure("deleteOrderAction", error, "Impossible de supprimer la commande.");
  }
}

/** Correct what the carrier really charged for a finished parcel. Empty = back to the estimate. */
export async function setDeliveryCostAction(orderId: string, input: string): Promise<FormState> {
  const ctx = await requirePermissionApi("finance:write");
  const cost = input.trim() === "" ? null : parseMoneyStrict(input);
  if (input.trim() !== "" && (cost === null || cost < 0 || cost > 10_000_000)) return { ok: false, message: "Montant invalide." };
  try {
    await setDeliveryCost({ ...actor(ctx), orderId, cost });
    refreshOrders();
    return { ok: true, message: "Coût de livraison enregistré." };
  } catch (error) {
    return failure("setDeliveryCostAction", error, "Impossible d'enregistrer le coût.");
  }
}

export type CustomerLookup = { name: string; city: string; address: string | null; risk: CustomerRisk } | null;

/** Who is behind this number? Lets the seller spot a serial refuser before taking the order. */
export async function lookupCustomerAction(phone: string): Promise<CustomerLookup> {
  const ctx = await requirePermissionApi("orders:write");
  if (phone.replace(/\D/g, "").length < 9 || phone.length > 25) return null;
  const customer = await prisma.customer.findFirst({
    where: { businessId: ctx.business.id, phone: { in: phoneVariants(phone) } },
    select: { id: true, name: true, city: true, address: true, isBlacklisted: true },
  });
  if (!customer) return null;
  const history = (await getCustomerHistory(ctx.business.id, [customer.id])).get(customer.id) ?? { delivered: 0, returned: 0 };
  return {
    name: customer.name,
    city: customer.city,
    address: customer.address,
    risk: customerRisk({ ...history, isBlacklisted: customer.isBlacklisted }),
  };
}
