import "server-only";
import { z } from "zod";

/**
 * Central environment configuration. Parsed once, validated at boot, never read ad hoc.
 * Optional integration credentials are grouped so the UI can show an honest "not configured"
 * state instead of pretending an integration is live.
 */
const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  NEXT_PUBLIC_APP_URL: z.string().url().default("http://localhost:3000"),
  AUTH_SECRET: z.string().min(32, "AUTH_SECRET must be at least 32 characters"),
  CREDENTIALS_ENCRYPTION_KEY: z
    .string()
    .min(1, "CREDENTIALS_ENCRYPTION_KEY is required")
    .refine((v) => {
      try {
        return Buffer.from(v, "base64").length === 32;
      } catch {
        return false;
      }
    }, "CREDENTIALS_ENCRYPTION_KEY must be 32 bytes, base64 encoded"),

  SMTP_HOST: z.string().optional().default(""),
  SMTP_PORT: z.coerce.number().optional().default(587),
  SMTP_USER: z.string().optional().default(""),
  SMTP_PASSWORD: z.string().optional().default(""),
  SMTP_FROM: z.string().optional().default("WaselOps <no-reply@waselops.example>"),

  /** Receives the messages of the public contact form. Defaults to the SMTP_FROM address. */
  CONTACT_EMAIL: z.string().optional().default(""),

  CLOUDINARY_CLOUD_NAME: z.string().optional().default(""),
  CLOUDINARY_API_KEY: z.string().optional().default(""),
  CLOUDINARY_API_SECRET: z.string().optional().default(""),

  WHATSAPP_PHONE_NUMBER_ID: z.string().optional().default(""),
  WHATSAPP_ACCESS_TOKEN: z.string().optional().default(""),

  SMS_API_KEY: z.string().optional().default(""),
  SMS_SENDER: z.string().optional().default(""),
  SMS_API_URL: z.string().optional().default(""),

  PAYMENT_PROVIDER: z.string().optional().default("TEST"),
  PAYMENT_API_KEY: z.string().optional().default(""),
  PAYMENT_WEBHOOK_SECRET: z.string().optional().default(""),
  /** "true" lets a production server give paid plans without a payment (demonstrations only). */
  ALLOW_TEST_BILLING: z.string().optional().default(""),
});

export type AppEnv = z.infer<typeof envSchema>;

function loadEnv(): AppEnv {
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `  - ${i.path.join(".")}: ${i.message}`).join("\n");
    throw new Error(`Invalid environment configuration:\n${issues}\nSee .env.example.`);
  }
  return parsed.data;
}

export const env = loadEnv();

export const integrations = {
  email: Boolean(env.SMTP_HOST && env.SMTP_USER),
  storage: Boolean(env.CLOUDINARY_CLOUD_NAME && env.CLOUDINARY_API_KEY && env.CLOUDINARY_API_SECRET),
  whatsapp: Boolean(env.WHATSAPP_PHONE_NUMBER_ID && env.WHATSAPP_ACCESS_TOKEN),
  sms: Boolean(env.SMS_API_KEY && env.SMS_API_URL),
  payments: Boolean(env.PAYMENT_API_KEY && env.PAYMENT_PROVIDER !== "TEST"),
} as const;

export const isProd = env.NODE_ENV === "production";
export const allowTestBilling = env.ALLOW_TEST_BILLING === "true";
export const appUrl = env.NEXT_PUBLIC_APP_URL.replace(/\/$/, "");
