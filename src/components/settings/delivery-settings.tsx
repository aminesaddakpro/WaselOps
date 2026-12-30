"use client";

import * as React from "react";
import { Truck, Star, Trash2, Pencil, Plus, ShieldCheck } from "lucide-react";
import { ActionForm } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { Field, Input, Label } from "@/components/ui/input";
import { Switch } from "@/components/ui/controls";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter, DialogBody } from "@/components/ui/dialog";
import { useCurrency, useMoney } from "@/components/currency";
import { useAction, useFormAction } from "@/components/use-action";
import { moneyToInput } from "@/lib/money";
import { saveDeliveryConfigAction, deleteDeliveryConfigAction, setDefaultDeliveryAction } from "@/app/dashboard/settings/actions";

type Adapter = {
  key: string;
  name: string;
  description: string;
  isDemo: boolean;
  capabilities: { createShipment: boolean; tracking: boolean; cancel: boolean; webhooks: boolean };
  credentialFields: { key: string; label: string; type: "text" | "password"; required: boolean }[];
};

type Config = {
  id: string;
  label: string;
  isActive: boolean;
  isDefault: boolean;
  remitsCod: boolean;
  deliveryCost: number | null;
  returnCost: number | null;
  provider: { key: string; name: string; isDemo: boolean };
  credentialKeys: string[];
};

function SwitchRow({ id, name, label, hint, defaultChecked }: { id: string; name: string; label: string; hint: string; defaultChecked: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-[9px] border border-[var(--border)] px-3 py-2.5">
      <div>
        <Label htmlFor={id} className="cursor-pointer">
          {label}
        </Label>
        <p className="mt-0.5 text-[11.5px] leading-snug text-[var(--foreground-muted)]">{hint}</p>
      </div>
      <Switch id={id} name={name} value="on" defaultChecked={defaultChecked} />
    </div>
  );
}

function ConfigDialog({ adapter, config, first, onClose }: { adapter: Adapter; config?: Config; first: boolean; onClose: () => void }) {
  const currency = useCurrency();
  const [state, formAction, pending] = useFormAction(saveDeliveryConfigAction, onClose);
  const cost = (v: number | null | undefined) => (v === null || v === undefined ? "" : moneyToInput(v).replace(".", ","));

  return (
    <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
      <DialogHeader>
        <DialogTitle>
          {config ? "Modifier" : "Configurer"} {adapter.name}
        </DialogTitle>
        <DialogDescription>
          {adapter.credentialFields.length > 0
            ? "Les identifiants sont chiffrés (AES-256-GCM) et ne sont jamais renvoyés au navigateur."
            : adapter.isDemo
              ? "Ce transporteur est simulé localement : aucune clé n'est nécessaire."
              : "Vous expédiez vous-même et mettez les statuts à jour : aucune clé n'est nécessaire."}
        </DialogDescription>
      </DialogHeader>
      <ActionForm action={formAction}>
        <input type="hidden" name="providerKey" value={adapter.key} />
        <DialogBody className="space-y-3.5">
          <Field label="Nom affiché" htmlFor="dLabel" required error={state.errors?.label}>
            <Input id="dLabel" name="label" defaultValue={config?.label ?? adapter.name} maxLength={80} required />
          </Field>
          {adapter.credentialFields.map((f) => {
            const stored = config?.credentialKeys.includes(f.key) ?? false;
            return (
              <Field
                key={f.key}
                label={f.label}
                htmlFor={`d_${f.key}`}
                required={f.required && !stored}
                error={state.errors?.[`cred_${f.key}`]}
                hint={stored ? "Déjà enregistré. Laissez vide pour le conserver." : undefined}
              >
                <Input
                  id={`d_${f.key}`}
                  name={`cred_${f.key}`}
                  type={f.type}
                  required={f.required && !stored}
                  placeholder={stored ? "••••••••" : undefined}
                  autoComplete="off"
                />
              </Field>
            );
          })}
          <div className="grid gap-3.5 sm:grid-cols-2">
            <Field label={`Coût d'une livraison (${currency})`} htmlFor="dCost" error={state.errors?.deliveryCost} hint="Ce que le transporteur vous facture">
              <Input id="dCost" name="deliveryCost" inputMode="decimal" defaultValue={cost(config?.deliveryCost)} placeholder="Ex. 35" />
            </Field>
            <Field label={`Coût d'un retour (${currency})`} htmlFor="dReturn" error={state.errors?.returnCost} hint="Appliqué aux colis retournés">
              <Input id="dReturn" name="returnCost" inputMode="decimal" defaultValue={cost(config?.returnCost)} placeholder="Ex. 10" />
            </Field>
          </div>
          <SwitchRow
            id="dRemits"
            name="remitsCod"
            label="Ce transporteur encaisse pour vous"
            hint="Le montant reste « à recevoir » après la livraison, jusqu'à ce que vous enregistriez son versement."
            defaultChecked={config?.remitsCod ?? false}
          />
          <SwitchRow
            id="dDefault"
            name="isDefault"
            label="Transporteur par défaut"
            hint="Présélectionné sur les nouvelles commandes."
            defaultChecked={config?.isDefault ?? first}
          />
          <p className="flex items-start gap-1.5 text-[11.5px] leading-relaxed text-[var(--foreground-muted)]">
            <ShieldCheck className="mt-0.5 size-3.5 shrink-0" />
            Les coûts servent à calculer votre bénéfice. Vous pouvez les corriger commande par commande.
          </p>
        </DialogBody>
        <DialogFooter>
          <Button type="button" variant="secondary" onClick={onClose}>
            Annuler
          </Button>
          <Button type="submit" loading={pending}>
            Enregistrer
          </Button>
        </DialogFooter>
      </ActionForm>
    </DialogContent>
  );
}

