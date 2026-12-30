"use server";

import { redirect } from "next/navigation";
import type { Role } from "@prisma/client";
import { prisma } from "@/lib/db";
import { getAuthContext } from "@/lib/auth/context";
import { sha256 } from "@/lib/crypto";
import { hashPassword, checkPasswordStrength } from "@/lib/auth/password";
import { createSession } from "@/lib/auth/session";
import { logActivity } from "@/lib/domain/records";
import { assertCanAddMember, LimitError } from "@/lib/domain/usage";
import { clientIp, rateLimit, userAgent } from "@/lib/rate-limit";
import { ASSIGNABLE_ROLES, ROLE_LABELS } from "@/lib/auth/rbac";
import { consumeToken } from "@/lib/auth/tokens";

export type InviteState = { ok: boolean; message?: string; businessName?: string; email?: string; needsAccount?: boolean; name?: string; roleLabel?: string };

export async function inspectInviteAction(token: string): Promise<InviteState> {
  const record = await prisma.authToken.findUnique({
    where: { tokenHash: sha256(token) },
    include: { business: { select: { name: true } } },
  });
  if (!record || record.type !== "TEAM_INVITE" || record.usedAt || record.expiresAt.getTime() < Date.now()) {
    return { ok: false, message: "Cette invitation est invalide ou a expiré." };
  }
  const payload = (record.payload ?? {}) as { role?: string; name?: string };
  const role = ASSIGNABLE_ROLES.find((r) => r === payload.role) ?? "ORDER_MANAGER";
  return {
    ok: true,
    name: payload.name,
    roleLabel: ROLE_LABELS[role],
    businessName: record.business?.name,
    email: record.email ?? undefined,
    needsAccount: !record.userId,
  };
}

export async function acceptInviteAction(token: string, _prev: InviteState, formData: FormData): Promise<InviteState> {
  const record = await prisma.authToken.findUnique({
    where: { tokenHash: sha256(token) },
    include: { business: { select: { id: true, name: true } } },
  });
  if (!record || record.type !== "TEAM_INVITE" || record.usedAt || record.expiresAt.getTime() < Date.now()) {
    return { ok: false, message: "Cette invitation est invalide ou a expiré." };
  }
  if (!record.business) return { ok: false, message: "Boutique introuvable." };

  if (!rateLimit(`invite:${await clientIp()}`, 20, 900).ok) return { ok: false, message: "Trop de tentatives. Réessayez plus tard." };

  const payload = (record.payload ?? {}) as { role?: Role; name?: string };
  const role: Role = ASSIGNABLE_ROLES.find((r) => r === payload.role) ?? "ORDER_MANAGER";

  const existingCtx = await getAuthContext();
  let userId: string | null = record.userId ?? null;
  let isNewUser = false;

  if (!userId) {
    // No account yet: create one with the invited email.
    const name = String(formData.get("name") ?? payload.name ?? "").trim();
    const password = String(formData.get("password") ?? "");
    const strength = checkPasswordStrength(password);
    if (name.length < 2) return { ok: false, message: "Indiquez votre nom complet." };
    if (!strength.ok) return { ok: false, message: strength.message };

    const clash = await prisma.user.findUnique({ where: { email: record.email! }, select: { id: true } });
    if (clash) {
      userId = clash.id;
    } else {
      const user = await prisma.user.create({
        data: {
          name,
          email: record.email!,
          passwordHash: await hashPassword(password),
          emailVerifiedAt: new Date(),
        },
        select: { id: true },
      });
      userId = user.id;
      isNewUser = true;
    }
  }

  if (!userId) return { ok: false, message: "Impossible de créer le compte." };
  if (existingCtx && existingCtx.user.id !== userId) {
    return { ok: false, message: "Vous êtes déjà connecté avec un autre compte. Déconnectez-vous d'abord." };
  }

  try {
    await assertCanAddMember(record.business.id);
  } catch (error) {
    if (error instanceof LimitError) return { ok: false, message: error.message };
    throw error;
  }

  const joined = await prisma.$transaction(async (tx) => {
    if (!(await consumeToken(tx, token, "TEAM_INVITE"))) return false;
    const existing = await tx.businessMember.findUnique({
      where: { businessId_userId: { businessId: record.business!.id, userId: userId! } },
    });
    if (!existing) {
      await tx.businessMember.create({
        data: { businessId: record.business!.id, userId: userId!, role, isActive: true },
      });
    }
    await tx.notification.create({
      data: {
        userId: userId!,
        businessId: record.business!.id,
        type: "team.joined",
        title: `Vous avez rejoint ${record.business!.name}`,
        body: "Bienvenue dans l'équipe WaselOps.",
        link: "/dashboard",
      },
    });
    await logActivity(tx, {
      businessId: record.business!.id,
      actorId: userId!,
      actorName: payload.name ?? record.email,
      action: "team.joined",
      entityType: "BusinessMember",
      entityId: null,
      metadata: { role },
    });
    return true;
  });
  if (!joined) return { ok: false, message: "Cette invitation vient d'être utilisée." };

  // Open the shop they were just invited to, not the first one they ever joined.
  if (isNewUser) {
    await createSession(userId, { ip: await clientIp(), userAgent: await userAgent(), activeBusinessId: record.business.id });
  } else if (existingCtx) {
    await prisma.session.update({ where: { id: existingCtx.sessionId }, data: { activeBusinessId: record.business.id } });
  }

  redirect("/dashboard");
}
