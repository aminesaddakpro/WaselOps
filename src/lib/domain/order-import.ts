import "server-only";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { MAX_IMPORT_ROWS, type ParsedCsv } from "@/lib/csv";
import { createOrder } from "@/lib/domain/orders";
import { logActivity, notifyBusinessMembers } from "@/lib/domain/records";
import { assertCanCreateOrder } from "@/lib/domain/usage";
import { parseMoneyStrict } from "@/lib/money";
import { normalizePhone, phoneVariants } from "@/lib/phone";
import { fieldErrors, phoneSchema } from "@/lib/validation";

/** One line of the file, amounts in centimes. */
export type ImportRow = {
  line: number;
  customerName: string;
  customerPhone: string;
  city: string;
  address: string;
  productName: string;
  sku: string;
  quantity: number;
  unitPrice: number;
  shippingFee: number;
  notes: string;
  /** Catalogue product the line was matched to, if any. */
  matched?: string;
  error?: string;
  /** The line looks like an order that already exists. */
  duplicateOf?: string;
};

/** The browser sends the previewed rows back: they are untrusted and checked again. */
const rowSchema = z.object({
  line: z.number().int().min(1),
  customerName: z.string().trim().min(2, "Nom du client requis").max(120),
  customerPhone: phoneSchema,
  city: z.string().trim().min(2, "Ville requise").max(80),
  address: z.string().trim().max(400),
  productName: z.string().trim().min(1, "Produit requis").max(160),
  sku: z.string().trim().max(64),
  quantity: z.number("Quantité invalide").int("Quantité invalide").min(1, "Quantité minimale : 1").max(9999),
  unitPrice: z.number("Prix invalide").int().min(0, "Prix invalide").max(1_000_000_000),
  shippingFee: z.number("Frais de livraison invalides").int().min(0, "Frais de livraison invalides").max(10_000_000),
  notes: z.string().trim().max(2000),
});

type CatalogProduct = { id: string; name: string; sku: string; price: number };

function matcher(products: CatalogProduct[]) {
  const key = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
  const bySku = new Map(products.map((p) => [key(p.sku), p]));
  const byName = new Map(products.map((p) => [key(p.name), p]));
  return (row: { sku: string; productName: string }) =>
    (row.sku ? bySku.get(key(row.sku)) : undefined) ?? byName.get(key(row.productName)) ?? bySku.get(key(row.productName));
}

async function loadCatalog(businessId: string) {
  return prisma.product.findMany({
    where: { businessId, isActive: true },
    select: { id: true, name: true, sku: true, price: true },
  });
}

/** Turn parsed cells into rows the seller can review before anything is written. */
export async function previewImport(businessId: string, parsed: ParsedCsv): Promise<ImportRow[]> {
  const match = matcher(await loadCatalog(businessId));
  const rows: ImportRow[] = parsed.rows.map(({ line, cells }) => {
    const text = (k: string) => cells[k]?.trim() ?? "";
    const product = match({ sku: text("sku"), productName: text("productName") });
    const amount = (k: string, fallback: number) => (text(k) === "" ? fallback : (parseMoneyStrict(text(k)) ?? NaN));
    const row = {
      line,
      customerName: text("customerName"),
      customerPhone: text("customerPhone"),
      city: text("city"),
      address: text("address"),
      productName: product?.name ?? text("productName"),
      sku: product?.sku ?? text("sku"),
      quantity: text("quantity") === "" ? 1 : Number(text("quantity").replace(",", ".")),
      unitPrice: amount("unitPrice", product?.price ?? 0),
      shippingFee: amount("shippingFee", 0),
      notes: text("notes"),
    };
    const check = rowSchema.safeParse(row);
    return {
      ...row,
      // NaN does not survive serialisation to the browser.
      quantity: Number.isFinite(row.quantity) ? row.quantity : 0,
      unitPrice: Number.isFinite(row.unitPrice) ? row.unitPrice : 0,
      shippingFee: Number.isFinite(row.shippingFee) ? row.shippingFee : 0,
      matched: product?.name,
      error: check.success ? undefined : (Object.values(fieldErrors(check.error))[0] ?? "Ligne invalide"),
    };
  });
  await flagDuplicates(businessId, rows);
  return rows;
}

