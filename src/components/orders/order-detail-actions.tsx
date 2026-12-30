"use client";

import * as React from "react";
import { ArrowRight, Ban, MessageCircle, MessageSquare, PhoneCall, RefreshCw, StickyNote, Truck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, Input, NativeSelect, Textarea } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useAction } from "@/components/use-action";
import { useCurrency } from "@/components/currency";
import { CONFIRMATION_META, isCorrection, nextStatuses, ORDER_STATUS_META, SHIPMENT_STATUS_META } from "@/lib/domain/order-status";
import { moneyToInput } from "@/lib/money";
import { businessDayKey, cn, shiftDayKey } from "@/lib/utils";
import {
  addNoteAction,
  changeStatusAction,
  confirmationAction,
  sendConfirmationMessageAction,
  setDeliveryCostAction,
} from "@/app/dashboard/orders/actions";
import {
  cancelShipmentAction,
  createShipmentAction,
  setShipmentStatusAction,
  syncShipmentAction,
  updateTrackingAction,
} from "@/app/dashboard/delivery/actions";
import type { ConfirmationStatus, OrderStatus, ShipmentStatus } from "@prisma/client";

export function StatusActions({
  orderId,
  status,
  canWrite,
  canCorrect,
  remitted,
  carrierRemitsCod,
}: {
  orderId: string;
  status: OrderStatus;
  canWrite: boolean;
  /** May undo a delivery recorded by mistake. */
  canCorrect: boolean;
  /** The cash of this order is part of a carrier payout. */
  remitted: boolean;
  carrierRemitsCod: boolean;
}) {
  const { busy, run } = useAction();
  const [target, setTarget] = React.useState<OrderStatus | null>(null);
  const [note, setNote] = React.useState("");
  const options = nextStatuses(status).filter((s) => canCorrect || !isCorrection(status, s));
  const correcting = target !== null && isCorrection(status, target);

  if (!canWrite) return <p className="text-[12.5px] text-[var(--foreground-muted)]">Votre rôle ne permet pas de changer le statut.</p>;
  if (status === "DELIVERED" && remitted) {
    return (
      <p className="text-[12.5px] text-[var(--foreground-muted)]">
        Cette commande fait partie d&apos;un versement transporteur. Annulez d&apos;abord le versement pour changer son statut.
      </p>
    );
  }
  if (options.length === 0) {
    return <p className="text-[12.5px] text-[var(--foreground-muted)]">Cette commande est terminée, aucun statut suivant.</p>;
  }

  const consequence = correcting
    ? "La livraison sera annulée : son encaissement et son coût seront retirés de vos finances."
    : status === "DELIVERED" && target === "RETURNED"
      ? "Les articles seront remis en stock et l'encaissement sera retiré de vos finances."
      : target === "DELIVERED"
        ? carrierRemitsCod
          ? "Le COD passera dans « à recevoir » jusqu'au versement du transporteur."
          : "Le COD sera compté comme encaissé dans vos finances."
        : target === "RETURNED" || target === "CANCELLED"
          ? "Les articles seront remis en stock."
          : "Le changement sera ajouté à l'historique de la commande.";

  return (
    <>
      <div className="flex flex-wrap gap-2">
        {options.map((s, i) => {
          const negative = ORDER_STATUS_META[s].group === "closed-negative";
          const correction = isCorrection(status, s);
          return (
            <Button
              key={s}
              size="sm"
              variant={negative || correction || i > 0 ? "secondary" : "primary"}
              className={negative ? "text-danger-600" : undefined}
              onClick={() => setTarget(s)}
            >
              <ArrowRight className="size-3.5 flip-rtl" /> {correction ? "Annuler la livraison" : ORDER_STATUS_META[s].label}
            </Button>
          );
        })}
      </div>

      <Dialog open={Boolean(target)} onOpenChange={(v) => !v && setTarget(null)}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>
              {correcting ? "Annuler la livraison ?" : `Passer au statut « ${target ? ORDER_STATUS_META[target].label : ""} »`}
            </DialogTitle>
            <DialogDescription>{consequence}</DialogDescription>
          </DialogHeader>
          <DialogBody>
            <Field label={correcting ? "Motif" : "Note (facultatif)"} htmlFor="statusNote" required={correcting}>
              <Textarea
                id="statusNote"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                rows={2}
                placeholder={correcting ? "Ex. Statut choisi par erreur" : "Ex. Client absent, colis à représenter demain"}
              />
            </Field>
          </DialogBody>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setTarget(null)}>
              Annuler
            </Button>
            <Button
              loading={busy === "status"}
              disabled={correcting && !note.trim()}
              onClick={async () => {
                if (target && (await run("status", () => changeStatusAction(orderId, target, note)))) {
                  setTarget(null);
                  setNote("");
                }
              }}
            >
              Confirmer
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

const OUTCOMES: { value: ConfirmationStatus; className: string }[] = [
  { value: "CONFIRMED", className: "border-success-100 text-success-700" },
  { value: "NO_ANSWER", className: "border-warning-100 text-warning-700" },
  { value: "WRONG_NUMBER", className: "border-danger-100 text-danger-700" },
  { value: "CANCELLED_BY_CUSTOMER", className: "border-danger-100 text-danger-700" },
];

/** Everything an agent needs during a confirmation call. Used on the order page and in the queue. */
export function ConfirmationControls({
  orderId,
  phone,
  whatsappUrl,
  channels,
}: {
  orderId: string;
  phone: string;
  whatsappUrl: string | null;
  channels: { whatsapp: boolean; sms: boolean };
}) {
  const { busy, run } = useAction();
  const [notes, setNotes] = React.useState("");
  const tomorrow = shiftDayKey(businessDayKey(new Date()), 1);
  const [callback, setCallback] = React.useState(tomorrow);

  const record = async (outcome: ConfirmationStatus, day?: string) => {
    if (await run(outcome, () => confirmationAction(orderId, outcome, notes, day))) setNotes("");
  };

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center gap-1.5">
        <Button asChild variant="secondary" size="sm">
          <a href={`tel:${phone.replace(/\s/g, "")}`}>
            <PhoneCall className="size-3.5" /> Appeler
          </a>
        </Button>
        {whatsappUrl ? (
          <Button asChild variant="ghost" size="sm">
            <a href={whatsappUrl} target="_blank" rel="noopener noreferrer">
              <MessageCircle className="size-3.5" /> Écrire sur WhatsApp
            </a>
          </Button>
        ) : null}
        {channels.whatsapp ? (
          <Button
            variant="ghost"
            size="sm"
            loading={busy === "whatsapp"}
            disabled={Boolean(busy)}
            onClick={() => run("whatsapp", () => sendConfirmationMessageAction(orderId, "WHATSAPP"))}
          >
            <MessageCircle className="size-3.5" /> Envoi automatique
          </Button>
        ) : null}
        {channels.sms ? (
          <Button
            variant="ghost"
            size="sm"
            loading={busy === "sms"}
            disabled={Boolean(busy)}
            onClick={() => run("sms", () => sendConfirmationMessageAction(orderId, "SMS"))}
          >
            <MessageSquare className="size-3.5" /> SMS
          </Button>
        ) : null}
      </div>
      <Input
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
        placeholder="Note de l'appel (facultatif)"
        aria-label="Note de l'appel"
        className="h-9 text-[12.5px]"
      />
      <div className="flex flex-wrap items-center gap-1.5">
        {OUTCOMES.map((o) => (
          <Button
            key={o.value}
            size="sm"
            variant="secondary"
            loading={busy === o.value}
            disabled={Boolean(busy)}
            onClick={() => record(o.value)}
            className={o.className}
          >
            {CONFIRMATION_META[o.value].label}
          </Button>
        ))}
        <span className="flex items-center gap-1">
          <Button
            size="sm"
            variant="secondary"
            loading={busy === "POSTPONED"}
            disabled={Boolean(busy) || !callback}
            onClick={() => record("POSTPONED", callback)}
          >
            Rappeler le
          </Button>
          <Input
            type="date"
            min={tomorrow}
            value={callback}
            onChange={(e) => setCallback(e.target.value)}
            aria-label="Date de rappel"
            className="h-8 w-[140px] text-[12px]"
          />
        </span>
      </div>
    </div>
  );
}

