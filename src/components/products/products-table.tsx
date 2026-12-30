"use client";

import * as React from "react";
import Link from "next/link";
import { Search, Plus, MoreHorizontal, Pencil, Trash2, Package, AlertTriangle, Minus, History, ImageUp } from "lucide-react";
import { toast } from "sonner";
import { Table, THead, TBody, TR, TH, TD, TableEmpty } from "@/components/ui/table";
import { ActionForm } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { Input, Field, Textarea, NativeSelect, Label } from "@/components/ui/input";
import { Switch } from "@/components/ui/controls";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter, DialogBody } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { EmptyState } from "@/components/ui/layout";
import { useCurrency, useMoney } from "@/components/currency";
import { useAction, useFormAction } from "@/components/use-action";
import { moneyToInput } from "@/lib/money";
import { cn, formatDateTime } from "@/lib/utils";
import {
  adjustStockAction,
  createCategoryAction,
  deleteProductAction,
  saveProductAction,
  stockHistoryAction,
  uploadProductImageAction,
  type StockHistoryRow,
} from "@/app/dashboard/catalog-actions";

type Product = {
  id: string;
  name: string;
  sku: string;
  description: string | null;
  imageUrl: string | null;
  price: number;
  cost: number;
  stock: number;
  lowStockThreshold: number;
  isActive: boolean;
  categoryId: string | null;
  category: { id: string; name: string } | null;
  sold: number;
  margin: number;
};
type Category = { id: string; name: string };

const REASONS: Record<string, string> = {
  ORDER: "Commande",
  CANCELLATION: "Commande annulée",
  RETURN: "Retour colis",
  ORDER_EDIT: "Commande modifiée",
  ORDER_DELETED: "Commande supprimée",
  ADJUSTMENT: "Ajustement manuel",
};

