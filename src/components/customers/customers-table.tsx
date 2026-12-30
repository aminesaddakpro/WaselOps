"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Search, Plus, MoreHorizontal, Pencil, Trash2, Ban, CheckCircle2, Download, Users } from "lucide-react";
import { Table, THead, TBody, TR, TH, TD, TableEmpty } from "@/components/ui/table";
import { ActionForm } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { Input, Field, Textarea, NativeSelect } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter, DialogBody } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { EmptyState } from "@/components/ui/layout";
import { Pagination } from "@/components/ui/pagination";
import { useMoney } from "@/components/currency";
import { useAction, useFormAction } from "@/components/use-action";
import { customerRisk } from "@/lib/domain/risk";
import { formatDate } from "@/lib/utils";
import { saveCustomerAction, deleteCustomerAction, toggleBlacklistAction } from "@/app/dashboard/catalog-actions";
import type { CustomerRow } from "@/lib/queries/customers";

const SEGMENTS = [
  { value: "all", label: "Tous les clients" },
  { value: "repeat", label: "Clients fidèles (2+ livrées)" },
  { value: "new", label: "Sans commande livrée" },
  { value: "risk", label: "À risque (retours)" },
  { value: "blacklist", label: "Liste noire" },
];

type EditableCustomer = Pick<
  CustomerRow,
  "id" | "name" | "phone" | "email" | "city" | "address" | "notes" | "tags" | "isBlacklisted"
>;

