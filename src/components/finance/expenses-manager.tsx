"use client";

import * as React from "react";
import { Plus, Trash2, Receipt } from "lucide-react";
import { ActionForm } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, Input, NativeSelect, Textarea } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, THead, TBody, TR, TH, TD, TableEmpty } from "@/components/ui/table";
import { EmptyState } from "@/components/ui/layout";
import { useCurrency, useMoney } from "@/components/currency";
import { useAction, useFormAction } from "@/components/use-action";
import { EXPENSE_CATEGORY_LABELS } from "@/lib/domain/finance";
import { businessDayKey, formatDate } from "@/lib/utils";
import { createExpenseAction, deleteExpenseAction } from "@/app/dashboard/finance/actions";
import type { ExpenseCategory } from "@prisma/client";

type Expense = {
  id: string;
  category: ExpenseCategory;
  amount: number;
  note: string | null;
  incurredAt: Date;
  order: { id: string; reference: string } | null;
};

export function ExpensesManager({ expenses, canWrite }: { expenses: Expense[]; canWrite: boolean }) {
  const money = useMoney();
  const currency = useCurrency();
  const { busy, run } = useAction();
  const form = React.useRef<HTMLFormElement>(null);
  const [deleting, setDeleting] = React.useState<Expense | null>(null);
  const [state, formAction, pending] = useFormAction(createExpenseAction, () => form.current?.reset());
  const today = businessDayKey(new Date());

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Dépenses enregistrées</CardTitle>
            <p className="mt-0.5 text-[12px] text-[var(--foreground-muted)]">
              {expenses.length >= 200 ? "Les 200 plus récentes" : "Publicité, emballage, salaires, logiciels…"}
            </p>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <THead>
              <TR className="hover:bg-transparent">
                <TH>Date</TH>
                <TH>Catégorie</TH>
                <TH>Note</TH>
                <TH className="text-end">Montant</TH>
                <TH className="w-10" />
              </TR>
            </THead>
            <TBody>
              {expenses.length === 0 ? (
                <TableEmpty colSpan={5}>
                  <EmptyState icon={<Receipt className="size-5" />} title="Aucune dépense" description="Ajoutez vos dépenses pour obtenir un bénéfice net exact." />
                </TableEmpty>
              ) : (
                expenses.map((e) => (
                  <TR key={e.id}>
                    <TD className="text-[12.5px] text-[var(--foreground-muted)]">{formatDate(e.incurredAt)}</TD>
                    <TD>
                      <span className="text-[12.5px] font-medium">{EXPENSE_CATEGORY_LABELS[e.category]}</span>
                      {e.order ? <span className="block font-mono text-[11px] text-ink-400">{e.order.reference}</span> : null}
                    </TD>
                    <TD className="max-w-[220px] truncate text-[12.5px] text-[var(--foreground-muted)]">{e.note ?? "—"}</TD>
                    <TD className="text-end tabular text-[12.5px] font-medium">{money(e.amount)}</TD>
                    <TD>
                      {canWrite ? (
                        <Button variant="ghost" size="icon-sm" className="text-danger-500" aria-label="Supprimer la dépense" onClick={() => setDeleting(e)}>
                          <Trash2 className="size-3.5" />
                        </Button>
                      ) : null}
                    </TD>
                  </TR>
                ))
              )}
            </TBody>
          </Table>
        </CardContent>
      </Card>

      {canWrite ? (
        <Card className="self-start">
          <CardHeader>
            <CardTitle>Nouvelle dépense</CardTitle>
            <Plus className="size-4 text-[var(--foreground-muted)]" />
          </CardHeader>
          <CardContent>
            <ActionForm ref={form} action={formAction} className="space-y-3.5">
              <Field label="Catégorie" htmlFor="eCategory" required error={state.errors?.category}>
                <NativeSelect id="eCategory" name="category" defaultValue="ADVERTISING">
                  {Object.entries(EXPENSE_CATEGORY_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
              <Field label={`Montant (${currency})`} htmlFor="eAmount" required error={state.errors?.amount}>
                <Input id="eAmount" name="amount" inputMode="decimal" placeholder="Ex. 1 250,00" required />
              </Field>
              <Field label="Date" htmlFor="eDate" required error={state.errors?.incurredAt}>
                <Input id="eDate" name="incurredAt" type="date" max={today} defaultValue={today} required />
              </Field>
              <Field label="Note" htmlFor="eNote" error={state.errors?.note}>
                <Textarea id="eNote" name="note" rows={2} placeholder="Ex. Campagne Facebook, semaine 12" />
              </Field>
              <Button type="submit" className="w-full" loading={pending}>
                Enregistrer la dépense
              </Button>
            </ActionForm>
          </CardContent>
        </Card>
      ) : null}

      <Dialog open={Boolean(deleting)} onOpenChange={(v) => !v && setDeleting(null)}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>Supprimer cette dépense ?</DialogTitle>
            <DialogDescription>
              {deleting ? `${EXPENSE_CATEGORY_LABELS[deleting.category]}, ${money(deleting.amount)}, le ${formatDate(deleting.incurredAt)}.` : ""} Votre
              bénéfice net sera recalculé.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setDeleting(null)}>
              Annuler
            </Button>
            <Button
              variant="danger"
              loading={busy === "delete"}
              onClick={async () => {
                if (deleting && (await run("delete", () => deleteExpenseAction(deleting.id)))) setDeleting(null);
              }}
            >
              Supprimer
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