export function ConfirmationPanel({
  current,
  canConfirm,
  ...controls
}: {
  current: ConfirmationStatus;
  canConfirm: boolean;
} & React.ComponentProps<typeof ConfirmationControls>) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Confirmation</CardTitle>
        <Badge tone={CONFIRMATION_META[current].tone} dot>
          {CONFIRMATION_META[current].label}
        </Badge>
      </CardHeader>
      <CardContent>
        {canConfirm ? (
          <ConfirmationControls {...controls} />
        ) : (
          <p className="text-[12.5px] text-[var(--foreground-muted)]">Votre rôle ne permet pas de confirmer les commandes.</p>
        )}
      </CardContent>
    </Card>
  );
}

type ShipmentView = {
  id: string;
  trackingNumber: string | null;
  status: ShipmentStatus;
  providerName: string;
  isDemo: boolean;
  /** The carrier can be asked for news. */
  canSync: boolean;
};

const OPEN_SHIPMENT: ShipmentStatus[] = ["PENDING", "CREATED", "PICKED_UP", "IN_TRANSIT", "OUT_FOR_DELIVERY", "FAILED"];

export function ShipmentPanel({
  orderId,
  trackingNumber,
  configs,
  defaultConfigId,
  shipments,
  canWrite,
  canShip,
  manualStatuses,
}: {
  orderId: string;
  trackingNumber: string | null;
  configs: { id: string; label: string; provider: { name: string; isDemo: boolean } }[];
  defaultConfigId: string | null;
  shipments: ShipmentView[];
  canWrite: boolean;
  /** The order is at a stage where a parcel can be created. */
  canShip: boolean;
  manualStatuses: ShipmentStatus[];
}) {
  const { busy, run } = useAction();
  const [configId, setConfigId] = React.useState(configs.find((c) => c.id === defaultConfigId)?.id ?? configs[0]?.id ?? "");
  const [tracking, setTracking] = React.useState(trackingNumber ?? "");
  const [status, setStatus] = React.useState("");
  const active = shipments.find((s) => OPEN_SHIPMENT.includes(s.status));
  const past = shipments.filter((s) => s !== active);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Expédition</CardTitle>
        {(active ?? shipments[0])?.isDemo ? <Badge tone="amber">Démo</Badge> : null}
      </CardHeader>
      <CardContent className="space-y-3">
        {active ? (
          <div className="rounded-[9px] bg-[var(--surface-muted)] px-3 py-2.5">
            <div className="flex items-center justify-between gap-2">
              <p className="font-mono text-[12px]">{active.trackingNumber ?? "sans numéro"}</p>
              <Badge tone={SHIPMENT_STATUS_META[active.status].tone} dot>
                {SHIPMENT_STATUS_META[active.status].label}
              </Badge>
            </div>
            <p className="mt-0.5 text-[11.5px] text-[var(--foreground-muted)]">{active.providerName}</p>
          </div>
        ) : null}

        {canWrite && active ? (
          <>
            <div className="flex gap-2">
              <NativeSelect value={status} onChange={(e) => setStatus(e.target.value)} className="h-9" aria-label="Nouveau statut du colis">
                <option value="">Mettre à jour le colis…</option>
                {manualStatuses
                  .filter((s) => s !== active.status)
                  .map((s) => (
                    <option key={s} value={s}>
                      {SHIPMENT_STATUS_META[s].label}
                    </option>
                  ))}
              </NativeSelect>
              <Button
                size="sm"
                className="h-9"
                disabled={!status}
                loading={busy === "set"}
                onClick={async () => {
                  if (await run("set", () => setShipmentStatusAction(active.id, status))) setStatus("");
                }}
              >
                OK
              </Button>
            </div>
            <div className="flex flex-wrap gap-2">
              {active.canSync ? (
                <Button size="sm" variant="secondary" loading={busy === "sync"} onClick={() => run("sync", () => syncShipmentAction(active.id))}>
                  <RefreshCw className="size-3.5" /> Synchroniser
                </Button>
              ) : null}
              {active.status === "PENDING" || active.status === "CREATED" ? (
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-danger-600"
                  loading={busy === "cancel"}
                  onClick={() => run("cancel", () => cancelShipmentAction(active.id))}
                >
                  <Ban className="size-3.5" /> Annuler l&apos;expédition
                </Button>
              ) : null}
            </div>
          </>
        ) : null}

        {canWrite && !active && canShip ? (
          configs.length === 0 ? (
            <p className="text-[12.5px] text-[var(--foreground-muted)]">Aucun transporteur configuré dans les paramètres.</p>
          ) : (
            <Field label="Transporteur" htmlFor="shipConfig">
              <div className="flex gap-2">
                <NativeSelect id="shipConfig" value={configId} onChange={(e) => setConfigId(e.target.value)} className="h-9">
                  {configs.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label} {c.provider.isDemo && !/démo/i.test(c.label) ? "(démo)" : ""}
                    </option>
                  ))}
                </NativeSelect>
                <Button size="sm" className="h-9" loading={busy === "create"} onClick={() => run("create", () => createShipmentAction(orderId, configId))}>
                  <Truck className="size-3.5" /> Expédier
                </Button>
              </div>
            </Field>
          )
        ) : null}
        {!active && !canShip && shipments.length === 0 ? (
          <p className="text-[12.5px] text-[var(--foreground-muted)]">Confirmez la commande pour pouvoir l&apos;expédier.</p>
        ) : null}

        {canWrite && (active || trackingNumber) ? (
          <Field label="N° de suivi" htmlFor="trackingInput">
            <div className="flex gap-2">
              <Input id="trackingInput" value={tracking} onChange={(e) => setTracking(e.target.value)} className="h-9" />
              <Button
                size="sm"
                variant="secondary"
                className="h-9"
                disabled={tracking.trim() === (trackingNumber ?? "")}
                loading={busy === "tracking"}
                onClick={() => run("tracking", () => updateTrackingAction(orderId, tracking))}
              >
                Enregistrer
              </Button>
            </div>
          </Field>
        ) : null}

        {past.length > 0 ? (
          <ul className="space-y-1.5 border-t border-[var(--border)] pt-3">
            {past.map((s) => (
              <li key={s.id} className="flex items-center justify-between gap-2 text-[12px]">
                <span className="min-w-0 truncate">
                  <span className="font-mono">{s.trackingNumber ?? "sans numéro"}</span>
                  <span className="text-[var(--foreground-muted)]"> · {s.providerName}</span>
                </span>
                <Badge tone={SHIPMENT_STATUS_META[s.status].tone}>{SHIPMENT_STATUS_META[s.status].label}</Badge>
              </li>
            ))}
          </ul>
        ) : null}
      </CardContent>
    </Card>
  );
}

