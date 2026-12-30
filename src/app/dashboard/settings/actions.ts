"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireAuthApi, requirePermissionApi } from "@/lib/auth/context";
import { destroyOtherSessions } from "@/lib/auth/session";
import { encryptJson, decryptJson } from "@/lib/crypto";
import { getAdapter } from "@/lib/integrations/delivery/registry";
import { logActivity } from "@/lib/domain/records";
import { hashPassword, verifyPassword, checkPasswordStrength } from "@/lib/auth/password";
import { parseMoneyStrict } from "@/lib/money";
import { rateLimit } from "@/lib/rate-limit";
import { deliveryConfigSchema, emailSchema, fieldErrors, imageUrlSchema } from "@/lib/validation";
export type SettingsState = { ok: boolean; message?: string; errors?: Record<string, string> };

export async function updateProfileAction(_prev: SettingsState, formData: FormData): Promise<SettingsState> {
  const ctx = await requireAuthApi();
  const name = String(formData.get("name") ?? "").trim().slice(0, 120);
  if (name.length < 2) return { ok: false, message: "Nom trop court.", errors: { name: "Nom requis" } };

  await prisma.user.update({ where: { id: ctx.user.id }, data: { name } });
  revalidatePath("/dashboard", "layout");
  return { ok: true, message: "Profil mis à jour." };
}

export async function changePasswordAction(_prev: SettingsState, formData: FormData): Promise<SettingsState> {
  const ctx = await requireAuthApi();
  const limit = rateLimit(`password:${ctx.user.id}`, 6, 900);
  if (!limit.ok) return { ok: false, message: "Trop de tentatives. Réessayez dans quelques minutes." };
  const current = String(formData.get("currentPassword") ?? "");
  const next = String(formData.get("newPassword") ?? "");
  const strength = checkPasswordStrength(next);
  if (!strength.ok) return { ok: false, message: strength.message, errors: { newPassword: strength.message } };

  const user = await prisma.user.findUnique({ where: { id: ctx.user.id }, select: { passwordHash: true } });
  if (!user) return { ok: false, message: "Utilisateur introuvable." };
  const valid = await verifyPassword(user.passwordHash, current);
  if (!valid) return { ok: false, message: "Mot de passe actuel incorrect.", errors: { currentPassword: "Incorrect" } };

  await prisma.user.update({ where: { id: ctx.user.id }, data: { passwordHash: await hashPassword(next) } });
  const closed = await destroyOtherSessions(ctx.user.id, ctx.sessionId);
  return {
    ok: true,
    message: closed > 0 ? "Mot de passe mis à jour. Vos autres appareils ont été déconnectés." : "Mot de passe mis à jour.",
  };
}

const businessSchema = z.object({
  name: z.string().trim().min(2, "Nom requis").max(120),
  phone: z.string().trim().max(25).optional().or(z.literal("")),
  email: z.union([emailSchema, z.literal("")]).optional(),
  city: z.string().trim().max(80).optional().or(z.literal("")),
  address: z.string().trim().max(300).optional().or(z.literal("")),
  currency: z.enum(["MAD", "EUR", "USD"]),
  logoUrl: imageUrlSchema.optional(),
});

export async function updateBusinessAction(_prev: SettingsState, formData: FormData): Promise<SettingsState> {
  const ctx = await requirePermissionApi("settings:manage");
  const parsed = businessSchema.safeParse({
    name: formData.get("name"),
    phone: formData.get("phone") ?? "",
    email: formData.get("email") ?? "",
    city: formData.get("city") ?? "",
    address: formData.get("address") ?? "",
    currency: formData.get("currency") ?? "MAD",
    logoUrl: formData.get("logoUrl") ?? "",
  });
  if (!parsed.success) return { ok: false, message: "Vérifiez les champs.", errors: fieldErrors(parsed.error) };

  await prisma.business.update({
    where: { id: ctx.business.id },
    data: {
      name: parsed.data.name,
      phone: parsed.data.phone || null,
      email: parsed.data.email || null,
      city: parsed.data.city || null,
      address: parsed.data.address || null,
      currency: parsed.data.currency,
      logoUrl: parsed.data.logoUrl || null,
    },
  });
  await logActivity(prisma, {
    businessId: ctx.business.id,
    actorId: ctx.user.id,
    actorName: ctx.user.name,
    action: "settings.updated",
    entityType: "Business",
    entityId: ctx.business.id,
  });
  revalidatePath("/dashboard", "layout");
  return { ok: true, message: "Informations de la boutique mises à jour." };
}

// ------------------------------------------------------- delivery config

