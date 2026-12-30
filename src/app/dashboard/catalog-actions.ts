"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requirePermissionApi } from "@/lib/auth/context";
import { customerSchema, productSchema, fieldErrors } from "@/lib/validation";
import { logActivity } from "@/lib/domain/records";
import { uploadImage, UploadError } from "@/lib/integrations/storage";
import { adjustStock } from "@/lib/domain/stock";
import { parseMoneyStrict } from "@/lib/money";
import { phoneVariants } from "@/lib/phone";

export type CrudState = { ok: boolean; message?: string; errors?: Record<string, string>; id?: string };

// ---------------------------------------------------------------- customers

export async function saveCustomerAction(id: string | null, _prev: CrudState, formData: FormData): Promise<CrudState> {
  const ctx = await requirePermissionApi("customers:write");
  const parsed = customerSchema.safeParse({
    name: formData.get("name"),
    phone: formData.get("phone"),
    email: formData.get("email") ?? "",
    city: formData.get("city"),
    address: formData.get("address") ?? "",
    notes: formData.get("notes") ?? "",
    tags: String(formData.get("tags") ?? "")
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean)
      .slice(0, 10),
    isBlacklisted: formData.get("isBlacklisted") === "on",
  });
  if (!parsed.success) return { ok: false, message: "Vérifiez les champs.", errors: fieldErrors(parsed.error) };

  const data = {
    name: parsed.data.name,
    phone: parsed.data.phone,
    email: parsed.data.email || null,
    city: parsed.data.city,
    address: parsed.data.address || null,
    notes: parsed.data.notes || null,
    tags: parsed.data.tags,
    isBlacklisted: parsed.data.isBlacklisted,
  };

  try {
    if (id) {
      const existing = await prisma.customer.findFirst({ where: { id, businessId: ctx.business.id } });
      if (!existing) return { ok: false, message: "Client introuvable." };
      const clash = await prisma.customer.findFirst({
        where: { businessId: ctx.business.id, phone: { in: phoneVariants(data.phone) }, id: { not: id } },
      });
      if (clash) return { ok: false, message: "Un autre client utilise déjà ce numéro.", errors: { phone: "Numéro déjà utilisé" } };
      await prisma.customer.update({ where: { id }, data });
      await logActivity(prisma, {
        businessId: ctx.business.id,
        actorId: ctx.user.id,
        actorName: ctx.user.name,
        action: "customer.updated",
        entityType: "Customer",
        entityId: id,
      });
      revalidatePath("/dashboard/customers");
      revalidatePath(`/dashboard/customers/${id}`);
      return { ok: true, message: "Client mis à jour.", id };
    }

    const clash = await prisma.customer.findFirst({
      where: { businessId: ctx.business.id, phone: { in: phoneVariants(data.phone) } },
    });
    if (clash) return { ok: false, message: "Un client existe déjà avec ce numéro.", errors: { phone: "Numéro déjà utilisé" } };

    const created = await prisma.customer.create({ data: { ...data, businessId: ctx.business.id } });
    await logActivity(prisma, {
      businessId: ctx.business.id,
      actorId: ctx.user.id,
      actorName: ctx.user.name,
      action: "customer.created",
      entityType: "Customer",
      entityId: created.id,
    });
    revalidatePath("/dashboard/customers");
    return { ok: true, message: "Client créé.", id: created.id };
  } catch (error) {
    console.error("[saveCustomerAction]", error);
    return { ok: false, message: "Impossible d'enregistrer le client." };
  }
}

export async function deleteCustomerAction(id: string): Promise<CrudState> {
  const ctx = await requirePermissionApi("customers:write");
  const customer = await prisma.customer.findFirst({
    where: { id, businessId: ctx.business.id },
    include: { _count: { select: { orders: true } } },
  });
  if (!customer) return { ok: false, message: "Client introuvable." };
  if (customer._count.orders > 0) {
    return { ok: false, message: "Ce client a des commandes : conservez la fiche pour l'historique." };
  }
  await prisma.customer.delete({ where: { id } });
  await logActivity(prisma, {
    businessId: ctx.business.id,
    actorId: ctx.user.id,
    actorName: ctx.user.name,
    action: "customer.deleted",
    entityType: "Customer",
    entityId: id,
  });
  revalidatePath("/dashboard/customers");
  return { ok: true, message: "Client supprimé." };
}

