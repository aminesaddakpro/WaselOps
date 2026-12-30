"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requirePermissionApi } from "@/lib/auth/context";
import { logActivity, notifyBusinessMembers, nextInvoiceNumber } from "@/lib/domain/records";
import { isUnlimited } from "@/lib/domain/plans";
import { addMonths, assertCanAddMember, LimitError } from "@/lib/domain/usage";
import { getPaymentAdapter, billingMode } from "@/lib/integrations/payments";
import { ASSIGNABLE_ROLES, ROLE_LABELS } from "@/lib/auth/rbac";
import { teamInviteSchema, fieldErrors } from "@/lib/validation";
import { randomToken, sha256 } from "@/lib/crypto";
import { appUrl } from "@/lib/env";
import { sendEmail } from "@/lib/integrations/email";

export type BillingState = { ok: boolean; message?: string; errors?: Record<string, string> };

/**
 * Change plan. In test mode the change is recorded with a clearly labelled TEST payment — no
 * charge is simulated as a real payment and no gateway is contacted.
 */
export async function changePlanAction(planCode: string, cycle: "MONTHLY" | "ANNUAL"): Promise<BillingState> {
  const ctx = await requirePermissionApi("billing:manage");
  if (cycle !== "MONTHLY" && cycle !== "ANNUAL") return { ok: false, message: "Période de facturation inconnue." };
  const plan = await prisma.subscriptionPlan.findUnique({ where: { code: planCode } });
  if (!plan || !plan.isActive) return { ok: false, message: "Plan indisponible." };

  const subscription = await prisma.subscription.findUnique({ where: { businessId: ctx.business.id } });
  if (!subscription) return { ok: false, message: "Abonnement introuvable." };

  const isCurrentPlan = subscription.planId === plan.id;
  const isPaid = plan.priceMonthly > 0 || plan.priceYearly > 0;
  if (!plan.isPublic && !isCurrentPlan) return { ok: false, message: "Plan indisponible." };
  if (isCurrentPlan && (!isPaid || (cycle === subscription.billingCycle && subscription.currentPeriodEnd > new Date()))) {
    return { ok: false, message: `Le plan ${plan.name} est déjà actif.` };
  }

  const amount = cycle === "ANNUAL" ? plan.priceYearly : plan.priceMonthly;
  const adapter = getPaymentAdapter();
  const mode = billingMode();

  if (mode.mode === "live") {
    try {
      const checkout = await adapter.createCheckout({
        businessId: ctx.business.id,
        planCode: plan.code,
        amount,
        currency: "MAD",
        cycle,
        returnUrl: `${appUrl}/dashboard/billing`,
      });
      return {
        ok: true,
        message: checkout.redirectUrl
          ? `Redirection vers la passerelle : ${checkout.redirectUrl}`
          : checkout.message,
      };
    } catch (error) {
      console.error("[changePlanAction]", error);
      return { ok: false, message: "La passerelle de paiement n'est pas disponible. Votre plan n'a pas changé." };
    }
  }

  if (mode.mode === "closed" && isPaid) {
    return { ok: false, message: "Le paiement en ligne n'est pas encore disponible. Contactez le support pour changer de plan." };
  }

  const members = await prisma.businessMember.count({ where: { businessId: ctx.business.id, isActive: true } });
  if (!isUnlimited(plan.memberLimit) && members > plan.memberLimit) {
    return {
      ok: false,
      message: `Le plan ${plan.name} autorise ${plan.memberLimit} utilisateur(s) et votre équipe en compte ${members}. Retirez des membres d'abord.`,
    };
  }

  const now = new Date();
  const periodEnd = addMonths(now, cycle === "ANNUAL" ? 12 : 1);

  await prisma.$transaction(async (tx) => {
    await tx.subscription.update({
      where: { businessId: ctx.business.id },
      data: {
        planId: plan.id,
        billingCycle: cycle,
        status: "ACTIVE",
        // The billing period starts again, the monthly order quota does not (`quotaStartedAt`).
        currentPeriodStart: now,
        currentPeriodEnd: periodEnd,
        cancelAtPeriodEnd: false,
        canceledAt: null,
        provider: "TEST",
      },
    });

    if (amount > 0) {
      await tx.payment.create({
        data: {
          invoiceNumber: await nextInvoiceNumber(tx),
          businessId: ctx.business.id,
          subscriptionId: subscription.id,
          amount,
          status: "PAID",
          provider: "TEST",
          description: `Mode test — passage au plan ${plan.name} (${cycle === "ANNUAL" ? "annuel" : "mensuel"})`,
          periodStart: now,
          periodEnd,
          paidAt: now,
        },
      });
    }

    await logActivity(tx, {
      businessId: ctx.business.id,
      actorId: ctx.user.id,
      actorName: ctx.user.name,
      action: "billing.plan_changed",
      entityType: "Subscription",
      entityId: subscription.id,
      metadata: { plan: plan.code, cycle, testMode: true },
    });

    await notifyBusinessMembers(tx, ctx.business.id, {
      type: "billing.plan_changed",
      title: `Plan mis à jour : ${plan.name}`,
      body: "Mode test — aucun paiement réel n'a été effectué.",
      excludeUserId: ctx.user.id,
      permission: "billing:read",
    });
  });

  revalidatePath("/dashboard/billing");
  revalidatePath("/dashboard");
  return {
    ok: true,
    message: `Plan ${plan.name} activé en mode test. Aucun paiement réel n'a été effectué.`,
  };
}