/** Real carrier price of a finished parcel, replacing the estimate used in the reports. */
export function DeliveryCostField({ orderId, cost }: { orderId: string; cost: number | null }) {
  const { busy, run } = useAction();
  const currency = useCurrency();
  const saved = cost === null ? "" : moneyToInput(cost).replace(".", ",");
  const [value, setValue] = React.useState(saved);
  return (
    <Field label={`Coût réel de livraison (${currency})`} htmlFor="deliveryCost" hint="Vide = estimation automatique">
      <div className="flex gap-2">
        <Input id="deliveryCost" inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} className="h-9" />
        <Button
          size="sm"
          variant="secondary"
          className={cn("h-9")}
          disabled={value === saved}
          loading={busy === "cost"}
          onClick={() => run("cost", () => setDeliveryCostAction(orderId, value))}
        >
          Enregistrer
        </Button>
      </div>
    </Field>
  );
}

export function NoteComposer({ orderId }: { orderId: string }) {
  const { busy, run } = useAction();
  const [value, setValue] = React.useState("");

  return (
    <div className="border-t border-[var(--border)] px-5 py-4">
      <Field label="Ajouter une note interne" htmlFor="noteComposer">
        <Textarea id="noteComposer" value={value} onChange={(e) => setValue(e.target.value)} rows={2} placeholder="Suivi, appel, remarque…" />
      </Field>
      <div className="mt-2 flex justify-end">
        <Button
          size="sm"
          loading={busy === "note"}
          disabled={!value.trim()}
          onClick={async () => {
            if (await run("note", () => addNoteAction(orderId, value))) setValue("");
          }}
        >
          <StickyNote className="size-3.5" /> Ajouter
        </Button>
      </div>
    </div>
  );
}
