"use server";

import { revalidatePath } from "next/cache";
import { requirePermissionApi } from "@/lib/auth/context";
import { MAX_IMPORT_ROWS, parseCsv } from "@/lib/csv";
import { importOrders, previewImport, type ImportRow } from "@/lib/domain/order-import";
import { LimitError } from "@/lib/domain/usage";

export type ImportState = {
  ok: boolean;
  message?: string;
  rows?: ImportRow[];
  errors?: { line: number; message: string }[];
};

const COLUMN_LABELS: Record<string, string> = {
  customerName: "nom",
  customerPhone: "téléphone",
  city: "ville",
  productName: "produit",
};

/** Excel on Windows still saves CSV in Windows-1252: fall back to it when the file is not UTF-8. */
async function readText(file: File): Promise<string> {
  const bytes = await file.arrayBuffer();
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

export async function previewImportAction(_prev: ImportState, formData: FormData): Promise<ImportState> {
  const ctx = await requirePermissionApi("orders:import");
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { ok: false, message: "Sélectionnez un fichier CSV." };
  if (file.size > 3 * 1024 * 1024) return { ok: false, message: "Fichier trop volumineux (3 Mo maximum)." };

  const parsed = parseCsv(await readText(file));
  if (parsed.missing.length) {
    return { ok: false, message: `Colonnes manquantes : ${parsed.missing.map((m) => COLUMN_LABELS[m] ?? m).join(", ")}.` };
  }
  if (parsed.rows.length === 0) return { ok: false, message: "Le fichier ne contient aucune ligne sous l'en-tête." };

  return {
    ok: true,
    rows: await previewImport(ctx.business.id, parsed),
    message: parsed.truncated
      ? `Seules les ${MAX_IMPORT_ROWS} premières lignes sont traitées. Importez le reste dans un second fichier.`
      : undefined,
  };
}

export async function commitImportAction(rows: ImportRow[]): Promise<ImportState> {
  const ctx = await requirePermissionApi("orders:import");
  if (!Array.isArray(rows) || rows.length === 0) return { ok: false, message: "Aucune ligne à importer." };

  try {
    const { imported, errors } = await importOrders({
      businessId: ctx.business.id,
      actorId: ctx.user.id,
      actorName: ctx.user.name,
      rows,
    });
    revalidatePath("/dashboard", "layout");
    return {
      ok: imported > 0,
      errors,
      message:
        imported > 0
          ? `${imported} commande(s) importée(s)${errors.length ? `, ${errors.length} échec(s).` : "."}`
          : "Aucune commande importée.",
    };
  } catch (error) {
    if (error instanceof LimitError) return { ok: false, message: error.message };
    console.error("[commitImportAction]", error);
    return { ok: false, message: "L'import a échoué. Réessayez." };
  }
}