export async function cancelSubscriptionAction(): Promise<BillingState> {
  const ctx = await requirePermissionApi("billing:manage");
  const subscription = await prisma.subscription.findUnique({ where: { businessId: ctx.business.id }, include: { plan: true } });
  if (!subscription) return { ok: false, message: "Abonnement introuvable." };
  if (subscription.plan.priceMonthly === 0) return { ok: false, message: "Le plan gratuit n'a pas de renouvellement." };
  if (subscription.cancelAtPeriodEnd) return { ok: false, message: "L'abonnement est déjà programmé pour s'arrêter." };

  await prisma.subscription.update({
    where: { businessId: ctx.business.id },
    data: { cancelAtPeriodEnd: true, canceledAt: new Date() },
  });
  await logActivity(prisma, {
    businessId: ctx.business.id,
    actorId: ctx.user.id,
    actorName: ctx.user.name,
    action: "billing.canceled",
    entityType: "Subscription",
    entityId: subscription.id,
  });
  revalidatePath("/dashboard/billing");
  return {
    ok: true,
    message: "Renouvellement annulé. Votre plan reste actif jusqu'à la fin de la période en cours.",
  };
}

export async function resumeSubscriptionAction(): Promise<BillingState> {
  const ctx = await requirePermissionApi("billing:manage");
  const subscription = await prisma.subscription.findUnique({ where: { businessId: ctx.business.id } });
  if (!subscription) return { ok: false, message: "Abonnement introuvable." };
  await prisma.subscription.update({
    where: { businessId: ctx.business.id },
    data: { cancelAtPeriodEnd: false, canceledAt: null },
  });
  revalidatePath("/dashboard/billing");
  return { ok: true, message: "Abonnement réactivé." };
}

// ------------------------------------------------------------------ team

