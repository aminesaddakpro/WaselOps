"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireAuthApi } from "@/lib/auth/context";
import { rateLimit } from "@/lib/rate-limit";
import { z } from "zod";

export type SupportState = { ok: boolean; message?: string };

const schema = z.object({
  subject: z.string().trim().min(4, "Sujet trop court").max(160),
  message: z.string().trim().min(10, "Décrivez votre demande").max(4000),
  priority: z.enum(["LOW", "NORMAL", "HIGH"]).default("NORMAL"),
});

export async function createTicketAction(_prev: SupportState, formData: FormData): Promise<SupportState> {
  const ctx = await requireAuthApi();
  const parsed = schema.safeParse({
    subject: formData.get("subject"),
    message: formData.get("message"),
    priority: formData.get("priority") ?? "NORMAL",
  });
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Formulaire invalide." };

  if (!rateLimit(`ticket:${ctx.user.id}`, 10, 3600).ok) {
    return { ok: false, message: "Trop de demandes envoyées. Réessayez dans une heure." };
  }

  await prisma.supportTicket.create({
    data: {
      businessId: ctx.business.id,
      userId: ctx.user.id,
      subject: parsed.data.subject,
      message: parsed.data.message,
      priority: parsed.data.priority,
    },
  });
  revalidatePath("/dashboard/support");
  return { ok: true, message: "Demande envoyée. Notre équipe vous répondra rapidement." };
}