export async function toggleBlacklistAction(id: string): Promise<CrudState> {
  const ctx = await requirePermissionApi("customers:write");
  const customer = await prisma.customer.findFirst({ where: { id, businessId: ctx.business.id } });
  if (!customer) return { ok: false, message: "Client introuvable." };
  await prisma.customer.update({ where: { id }, data: { isBlacklisted: !customer.isBlacklisted } });
  revalidatePath("/dashboard/customers");
  revalidatePath(`/dashboard/customers/${id}`);
  return { ok: true, message: customer.isBlacklisted ? "Retiré de la liste noire." : "Ajouté à la liste noire." };
}

// ----------------------------------------------------------------- products

export async function saveProductAction(id: string | null, _prev: CrudState, formData: FormData): Promise<CrudState> {
  const ctx = await requirePermissionApi("products:write");
  const parsed = productSchema.safeParse({
    name: formData.get("name"),
    sku: formData.get("sku"),
    description: formData.get("description") ?? "",
    categoryId: formData.get("categoryId") || null,
    imageUrl: formData.get("imageUrl") ?? "",
    price: parseMoneyStrict(String(formData.get("price") || "0")) ?? "",
    cost: parseMoneyStrict(String(formData.get("cost") || "0")) ?? "",
    stock: formData.get("stock") ?? 0,
    lowStockThreshold: formData.get("lowStockThreshold") ?? 5,
    isActive: formData.get("isActive") === "on",
  });
  if (!parsed.success) return { ok: false, message: "Vérifiez les champs.", errors: fieldErrors(parsed.error) };

  const data = {
    name: parsed.data.name,
    sku: parsed.data.sku.trim().toUpperCase(),
    description: parsed.data.description || null,
    categoryId: parsed.data.categoryId || null,
    imageUrl: parsed.data.imageUrl || null,
    price: parsed.data.price,
    cost: parsed.data.cost,
    lowStockThreshold: parsed.data.lowStockThreshold,
    isActive: parsed.data.isActive,
  };

  if (data.categoryId) {
    const cat = await prisma.category.findFirst({ where: { id: data.categoryId, businessId: ctx.business.id } });
    if (!cat) return { ok: false, message: "Catégorie invalide." };
  }

  try {
    if (id) {
      const existing = await prisma.product.findFirst({ where: { id, businessId: ctx.business.id } });
      if (!existing) return { ok: false, message: "Produit introuvable." };
      const clash = await prisma.product.findUnique({
        where: { businessId_sku: { businessId: ctx.business.id, sku: data.sku } },
      });
      if (clash && clash.id !== id) return { ok: false, message: "Ce SKU est déjà utilisé.", errors: { sku: "SKU déjà utilisé" } };
      // Untouched field = the stock the form was opened with: do not overwrite orders placed since.
      const opened = Number(formData.get("stockAtOpen"));
      await prisma.$transaction(async (tx) => {
        await tx.product.update({ where: { id }, data });
        if (parsed.data.stock !== opened) {
          await adjustStock(tx, {
            businessId: ctx.business.id,
            productId: id,
            actorName: ctx.user.name,
            note: "Fiche produit",
            ...(Number.isInteger(opened) && formData.has("stockAtOpen")
              ? { delta: parsed.data.stock - opened }
              : { setTo: parsed.data.stock }),
          });
        }
      });
      await logActivity(prisma, {
        businessId: ctx.business.id,
        actorId: ctx.user.id,
        actorName: ctx.user.name,
        action: "product.updated",
        entityType: "Product",
        entityId: id,
      });
      revalidatePath("/dashboard/products");
      return { ok: true, message: "Produit mis à jour.", id };
    }

    const clash = await prisma.product.findUnique({
      where: { businessId_sku: { businessId: ctx.business.id, sku: data.sku } },
    });
    if (clash) return { ok: false, message: "Ce SKU est déjà utilisé.", errors: { sku: "SKU déjà utilisé" } };

    const created = await prisma.$transaction(async (tx) => {
      const product = await tx.product.create({ data: { ...data, businessId: ctx.business.id } });
      await adjustStock(tx, {
        businessId: ctx.business.id,
        productId: product.id,
        actorName: ctx.user.name,
        note: "Stock initial",
        setTo: parsed.data.stock,
      });
      return product;
    });
    await logActivity(prisma, {
      businessId: ctx.business.id,
      actorId: ctx.user.id,
      actorName: ctx.user.name,
      action: "product.created",
      entityType: "Product",
      entityId: created.id,
    });
    revalidatePath("/dashboard/products");
    return { ok: true, message: "Produit créé.", id: created.id };
  } catch (error) {
    console.error("[saveProductAction]", error);
    return { ok: false, message: "Impossible d'enregistrer le produit." };
  }
}

