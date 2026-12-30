"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requirePlatformAdmin } from "@/lib/auth/context";
import { logActivity } from "@/lib/domain/records";
import { TICKET_STATUSES } from "@/lib/domain/tickets";

export type AdminState = { ok: boolean; message?: string };

async function audit(adminId: string, action: string, targetType: string, targetId: string | null, reason?: string, metadata?: Record<string, unknown>) {
  await prisma.adminAuditLog.create({
    data: {
      adminUserId: adminId,
      action,
      targetType,
      targetId,
      reason: reason ?? null,
      metadata: metadata as never,
    },
  });
}

export async function setBusinessSuspensionAction(businessId: string, suspend: boolean, reason: string): Promise<AdminState> {
  const admin = await requirePlatformAdmin();
  if (suspend && reason.trim().length < 4) return { ok: false, message: "Un motif est requis pour suspendre un compte." };

  const business = await prisma.business.findUnique({ where: { id: businessId }, select: { name: true } });
  if (!business) return { ok: false, message: "Boutique introuvable." };

  await prisma.business.update({
    where: { id: businessId },
    data: { isSuspended: suspend, suspendedReason: suspend ? reason.trim().slice(0, 400) : null },
  });
  await audit(admin.id, suspend ? "business.suspended" : "business.reactivated", "Business", businessId, reason);
  revalidatePath("/admin/businesses");
  revalidatePath("/admin");
  return { ok: true, message: suspend ? `« ${business.name} » suspendue.` : `« ${business.name} » réactivée.` };
}

export async function updatePlanAction(planId: string, _prev: AdminState, formData: FormData): Promise<AdminState> {
  const admin = await requirePlatformAdmin();
  const schema = z.object({
    name: z.string().trim().min(1).max(60),
    priceMonthly: z.coerce.number().min(0).max(1_000_000),
    priceYearly: z.coerce.number().min(0).max(10_000_000),
    orderLimit: z.coerce.number().int().min(-1).max(1_000_000),
    memberLimit: z.coerce
      .number()
      .int()
      .min(-1)
      .max(10_000)
      .refine((n) => n !== 0, "Au moins un utilisateur, ou -1 pour illimité."),
    isActive: z.boolean(),
    isPublic: z.boolean(),
  });
  const parsed = schema.safeParse({
    name: formData.get("name"),
    priceMonthly: formData.get("priceMonthly"),
    priceYearly: formData.get("priceYearly"),
    orderLimit: formData.get("orderLimit"),
    memberLimit: formData.get("memberLimit"),
    isActive: formData.get("isActive") === "on",
    isPublic: formData.get("isPublic") === "on",
  });
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Valeurs invalides." };

  await prisma.subscriptionPlan.update({
    where: { id: planId },
    data: {
      name: parsed.data.name,
      priceMonthly: Math.round(parsed.data.priceMonthly * 100),
      priceYearly: Math.round(parsed.data.priceYearly * 100),
      orderLimit: parsed.data.orderLimit,
      memberLimit: parsed.data.memberLimit,
      isActive: parsed.data.isActive,
      isPublic: parsed.data.isPublic,
    },
  });
  await audit(admin.id, "plan.updated", "SubscriptionPlan", planId, undefined, parsed.data);
  revalidatePath("/admin/plans");
  return { ok: true, message: "Plan mis à jour." };
}

export async function replyToTicketAction(ticketId: string, reply: string, status: string): Promise<AdminState> {
  const admin = await requirePlatformAdmin();
  if (!Object.hasOwn(TICKET_STATUSES, status)) return { ok: false, message: "Statut inconnu." };
  const text = reply.trim().slice(0, 4000);
  const ticket = await prisma.supportTicket.findUnique({ where: { id: ticketId } });
  if (!ticket) return { ok: false, message: "Ticket introuvable." };

  if (!text) {
    // Status change alone: the previous answer stays.
    await prisma.supportTicket.update({ where: { id: ticketId }, data: { status } });
    await audit(admin.id, "ticket.status_changed", "SupportTicket", ticketId, undefined, { status });
    revalidatePath("/admin/support");
    return { ok: true, message: `Ticket : ${TICKET_STATUSES[status].label.toLowerCase()}.` };
  }

  await prisma.supportTicket.update({
    where: { id: ticketId },
    data: { adminReply: text, repliedAt: new Date(), status },
  });
  await prisma.notification.create({
    data: {
      userId: ticket.userId,
      businessId: ticket.businessId,
      type: "support.replied",
      title: "Réponse du support",
      body: ticket.subject,
      link: "/dashboard/support",
    },
  });
  await audit(admin.id, "ticket.replied", "SupportTicket", ticketId, undefined, { status });
  revalidatePath("/admin/support");
  return { ok: true, message: "Réponse envoyée." };
}

export async function savePlatformSettingAction(key: string, value: unknown): Promise<AdminState> {
  const admin = await requirePlatformAdmin();
  await prisma.platformSetting.upsert({
    where: { key },
    update: { value: value as never },
    create: { key, value: value as never },
  });
  await audit(admin.id, "setting.updated", "PlatformSetting", key, undefined, { value });
  revalidatePath("/admin/settings");
  return { ok: true, message: "Paramètre enregistré." };
}

/** Admin-initiated activity trail for sensitive reads (e.g. viewing a business). */
export async function recordAdminViewAction(targetType: string, targetId: string): Promise<void> {
  const admin = await requirePlatformAdmin();
  await audit(admin.id, "record.viewed", targetType, targetId);
  await logActivity(prisma, {
    actorId: admin.id,
    actorName: admin.name,
    action: "admin.viewed",
    entityType: targetType,
    entityId: targetId,
    metadata: { via: "admin-panel" },
  });
}
