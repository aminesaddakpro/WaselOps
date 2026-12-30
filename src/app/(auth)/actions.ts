"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { createSession, destroySession, purgeExpiredSessions } from "@/lib/auth/session";
import { consumeToken, issueToken } from "@/lib/auth/tokens";
import { getAuthContext } from "@/lib/auth/context";
import { fieldErrors, forgotPasswordSchema, loginSchema, registerSchema, resetPasswordSchema } from "@/lib/validation";
import { appUrl } from "@/lib/env";
import { sendEmail } from "@/lib/integrations/email";
import { clientIp, rateLimit, userAgent } from "@/lib/rate-limit";
import { DEFAULT_PLANS } from "@/lib/domain/plans";
import { uniqueSlug } from "@/lib/domain/slug";
import { addMonths } from "@/lib/domain/usage";
import { logActivity } from "@/lib/domain/records";
import { seedStarterCatalog } from "@/lib/domain/onboarding";

export type ActionState = {
  ok: boolean;
  message?: string;
  errors?: Record<string, string>;
  redirectTo?: string;
};

const MAX_FAILED = 6;
const LOCK_MINUTES = 15;

export async function registerAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ip = await clientIp();
  const limit = rateLimit(`register:${ip}`, 8, 3600);
  if (!limit.ok) {
    return { ok: false, message: `Trop de tentatives. Réessayez dans ${Math.ceil(limit.retryAfterSeconds / 60)} minutes.` };
  }

  const parsed = registerSchema.safeParse({
    name: formData.get("name"),
    businessName: formData.get("businessName"),
    email: formData.get("email"),
    phone: formData.get("phone"),
    password: formData.get("password"),
    country: formData.get("country") || "MA",
    city: formData.get("city"),
    acceptTerms: formData.get("acceptTerms") === "on" || formData.get("acceptTerms") === "true",
  });

  if (!parsed.success) {
    return { ok: false, message: "Vérifiez les champs du formulaire.", errors: fieldErrors(parsed.error) };
  }

  const { name, businessName, email, phone, password, country, city } = parsed.data;

  const existing = await prisma.user.findUnique({ where: { email }, select: { id: true } });
  if (existing) {
    return { ok: false, message: "Un compte existe déjà avec cet email.", errors: { email: "Email déjà utilisé" } };
  }

  const freePlan = await prisma.subscriptionPlan.findUnique({ where: { code: "FREE" } });
  const plan = freePlan ?? (await ensureDefaultPlans()).find((p) => p.code === "FREE")!;

  const passwordHash = await hashPassword(password);
  const ua = await userAgent();

  const { userId, businessId } = await prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: { name, email, phone, passwordHash },
      select: { id: true },
    });

    const slug = await uniqueSlug(tx, businessName);

    const business = await tx.business.create({
      data: {
        name: businessName,
        slug,
        phone,
        email,
        country,
        city,
        onboardingStep: 0,
      },
      select: { id: true },
    });

    await tx.businessMember.create({
      data: { businessId: business.id, userId: user.id, role: "OWNER" },
    });

    const now = new Date();
    await tx.subscription.create({
      data: {
        businessId: business.id,
        planId: plan.id,
        status: "ACTIVE",
        billingCycle: "MONTHLY",
        currentPeriodStart: now,
        currentPeriodEnd: addMonths(now, 1),
      },
    });

    await logActivity(tx, {
      businessId: business.id,
      actorId: user.id,
      actorName: name,
      action: "account.registered",
      entityType: "Business",
      entityId: business.id,
      ipAddress: ip,
      userAgent: ua,
    });

    await tx.notification.create({
      data: {
        userId: user.id,
        businessId: business.id,
        type: "welcome",
        title: "Bienvenue sur WaselOps",
        body: "Terminez la configuration pour importer vos premières commandes.",
        link: "/onboarding",
      },
    });

    return { userId: user.id, businessId: business.id };
  });

  // Starter catalog so the account is usable immediately (clearly labelled sample data).
  await seedStarterCatalog(businessId, userId, name);

  // Email verification token (sent through the email abstraction; written to outbox without SMTP).
  const token = await issueToken({ type: "EMAIL_VERIFICATION", userId, email, hours: 48 });
  await sendEmail({
    to: email,
    subject: "Confirmez votre adresse email — WaselOps",
    text: `Bonjour ${name},\n\nConfirmez votre adresse email pour sécuriser votre compte WaselOps :\n${appUrl}/verify-email?token=${token}\n\nCe lien expire dans 48 heures.\n\n— L'équipe WaselOps`,
  });

  await createSession(userId, { ip, userAgent: ua });
  return { ok: true, redirectTo: "/onboarding" };
}

