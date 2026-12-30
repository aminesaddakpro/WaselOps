"use client";

import * as React from "react";
import Link from "next/link";
import { CircleDollarSign, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, Input, Textarea } from "@/components/ui/input";
import { EmptyState } from "@/components/ui/layout";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { useCurrency, useMoney } from "@/components/currency";
import { useAction } from "@/components/use-action";
import { deleteRemittanceAction, recordRemittanceAction } from "@/app/dashboard/finance/actions";
import { moneyToInput, parseMoneyStrict } from "@/lib/money";
import { businessDayKey, formatDate } from "@/lib/utils";

type CodOrder = {
  id: string;
  reference: string;
  customer: string;
  city: string;
  tracking: string | null;
  amount: number;
  deliveredAt: Date | null;
};
type Group = { key: string; label: string; orders: CodOrder[] };
type Remittance = {
  id: string;
  carrierName: string;
  reference: string | null;
  expectedAmount: number;
  receivedAmount: number;
  receivedAt: Date;
  note: string | null;
  orders: number;
};

export function CodRemittances({ groups, remittances, canWrite }: { groups: Group[]; remittances: Remittance[]; canWrite: boolean }) {
  const money = useMoney();
  const { busy, run } = useAction();
  const [undoing, setUndoing] = React.useState<Remittance | null>(null);

  return (
    <div className="space-y-4">
      {groups.length === 0 ? (
        <Card>
          <EmptyState
            icon={<CircleDollarSign className="size-5" />}
            title="Rien à recevoir"
            description="Toutes les commandes livrées ont été encaissées ou reversées."
          />
        </Card>
      ) : (
        groups.map((g) => <CarrierCard key={g.key} group={g} canWrite={canWrite} />)
      )}

      <Card>
        <CardHeader>
          <CardTitle>Versements reçus</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {remittances.length === 0 ? (
            <p className="py-8 text-center text-[13px] text-[var(--foreground-muted)]">Aucun versement enregistré.</p>
          ) : (
            <Table>
              <THead>
                <TR className="hover:bg-transparent">
                  <TH>Reçu le</TH>
                  <TH>Transporteur</TH>
                  <TH className="text-end">Commandes</TH>
                  <TH className="text-end hidden sm:table-cell">Attendu</TH>
                  <TH className="text-end">Reçu</TH>
                  <TH className="text-end hidden sm:table-cell">Écart</TH>
                  <TH className="w-10" />
                </TR>
              </THead>
              <TBody>
                {remittances.map((r) => {
                  const gap = r.receivedAmount - r.expectedAmount;
                  return (
                    <TR key={r.id}>
                      <TD className="text-[12.5px]">{formatDate(r.receivedAt)}</TD>
                      <TD className="text-[12.5px]">
                        <span className="font-medium">{r.carrierName}</span>
                        <span className="block text-[11.5px] text-[var(--foreground-muted)]">{[r.reference, r.note].filter(Boolean).join(" · ")}</span>
                      </TD>
                      <TD className="text-end tabular text-[12.5px]">{r.orders}</TD>
                      <TD className="text-end tabular text-[12.5px] hidden sm:table-cell">{money(r.expectedAmount)}</TD>
                      <TD className="text-end tabular text-[12.5px] font-medium">{money(r.receivedAmount)}</TD>
                      <TD className={`text-end tabular text-[12.5px] hidden sm:table-cell ${gap < 0 ? "text-danger-600" : "text-[var(--foreground-muted)]"}`}>
                        {gap === 0 ? "—" : money(gap)}
                      </TD>
                      <TD>
                        {canWrite ? (
                          <Button variant="ghost" size="icon-sm" aria-label="Annuler ce versement" onClick={() => setUndoing(r)}>
                            <Undo2 className="size-3.5" />
                          </Button>
                        ) : null}
                      </TD>
                    </TR>
                  );
                })}
              </TBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Dialog open={Boolean(undoing)} onOpenChange={(v) => !v && setUndoing(null)}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>Annuler ce versement ?</DialogTitle>
            <DialogDescription>
              Le versement de {undoing ? money(undoing.receivedAmount) : ""} sera supprimé et ses {undoing?.orders} commande(s) repasseront « à recevoir ».
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setUndoing(null)}>
              Garder
            </Button>
            <Button
              variant="danger"
              loading={busy === "undo"}
              onClick={async () => {
                if (undoing && (await run("undo", () => deleteRemittanceAction(undoing.id)))) setUndoing(null);
              }}
            >
              Annuler le versement
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function CarrierCard({ group, canWrite }: { group: Group; canWrite: boolean }) {
  const money = useMoney();
  const currency = useCurrency();
  const { busy, run } = useAction();
  const [ticked, setTicked] = React.useState<string[]>([]);
  const [open, setOpen] = React.useState(false);
  const [received, setReceived] = React.useState("");
  const today = businessDayKey(new Date());
  const [day, setDay] = React.useState(today);
  const [reference, setReference] = React.useState("");
  const [note, setNote] = React.useState("");

  const selected = group.orders.filter((o) => ticked.includes(o.id));
  const expected = selected.reduce((a, o) => a + o.amount, 0);
  const total = group.orders.reduce((a, o) => a + o.amount, 0);
  const amount = parseMoneyStrict(received);
  const allTicked = selected.length === group.orders.length;

  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>{group.label}</CardTitle>
          <p className="mt-0.5 text-[12px] text-[var(--foreground-muted)]">
            {group.orders.length} commande(s) · {money(total)} à recevoir
          </p>
        </div>
        {canWrite ? (
          <Button
            size="sm"
            disabled={selected.length === 0}
            onClick={() => {
              setReceived(moneyToInput(expected).replace(".", ","));
              setOpen(true);
            }}
          >
            {selected.length > 0 ? `Enregistrer ${money(expected)}` : "Cochez les commandes versées"}
          </Button>
        ) : null}
      </CardHeader>
      <CardContent className="max-h-[420px] overflow-auto p-0">
        <Table>
          <THead>
            <TR className="hover:bg-transparent">
              {canWrite ? (
                <TH className="w-10">
                  <input
                    type="checkbox"
                    className="size-3.5"
                    aria-label={`Tout sélectionner pour ${group.label}`}
                    checked={allTicked}
                    onChange={() => setTicked(allTicked ? [] : group.orders.map((o) => o.id))}
                  />
                </TH>
              ) : null}
              <TH>Commande</TH>
              <TH className="hidden sm:table-cell">Client</TH>
              <TH className="hidden md:table-cell">N° de suivi</TH>
              <TH>Livrée le</TH>
              <TH className="text-end">Montant</TH>
            </TR>
          </THead>
          <TBody>
            {group.orders.map((o) => (
              <TR key={o.id}>
                {canWrite ? (
                  <TD>
                    <input
                      type="checkbox"
                      className="size-3.5"
                      aria-label={`Sélectionner ${o.reference}`}
                      checked={ticked.includes(o.id)}
                      onChange={(e) => setTicked((s) => (e.target.checked ? [...s, o.id] : s.filter((id) => id !== o.id)))}
                    />
                  </TD>
                ) : null}
                <TD>
                  <Link href={`/dashboard/orders/${o.id}`} className="font-mono text-[12px] hover:text-[var(--brand)] hover:underline">
                    {o.reference}
                  </Link>
                </TD>
                <TD className="hidden sm:table-cell text-[12.5px]">
                  {o.customer} · {o.city}
                </TD>
                <TD className="hidden md:table-cell font-mono text-[12px]">{o.tracking ?? "—"}</TD>
                <TD className="text-[12.5px] text-[var(--foreground-muted)]">{o.deliveredAt ? formatDate(o.deliveredAt) : "—"}</TD>
                <TD className="text-end tabular text-[12.5px] font-medium">{money(o.amount)}</TD>
              </TR>
            ))}
          </TBody>
        </Table>
      </CardContent>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>Versement de {group.label}</DialogTitle>
            <DialogDescription>
              {selected.length} commande(s), {money(expected)} attendus.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const ok = await run("save", () =>
                recordRemittanceAction({ orderIds: selected.map((o) => o.id), receivedAmount: received, receivedAt: day, reference, note }),
              );
              if (!ok) return;
              setOpen(false);
              setTicked([]);
              setReference("");
              setNote("");
            }}
          >
            <DialogBody className="space-y-3.5">
              <Field label={`Montant reçu (${currency})`} htmlFor="received" required hint="Ce qui est réellement arrivé, frais du transporteur déduits">
                <Input id="received" inputMode="decimal" value={received} onChange={(e) => setReceived(e.target.value)} required />
              </Field>
              {amount !== null && amount !== expected ? (
                <p className="rounded-[9px] bg-warning-50 px-3 py-2 text-[12.5px] text-warning-700">
                  Écart de {money(amount - expected)} avec le montant attendu. Il sera conservé sur le versement.
                </p>
              ) : null}
              <Field label="Reçu le" htmlFor="receivedAt" required>
                <Input id="receivedAt" type="date" max={today} value={day} onChange={(e) => setDay(e.target.value)} required />
              </Field>
              <Field label="Référence" htmlFor="remittanceRef" hint="Numéro de bordereau ou de virement">
                <Input id="remittanceRef" value={reference} onChange={(e) => setReference(e.target.value)} maxLength={80} />
              </Field>
              <Field label="Note" htmlFor="remittanceNote">
                <Textarea id="remittanceNote" rows={2} value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
              </Field>
            </DialogBody>
            <DialogFooter>
              <Button type="button" variant="secondary" onClick={() => setOpen(false)}>
                Annuler
              </Button>
              <Button type="submit" loading={busy === "save"} disabled={amount === null || amount < 0}>
                Enregistrer le versement
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
