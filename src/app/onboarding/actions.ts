"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requirePermissionApi } from "@/lib/auth/context";
import { onboardingSchema } from "@/lib/validation";
import { getAdapter } from "@/lib/integrations/delivery/registry";
import { encryptJson } from "@/lib/crypto";
import { logActivity } from "@/lib/domain/records";
import { seedStarterCatalog } from "@/lib/domain/onboarding";
import { uniqueSlug } from "@/lib/domain/slug";

export type OnboardingState = { ok: boolean; message?: string; errors?: Record<string, string> };

const step1 = z.object({
  businessName: z.string().trim().min(2, "Nom requis").max(120),
  phone: z.string().trim().max(25).optional().or(z.literal("")),
  city: z.string().trim().max(80).optional().or(z.literal("")),
});

export async function saveOnboardingStepAction(
  step: number,
  _prev: OnboardingState,
  formData: FormData,
): Promise<OnboardingState> {
  const ctx = await requirePermissionApi("settings:manage");

  if (step === 1) {
    const parsed = step1.safeParse({
      businessName: formData.get("businessName"),
      phone: formData.get("phone"),
      city: formData.get("city"),
    });
    if (!parsed.success) {
      return { ok: false, message: "Vérifiez les champs.", errors: Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), i.message])) };
    }
    let slug = ctx.business.slug;
    if (parsed.data.businessName !== ctx.business.name) {
      slug = await uniqueSlug(prisma, parsed.data.businessName, ctx.business.id);
    }
    await prisma.business.update({
      where: { id: ctx.business.id },
      data: {
        name: parsed.data.businessName,
        phone: parsed.data.phone || null,
        city: parsed.data.city || ctx.business.city,
        slug,
        onboardingStep: Math.max(ctx.business.onboardingStep, 1),
      },
    });
    revalidatePath("/onboarding");
    return { ok: true };
  }

  if (step === 2) {
    const parsed = onboardingSchema.partial().safeParse({ businessType: formData.get("businessType") });
    if (!parsed.success) return { ok: false, message: "Choisissez une réponse, ou passez cette étape." };
    await prisma.business.update({
      where: { id: ctx.business.id },
      data: { businessType: parsed.data.businessType || null, onboardingStep: Math.max(ctx.business.onboardingStep, 2) },
    });
    return { ok: true };
  }

  if (step === 3) {
    const parsed = onboardingSchema.partial().safeParse({ monthlyVolume: formData.get("monthlyVolume") });
    if (!parsed.success) return { ok: false, message: "Choisissez une réponse, ou passez cette étape." };
    await prisma.business.update({
      where: { id: ctx.business.id },
      data: { monthlyVolume: parsed.data.monthlyVolume || null, onboardingStep: Math.max(ctx.business.onboardingStep, 3) },
    });
    return { ok: true };
  }

  if (step === 4) {
    const currency = String(formData.get("currency") ?? "MAD");
    if (!["MAD", "EUR", "USD"].includes(currency)) return { ok: false, message: "Devise invalide." };
    await prisma.business.update({
      where: { id: ctx.business.id },
      data: { currency, onboardingStep: Math.max(ctx.business.onboardingStep, 4) },
    });
    return { ok: true };
  }

  if (step === 5) {
    const providerKey = String(formData.get("providerKey") ?? "DEMO");
    const adapter = getAdapter(providerKey);
    if (!adapter) return { ok: false, message: "Transporteur inconnu." };

    const provider = await prisma.deliveryProvider.findUnique({ where: { key: providerKey } });
    if (!provider) return { ok: false, message: "Transporteur indisponible." };

    const credentials: Record<string, string> = {};
    for (const f of adapter.credentialFields) {
      const value = String(formData.get(`cred_${f.key}`) ?? "").trim();
      if (f.required && !value) {
        return { ok: false, message: `Le champ « ${f.label} » est requis.`, errors: { [`cred_${f.key}`]: "Requis" } };
      }
      if (value) credentials[f.key] = value;
    }

    await prisma.$transaction(async (tx) => {
      await tx.deliveryConfiguration.updateMany({
        where: { businessId: ctx.business.id },
        data: { isDefault: false },
      });
      const existing = await tx.deliveryConfiguration.findFirst({
        where: { businessId: ctx.business.id, providerId: provider.id },
      });
      if (existing) {
        await tx.deliveryConfiguration.update({
          where: { id: existing.id },
          data: {
            isDefault: true,
            isActive: true,
            credentialsCipher: Object.keys(credentials).length ? encryptJson(credentials) : existing.credentialsCipher,
          },
        });
      } else {
        await tx.deliveryConfiguration.create({
          data: {
            businessId: ctx.business.id,
            providerId: provider.id,
            label: adapter.name,
            isDefault: true,
            credentialsCipher: Object.keys(credentials).length ? encryptJson(credentials) : null,
          },
        });
      }
      await tx.business.update({
        where: { id: ctx.business.id },
        data: { onboardingStep: Math.max(ctx.business.onboardingStep, 5) },
      });
    });
    revalidatePath("/onboarding");
    return { ok: true };
  }

  if (step === 6) {
    await seedStarterCatalog(ctx.business.id, ctx.user.id, ctx.user.name);
    await prisma.business.update({
      where: { id: ctx.business.id },
      data: { onboardedAt: new Date(), onboardingStep: 6 },
    });
    await logActivity(prisma, {
      businessId: ctx.business.id,
      actorId: ctx.user.id,
      actorName: ctx.user.name,
      action: "onboarding.completed",
      entityType: "Business",
      entityId: ctx.business.id,
    });
    return { ok: true };
  }

  return { ok: false, message: "Étape inconnue." };
}

export async function skipOnboardingAction(): Promise<void> {
  const ctx = await requirePermissionApi("settings:manage");
  await seedStarterCatalog(ctx.business.id, ctx.user.id, ctx.user.name);
  await prisma.business.update({
    where: { id: ctx.business.id },
    data: { onboardedAt: new Date(), onboardingStep: 6 },
  });
  redirect("/dashboard");
}