export async function deleteProductAction(id: string): Promise<CrudState> {
  const ctx = await requirePermissionApi("products:write");
  const product = await prisma.product.findFirst({
    where: { id, businessId: ctx.business.id },
    include: { _count: { select: { orderItems: true } } },
  });
  if (!product) return { ok: false, message: "Produit introuvable." };
  if (product._count.orderItems > 0) {
    await prisma.product.update({ where: { id }, data: { isActive: false } });
    await logActivity(prisma, {
      businessId: ctx.business.id,
      actorId: ctx.user.id,
      actorName: ctx.user.name,
      action: "product.deleted",
      entityType: "Product",
      entityId: id,
      metadata: { softDelete: true },
    });
    revalidatePath("/dashboard/products");
    return { ok: true, message: "Produit désactivé (il apparaît dans des commandes existantes)." };
  }
  await prisma.product.delete({ where: { id } });
  await logActivity(prisma, {
    businessId: ctx.business.id,
    actorId: ctx.user.id,
    actorName: ctx.user.name,
    action: "product.deleted",
    entityType: "Product",
    entityId: id,
    metadata: { softDelete: false },
  });
  revalidatePath("/dashboard/products");
  return { ok: true, message: "Produit supprimé." };
}

export async function adjustStockAction(id: string, delta: number): Promise<CrudState> {
  const ctx = await requirePermissionApi("products:write");
  if (!Number.isInteger(delta) || Math.abs(delta) > 100000) return { ok: false, message: "Quantité invalide." };
  const balance = await prisma.$transaction((tx) =>
    adjustStock(tx, { businessId: ctx.business.id, productId: id, actorName: ctx.user.name, delta }),
  );
  if (balance === null) return { ok: false, message: "Produit introuvable." };
  revalidatePath("/dashboard/products");
  return { ok: true, message: `Stock : ${balance} unité(s).` };
}

/** Upload a product photo. Returns the address to store on the product. */
export async function uploadProductImageAction(formData: FormData): Promise<CrudState & { url?: string }> {
  await requirePermissionApi("products:write");
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { ok: false, message: "Choisissez une image." };
  try {
    const { url } = await uploadImage(file, "products");
    return { ok: true, url };
  } catch (error) {
    if (error instanceof UploadError) return { ok: false, message: error.message };
    console.error("[uploadProductImageAction]", error);
    return { ok: false, message: "L'image n'a pas pu être envoyée." };
  }
}

export type StockHistoryRow = {
  id: string;
  reason: string;
  delta: number;
  balance: number;
  orderId: string | null;
  orderReference: string | null;
  note: string | null;
  actorName: string | null;
  createdAt: string;
};

export async function stockHistoryAction(productId: string): Promise<StockHistoryRow[]> {
  const ctx = await requirePermissionApi("products:read");
  const rows = await prisma.stockMovement.findMany({
    where: { businessId: ctx.business.id, productId },
    orderBy: { createdAt: "desc" },
    take: 50,
  });
  return rows.map(({ id, reason, delta, balance, orderId, orderReference, note, actorName, createdAt }) => ({
    id,
    reason,
    delta,
    balance,
    orderId,
    orderReference,
    note,
    actorName,
    createdAt: createdAt.toISOString(),
  }));
}

export async function createCategoryAction(name: string): Promise<CrudState> {
  const ctx = await requirePermissionApi("products:write");
  const clean = name.trim().slice(0, 60);
  if (clean.length < 2) return { ok: false, message: "Nom trop court." };
  const existing = await prisma.category.findUnique({
    where: { businessId_name: { businessId: ctx.business.id, name: clean } },
  });
  if (existing) return { ok: false, message: "Cette catégorie existe déjà." };
  const created = await prisma.category.create({ data: { businessId: ctx.business.id, name: clean } });
  revalidatePath("/dashboard/products");
  return { ok: true, message: "Catégorie créée.", id: created.id };
}