export function ProductsTable({
  products,
  categories,
  canWrite,
  initialQuery = "",
}: {
  products: Product[];
  categories: Category[];
  canWrite: boolean;
  initialQuery?: string;
}) {
  const money = useMoney();
  const { busy, run } = useAction();
  const [query, setQuery] = React.useState(initialQuery);
  const [filter, setFilter] = React.useState("all");
  const [editing, setEditing] = React.useState<Product | "new" | null>(null);
  const [deleting, setDeleting] = React.useState<Product | null>(null);
  const [history, setHistory] = React.useState<Product | null>(null);

  const q = query.trim().toLowerCase();
  const filtered = products.filter((p) => {
    if (q && !p.name.toLowerCase().includes(q) && !p.sku.toLowerCase().includes(q)) return false;
    if (filter === "low") return p.stock > 0 && p.stock <= p.lowStockThreshold;
    if (filter === "out") return p.stock === 0;
    if (filter === "inactive") return !p.isActive;
    return true;
  });
  const current = editing === "new" ? null : editing;

  return (
    <>
      <div className="overflow-hidden rounded-[14px] border border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-card)]">
        <div className="flex flex-col gap-2 border-b border-[var(--border)] p-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-[var(--foreground-muted)]" />
            <Input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Rechercher un produit ou un SKU…"
              className="h-9 ps-9 text-[13px]"
              aria-label="Rechercher un produit"
            />
          </div>
          <div className="flex items-center gap-2">
            <NativeSelect value={filter} onChange={(e) => setFilter(e.target.value)} className="h-9 w-[150px] text-[12.5px]" aria-label="Filtre">
              <option value="all">Tous</option>
              <option value="low">Stock faible</option>
              <option value="out">Rupture</option>
              <option value="inactive">Inactifs</option>
            </NativeSelect>
            {canWrite ? (
              <Button size="sm" onClick={() => setEditing("new")}>
                <Plus className="size-3.5" /> Produit
              </Button>
            ) : null}
          </div>
        </div>

        <Table>
          <THead>
            <TR className="hover:bg-transparent">
              <TH>Produit</TH>
              <TH className="hidden sm:table-cell">Catégorie</TH>
              <TH className="text-end">Prix</TH>
              <TH className="text-end hidden md:table-cell">Coût</TH>
              <TH className="text-end hidden md:table-cell">Marge</TH>
              <TH className="text-end">Stock</TH>
              <TH className="text-end hidden lg:table-cell">Vendus</TH>
              <TH className="w-10" />
            </TR>
          </THead>
          <TBody>
            {filtered.length === 0 ? (
              <TableEmpty colSpan={8}>
                {products.length > 0 ? (
                  <EmptyState
                    icon={<Package className="size-5" />}
                    title="Aucun produit ne correspond"
                    description="Modifiez la recherche ou le filtre."
                  />
                ) : (
                  <EmptyState
                    icon={<Package className="size-5" />}
                    title="Aucun produit"
                    description="Ajoutez votre catalogue pour lier les commandes et calculer vos marges réelles."
                    action={
                      canWrite ? (
                        <Button size="sm" onClick={() => setEditing("new")}>
                          Ajouter un produit
                        </Button>
                      ) : undefined
                    }
                  />
                )}
              </TableEmpty>
            ) : (
              filtered.map((p) => (
                <TR key={p.id}>
                  <TD>
                    <div className="flex items-center gap-2.5">
                      <Thumbnail url={p.imageUrl} />
                      <div className="min-w-0">
                        <p className="flex items-center gap-1.5 text-[13px] font-medium">
                          <span className="max-w-[180px] truncate">{p.name}</span>
                          {!p.isActive ? <Badge tone="grey">Inactif</Badge> : null}
                        </p>
                        <p className="font-mono text-[11px] text-[var(--foreground-muted)]">{p.sku}</p>
                      </div>
                    </div>
                  </TD>
                  <TD className="hidden sm:table-cell text-[12.5px] text-[var(--foreground-muted)]">{p.category?.name ?? "—"}</TD>
                  <TD className="text-end tabular text-[12.5px] font-medium">{money(p.price)}</TD>
                  <TD className="text-end tabular text-[12.5px] text-[var(--foreground-muted)] hidden md:table-cell">{money(p.cost)}</TD>
                  <TD className="text-end tabular text-[12.5px] hidden md:table-cell">
                    <span className={p.margin >= 0 ? "text-success-600" : "text-danger-600"}>{p.margin.toFixed(0)} %</span>
                  </TD>
                  <TD className="text-end">
                    <div className="flex items-center justify-end gap-1">
                      {canWrite ? (
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          onClick={() => run(p.id, () => adjustStockAction(p.id, -1))}
                          aria-label={`Retirer une unité de ${p.name}`}
                          disabled={p.stock === 0 || busy === p.id}
                        >
                          <Minus className="size-3" />
                        </Button>
                      ) : null}
                      {p.stock === 0 ? (
                        <Badge tone="red">Rupture</Badge>
                      ) : p.stock <= p.lowStockThreshold ? (
                        <Badge tone="amber">
                          <AlertTriangle className="size-2.5" /> {p.stock}
                        </Badge>
                      ) : (
                        <span className="tabular min-w-7 text-center text-[12.5px]">{p.stock}</span>
                      )}
                      {canWrite ? (
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          onClick={() => run(p.id, () => adjustStockAction(p.id, 1))}
                          aria-label={`Ajouter une unité de ${p.name}`}
                          disabled={busy === p.id}
                        >
                          <Plus className="size-3" />
                        </Button>
                      ) : null}
                    </div>
                  </TD>
                  <TD className="text-end tabular text-[12.5px] hidden lg:table-cell">{p.sold}</TD>
                  <TD>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon-sm" aria-label={`Actions pour ${p.name}`}>
                          <MoreHorizontal className="size-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent>
                        {canWrite ? (
                          <DropdownMenuItem onSelect={() => setEditing(p)}>
                            <Pencil /> Modifier
                          </DropdownMenuItem>
                        ) : null}
                        <DropdownMenuItem onSelect={() => setHistory(p)}>
                          <History /> Mouvements de stock
                        </DropdownMenuItem>
                        {canWrite ? (
                          <>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem variant="danger" onSelect={() => setDeleting(p)}>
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
      </div>

      <Dialog open={Boolean(editing)} onOpenChange={(v) => !v && setEditing(null)}>
        <DialogContent size="lg">
          <DialogHeader>
            <DialogTitle>{current ? "Modifier le produit" : "Nouveau produit"}</DialogTitle>
            <DialogDescription>Le prix de vente et le coût servent au calcul de rentabilité des commandes.</DialogDescription>
          </DialogHeader>
          {editing ? <ProductForm current={current} categories={categories} onDone={() => setEditing(null)} /> : null}
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(history)} onOpenChange={(v) => !v && setHistory(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Mouvements de stock</DialogTitle>
            <DialogDescription>{history?.name} : les 50 derniers changements.</DialogDescription>
          </DialogHeader>
          <DialogBody>{history ? <StockHistory productId={history.id} /> : null}</DialogBody>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(deleting)} onOpenChange={(v) => !v && setDeleting(null)}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>Supprimer le produit ?</DialogTitle>
            <DialogDescription>
              S&apos;il figure dans des commandes, il sera désactivé pour préserver l&apos;historique. Sinon, il sera définitivement supprimé.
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
                if (deleting && (await run("delete", () => deleteProductAction(deleting.id)))) setDeleting(null);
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

function Thumbnail({ url, className }: { url: string | null; className?: string }) {
  return url ? (
    // eslint-disable-next-line @next/next/no-img-element -- seller-provided address, any host
    <img src={url} alt="" loading="lazy" className={cn("size-9 rounded-[7px] border border-[var(--border)] object-cover", className)} />
  ) : (
    <span className={cn("grid size-9 shrink-0 place-items-center rounded-[7px] bg-[var(--surface-muted)]", className)}>
      <Package className="size-4 text-ink-400" />
    </span>
  );
}

function ProductForm({ current, categories, onDone }: { current: Product | null; categories: Category[]; onDone: () => void }) {
  const currency = useCurrency();
  const [state, formAction, pending] = useFormAction(saveProductAction.bind(null, current?.id ?? null), onDone);
  const [imageUrl, setImageUrl] = React.useState(current?.imageUrl ?? "");
  const [uploading, setUploading] = React.useState(false);

  const upload = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    try {
      const data = new FormData();
      data.set("file", file);
      const res = await uploadProductImageAction(data);
      if (res.ok && res.url) setImageUrl(res.url);
      else toast.error(res.message ?? "L'image n'a pas pu être envoyée.");
    } catch {
      toast.error("L'image n'a pas pu être envoyée. Taille maximale : 3,5 Mo.");
    } finally {
      setUploading(false);
    }
  };

  return (
    <ActionForm action={formAction}>
      <DialogBody className="space-y-3.5">
        <div className="grid gap-3.5 sm:grid-cols-2">
          <Field label="Nom du produit" htmlFor="pName" required error={state.errors?.name}>
            <Input id="pName" name="name" defaultValue={current?.name} required />
          </Field>
          <Field label="SKU" htmlFor="pSku" required error={state.errors?.sku}>
            <Input id="pSku" name="sku" defaultValue={current?.sku} required className="uppercase" />
          </Field>
          <Field label={`Prix de vente (${currency})`} htmlFor="pPrice" required error={state.errors?.price}>
            <Input id="pPrice" name="price" inputMode="decimal" defaultValue={current ? moneyToInput(current.price) : ""} required />
          </Field>
          <Field label={`Coût d'achat (${currency})`} htmlFor="pCost" required error={state.errors?.cost}>
            <Input id="pCost" name="cost" inputMode="decimal" defaultValue={current ? moneyToInput(current.cost) : ""} required />
          </Field>
          <Field label="Stock" htmlFor="pStock" required error={state.errors?.stock}>
            {current ? <input type="hidden" name="stockAtOpen" value={current.stock} /> : null}
            <Input id="pStock" name="stock" type="number" min={0} defaultValue={current?.stock ?? 0} required />
          </Field>
          <Field label="Seuil de stock faible" htmlFor="pLow" error={state.errors?.lowStockThreshold}>
            <Input id="pLow" name="lowStockThreshold" type="number" min={0} defaultValue={current?.lowStockThreshold ?? 5} />
          </Field>
        </div>

        <Field label="Catégorie" htmlFor="pCategory">
          <NativeSelect id="pCategory" name="categoryId" defaultValue={current?.categoryId ?? ""}>
            <option value="">Sans catégorie</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </NativeSelect>
        </Field>

        <Field label="Image" htmlFor="pImage" hint="Envoyez une photo (JPG, PNG, WebP, 3,5 Mo max.) ou collez un lien" error={state.errors?.imageUrl}>
          <div className="flex items-center gap-2">
            <Thumbnail url={imageUrl || null} className="size-10" />
            <Input id="pImage" name="imageUrl" value={imageUrl} onChange={(e) => setImageUrl(e.target.value)} placeholder="https://…" />
            <Button asChild variant="secondary" size="sm" className="h-10 cursor-pointer">
              <label>
                <ImageUp className="size-3.5" /> {uploading ? "Envoi…" : "Envoyer"}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="sr-only"
                  disabled={uploading}
                  onChange={(e) => {
                    void upload(e.target.files?.[0]);
                    e.target.value = "";
                  }}
                />
              </label>
            </Button>
          </div>
        </Field>

        <Field label="Description" htmlFor="pDesc" error={state.errors?.description}>
          <Textarea id="pDesc" name="description" rows={3} defaultValue={current?.description ?? ""} />
        </Field>

        <div className="flex items-center justify-between rounded-[9px] border border-[var(--border)] px-3 py-2.5">
          <Label htmlFor="pActive" className="cursor-pointer">
            Produit actif (disponible à la commande)
          </Label>
          <Switch id="pActive" name="isActive" defaultChecked={current?.isActive ?? true} value="on" />
        </div>
      </DialogBody>
      <DialogFooter>
        <Button type="button" variant="secondary" onClick={onDone}>
          Annuler
        </Button>
        <Button type="submit" loading={pending} disabled={uploading}>
          Enregistrer
        </Button>
      </DialogFooter>
    </ActionForm>
  );
}

function StockHistory({ productId }: { productId: string }) {
  const [rows, setRows] = React.useState<StockHistoryRow[] | "error" | null>(null);
  React.useEffect(() => {
    let active = true;
    stockHistoryAction(productId).then(
      (r) => active && setRows(r),
      () => active && setRows("error"),
    );
    return () => {
      active = false;
    };
  }, [productId]);

  if (rows === "error") return <p className="py-6 text-center text-[13px] text-danger-600">Impossible de charger l&apos;historique.</p>;
  if (!rows) return <p className="py-6 text-center text-[13px] text-[var(--foreground-muted)]">Chargement…</p>;
  if (rows.length === 0) {
    return <p className="py-6 text-center text-[13px] text-[var(--foreground-muted)]">Aucun mouvement enregistré pour ce produit.</p>;
  }
  return (
    <ul className="max-h-[50vh] divide-y divide-[var(--border)] overflow-auto">
      {rows.map((r) => (
        <li key={r.id} className="flex items-center justify-between gap-3 py-2.5">
          <div className="min-w-0 text-[12.5px]">
            <p>
              {REASONS[r.reason] ?? r.reason}
              {r.orderReference ? (
                <>
                  {" "}
                  {r.orderId ? (
                    <Link href={`/dashboard/orders/${r.orderId}`} className="font-mono text-[12px] text-[var(--brand)] hover:underline">
                      {r.orderReference}
                    </Link>
                  ) : (
                    <span className="font-mono text-[12px]">{r.orderReference}</span>
                  )}
                </>
              ) : null}
            </p>
            <p className="text-[11.5px] text-[var(--foreground-muted)]">
              {[formatDateTime(r.createdAt), r.actorName, r.note].filter(Boolean).join(" · ")}
            </p>
          </div>
          <div className="shrink-0 text-end">
            <p className={cn("tabular text-[13px] font-semibold", r.delta > 0 ? "text-success-600" : "text-danger-600")}>
              {r.delta > 0 ? "+" : "−"}
              {Math.abs(r.delta)}
            </p>
            <p className="tabular text-[11.5px] text-[var(--foreground-muted)]">reste {r.balance}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}

export function CategoryQuickAdd() {
  const { busy, run } = useAction();
  const [name, setName] = React.useState("");
  return (
    <form
      className="flex gap-2"
      onSubmit={async (e) => {
        e.preventDefault();
        if (await run("add", () => createCategoryAction(name))) setName("");
      }}
    >
      <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nouvelle catégorie" aria-label="Nouvelle catégorie" className="h-9" />
      <Button type="submit" size="sm" variant="secondary" className="h-9" loading={busy === "add"} disabled={!name.trim()}>
        Ajouter
      </Button>
    </form>
  );
}
