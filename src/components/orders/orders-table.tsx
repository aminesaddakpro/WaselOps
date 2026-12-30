"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Search,
  Filter,
  Download,
  Printer,
  MoreHorizontal,
  Eye,
  Trash2,
  X,
  SlidersHorizontal,
} from "lucide-react";
import { Table, THead, TBody, TR, TH, TD, TableEmpty } from "@/components/ui/table";
import { Checkbox } from "@/components/ui/controls";
import { Button } from "@/components/ui/button";
import { Input, NativeSelect } from "@/components/ui/input";
import { OrderStatusBadge, StatusBadge } from "@/components/dashboard/widgets";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/layout";
import { Pagination } from "@/components/ui/pagination";
import { useAction } from "@/components/use-action";
import { ORDER_STATUSES, ORDER_STATUS_META, CONFIRMATION_META } from "@/lib/domain/order-status";
import { formatMoney } from "@/lib/money";
import { formatDate, cn } from "@/lib/utils";
import { bulkStatusAction, deleteOrderAction } from "@/app/dashboard/orders/actions";
import type { OrderStatus } from "@prisma/client";

type Row = {
  id: string;
  reference: string;
  status: OrderStatus;
  confirmationStatus: keyof typeof CONFIRMATION_META;
  total: number;
  currency: string;
  city: string;
  trackingNumber: string | null;
  placedAt: Date;
  customer: { id: string; name: string; phone: string };
  items: { name: string; quantity: number }[];
  deliveryConfig: { id: string; label: string } | null;
  shipments: { id: string; status: string; isDemo: boolean }[];
};

