"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Upload, FileSpreadsheet, CheckCircle2, AlertTriangle, Download } from "lucide-react";
import { toast } from "sonner";
import { ActionForm } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, THead, TBody, TR, TH, TD } from "@/components/ui/table";
import { InfoBanner } from "@/components/ui/layout";
import { useMoney } from "@/components/currency";
import { previewImportAction, commitImportAction, type ImportState } from "./actions";

const TEMPLATE = `nom,telephone,ville,adresse,produit,quantite,prix,livraison
Fatima Zahra,0612345678,Casablanca,"12 rue Ibn Sina, Maârif",Montre connectée Série 8,1,349,25
Youssef Alami,0655443322,Rabat,"Hay Riad, bloc C",Sac à main cuir urbain,2,299,25`;

export function ImportWizard() {
  const router = useRouter();
  const [state, formAction, pending] = React.useActionState<ImportState, FormData>(previewImportAction, { ok: false });
  const money = useMoney();
  const [fileName, setFileName] = React.useState<string | null>(null);
  const [skipDuplicates, setSkipDuplicates] = React.useState(true);
  const [committing, setCommitting] = React.useState(false);
  const [done, setDone] = React.useState<{ for: ImportState; result: ImportState } | null>(null);

  const rows = state.rows ?? [];
  const result = done?.for === state ? done.result : null;
  const duplicates = rows.filter((r) => !r.error && r.duplicateOf).length;
  const toImport = rows.filter((r) => !r.error && !(skipDuplicates && r.duplicateOf));
  const invalid = rows.filter((r) => r.error).length;

  const commit = async () => {
    setCommitting(true);
    try {
      const res = await commitImportAction(toImport);
      if (res.ok) toast.success(res.message ?? "Import terminé");
      else toast.error(res.message ?? "Import impossible");
      if (res.ok && !res.errors?.length) router.push("/dashboard/orders?sort=recent");
      else setDone({ for: state, result: res });
    } catch {
      toast.error("L'import a échoué. Vérifiez la liste des commandes avant de recommencer.");
    } finally {
      setCommitting(false);
    }
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>1. Choisir le fichier</CardTitle>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              const blob = new Blob([`﻿${TEMPLATE}`], { type: "text/csv;charset=utf-8" });
              const url = URL.createObjectURL(blob);
              const a = document.createElement("a");
              a.href = url;
              a.download = "waselops-modele-import.csv";
              a.click();
              URL.revokeObjectURL(url);
            }}
          >
            <Download className="size-3.5" /> Modèle CSV
          </Button>
        </CardHeader>
        <CardContent>
          <ActionForm action={formAction} className="space-y-3">
            <label
              htmlFor="csvFile"
              className="flex cursor-pointer flex-col items-center justify-center rounded-[12px] border-2 border-dashed border-[var(--border-strong)] bg-[var(--surface-muted)]/40 px-6 py-10 text-center transition-colors hover:border-[var(--brand)] hover:bg-brand-50/30"
            >
              <Upload className="mb-2 size-6 text-[var(--foreground-muted)]" />
              <span className="text-[13.5px] font-medium">{fileName ?? "Sélectionner un fichier CSV"}</span>
              <span className="mt-1 text-[12px] text-[var(--foreground-muted)]">
                {fileName ? "Cliquez pour choisir un autre fichier" : "Obligatoires : nom, téléphone, ville, produit. Facultatives : adresse, sku, quantité, prix, livraison, note"}
              </span>
              <input
                id="csvFile"
                name="file"
                type="file"
                accept=".csv,text/csv"
                className="sr-only"
                required
                onChange={(e) => setFileName(e.target.files?.[0]?.name ?? null)}
              />
            </label>
            <div className="flex justify-end">
              <Button type="submit" loading={pending}>
                <FileSpreadsheet className="size-4" /> Analyser le fichier
              </Button>
            </div>
          </ActionForm>
          {state.message ? (
            <div className="mt-3">
              <InfoBanner tone="warning" title={state.ok ? "Fichier tronqué" : "Analyse impossible"}>
                {state.message}
              </InfoBanner>
            </div>
          ) : null}
        </CardContent>
      </Card>

      {result?.errors?.length ? (
        <InfoBanner tone="warning" title={result.message}>
          <ul className="mt-1 max-h-48 overflow-auto">
            {result.errors.map((e, i) => (
              <li key={i}>
                Ligne {e.line} : {e.message}
              </li>
            ))}
          </ul>
        </InfoBanner>
      ) : null}

      {rows.length > 0 ? (
        <Card>
          <CardHeader>
            <div>
              <CardTitle>2. Vérifier et importer</CardTitle>
              <p className="mt-0.5 text-[12px] text-[var(--foreground-muted)]">
                {rows.length} ligne(s) lue(s)
                {invalid > 0 ? ` · ${invalid} en erreur, ignorée(s)` : ""}
                {duplicates > 0 ? ` · ${duplicates} doublon(s) probable(s)` : ""}
              </p>
              {duplicates > 0 ? (
                <label className="mt-2 flex items-center gap-2 text-[12.5px]">
                  <input type="checkbox" checked={skipDuplicates} onChange={(e) => setSkipDuplicates(e.target.checked)} className="size-3.5" />
                  Ne pas importer les doublons (même numéro et même produit depuis 7 jours)
                </label>
              ) : null}
            </div>
            <Button onClick={commit} loading={committing} disabled={toImport.length === 0 || Boolean(result)}>
              Importer {toImport.length} commande(s)
            </Button>
          </CardHeader>
          <CardContent className="p-0">
            <div className="max-h-[420px] overflow-auto">
              <Table>
                <THead className="sticky top-0 bg-[var(--surface)]">
                  <TR className="hover:bg-transparent">
                    <TH>Ligne</TH>
                    <TH>Client</TH>
                    <TH>Téléphone</TH>
                    <TH>Ville</TH>
                    <TH>Produit</TH>
                    <TH className="text-end">Qté</TH>
                    <TH className="text-end">Prix</TH>
                    <TH>État</TH>
                  </TR>
                </THead>
                <TBody>
                  {rows.map((r) => (
                    <TR key={r.line} className={r.error ? "bg-danger-50/40" : undefined}>
                      <TD className="tabular text-[12px] text-[var(--foreground-muted)]">{r.line}</TD>
                      <TD className="text-[12.5px] font-medium">{r.customerName || "—"}</TD>
                      <TD className="text-[12.5px]">{r.customerPhone || "—"}</TD>
                      <TD className="text-[12.5px]">{r.city || "—"}</TD>
                      <TD className="max-w-[180px] truncate text-[12.5px]">{r.productName || "—"}</TD>
                      <TD className="text-end tabular text-[12.5px]">{r.quantity}</TD>
                      <TD className="text-end tabular text-[12.5px]">{money(r.unitPrice)}</TD>
                      <TD>
                        {r.error ? (
                          <span className="inline-flex items-center gap-1 text-[11.5px] text-danger-600">
                            <AlertTriangle className="size-3" /> {r.error}
                          </span>
                        ) : r.duplicateOf ? (
                          <span className="inline-flex items-center gap-1 text-[11.5px] text-warning-700">
                            <AlertTriangle className="size-3" /> Doublon de {r.duplicateOf}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[11.5px] text-success-600">
                            <CheckCircle2 className="size-3" /> {r.matched ? "Lié au catalogue" : "Valide"}
                          </span>
                        )}
                      </TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