export async function inviteMemberAction(_prev: BillingState, formData: FormData): Promise<BillingState> {
  const ctx = await requirePermissionApi("team:manage");
  const parsed = teamInviteSchema.safeParse({
    email: formData.get("email"),
    name: formData.get("name"),
    role: formData.get("role"),
  });
  if (!parsed.success) return { ok: false, message: "Vérifiez les champs.", errors: fieldErrors(parsed.error) };

  try {
    await assertCanAddMember(ctx.business.id);
  } catch (error) {
    if (error instanceof LimitError) return { ok: false, message: error.message };
    throw error;
  }

  const existingUser = await prisma.user.findUnique({
    where: { email: parsed.data.email },
    select: { id: true, memberships: { where: { businessId: ctx.business.id }, select: { id: true } } },
  });
  if (existingUser?.memberships.length) {
    return { ok: false, message: "Cette personne fait déjà partie de votre équipe.", errors: { email: "Déjà membre" } };
  }

  // A new invitation replaces the previous one: only the latest link works.
  await prisma.authToken.updateMany({
    where: { businessId: ctx.business.id, email: parsed.data.email, type: "TEAM_INVITE", usedAt: null },
    data: { usedAt: new Date() },
  });
  const token = randomToken(32);
  const invite = await prisma.authToken.create({
    data: {
      tokenHash: sha256(token),
      type: "TEAM_INVITE",
      userId: existingUser?.id ?? null,
      email: parsed.data.email,
      businessId: ctx.business.id,
      payload: { role: parsed.data.role, name: parsed.data.name, invitedBy: ctx.user.id },
      expiresAt: new Date(Date.now() + 7 * 24 * 3600_000),
    },
  });

  const sent = await sendEmail({
    to: parsed.data.email,
    subject: `${ctx.user.name} vous invite sur WaselOps`,
    text: `Bonjour ${parsed.data.name},\n\n${ctx.user.name} vous invite à rejoindre « ${ctx.business.name} » sur WaselOps avec le rôle « ${ROLE_LABELS[parsed.data.role]} ».\n\nAcceptez l'invitation : ${appUrl}/invite?token=${token}\n\nCe lien expire dans 7 jours.`,
  });

  if (!sent.ok) {
    console.error("[inviteMemberAction]", sent.error);
    await prisma.authToken.delete({ where: { id: invite.id } });
    return { ok: false, message: "L'email d'invitation n'a pas pu être envoyé. Réessayez." };
  }

  await logActivity(prisma, {
    businessId: ctx.business.id,
    actorId: ctx.user.id,
    actorName: ctx.user.name,
    action: "team.invited",
    entityType: "BusinessMember",
    entityId: null,
    metadata: { email: parsed.data.email, role: parsed.data.role },
  });

  revalidatePath("/dashboard/team");
  return { ok: true, message: `Invitation envoyée à ${parsed.data.email}.` };
}

export async function changeMemberRoleAction(memberId: string, requested: string): Promise<BillingState> {
  const ctx = await requirePermissionApi("team:manage");
  const member = await prisma.businessMember.findFirst({ where: { id: memberId, businessId: ctx.business.id } });
  if (!member) return { ok: false, message: "Membre introuvable." };
  if (member.role === "OWNER") return { ok: false, message: "Le rôle du propriétaire ne peut pas être modifié." };
  if (member.userId === ctx.user.id) return { ok: false, message: "Vous ne pouvez pas modifier votre propre rôle." };
  // Checked at runtime: the argument comes from the browser, and OWNER must stay out of reach.
  const role = ASSIGNABLE_ROLES.find((r) => r === requested);
  if (!role) return { ok: false, message: "Rôle inconnu." };

  await prisma.businessMember.update({ where: { id: memberId }, data: { role } });
  await logActivity(prisma, {
    businessId: ctx.business.id,
    actorId: ctx.user.id,
    actorName: ctx.user.name,
    action: "team.role_changed",
    entityType: "BusinessMember",
    entityId: memberId,
    metadata: { role },
  });
  revalidatePath("/dashboard/team");
  return { ok: true, message: "Rôle mis à jour." };
}

export async function removeMemberAction(memberId: string): Promise<BillingState> {
  const ctx = await requirePermissionApi("team:manage");
  const member = await prisma.businessMember.findFirst({ where: { id: memberId, businessId: ctx.business.id } });
  if (!member) return { ok: false, message: "Membre introuvable." };
  if (member.role === "OWNER") return { ok: false, message: "Le propriétaire ne peut pas être retiré." };
  if (member.userId === ctx.user.id) return { ok: false, message: "Vous ne pouvez pas vous retirer vous-même." };

  await prisma.businessMember.delete({ where: { id: memberId } });
  await logActivity(prisma, {
    businessId: ctx.business.id,
    actorId: ctx.user.id,
    actorName: ctx.user.name,
    action: "team.removed",
    entityType: "BusinessMember",
    entityId: memberId,
  });
  revalidatePath("/dashboard/team");
  return { ok: true, message: "Membre retiré de l'équipe." };
}

export async function revokeInviteAction(tokenId: string): Promise<BillingState> {
  const ctx = await requirePermissionApi("team:manage");
  await prisma.authToken.updateMany({
    where: { id: tokenId, businessId: ctx.business.id, type: "TEAM_INVITE", usedAt: null },
    data: { usedAt: new Date() },
  });
  revalidatePath("/dashboard/team");
  return { ok: true, message: "Invitation annulée." };
}