export function OrdersTable({
  orders,
  total,
  page,
  pageCount,
  perPage,
  cities,
  configs,
  canWrite,
  canDelete,
  canExport,
  statusCounts,
  exportQuery,
}: {
  orders: Row[];
  total: number;
  page: number;
  pageCount: number;
  perPage: number;
  cities: string[];
  configs: { id: string; label: string; provider: { name: string } }[];
  canWrite: boolean;
  canDelete: boolean;
  canExport: boolean;
  statusCounts: Record<string, number>;
  exportQuery: string;
}) {
  const router = useRouter();
  const params = useSearchParams();
  const [selected, setSelected] = React.useState<string[]>([]);
  const [search, setSearch] = React.useState(params.get("q") ?? "");
  const [showFilters, setShowFilters] = React.useState(
    Boolean(params.get("status") || params.get("city") || params.get("provider") || params.get("from") || params.get("confirmation")),
  );
  const [confirmDelete, setConfirmDelete] = React.useState<Row | null>(null);
  const { busy, run } = useAction();
  const [pending, startTransition] = React.useTransition();

  const setParam = (key: string, value: string | null) => {
    const next = new URLSearchParams(params.toString());
    if (value && value !== "all") next.set(key, value);
    else next.delete(key);
    if (key !== "page") next.delete("page");
    startTransition(() => router.push(`?${next.toString()}`));
  };

  // Another page or filter shows other orders: forget what was ticked there.
  const visible = selected.filter((id) => orders.some((o) => o.id === id));

  const allSelected = orders.length > 0 && visible.length === orders.length;

  const bulk = async (status: OrderStatus) => {
    if (await run("bulk", () => bulkStatusAction(visible, status))) setSelected([]);
  };

  const remove = async () => {
    if (!confirmDelete) return;
    if (await run("delete", () => deleteOrderAction(confirmDelete.id))) setConfirmDelete(null);
  };

  const activeFilters = ["status", "confirmation", "city", "provider", "from", "to"].filter((k) => params.get(k));

  return (
    <div className="overflow-hidden rounded-[14px] border border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-card)]">
      {/* Toolbar */}
      <div className="flex flex-col gap-3 border-b border-[var(--border)] p-3 sm:flex-row sm:items-center">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setParam("q", search || null);
          }}
          className="relative flex-1"
        >
          <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-[var(--foreground-muted)]" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Référence, client, téléphone, suivi…"
            className="h-9 ps-9 text-[13px]"
            aria-label="Rechercher une commande"
          />
        </form>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant={showFilters || activeFilters.length ? "secondary" : "ghost"}
            size="sm"
            onClick={() => setShowFilters((v) => !v)}
          >
            <Filter className="size-3.5" />
            Filtres
            {activeFilters.length ? (
              <span className="rounded-full bg-[var(--brand)] px-1.5 text-[10px] font-semibold text-[var(--brand-foreground)]">
                {activeFilters.length}
              </span>
            ) : null}
          </Button>
          <NativeSelect
            value={params.get("sort") ?? "recent"}
            onChange={(e) => setParam("sort", e.target.value)}
            className="h-9 w-[160px] text-[12.5px]"
            aria-label="Trier"
          >
            <option value="recent">Plus récentes</option>
            <option value="oldest">Plus anciennes</option>
            <option value="amount_desc">Montant ↓</option>
            <option value="amount_asc">Montant ↑</option>
            <option value="status">Statut</option>
          </NativeSelect>
          {canExport ? (
            <Button asChild variant="secondary" size="sm">
              <a href={`/api/orders/export?${exportQuery}`} download>
                <Download className="size-3.5" /> CSV
              </a>
            </Button>
          ) : null}
        </div>
      </div>

      {showFilters ? (
        <div className="grid gap-3 border-b border-[var(--border)] bg-[var(--surface-muted)]/50 p-3 sm:grid-cols-2 lg:grid-cols-5">
          <label className="space-y-1">
            <span className="text-[11.5px] font-medium text-[var(--foreground-muted)]">Statut</span>
            <NativeSelect
              value={params.get("status") ?? "all"}
              onChange={(e) => setParam("status", e.target.value)}
              className="h-9 text-[12.5px]"
            >
              <option value="all">Tous ({Object.values(statusCounts).reduce((a, b) => a + b, 0)})</option>
              {ORDER_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {ORDER_STATUS_META[s].label} ({statusCounts[s] ?? 0})
                </option>
              ))}
            </NativeSelect>
          </label>
          <label className="space-y-1">
            <span className="text-[11.5px] font-medium text-[var(--foreground-muted)]">Confirmation</span>
            <NativeSelect
              value={params.get("confirmation") ?? "all"}
              onChange={(e) => setParam("confirmation", e.target.value)}
              className="h-9 text-[12.5px]"
            >
              <option value="all">Toutes</option>
              {Object.entries(CONFIRMATION_META).map(([k, v]) => (
                <option key={k} value={k}>
                  {v.label}
                </option>
              ))}
            </NativeSelect>
          </label>
          <label className="space-y-1">
            <span className="text-[11.5px] font-medium text-[var(--foreground-muted)]">Ville</span>
            <NativeSelect value={params.get("city") ?? "all"} onChange={(e) => setParam("city", e.target.value)} className="h-9 text-[12.5px]">
              <option value="all">Toutes</option>
              {cities.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </NativeSelect>
          </label>
          <label className="space-y-1">
            <span className="text-[11.5px] font-medium text-[var(--foreground-muted)]">Transporteur</span>
            <NativeSelect
              value={params.get("provider") ?? "all"}
              onChange={(e) => setParam("provider", e.target.value)}
              className="h-9 text-[12.5px]"
            >
              <option value="all">Tous</option>
              {configs.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </NativeSelect>
          </label>
          <div className="space-y-1">
            <span className="text-[11.5px] font-medium text-[var(--foreground-muted)]">Du / au</span>
            <div className="flex items-center gap-1">
              <Input
                type="date"
                value={params.get("from") ?? ""}
                onChange={(e) => setParam("from", e.target.value || null)}
                className="h-9 text-[12px]"
                aria-label="Du"
              />
              <Input
                type="date"
                value={params.get("to") ?? ""}
                onChange={(e) => setParam("to", e.target.value || null)}
                className="h-9 text-[12px]"
                aria-label="Au"
              />
            </div>
          </div>
          {activeFilters.length ? (
            <div className="sm:col-span-2 lg:col-span-5">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  const next = new URLSearchParams();
                  const q = params.get("q");
                  if (q) next.set("q", q);
                  router.push(`?${next.toString()}`);
                }}
              >
                <X className="size-3.5" /> Réinitialiser les filtres
              </Button>
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Bulk bar */}
      {visible.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2 border-b border-[var(--border)] bg-brand-50/70 px-3 py-2">
          <span className="text-[12.5px] font-medium text-brand-800">{visible.length} sélectionnée(s)</span>
          <Button asChild size="sm" variant="secondary">
            <a href={`/print/slips?ids=${visible.join(",")}`} target="_blank">
              <Printer className="size-3.5" /> Bordereaux
            </a>
          </Button>
          {canWrite ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="sm" variant="secondary" loading={busy === "bulk"}>
                Changer le statut
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start">
              <DropdownMenuLabel>Appliquer à la sélection</DropdownMenuLabel>
              {ORDER_STATUSES.map((s) => (
                <DropdownMenuItem key={s} onSelect={() => bulk(s)}>
                  {ORDER_STATUS_META[s].label}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
          ) : null}
          <Button size="sm" variant="ghost" onClick={() => setSelected([])}>
            Annuler
          </Button>
          <span className="ms-auto hidden text-[11.5px] text-brand-700 sm:inline">
            Les transitions invalides sont ignorées automatiquement.
          </span>
        </div>
      ) : null}

      <Table>
        <THead>
          <TR className="hover:bg-transparent">
            <TH className="w-10">
              <Checkbox
                checked={allSelected ? true : visible.length > 0 ? "indeterminate" : false}
                onCheckedChange={(v) => setSelected(v === true ? orders.map((o) => o.id) : [])}
                aria-label="Tout sélectionner"
              />
            </TH>
            <TH>Référence</TH>
            <TH>Client</TH>
            <TH className="hidden md:table-cell">Produits</TH>
            <TH>Statut</TH>
            <TH className="hidden lg:table-cell">Confirmation</TH>
            <TH className="text-end">Montant</TH>
            <TH className="hidden 2xl:table-cell">Livraison</TH>
            <TH className="sticky end-0 w-10 bg-[var(--surface)] px-2" />
          </TR>
        </THead>
        <TBody>
          {orders.length === 0 ? (
            <TableEmpty colSpan={9}>
              <EmptyState
                icon={<SlidersHorizontal className="size-5" />}
                title="Aucune commande trouvée"
                description="Ajustez vos filtres ou créez une nouvelle commande."
                action={
                  canWrite ? (
                    <Button asChild size="sm">
                      <Link href="/dashboard/orders/new">Nouvelle commande</Link>
                    </Button>
                  ) : undefined
                }
              />
            </TableEmpty>
          ) : (
            orders.map((o) => (
              <TR key={o.id} className={cn(selected.includes(o.id) && "bg-brand-50/40")}>
                <TD>
                  <Checkbox
                    checked={selected.includes(o.id)}
                    onCheckedChange={(v) =>
                      setSelected((s) => (v === true ? [...s, o.id] : s.filter((id) => id !== o.id)))
                    }
                    aria-label={`Sélectionner ${o.reference}`}
                  />
                </TD>
                <TD>
                  <Link href={`/dashboard/orders/${o.id}`} className="font-mono text-[12px] font-medium hover:text-[var(--brand)] hover:underline">
                    {o.reference}
                  </Link>
                  <span className="block text-[11.5px] text-[var(--foreground-muted)]">{formatDate(o.placedAt)}</span>
                </TD>
                <TD>
                  <Link href={`/dashboard/orders/${o.id}`} className="block max-w-[180px] truncate text-[13px] font-medium hover:underline">
                    {o.customer.name}
                  </Link>
                  <span className="block whitespace-nowrap text-[11.5px] text-[var(--foreground-muted)]">
                    {o.customer.phone} · {o.city}
                  </span>
                </TD>
                <TD className="hidden md:table-cell">
                  <span className="block max-w-[170px] truncate text-[12.5px]">{o.items.map((i) => i.name).join(", ")}</span>
                  <span className="text-[11px] text-ink-400">
                    {o.items.reduce((a, i) => a + i.quantity, 0)} article(s)
                  </span>
                </TD>
                <TD>
                  <OrderStatusBadge status={o.status} />
                </TD>
                <TD className="hidden lg:table-cell">
                  <StatusBadge tone={CONFIRMATION_META[o.confirmationStatus].tone} dot>
                    {CONFIRMATION_META[o.confirmationStatus].label}
                  </StatusBadge>
                </TD>
                <TD className="text-end">
                  <span className="tabular text-[13px] font-semibold">{formatMoney(o.total, o.currency)}</span>
                </TD>
                <TD className="hidden 2xl:table-cell">
                  {o.deliveryConfig ? (
                    <span className="block max-w-[130px] truncate text-[12px] text-[var(--foreground-muted)]" title={o.deliveryConfig.label}>{o.deliveryConfig.label}</span>
                  ) : (
                    <span className="text-[12px] text-ink-400">—</span>
                  )}
                  {o.trackingNumber ? (
                    <span className="block font-mono text-[10.5px] text-ink-400">{o.trackingNumber}</span>
                  ) : null}
                </TD>
                <TD className="sticky end-0 bg-[var(--surface)] px-2">
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon-sm" aria-label={`Actions pour ${o.reference}`}>
                        <MoreHorizontal className="size-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent>
                      <DropdownMenuItem asChild>
                        <Link href={`/dashboard/orders/${o.id}`}>
                          <Eye /> Voir le détail
                        </Link>
                      </DropdownMenuItem>
                      <DropdownMenuItem asChild>
                        <a href={`/print/slips?ids=${o.id}`} target="_blank">
                          <Printer /> Imprimer le bordereau
                        </a>
                      </DropdownMenuItem>
                      {canDelete ? (
                        <>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem variant="danger" onSelect={() => setConfirmDelete(o)}>
                            <Trash2 /> Supprimer
                          </DropdownMenuItem>
                        </>
                      ) : null}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </TD>
              </TR>
            ))
          )}
        </TBody>
      </Table>

      {/* Pagination */}
      <Pagination
        page={page}
        pageCount={pageCount}
        perPage={perPage}
        total={total}
        noun="commande(s)"
        pending={pending}
        onPage={(p) => setParam("page", String(p))}
      />

      <Dialog open={Boolean(confirmDelete)} onOpenChange={(v) => !v && setConfirmDelete(null)}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>Supprimer la commande ?</DialogTitle>
            <DialogDescription>
              La commande <strong>{confirmDelete?.reference}</strong> de {confirmDelete?.customer.name} sera définitivement
              supprimée et les articles réservés remis en stock. Cette action est irréversible.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setConfirmDelete(null)}>
              Annuler
            </Button>
            <Button variant="danger" onClick={remove} loading={busy === "delete"}>
              Supprimer définitivement
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
