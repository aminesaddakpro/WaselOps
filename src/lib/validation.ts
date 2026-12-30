import { z } from "zod";
import { normalizePhone } from "@/lib/phone";

/** Shared validation schemas. Used by server actions and by client forms (same rules). */

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, "Email requis")
  .max(254)
  .email("Adresse email invalide");

export const phoneSchema = z
  .string()
  .trim()
  .min(6, "Numéro de téléphone requis")
  .max(25, "Numéro trop long")
  .regex(/^[+0-9()\s.-]+$/, "Numéro de téléphone invalide");

/**
 * An image address that is safe to put in `src`: https, or a file served by this app. Rejects
 * javascript:, data: and protocol-relative addresses.
 */
export const imageUrlSchema = z
  .string()
  .trim()
  .max(600)
  .refine((v) => v === "" || /^https:\/\/[^\s]+$/i.test(v) || /^\/api\/uploads\/[\w./-]+$/.test(v), "Adresse d'image invalide (https:// requis)");

export const passwordSchema = z
  .string()
  .min(8, "8 caractères minimum")
  .max(200)
  .regex(/[a-zA-Z]/, "Au moins une lettre")
  .regex(/[0-9]/, "Au moins un chiffre");

export const registerSchema = z.object({
  name: z.string().trim().min(2, "Nom complet requis").max(120),
  businessName: z.string().trim().min(2, "Nom de la boutique requis").max(120),
  email: emailSchema,
  phone: phoneSchema,
  password: passwordSchema,
  country: z.string().trim().min(2).max(2).default("MA"),
  city: z.string().trim().min(2, "Ville requise").max(80),
  acceptTerms: z.literal(true, { message: "Vous devez accepter les conditions d'utilisation." }),
});

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Mot de passe requis").max(200),
});

export const forgotPasswordSchema = z.object({ email: emailSchema });

export const resetPasswordSchema = z.object({
  token: z.string().min(10),
  password: passwordSchema,
});

export const orderItemSchema = z.object({
  productId: z.string().optional().nullable(),
  name: z.string().trim().min(1, "Produit requis").max(160),
  sku: z.string().trim().max(64).optional().nullable(),
  quantity: z.coerce.number().int().min(1, "Quantité minimale : 1").max(9999),
  unitPrice: z.coerce.number().min(0, "Prix invalide").max(1_000_000_000),
  unitCost: z.coerce.number().min(0).max(1_000_000_000).default(0),
});

export const orderSchema = z.object({
  customerName: z.string().trim().min(2, "Nom du client requis").max(120),
  customerPhone: phoneSchema,
  customerEmail: z.union([emailSchema, z.literal("")]).optional(),
  city: z.string().trim().min(2, "Ville requise").max(80),
  address: z.string().trim().max(400).optional().or(z.literal("")),
  notes: z.string().trim().max(2000).optional().or(z.literal("")),
  internalNotes: z.string().trim().max(2000).optional().or(z.literal("")),
  source: z.enum(["MANUAL", "INSTAGRAM", "FACEBOOK", "WHATSAPP", "STORE", "CSV_IMPORT", "API"]).default("MANUAL"),
  // Amounts are centimes, like everywhere below the form.
  shippingFee: z.coerce.number().min(0, "Montant invalide").max(10_000_000).default(0),
  discount: z.coerce.number().min(0, "Montant invalide").max(100_000_000).default(0),
  deliveryConfigId: z.string().optional().nullable(),
  status: z
    .enum([
      "NEW",
      "PENDING_CONFIRMATION",
      "CONFIRMED",
      "CANCELLED",
      "READY_FOR_SHIPMENT",
      "SHIPPED",
      "IN_TRANSIT",
      "OUT_FOR_DELIVERY",
      "DELIVERED",
      "RETURNED",
      "FAILED_DELIVERY",
    ])
    .default("NEW"),
  items: z.array(orderItemSchema).min(1, "Ajoutez au moins un produit"),
});

export const customerSchema = z.object({
  name: z.string().trim().min(2, "Nom requis").max(120),
  phone: phoneSchema.transform(normalizePhone),
  email: z.union([emailSchema, z.literal("")]).optional(),
  city: z.string().trim().min(2, "Ville requise").max(80),
  address: z.string().trim().max(400).optional().or(z.literal("")),
  notes: z.string().trim().max(2000).optional().or(z.literal("")),
  tags: z.array(z.string().trim().max(40)).max(10).default([]),
  isBlacklisted: z.boolean().default(false),
});

export const productSchema = z.object({
  name: z.string().trim().min(2, "Nom requis").max(160),
  sku: z.string().trim().min(1, "SKU requis").max(64),
  description: z.string().trim().max(4000).optional().or(z.literal("")),
  categoryId: z.string().optional().nullable(),
  imageUrl: imageUrlSchema.optional(),
  price: z.coerce.number("Prix invalide").int().min(0, "Prix invalide").max(1_000_000_000),
  cost: z.coerce.number("Coût invalide").int().min(0, "Coût invalide").max(1_000_000_000),
  stock: z.coerce.number().int().min(0).max(1_000_000),
  lowStockThreshold: z.coerce.number().int().min(0).max(100_000).default(5),
  isActive: z.boolean().default(true),
});

export const expenseSchema = z.object({
  category: z.enum(["ADVERTISING", "SHIPPING", "PACKAGING", "SALARY", "SOFTWARE", "OTHER"]),
  amount: z.number().int().min(1, "Montant requis").max(1_000_000_000),
  note: z.string().trim().max(500).optional().or(z.literal("")),
  incurredAt: z.string().min(1, "Date requise"),
  orderId: z.string().optional().nullable(),
});

export const teamInviteSchema = z.object({
  email: emailSchema,
  name: z.string().trim().min(2, "Nom requis").max(120),
  role: z.enum(["ADMIN", "ORDER_MANAGER", "CONFIRMATION_AGENT", "FINANCIAL_ANALYST"]),
});

export const onboardingSchema = z.object({
  businessType: z.string().trim().max(60).optional().or(z.literal("")),
  monthlyVolume: z.string().trim().max(60).optional().or(z.literal("")),
  currency: z.string().length(3).default("MAD"),
  city: z.string().trim().max(80).optional().or(z.literal("")),
  phone: z.string().trim().max(25).optional().or(z.literal("")),
});

export const deliveryConfigSchema = z.object({
  providerKey: z.string().min(1),
  label: z.string().trim().min(2, "Nom requis").max(80),
  isDefault: z.boolean().default(false),
  credentials: z.record(z.string(), z.string()).default({}),
});

export type OrderInput = z.infer<typeof orderSchema>;
export type CustomerInput = z.infer<typeof customerSchema>;
export type ProductInput = z.infer<typeof productSchema>;

/** Flatten a Zod error into { field: message } for form display. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "_form";
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}
