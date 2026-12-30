"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2, Package, Search, ShieldAlert } from "lucide-react";
import { toast } from "sonner";
import { ActionForm } from "@/components/ui/action-form";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, Input, NativeSelect, Textarea } from "@/components/ui/input";
import { MoneyInput } from "@/components/ui/money-input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useCurrency, useMoney } from "@/components/currency";
import { CREATABLE_STATUSES, MOROCCAN_CITIES, ORDER_SOURCE_LABELS, ORDER_STATUS_META } from "@/lib/domain/order-status";
import { moneyToInput } from "@/lib/money";
import { cn } from "@/lib/utils";
import {
  createOrderAction,
  lookupCustomerAction,
  updateOrderAction,
  type CustomerLookup,
  type FormState,
} from "@/app/dashboard/orders/actions";
import type { OrderSource, OrderStatus } from "@prisma/client";

type Product = { id: string; name: string; sku: string; price: number; cost: number; stock: number };
type Customer = { id: string; name: string; phone: string; city: string; address: string | null };
type Config = { id: string; label: string; isDefault: boolean; provider: { name: string; isDemo: boolean } };

type Item = {
  key: string;
  productId: string | null;
  name: string;
  sku: string | null;
  quantity: number;
  unitPrice: number;
  unitCost: number;
};

type InitialOrder = {
  id: string;
  source: OrderSource;
  city: string;
  address: string | null;
  notes: string | null;
  internalNotes: string | null;
  shippingFee: number;
  discount: number;
  deliveryConfigId: string | null;
  customer: { name: string; phone: string; email: string | null };
  items: Omit<Item, "key">[];
};

const FORM_SOURCES: OrderSource[] = ["MANUAL", "INSTAGRAM", "FACEBOOK", "WHATSAPP", "STORE"];

const blankItem = (key: number): Item => ({
  key: `item-${key}`,
  productId: null,
  name: "",
  sku: null,
  quantity: 1,
  unitPrice: 0,
  unitCost: 0,
});