export async function loginAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ip = await clientIp();
  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) {
    return { ok: false, message: "Identifiants invalides.", errors: fieldErrors(parsed.error) };
  }

  const { email, password } = parsed.data;
  // Per address and account, then per address alone: the second stops one password being tried on
  // many accounts.
  if (!rateLimit(`login:${ip}:${email}`, 10, 900).ok || !rateLimit(`login-ip:${ip}`, 60, 900).ok) {
    return { ok: false, message: "Trop de tentatives de connexion. Réessayez dans quelques minutes." };
  }

  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true, passwordHash: true, lockedUntil: true, failedLoginCount: true, name: true, isPlatformAdmin: true },
  });

  // Uniform error message: never reveal whether the account exists.
  const genericError: ActionState = { ok: false, message: "Email ou mot de passe incorrect." };
  if (!user) {
    // Constant-ish work to reduce user-enumeration timing signal.
    await verifyPassword("$argon2id$v=19$m=19456,t=2,p=1$c29tZXNhbHRzYWx0c2FsdA$0000000000000000000000000000000000000000000", password);
    return genericError;
  }

  if (user.lockedUntil && user.lockedUntil.getTime() > Date.now()) {
    return { ok: false, message: "Compte temporairement verrouillé après plusieurs échecs. Réessayez plus tard." };
  }

  const valid = await verifyPassword(user.passwordHash, password);
  if (!valid) {
    const { failedLoginCount } = await prisma.user.update({
      where: { id: user.id },
      data: { failedLoginCount: { increment: 1 } },
      select: { failedLoginCount: true },
    });
    if (failedLoginCount >= MAX_FAILED) {
      // Start again from zero after the lock, otherwise one more mistake would lock it at once.
      await prisma.user.update({
        where: { id: user.id },
        data: { failedLoginCount: 0, lockedUntil: new Date(Date.now() + LOCK_MINUTES * 60_000) },
      });
    }
    return genericError;
  }

  const memberships = await prisma.businessMember.findMany({
    where: { userId: user.id, isActive: true },
    orderBy: { createdAt: "asc" },
    select: { businessId: true, business: { select: { isSuspended: true, onboardedAt: true } } },
  });
  const membership = memberships.find((m) => !m.business.isSuspended);

  // Decide before opening a session: a refused sign-in must not leave one behind.
  if (!membership && !user.isPlatformAdmin) {
    return {
      ok: false,
      message: memberships.length
        ? "Ce compte est suspendu. Contactez le support WaselOps."
        : "Ce compte n'est rattaché à aucune boutique active. Contactez le support WaselOps.",
    };
  }

  await purgeExpiredSessions(user.id);
  await createSession(user.id, { ip, userAgent: await userAgent(), activeBusinessId: membership?.businessId });

  // Platform admins without their own business land in the admin area.
  if (!membership) return { ok: true, redirectTo: "/admin" };
  const destination = membership.business.onboardedAt ? "/dashboard" : "/onboarding";
  return { ok: true, redirectTo: destination };
}

export async function logoutAction(): Promise<void> {
  await destroySession();
  redirect("/login");
}