export function DeliverySettings({ adapters, configs, canManage }: { adapters: Adapter[]; configs: Config[]; canManage: boolean }) {
  const money = useMoney();
  const { busy, run } = useAction();
  const [editing, setEditing] = React.useState<Adapter | null>(null);
  const [removing, setRemoving] = React.useState<Config | null>(null);

  const terms = (c: Config) =>
    [
      c.provider.name,
      c.deliveryCost !== null ? `livraison ${money(c.deliveryCost)}` : null,
      c.returnCost !== null ? `retour ${money(c.returnCost)}` : null,
      c.remitsCod ? "vous reverse le COD" : null,
      c.credentialKeys.length > 0 ? "identifiants chiffrés" : null,
    ]
      .filter(Boolean)
      .join(" · ");

  return (
    <>
      {configs.length > 0 ? (
        <Card className="mb-4">
          <CardHeader>
            <div>
              <CardTitle>Transporteurs configurés</CardTitle>
              <CardDescription>Celui par défaut est présélectionné sur les nouvelles commandes.</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="space-y-2">
            {configs.map((c) => (
              <div key={c.id} className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-[var(--border)] px-3.5 py-2.5">
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2 text-[13px] font-medium">
                    {c.label}
                    {c.isDefault ? <Badge tone="blue">Par défaut</Badge> : null}
                    {c.provider.isDemo ? <Badge tone="amber">démo</Badge> : null}
                    {!c.isActive ? <Badge tone="grey">Désactivé</Badge> : null}
                  </p>
                  <p className="mt-0.5 text-[11.5px] text-[var(--foreground-muted)]">{terms(c)}</p>
                </div>
                {canManage ? (
                  <div className="flex items-center gap-1">
                    {!c.isDefault && c.isActive ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        loading={busy === `default-${c.id}`}
                        onClick={() => run(`default-${c.id}`, () => setDefaultDeliveryAction(c.id))}
                      >
                        <Star className="size-3.5" /> Par défaut
                      </Button>
                    ) : null}
                    {c.isActive ? (
                      <Button variant="ghost" size="icon-sm" aria-label={`Retirer ${c.label}`} onClick={() => setRemoving(c)}>
                        <Trash2 className="size-3.5 text-danger-500" />
                      </Button>
                    ) : null}
                  </div>
                ) : null}
              </div>
            ))}
          </CardContent>
        </Card>
      ) : null}

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {adapters.map((a) => {
          const config = configs.find((c) => c.provider.key === a.key);
          return (
            <Card key={a.key} className="flex flex-col">
              <CardHeader>
                <div>
                  <CardTitle className="flex items-center gap-2">
                    <Truck className="size-4 text-[var(--foreground-muted)]" />
                    {a.name}
                  </CardTitle>
                  <CardDescription className="mt-1">{a.description}</CardDescription>
                </div>
              </CardHeader>
              <CardContent className="mt-auto space-y-3">
                <div className="flex flex-wrap gap-1.5">
                  {a.isDemo ? <Badge tone="amber">Mode démo</Badge> : null}
                  <Badge tone="outline">{a.capabilities.tracking ? "Suivi automatique" : "Suivi manuel"}</Badge>
                  {a.credentialFields.length > 0 ? <Badge tone="outline">Identifiants requis</Badge> : null}
                  {config ? <Badge tone={config.isActive ? "green" : "grey"}>{config.isActive ? "Configuré" : "Désactivé"}</Badge> : null}
                </div>
                {canManage ? (
                  <Button variant="secondary" size="sm" className="w-full" onClick={() => setEditing(a)}>
                    {config ? <Pencil className="size-3.5" /> : <Plus className="size-3.5" />}
                    {config ? (config.isActive ? "Modifier" : "Réactiver") : "Configurer"}
                  </Button>
                ) : null}
              </CardContent>
            </Card>
          );
        })}
      </div>

      <Dialog open={editing !== null} onOpenChange={(open) => !open && setEditing(null)}>
        {editing ? (
          <ConfigDialog
            key={editing.key}
            adapter={editing}
            config={configs.find((c) => c.provider.key === editing.key)}
            first={configs.length === 0}
            onClose={() => setEditing(null)}
          />
        ) : null}
      </Dialog>

      <Dialog open={removing !== null} onOpenChange={(open) => !open && setRemoving(null)}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>Retirer « {removing?.label} » ?</DialogTitle>
            <DialogDescription>
              Il ne sera plus proposé sur les nouvelles commandes. S&apos;il a déjà servi, il est seulement désactivé et votre historique
              est conservé.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setRemoving(null)}>
              Annuler
            </Button>
            <Button
              variant="danger"
              loading={busy === "remove"}
              onClick={async () => {
                if (removing && (await run("remove", () => deleteDeliveryConfigAction(removing.id)))) setRemoving(null);
              }}
            >
              Retirer
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