export async function saveDeliveryConfigAction(_prev: SettingsState, formData: FormData): Promise<SettingsState> {
  const ctx = await requirePermissionApi("delivery:configure");
  const providerKey = String(formData.get("providerKey") ?? "");
  const adapter = getAdapter(providerKey);
  if (!adapter) return { ok: false, message: "Transporteur inconnu." };

  const parsed = deliveryConfigSchema.safeParse({
    providerKey,
    label: formData.get("label"),
    isDefault: formData.get("isDefault") === "on",
    credentials: {},
  });
  if (!parsed.success) return { ok: false, message: "Vérifiez les champs.", errors: fieldErrors(parsed.error) };

  const costs: { deliveryCost: number | null; returnCost: number | null } = { deliveryCost: null, returnCost: null };
  for (const key of ["deliveryCost", "returnCost"] as const) {
    const raw = String(formData.get(key) ?? "").trim();
    if (!raw) continue;
    const value = parseMoneyStrict(raw);
    if (value === null || value < 0 || value > 10_000_000) {
      return { ok: false, message: "Vérifiez les champs.", errors: { [key]: "Montant invalide" } };
    }
    costs[key] = value;
  }
  const terms = { ...costs, remitsCod: formData.get("remitsCod") === "on" };

  // Saved credentials are never sent to the browser: an empty field means "keep what is stored".
  const saved = await prisma.deliveryConfiguration.findFirst({
    where: { businessId: ctx.business.id, provider: { key: adapter.key } },
    select: { credentialsCipher: true },
  });
  let credentials: Record<string, string> = {};
  if (saved?.credentialsCipher) {
    try {
      credentials = decryptJson<Record<string, string>>(saved.credentialsCipher);
    } catch {
      credentials = {};
    }
  }
  for (const field of adapter.credentialFields) {
    const value = String(formData.get(`cred_${field.key}`) ?? "").trim();
    if (field.required && !value && !credentials[field.key]) {
      return { ok: false, message: `Le champ « ${field.label} » est requis.`, errors: { [`cred_${field.key}`]: "Requis" } };
    }
    if (value) credentials[field.key] = value;
  }

  const provider = await prisma.deliveryProvider.upsert({
    where: { key: adapter.key },
    update: {},
    create: {
      key: adapter.key,
      name: adapter.name,
      description: adapter.description,
      isDemo: adapter.isDemo,
      isAvailable: true,
      supportsApi: adapter.capabilities.tracking,
      capabilities: Object.entries(adapter.capabilities)
        .filter(([, v]) => v)
        .map(([k]) => k),
    },
  });

  await prisma.$transaction(async (tx) => {
    if (parsed.data.isDefault) {
      await tx.deliveryConfiguration.updateMany({ where: { businessId: ctx.business.id }, data: { isDefault: false } });
    }
    const existing = await tx.deliveryConfiguration.findFirst({
      where: { businessId: ctx.business.id, providerId: provider.id },
    });
    if (existing) {
      await tx.deliveryConfiguration.update({
        where: { id: existing.id },
        data: {
          label: parsed.data.label,
          isDefault: parsed.data.isDefault,
          isActive: true,
          ...terms,
          ...(Object.keys(credentials).length ? { credentialsCipher: encryptJson(credentials) } : {}),
        },
      });
    } else {
      await tx.deliveryConfiguration.create({
        data: {
          businessId: ctx.business.id,
          providerId: provider.id,
          label: parsed.data.label,
          isDefault: parsed.data.isDefault,
          isActive: true,
          ...terms,
          credentialsCipher: Object.keys(credentials).length ? encryptJson(credentials) : null,
        },
      });
    }
    await logActivity(tx, {
      businessId: ctx.business.id,
      actorId: ctx.user.id,
      actorName: ctx.user.name,
      action: "delivery.configured",
      entityType: "DeliveryConfiguration",
      entityId: provider.id,
      metadata: { provider: provider.key, hasCredentials: Object.keys(credentials).length > 0 },
    });
  });

  revalidatePath("/dashboard/settings/delivery");
  revalidatePath("/dashboard/delivery");
  return { ok: true, message: "Transporteur enregistré. Les identifiants sont chiffrés au repos." };
}

export async function deleteDeliveryConfigAction(configId: string): Promise<SettingsState> {
  const ctx = await requirePermissionApi("delivery:configure");
  const config = await prisma.deliveryConfiguration.findFirst({ where: { id: configId, businessId: ctx.business.id } });
  if (!config) return { ok: false, message: "Configuration introuvable." };
  const orders = await prisma.order.count({ where: { businessId: ctx.business.id, deliveryConfigId: configId } });
  if (orders > 0) {
    await prisma.deliveryConfiguration.update({ where: { id: configId }, data: { isActive: false, isDefault: false } });
    revalidatePath("/dashboard/settings/delivery");
    return { ok: true, message: "Transporteur désactivé (utilisé par des commandes existantes)." };
  }
  await prisma.deliveryConfiguration.delete({ where: { id: configId } });
  revalidatePath("/dashboard/settings/delivery");
  return { ok: true, message: "Transporteur supprimé." };
}

export async function setDefaultDeliveryAction(configId: string): Promise<SettingsState> {
  const ctx = await requirePermissionApi("delivery:configure");
  const config = await prisma.deliveryConfiguration.findFirst({ where: { id: configId, businessId: ctx.business.id } });
  if (!config) return { ok: false, message: "Configuration introuvable." };
  await prisma.$transaction([
    prisma.deliveryConfiguration.updateMany({ where: { businessId: ctx.business.id }, data: { isDefault: false } }),
    prisma.deliveryConfiguration.update({ where: { id: configId }, data: { isDefault: true, isActive: true } }),
  ]);
  revalidatePath("/dashboard/settings/delivery");
  return { ok: true, message: "Transporteur par défaut mis à jour." };
}

/** Returns masked credential keys for display — never the values. */
export async function getConfiguredCredentialKeys(configId: string): Promise<string[]> {
  const ctx = await requirePermissionApi("delivery:configure");
  const config = await prisma.deliveryConfiguration.findFirst({
    where: { id: configId, businessId: ctx.business.id },
    select: { credentialsCipher: true },
  });
  if (!config?.credentialsCipher) return [];
  try {
    return Object.keys(decryptJson<Record<string, string>>(config.credentialsCipher));
  } catch {
    return [];
  }
}