export async function forgotPasswordAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = forgotPasswordSchema.safeParse({ email: formData.get("email") });
  if (!parsed.success) {
    return { ok: false, errors: fieldErrors(parsed.error), message: "Email invalide." };
  }
  const ip = await clientIp();
  if (!rateLimit(`forgot:${ip}`, 5, 3600).ok || !rateLimit(`forgot-email:${parsed.data.email}`, 3, 3600).ok) return { ok: false, message: "Trop de demandes. Réessayez plus tard." };

  const user = await prisma.user.findUnique({ where: { email: parsed.data.email }, select: { id: true, name: true } });
  if (user) {
    const token = await issueToken({ type: "PASSWORD_RESET", userId: user.id, email: parsed.data.email, hours: 2 });
    await sendEmail({
      to: parsed.data.email,
      subject: "Réinitialisation de votre mot de passe — WaselOps",
      text: `Bonjour ${user.name},\n\nRéinitialisez votre mot de passe :\n${appUrl}/reset-password?token=${token}\n\nCe lien expire dans 2 heures. Si vous n'êtes pas à l'origine de cette demande, ignorez cet email.`,
    });
  }

  // Same response whether or not the account exists.
  return {
    ok: true,
    message: "Si un compte existe avec cet email, un lien de réinitialisation vient d'être envoyé.",
  };
}

export async function resetPasswordAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = resetPasswordSchema.safeParse({
    token: formData.get("token"),
    password: formData.get("password"),
  });
  if (!parsed.success) {
    return { ok: false, message: "Formulaire invalide.", errors: fieldErrors(parsed.error) };
  }

  if (!rateLimit(`reset:${await clientIp()}`, 10, 900).ok) return { ok: false, message: "Trop de tentatives. Réessayez plus tard." };

  const passwordHash = await hashPassword(parsed.data.password);
  const done = await prisma.$transaction(async (tx) => {
    const record = await consumeToken(tx, parsed.data.token, "PASSWORD_RESET");
    if (!record?.userId) return false;
    await tx.user.update({
      where: { id: record.userId },
      // Following the link proves the mailbox belongs to them.
      data: { passwordHash, failedLoginCount: 0, lockedUntil: null, emailVerifiedAt: new Date() },
    });
    await tx.session.deleteMany({ where: { userId: record.userId } });
    return true;
  });
  if (!done) return { ok: false, message: "Ce lien est invalide ou expiré. Demandez un nouveau lien." };

  return { ok: true, message: "Mot de passe mis à jour. Vous pouvez vous connecter.", redirectTo: "/login" };
}

export async function verifyEmailAction(token: string): Promise<{ ok: boolean; message: string }> {
  const verified = await prisma.$transaction(async (tx) => {
    const record = await consumeToken(tx, token, "EMAIL_VERIFICATION");
    if (!record?.userId) return false;
    await tx.user.update({ where: { id: record.userId }, data: { emailVerifiedAt: new Date() } });
    return true;
  });
  return verified
    ? { ok: true, message: "Adresse email vérifiée. Merci !" }
    : { ok: false, message: "Lien de vérification invalide ou expiré." };
}

export async function resendVerificationAction(): Promise<ActionState> {
  const ctx = await getAuthContext();
  if (!ctx) return { ok: false, message: "Session expirée." };
  if (ctx.user.emailVerifiedAt) return { ok: true, message: "Votre email est déjà vérifié." };

  if (!rateLimit(`verify:${ctx.user.id}`, 3, 3600).ok) return { ok: false, message: "Trop d'envois. Réessayez plus tard." };

  const token = await issueToken({ type: "EMAIL_VERIFICATION", userId: ctx.user.id, email: ctx.user.email, hours: 48 });
  const sent = await sendEmail({
    to: ctx.user.email,
    subject: "Confirmez votre adresse email — WaselOps",
    text: `Bonjour ${ctx.user.name},\n\nConfirmez votre adresse email :\n${appUrl}/verify-email?token=${token}`,
  });
  revalidatePath("/dashboard");
  if (!sent.ok) return { ok: false, message: "L'email n'a pas pu être envoyé. Réessayez plus tard." };
  return { ok: true, message: "Email de vérification envoyé." };
}

async function ensureDefaultPlans() {
  const plans = [];
  for (const p of DEFAULT_PLANS) {
    const plan = await prisma.subscriptionPlan.upsert({
      where: { code: p.code },
      update: {},
      create: {
        code: p.code,
        name: p.name,
        description: p.description,
        priceMonthly: p.priceMonthly,
        priceYearly: p.priceYearly,
        orderLimit: p.orderLimit,
        memberLimit: p.memberLimit,
        sortOrder: p.sortOrder,
        features: [...p.features],
      },
    });
    plans.push(plan);
  }
  return plans;
}
