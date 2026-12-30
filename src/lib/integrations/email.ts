import "server-only";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { integrations } from "@/lib/env";

/**
 * Email abstraction. With SMTP configured, messages are sent over SMTP; otherwise they are
 * written to ./.mail-outbox so development flows (verification, reset) remain testable and the
 * UI can say "email écrit dans la boîte de développement".
 */

export type EmailMessage = { to: string; subject: string; text: string; html?: string };

export type EmailResult = { ok: boolean; transport: "smtp" | "outbox"; error?: string };

let transporter: import("nodemailer").Transporter | null = null;

async function getTransporter() {
  if (transporter) return transporter;
  // Loaded lazily so the package is only required when SMTP is actually configured.
  const nodemailer = await import("nodemailer");
  transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT ?? 587),
    secure: Number(process.env.SMTP_PORT ?? 587) === 465,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD },
  });
  return transporter;
}

export async function sendEmail(message: EmailMessage): Promise<EmailResult> {
  if (integrations.email) {
    try {
      const tx = await getTransporter();
      await tx.sendMail({
        from: process.env.SMTP_FROM,
        to: message.to,
        subject: message.subject,
        text: message.text,
        html: message.html,
      });
      return { ok: true, transport: "smtp" };
    } catch (error) {
      return { ok: false, transport: "smtp", error: (error as Error).message };
    }
  }

  const dir = path.join(process.cwd(), ".mail-outbox");
  await mkdir(dir, { recursive: true });
  const file = path.join(dir, `${Date.now()}-${message.to.replace(/[^a-z0-9]/gi, "_")}.txt`);
  await writeFile(
    file,
    `To: ${message.to}\nSubject: ${message.subject}\n\n${message.text}\n`,
    "utf8",
  );
  console.info(`[email:outbox] ${message.subject} → ${message.to} (${file})`);
  return { ok: true, transport: "outbox" };
}

export function emailStatus() {
  return { configured: integrations.email, transport: integrations.email ? "smtp" : "outbox" };
}