/** Same phone and same product in the last 7 days, or twice in the file: probably the same order. */
async function flagDuplicates(businessId: string, rows: ImportRow[]) {
  const valid = rows.filter((r) => !r.error);
  if (valid.length === 0) return;
  const recent = await prisma.order.findMany({
    where: {
      businessId,
      createdAt: { gte: new Date(Date.now() - 7 * 86_400_000) },
      status: { not: "CANCELLED" },
      customer: { phone: { in: valid.flatMap((r) => phoneVariants(r.customerPhone)) } },
    },
    select: { reference: true, customer: { select: { phone: true } }, items: { select: { name: true } } },
  });
  const identity = (phone: string, product: string) => `${normalizePhone(phone)}|${product.toLowerCase()}`;
  const seen = new Map<string, string>();
  for (const o of recent) for (const i of o.items) seen.set(identity(o.customer.phone, i.name), o.reference);
  for (const r of valid) {
    const id = identity(r.customerPhone, r.productName);
    const previous = seen.get(id);
    if (previous) r.duplicateOf = previous;
    else seen.set(id, `ligne ${r.line}`);
  }
}

export type ImportResult = { imported: number; errors: { line: number; message: string }[] };

export async function importOrders(input: {
  businessId: string;
  actorId: string;
  actorName: string;
  rows: unknown[];
}): Promise<ImportResult> {
  const errors: ImportResult["errors"] = [];
  const valid: z.infer<typeof rowSchema>[] = [];
  for (const raw of input.rows.slice(0, MAX_IMPORT_ROWS)) {
    const check = rowSchema.safeParse(raw);
    if (check.success) valid.push(check.data);
    else {
      const line = (raw as { line?: unknown } | null)?.line;
      errors.push({ line: typeof line === "number" ? line : 0, message: Object.values(fieldErrors(check.error))[0] ?? "Ligne invalide" });
    }
  }
  if (valid.length === 0) return { imported: 0, errors };

  await assertCanCreateOrder(input.businessId, valid.length);
  const match = matcher(await loadCatalog(input.businessId));

  let imported = 0;
  for (const row of valid) {
    const product = match(row);
    try {
      await createOrder({
        businessId: input.businessId,
        actorId: input.actorId,
        actorName: input.actorName,
        bulk: true,
        data: {
          customerName: row.customerName,
          customerPhone: row.customerPhone,
          customerEmail: "",
          city: row.city,
          address: row.address,
          notes: row.notes,
          internalNotes: "",
          source: "CSV_IMPORT",
          shippingFee: row.shippingFee,
          discount: 0,
          deliveryConfigId: null,
          status: "NEW",
          items: [
            {
              productId: product?.id ?? null,
              name: product?.name ?? row.productName,
              sku: product?.sku ?? (row.sku || null),
              quantity: row.quantity,
              unitPrice: row.unitPrice,
              unitCost: 0,
            },
          ],
        },
      });
      imported += 1;
    } catch (error) {
      console.error("[importOrders]", error);
      errors.push({ line: row.line, message: "Cette ligne n'a pas pu être enregistrée." });
    }
  }

  await logActivity(prisma, {
    businessId: input.businessId,
    actorId: input.actorId,
    actorName: input.actorName,
    action: "orders.imported",
    entityType: "Order",
    metadata: { imported, failed: errors.length },
  });
  if (imported > 0) {
    await notifyBusinessMembers(prisma, input.businessId, {
      type: "orders.imported",
      title: `${imported} commande(s) importée(s)`,
      body: `Par ${input.actorName}`,
      link: "/dashboard/confirmation",
      excludeUserId: input.actorId,
      permission: "orders:confirm",
    });
  }
  return { imported, errors };
}
