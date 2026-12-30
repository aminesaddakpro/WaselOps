import { NextResponse } from "next/server";
import { z } from "zod";
import { env } from "@/lib/env";
import { sendEmail } from "@/lib/integrations/email";
import { clientIp, rateLimit } from "@/lib/rate-limit";

const schema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(254),
  subject: z.string().trim().min(2).max(160),
  message: z.string().trim().min(10).max(4000),
});

export async function POST(request: Request) {
  const ip = await clientIp();
  const limit = rateLimit(`contact:${ip}`, 5, 3600);
  if (!limit.ok) {
    return NextResponse.json({ error: "Trop de messages envoyés. Réessayez plus tard." }, { status: 429 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Requête invalide." }, { status: 400 });
  }

  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Vérifiez les champs du formulaire." }, { status: 422 });
  }

  const result = await sendEmail({
    to: env.CONTACT_EMAIL || (env.SMTP_FROM.match(/<(.+)>/)?.[1] ?? env.SMTP_FROM),
    subject: `[Contact] ${parsed.data.subject}`,
    text: `De : ${parsed.data.name} <${parsed.data.email}>\nIP : ${ip}\n\n${parsed.data.message}`,
  });

  if (!result.ok) {
    return NextResponse.json({ error: "L'envoi a échoué. Réessayez ou écrivez-nous directement." }, { status: 502 });
  }

  return NextResponse.json({ ok: true });
}