export function CustomersTable({
  customers,
  total,
  page,
  pageCount,
  perPage,
  segment,
  q,
  canWrite,
  canExport,
}: {
  customers: CustomerRow[];
  total: number;
  page: number;
  pageCount: number;
  perPage: number;
  segment: string;
  q: string;
  canWrite: boolean;
  canExport: boolean;
}) {
  const router = useRouter();
  const money = useMoney();
  const { busy, run } = useAction();
  const [pending, startTransition] = React.useTransition();
  const [query, setQuery] = React.useState(q);
  const [editing, setEditing] = React.useState<CustomerRow | "new" | null>(null);
  const [deleting, setDeleting] = React.useState<CustomerRow | null>(null);
  const timer = React.useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const go = (next: { segment?: string; q?: string; page?: number }) => {
    clearTimeout(timer.current);
    const params = new URLSearchParams();
    const values = { segment, q: query.trim(), page: 1, ...next };
    if (values.segment !== "all") params.set("segment", values.segment);
    if (values.q) params.set("q", values.q);
    if (values.page > 1) params.set("page", String(values.page));
    startTransition(() => router.replace(`/dashboard/customers?${params}`, { scroll: false }));
  };

  return (
    <>
      <div className="overflow-hidden rounded-[14px] border border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-card)]">
        <div className="flex flex-col gap-2 border-b border-[var(--border)] p-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-[var(--foreground-muted)]" />
            <Input
              type="search"
              value={query}
              onChange={(e) => {
                const value = e.target.value;
                setQuery(value);
                clearTimeout(timer.current);
                timer.current = setTimeout(() => go({ q: value.trim() }), 350);
              }}
              placeholder="Nom, numéro, ville ou email…"
              className="h-9 ps-9 text-[13px]"
              aria-label="Rechercher un client"
            />
          </div>
          <div className="flex items-center gap-2">
            <NativeSelect
              value={segment}
              onChange={(e) => go({ segment: e.target.value })}
              className="h-9 w-[190px] text-[12.5px]"
              aria-label="Segment"
            >
              {SEGMENTS.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </NativeSelect>
            {canExport ? (
              <Button asChild variant="secondary" size="sm">
                <a href="/api/customers/export" download>
                  <Download className="size-3.5" /> CSV
                </a>
              </Button>
            ) : null}
            {canWrite ? (
              <Button size="sm" onClick={() => setEditing("new")}>
                <Plus className="size-3.5" /> Client
              </Button>
            ) : null}
          </div>
        </div>

        <Table className={pending ? "opacity-60" : undefined}>
          <THead>
            <TR className="hover:bg-transparent">
              <TH>Client</TH>
              <TH className="hidden sm:table-cell">Ville</TH>
              <TH className="text-end">Commandes</TH>
              <TH className="text-end hidden md:table-cell">Livrées</TH>
              <TH className="text-end hidden md:table-cell">Retours</TH>
              <TH className="text-end">Total dépensé</TH>
              <TH className="hidden lg:table-cell">Dernière commande</TH>
              <TH className="w-10" />
            </TR>
          </THead>
          <TBody>
            {customers.length === 0 ? (
              <TableEmpty colSpan={8}>
                {q || segment !== "all" ? (
                  <EmptyState
                    icon={<Users className="size-5" />}
                    title="Aucun client ne correspond"
                    description="Essayez un autre nom, un autre numéro ou un autre segment."
                    action={
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          setQuery("");
                          go({ q: "", segment: "all" });
                        }}
                      >
                        Voir tous les clients
                      </Button>
                    }
                  />
                ) : (
                  <EmptyState
                    icon={<Users className="size-5" />}
                    title="Aucun client"
                    description="Les clients sont créés automatiquement avec chaque commande, ou manuellement ici."
                    action={
                      canWrite ? (
                        <Button size="sm" onClick={() => setEditing("new")}>
                          Ajouter un client
                        </Button>
                      ) : undefined
                    }
                  />
                )}
              </TableEmpty>
            ) : (
              customers.map((c) => {
                const risk = customerRisk({ delivered: c.deliveredCount, returned: c.returnedCount, isBlacklisted: c.isBlacklisted });
                return (
                  <TR key={c.id}>
                    <TD>
                      <div className="flex flex-wrap items-center gap-2">
                        <Link href={`/dashboard/customers/${c.id}`} className="text-[13px] font-medium hover:underline">
                          {c.name}
                        </Link>
                        {risk.level === "high" || risk.level === "medium" ? (
                          <Badge tone={risk.tone} title={risk.reason}>
                            {risk.label}
                          </Badge>
                        ) : null}
                        {c.tags.slice(0, 2).map((t) => (
                          <Badge key={t} tone="outline">
                            {t}
                          </Badge>
                        ))}
                      </div>
                      <span className="text-[11.5px] tabular text-[var(--foreground-muted)]">{c.phone}</span>
                    </TD>
                    <TD className="hidden sm:table-cell text-[12.5px]">{c.city}</TD>
                    <TD className="text-end tabular text-[12.5px]">{c.ordersCount}</TD>
                    <TD className="text-end tabular text-[12.5px] text-success-600 hidden md:table-cell">{c.deliveredCount}</TD>
                    <TD className="text-end tabular text-[12.5px] text-danger-600 hidden md:table-cell">{c.returnedCount}</TD>
                    <TD className="text-end tabular text-[12.5px] font-medium">{money(c.totalSpent)}</TD>
                    <TD className="hidden lg:table-cell text-[12px] text-[var(--foreground-muted)]">
                      {c.lastOrderAt ? formatDate(c.lastOrderAt) : "—"}
                    </TD>
                    <TD>
                      {canWrite ? (
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon-sm" aria-label={`Actions pour ${c.name}`} loading={busy === c.id}>
                              {busy === c.id ? null : <MoreHorizontal className="size-4" />}
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent>
                            <DropdownMenuItem onSelect={() => setEditing(c)}>
                              <Pencil /> Modifier
                            </DropdownMenuItem>
                            <DropdownMenuItem onSelect={() => run(c.id, () => toggleBlacklistAction(c.id))}>
                              {c.isBlacklisted ? <CheckCircle2 /> : <Ban />}
                              {c.isBlacklisted ? "Retirer de la liste noire" : "Mettre en liste noire"}
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem variant="danger" onSelect={() => setDeleting(c)}>
                              <Trash2 /> Supprimer
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      ) : null}
                    </TD>
                  </TR>
                );
              })
            )}
          </TBody>
        </Table>
        <Pagination
          page={page}
          pageCount={pageCount}
          perPage={perPage}
          total={total}
          noun="client(s)"
          pending={pending}
          onPage={(p) => go({ page: p })}
        />
      </div>

      <CustomerDialog customer={editing} onClose={() => setEditing(null)} />

      <Dialog open={Boolean(deleting)} onOpenChange={(v) => !v && setDeleting(null)}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>Supprimer ce client ?</DialogTitle>
            <DialogDescription>
              {deleting?.name} sera supprimé définitivement. Un client qui a des commandes ne peut pas être supprimé.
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
                if (deleting && (await run("delete", () => deleteCustomerAction(deleting.id)))) setDeleting(null);
              }}
            >
              Supprimer
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function CustomerDialog({ customer, onClose }: { customer: EditableCustomer | "new" | null; onClose: () => void }) {
  return (
    <Dialog open={Boolean(customer)} onOpenChange={(v) => !v && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{customer === "new" ? "Nouveau client" : "Modifier le client"}</DialogTitle>
          <DialogDescription>Les informations client restent strictement dans votre boutique.</DialogDescription>
        </DialogHeader>
        {customer ? <CustomerForm current={customer === "new" ? null : customer} onDone={onClose} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function CustomerForm({ current, onDone }: { current: EditableCustomer | null; onDone: () => void }) {
  const [state, formAction, pending] = useFormAction(saveCustomerAction.bind(null, current?.id ?? null), onDone);
  return (
    <ActionForm action={formAction}>
      <DialogBody className="space-y-3.5">
        <div className="grid gap-3.5 sm:grid-cols-2">
          <Field label="Nom complet" htmlFor="cName" required error={state.errors?.name}>
            <Input id="cName" name="name" defaultValue={current?.name} required />
          </Field>
          <Field label="Téléphone" htmlFor="cPhone" required error={state.errors?.phone}>
            <Input id="cPhone" name="phone" type="tel" defaultValue={current?.phone} required />
          </Field>
          <Field label="Email" htmlFor="cEmail" error={state.errors?.email}>
            <Input id="cEmail" name="email" type="email" defaultValue={current?.email ?? ""} />
          </Field>
          <Field label="Ville" htmlFor="cCity" required error={state.errors?.city}>
            <Input id="cCity" name="city" defaultValue={current?.city} required />
          </Field>
        </div>
        <Field label="Adresse" htmlFor="cAddress" error={state.errors?.address}>
          <Input id="cAddress" name="address" defaultValue={current?.address ?? ""} />
        </Field>
        <Field label="Notes internes" htmlFor="cNotes" error={state.errors?.notes}>
          <Textarea id="cNotes" name="notes" rows={2} defaultValue={current?.notes ?? ""} />
        </Field>
        <Field label="Étiquettes" htmlFor="cTags" hint="Séparées par des virgules (ex. VIP, gros panier)">
          <Input id="cTags" name="tags" defaultValue={current?.tags.join(", ")} />
        </Field>
        <label className="flex items-center gap-2 text-[13px]">
          <input type="checkbox" name="isBlacklisted" defaultChecked={current?.isBlacklisted} className="size-3.5 rounded" />
          Mettre ce client en liste noire
        </label>
      </DialogBody>
      <DialogFooter>
        <Button type="button" variant="secondary" onClick={onDone}>
          Annuler
        </Button>
        <Button type="submit" loading={pending}>
          Enregistrer
        </Button>
      </DialogFooter>
    </ActionForm>
  );
}

/** "Modifier" button of the customer page. */
export function EditCustomerButton({ customer }: { customer: EditableCustomer }) {
  const [open, setOpen] = React.useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <Pencil className="size-4" /> Modifier
      </Button>
      <CustomerDialog customer={open ? customer : null} onClose={() => setOpen(false)} />
    </>
  );
}