export function OrderForm({
  mode,
  products,
  customers,
  configs,
  initial,
  prefill,
}: {
  mode: "create" | "edit";
  products: Product[];
  customers: Customer[];
  configs: Config[];
  initial?: InitialOrder;
  /** Customer to start a new order with. */
  prefill?: Customer | null;
}) {
  const router = useRouter();
  const money = useMoney();
  const currency = useCurrency();
  const action = mode === "create" ? createOrderAction : updateOrderAction.bind(null, initial!.id);
  const [state, formAction, pending] = React.useActionState<FormState, FormData>(action, { ok: false });

  const [customerName, setCustomerName] = React.useState(initial?.customer.name ?? prefill?.name ?? "");
  const [customerPhone, setCustomerPhone] = React.useState(initial?.customer.phone ?? prefill?.phone ?? "");
  const [city, setCity] = React.useState(initial?.city ?? prefill?.city ?? "");
  const [address, setAddress] = React.useState(initial?.address ?? prefill?.address ?? "");
  const [shippingFee, setShippingFee] = React.useState(initial?.shippingFee ?? 0);
  const [discount, setDiscount] = React.useState(initial?.discount ?? 0);
  const [items, setItems] = React.useState<Item[]>(() =>
    initial ? initial.items.map((i, n) => ({ ...i, key: `item-${n}` })) : [blankItem(0)],
  );
  const nextKey = React.useRef(items.length);
  const [customerQuery, setCustomerQuery] = React.useState("");
  const [productQuery, setProductQuery] = React.useState<{ key: string; text: string } | null>(null);
  const [known, setKnown] = React.useState<CustomerLookup>(null);

  React.useEffect(() => {
    if (state.ok) {
      toast.success(mode === "create" ? "Commande créée" : "Commande mise à jour");
      if (state.warning) toast.warning(state.warning);
      router.push(`/dashboard/orders/${state.orderId}`);
    } else if (state.message) toast.error(state.message);
  }, [state, router, mode]);

  // Look the number up while it is being typed: a serial refuser is best spotted before shipping.
  React.useEffect(() => {
    let current = true;
    const timer = setTimeout(async () => {
      const found = await lookupCustomerAction(customerPhone).catch(() => null);
      if (current) setKnown(found);
    }, 400);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [customerPhone]);

  const subtotal = items.reduce((a, i) => a + i.quantity * i.unitPrice, 0);
  const total = Math.max(0, subtotal + shippingFee - discount);
  const costsKnown = items.some((i) => i.unitCost > 0);
  const estimatedMargin = subtotal - discount - items.reduce((a, i) => a + i.quantity * i.unitCost, 0);

  const filteredCustomers = React.useMemo(() => {
    const q = customerQuery.trim().toLowerCase();
    const digits = q.replace(/\D/g, "").replace(/^(212|0)/, "");
    if (!q) return [];
    return customers
      .filter((c) => c.name.toLowerCase().includes(q) || (digits.length >= 3 && c.phone.replace(/\D/g, "").includes(digits)))
      .slice(0, 5);
  }, [customerQuery, customers]);

  const updateItem = (key: string, patch: Partial<Item>) =>
    setItems((s) => s.map((i) => (i.key === key ? { ...i, ...patch } : i)));

  return (
    <ActionForm action={formAction} className="grid gap-4 lg:grid-cols-[1fr_340px]">
      <input
        type="hidden"
        name="items"
        value={JSON.stringify(
          items.map(({ productId, name, sku, quantity, unitPrice, unitCost }) => ({ productId, name, sku, quantity, unitPrice, unitCost })),
        )}
      />
      <input type="hidden" name="shippingFee" value={moneyToInput(shippingFee)} />
      <input type="hidden" name="discount" value={moneyToInput(discount)} />

      <div className="space-y-4">
        <Card>
          <CardHeader>
            <CardTitle>Client</CardTitle>
            {known ? <Badge tone={known.risk.tone}>{known.risk.label}</Badge> : null}
          </CardHeader>
          <CardContent className="space-y-3.5">
            <div className="relative">
              <Field label="Rechercher un client existant" htmlFor="customerSearch" hint="Tapez un nom ou un numéro">
                <div className="relative">
                  <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-[var(--foreground-muted)]" />
                  <Input
                    id="customerSearch"
                    value={customerQuery}
                    onChange={(e) => setCustomerQuery(e.target.value)}
                    placeholder="Ex. Fatima ou 0612…"
                    className="ps-9"
                    autoComplete="off"
                  />
                </div>
              </Field>
              {filteredCustomers.length > 0 ? (
                <ul className="absolute z-20 mt-1 w-full overflow-hidden rounded-[10px] border border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-overlay)]">
                  {filteredCustomers.map((c) => (
                    <li key={c.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setCustomerName(c.name);
                          setCustomerPhone(c.phone);
                          setCity(c.city);
                          setAddress(c.address ?? "");
                          setCustomerQuery("");
                        }}
                        className="flex w-full items-center justify-between gap-3 px-3 py-2 text-start text-[13px] hover:bg-[var(--surface-muted)]"
                      >
                        <span className="font-medium">{c.name}</span>
                        <span className="text-[12px] text-[var(--foreground-muted)]">
                          {c.phone} · {c.city}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>

            <div className="grid gap-3.5 sm:grid-cols-2">
              <Field label="Nom du client" htmlFor="customerName" required error={state.errors?.customerName}>
                <Input id="customerName" name="customerName" value={customerName} onChange={(e) => setCustomerName(e.target.value)} required />
              </Field>
              <Field label="Téléphone" htmlFor="customerPhone" required error={state.errors?.customerPhone}>
                <Input
                  id="customerPhone"
                  name="customerPhone"
                  type="tel"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="0612345678"
                  required
                />
              </Field>
              <Field label="Email (facultatif)" htmlFor="customerEmail" error={state.errors?.customerEmail}>
                <Input id="customerEmail" name="customerEmail" type="email" defaultValue={initial?.customer.email ?? ""} />
              </Field>
              <Field label="Ville" htmlFor="city" required error={state.errors?.city}>
                <Input id="city" name="city" list="order-cities" value={city} onChange={(e) => setCity(e.target.value)} required />
                <datalist id="order-cities">
                  {MOROCCAN_CITIES.map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
              </Field>
            </div>

            {known && (known.risk.level === "high" || known.risk.level === "medium") ? (
              <p
                role="status"
                className={cn(
                  "flex items-start gap-2 rounded-[9px] px-3 py-2 text-[12.5px]",
                  known.risk.level === "high" ? "bg-danger-50 text-danger-700" : "bg-warning-50 text-warning-700",
                )}
              >
                <ShieldAlert className="mt-0.5 size-4 shrink-0" />
                <span>
                  <strong>{known.name}</strong> : {known.risk.reason} Confirmez bien la commande avant d&apos;expédier.
                </span>
              </p>
            ) : null}

            <Field label="Adresse de livraison" htmlFor="address" error={state.errors?.address}>
              <Textarea id="address" name="address" value={address} onChange={(e) => setAddress(e.target.value)} rows={2} />
            </Field>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Produits</CardTitle>
            <Button type="button" variant="secondary" size="sm" onClick={() => setItems((s) => [...s, blankItem(nextKey.current++)])}>
              <Plus className="size-3.5" /> Ajouter
            </Button>
          </CardHeader>
          <CardContent className="space-y-3">
            {state.errors?.items ? (
              <p role="alert" className="text-[12.5px] text-danger-600">
                {state.errors.items}
              </p>
            ) : null}
            {items.map((item, idx) => {
              const q = productQuery?.key === item.key ? productQuery.text.trim().toLowerCase() : "";
              const matches = q
                ? products.filter((p) => p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q)).slice(0, 5)
                : [];
              const product = item.productId ? products.find((p) => p.id === item.productId) : undefined;
              return (
                <div key={item.key} className="rounded-[10px] border border-[var(--border)] p-3">
                  <div className="flex items-start gap-2">
                    <div className="relative flex-1">
                      <Field label={idx === 0 ? "Produit" : `Produit ${idx + 1}`} htmlFor={`product-${item.key}`}>
                        <Input
                          id={`product-${item.key}`}
                          value={item.name}
                          onChange={(e) => {
                            setProductQuery({ key: item.key, text: e.target.value });
                            updateItem(item.key, { name: e.target.value, productId: null, sku: null });
                          }}
                          placeholder="Rechercher un produit ou saisir un nom"
                          autoComplete="off"
                          required
                        />
                      </Field>
                      {matches.length > 0 ? (
                        <ul className="absolute z-20 mt-1 w-full overflow-hidden rounded-[10px] border border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-overlay)]">
                          {matches.map((p) => (
                            <li key={p.id}>
                              <button
                                type="button"
                                onClick={() => {
                                  updateItem(item.key, {
                                    productId: p.id,
                                    name: p.name,
                                    sku: p.sku,
                                    unitPrice: p.price,
                                    unitCost: p.cost,
                                  });
                                  setProductQuery(null);
                                }}
                                className="flex w-full items-center justify-between gap-3 px-3 py-2 text-start text-[12.5px] hover:bg-[var(--surface-muted)]"
                              >
                                <span className="flex items-center gap-2">
                                  <Package className="size-3.5 text-[var(--foreground-muted)]" />
                                  {p.name}
                                </span>
                                <span className={cn("text-[11.5px]", p.stock > 0 ? "text-[var(--foreground-muted)]" : "text-danger-600")}>
                                  {p.sku} · {money(p.price)} · {p.stock > 0 ? `stock ${p.stock}` : "rupture"}
                                </span>
                              </button>
                            </li>
                          ))}
                        </ul>
                      ) : null}
                    </div>
                    {items.length > 1 ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        className="mt-6 text-danger-500"
                        onClick={() => setItems((s) => s.filter((i) => i.key !== item.key))}
                        aria-label={`Retirer le produit ${idx + 1}`}
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    ) : null}
                  </div>
                  <div className="mt-2.5 grid grid-cols-3 gap-2">
                    <Field label="Quantité" htmlFor={`qty-${item.key}`}>
                      <Input
                        id={`qty-${item.key}`}
                        type="number"
                        min={1}
                        value={item.quantity || ""}
                        onChange={(e) => updateItem(item.key, { quantity: Math.max(0, Math.trunc(Number(e.target.value)) || 0) })}
                        onBlur={() => item.quantity < 1 && updateItem(item.key, { quantity: 1 })}
                        className="h-9"
                        required
                      />
                    </Field>
                    <Field label={`Prix (${currency})`} htmlFor={`price-${item.key}`}>
                      <MoneyInput
                        id={`price-${item.key}`}
                        value={item.unitPrice}
                        onValueChange={(unitPrice) => updateItem(item.key, { unitPrice })}
                        className="h-9"
                      />
                    </Field>
                    <Field label={`Coût (${currency})`} htmlFor={`cost-${item.key}`}>
                      <MoneyInput
                        id={`cost-${item.key}`}
                        value={item.unitCost}
                        onValueChange={(unitCost) => updateItem(item.key, { unitCost })}
                        className="h-9"
                        disabled={Boolean(item.productId)}
                      />
                    </Field>
                  </div>
                  {product ? (
                    <p className="mt-2 text-[11.5px] text-[var(--foreground-muted)]">
                      Lié au catalogue · {product.stock} en stock · coût repris de la fiche produit
                    </p>
                  ) : null}
                  {mode === "create" && product && item.quantity > product.stock ? (
                    <p className="mt-1 text-[11.5px] font-medium text-warning-700">
                      Stock insuffisant : la commande sera acceptée, à réapprovisionner avant l&apos;envoi.
                    </p>
                  ) : null}
                </div>
              );
            })}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Notes</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3.5 sm:grid-cols-2">
            <Field label="Note pour la livraison" htmlFor="notes" hint="Imprimée sur le bordereau">
              <Textarea id="notes" name="notes" defaultValue={initial?.notes ?? ""} rows={3} />
            </Field>
            <Field label="Note interne (équipe)" htmlFor="internalNotes">
              <Textarea id="internalNotes" name="internalNotes" defaultValue={initial?.internalNotes ?? ""} rows={3} />
            </Field>
          </CardContent>
        </Card>
      </div>

      {/* Summary rail */}
      <div className="space-y-4 lg:sticky lg:top-20 lg:self-start">
        <Card>
          <CardHeader>
            <CardTitle>Récapitulatif</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-2">
              <Field label={`Frais de livraison (${currency})`} htmlFor="shippingFee" hint="Facturés au client" error={state.errors?.shippingFee}>
                <MoneyInput id="shippingFee" value={shippingFee} onValueChange={setShippingFee} className="h-9" />
              </Field>
              <Field label={`Remise (${currency})`} htmlFor="discount" error={state.errors?.discount}>
                <MoneyInput id="discount" value={discount} onValueChange={setDiscount} className="h-9" />
              </Field>
            </div>

            <dl className="space-y-1.5 border-t border-[var(--border)] pt-3 text-[13px]">
              <div className="flex justify-between">
                <dt className="text-[var(--foreground-muted)]">Sous-total</dt>
                <dd className="tabular">{money(subtotal)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[var(--foreground-muted)]">Livraison</dt>
                <dd className="tabular">{money(shippingFee)}</dd>
              </div>
              {discount > 0 ? (
                <div className="flex justify-between">
                  <dt className="text-[var(--foreground-muted)]">Remise</dt>
                  <dd className="tabular text-danger-600">− {money(discount)}</dd>
                </div>
              ) : null}
              <div className="flex justify-between border-t border-[var(--border)] pt-2 text-[15px] font-semibold">
                <dt>Total à encaisser</dt>
                <dd className="tabular">{money(total)}</dd>
              </div>
            </dl>

            {costsKnown ? (
              <div
                className={cn(
                  "rounded-[9px] px-3 py-2 text-[12px]",
                  estimatedMargin >= 0 ? "bg-success-50 text-success-700" : "bg-danger-50 text-danger-700",
                )}
              >
                Marge estimée (hors transport et publicité) : <strong className="tabular">{money(estimatedMargin)}</strong>
              </div>
            ) : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Logistique</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <Field label="Transporteur" htmlFor="deliveryConfigId">
              <NativeSelect
                id="deliveryConfigId"
                name="deliveryConfigId"
                defaultValue={initial ? (initial.deliveryConfigId ?? "") : (configs.find((c) => c.isDefault)?.id ?? "")}
                className="h-9"
              >
                <option value="">Aucun (à définir)</option>
                {configs.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label} {c.provider.isDemo && !/démo/i.test(c.label) ? "(démo)" : ""}
                  </option>
                ))}
              </NativeSelect>
            </Field>

            {mode === "create" ? (
              <Field label="Statut initial" htmlFor="status">
                <NativeSelect id="status" name="status" defaultValue={"NEW" satisfies OrderStatus} className="h-9">
                  {CREATABLE_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {ORDER_STATUS_META[s].label}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
            ) : null}

            <Field label="Source" htmlFor="source">
              <NativeSelect id="source" name="source" defaultValue={initial?.source ?? "MANUAL"} className="h-9">
                {(initial && !FORM_SOURCES.includes(initial.source) ? [...FORM_SOURCES, initial.source] : FORM_SOURCES).map((s) => (
                  <option key={s} value={s}>
                    {ORDER_SOURCE_LABELS[s]}
                  </option>
                ))}
              </NativeSelect>
            </Field>
          </CardContent>
        </Card>

        <div className="flex flex-col gap-2">
          <Button type="submit" size="lg" loading={pending || state.ok}>
            {mode === "create" ? "Créer la commande" : "Enregistrer les modifications"}
          </Button>
          <Button type="button" variant="ghost" onClick={() => router.back()}>
            Annuler
          </Button>
        </div>
      </div>
    </ActionForm>
  );
}
