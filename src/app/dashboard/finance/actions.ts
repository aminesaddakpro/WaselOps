"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requirePermissionApi } from "@/lib/auth/context";
import { OrderError } from "@/lib/domain/orders";
import { logActivity } from "@/lib/domain/records";
import { deleteRemittance, recordRemittance } from "@/lib/domain/remittances";
import { formatMoney, parseMoneyStrict } from "@/lib/money";
import { businessDayKey, businessDayStart } from "@/lib/utils";
import { expenseSchema, fieldErrors } from "@/lib/validation";

export type ExpenseState = { ok: boolean; message?: string; errors?: Record<string, string> };

/**
 * A date typed in a form becomes noon of that business day, so it stays on the same calendar day in
 * every report. Future dates are refused: they would silently fall outside every period.
 */
function parsePastDay(input: string): Date | null {
  const start = businessDayStart(input);
  if (!start || input > businessDayKey(new Date())) return null;
  return new Date(start.getTime() + 12 * 3_600_000);
}

export async function createExpenseAction(_prev: ExpenseState, formData: FormData): Promise<ExpenseState> {
  const ctx = await requirePermissionApi("finance:write");
  const parsed = expenseSchema.safeParse({
    category: formData.get("category"),
    amount: parseMoneyStrict(String(formData.get("amount") ?? "")) ?? 0,
    note: formData.get("note") ?? "",
    incurredAt: formData.get("incurredAt"),
    orderId: formData.get("orderId") || null,
  });
  if (!parsed.success) return { ok: false, message: "Vérifiez les champs.", errors: fieldErrors(parsed.error) };
  const { category, amount, note, orderId } = parsed.data;

  const incurredAt = parsePastDay(parsed.data.incurredAt);
  if (!incurredAt) return { ok: false, message: "Date invalide.", errors: { incurredAt: "Choisissez une date passée ou aujourd'hui" } };

  if (orderId) {
    const order = await prisma.order.findFirst({ where: { id: orderId, businessId: ctx.business.id }, select: { id: true } });
    if (!order) return { ok: false, message: "Commande invalide." };
  }

  const expense = await prisma.expense.create({
    data: { businessId: ctx.business.id, category, amount, currency: ctx.business.currency, note: note || null, incurredAt, orderId: orderId || null },
  });
  await logActivity(prisma, {
    businessId: ctx.business.id,
    actorId: ctx.user.id,
    actorName: ctx.user.name,
    action: "expense.created",
    entityType: "Expense",
    entityId: expense.id,
    metadata: { category, amount },
  });

  revalidatePath("/dashboard", "layout");
  return { ok: true, message: "Dépense enregistrée." };
}

export async function deleteExpenseAction(id: string): Promise<ExpenseState> {
  const ctx = await requirePermissionApi("finance:write");
  const { count } = await prisma.expense.deleteMany({ where: { id, businessId: ctx.business.id } });
  if (count === 0) return { ok: false, message: "Dépense introuvable." };
  await logActivity(prisma, {
    businessId: ctx.business.id,
    actorId: ctx.user.id,
    actorName: ctx.user.name,
    action: "expense.deleted",
    entityType: "Expense",
    entityId: id,
  });
  revalidatePath("/dashboard", "layout");
  return { ok: true, message: "Dépense supprimée." };
}

export async function recordRemittanceAction(input: {
  orderIds: string[];
  receivedAmount: string;
  receivedAt: string;
  reference?: string;
  note?: string;
}): Promise<ExpenseState> {
  const ctx = await requirePermissionApi("finance:write");
  if (!Array.isArray(input.orderIds) || input.orderIds.length === 0 || input.orderIds.length > 1000) {
    return { ok: false, message: "Sélectionnez entre 1 et 1000 commandes." };
  }
  const receivedAmount = parseMoneyStrict(input.receivedAmount);
  if (receivedAmount === null || receivedAmount < 0 || receivedAmount > 1_000_000_000) {
    return { ok: false, message: "Montant reçu invalide.", errors: { receivedAmount: "Montant invalide" } };
  }
  const receivedAt = parsePastDay(input.receivedAt);
  if (!receivedAt) return { ok: false, message: "Date invalide.", errors: { receivedAt: "Choisissez une date passée ou aujourd'hui" } };

  try {
    const remittance = await recordRemittance({
      businessId: ctx.business.id,
      actorId: ctx.user.id,
      actorName: ctx.user.name,
      orderIds: input.orderIds,
      receivedAmount,
      receivedAt,
      reference: input.reference?.trim().slice(0, 80),
      note: input.note?.trim().slice(0, 500),
    });
    revalidatePath("/dashboard", "layout");
    const gap = remittance.expectedAmount - remittance.receivedAmount;
    return {
      ok: true,
      message:
        gap === 0
          ? "Versement enregistré."
          : `Versement enregistré. Écart de ${formatMoney(Math.abs(gap), ctx.business.currency)} avec le montant attendu.`,
    };
  } catch (error) {
    if (error instanceof OrderError) return { ok: false, message: error.message };
    console.error("[recordRemittanceAction]", error);
    return { ok: false, message: "Impossible d'enregistrer le versement." };
  }
}

export async function deleteRemittanceAction(remittanceId: string): Promise<ExpenseState> {
  const ctx = await requirePermissionApi("finance:write");
  try {
    await deleteRemittance({ businessId: ctx.business.id, remittanceId, actorId: ctx.user.id, actorName: ctx.user.name });
    revalidatePath("/dashboard", "layout");
    return { ok: true, message: "Versement annulé : ses commandes sont à nouveau à recevoir." };
  } catch (error) {
    if (error instanceof OrderError) return { ok: false, message: error.message };
    console.error("[deleteRemittanceAction]", error);
    return { ok: false, message: "Impossible d'annuler le versement." };
  }
}
