import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Pencil, MapPin, Phone, Mail, Package, Printer, Truck, Clock, CircleDollarSign } from "lucide-react";
import { can, requirePermission } from "@/lib/auth/context";
import { getCarriers, getCustomerHistory, getOrderDetail } from "@/lib/queries/orders";
import { PageHeader } from "@/components/ui/layout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { OrderStatusBadge } from "@/components/dashboard/widgets";
import { confirmationMessage, whatsappLink } from "@/lib/confirmation-message";
import { CONFIRMATION_META, isEditable, ORDER_SOURCE_LABELS } from "@/lib/domain/order-status";
import { customerRisk } from "@/lib/domain/risk";
import { MANUAL_SHIPMENT_STATUSES } from "@/lib/domain/shipments";
import { getAdapter } from "@/lib/integrations/delivery/registry";
import { messagingStatus } from "@/lib/integrations/messaging";
import { formatMoney } from "@/lib/money";
import { formatDateTime, formatDate } from "@/lib/utils";
import {
  ConfirmationPanel,
  DeliveryCostField,
  NoteComposer,
  ShipmentPanel,
  StatusActions,
} from "@/components/orders/order-detail-actions";

export const metadata: Metadata = { title: "Détail de la commande" };

const EVENT_DOT: Record<string, string> = {
  STATUS_CHANGE: "bg-brand-500 ring-brand-200",
  CONFIRMATION: "bg-success-500 ring-success-100",
  SHIPMENT: "bg-cyan-500 ring-cyan-500/30",
  PAYMENT: "bg-warning-500 ring-warning-100",
};

export default async function OrderDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requirePermission("orders:read");
  const { id } = await params;
  const [order, configs] = await Promise.all([getOrderDetail(ctx.business.id, id), getCarriers(ctx.business.id)]);
  if (!order) notFound();

  const history = (await getCustomerHistory(ctx.business.id, [order.customerId])).get(order.customerId);
  const risk = customerRisk({ delivered: 0, returned: 0, ...history, isBlacklisted: order.customer.isBlacklisted });
  const messaging = messagingStatus();
  const money = (v: number) => formatMoney(v, order.currency);

  const canWrite = can(ctx, "orders:write");
  const canConfirm = can(ctx, "orders:confirm");
  const awaitingConfirmation = order.status === "NEW" || order.status === "PENDING_CONFIRMATION";
  const finished = order.status === "DELIVERED" || order.status === "RETURNED";

  return (
    <div>
      <PageHeader
        breadcrumbs={[
          { label: "Tableau de bord", href: "/dashboard" },
          { label: "Commandes", href: "/dashboard/orders" },
          { label: order.reference },
        ]}
        title={order.reference}
        description={`Créée le ${formatDateTime(order.createdAt)} · ${ORDER_SOURCE_LABELS[order.source]}`}
        actions={
          <>
            <Button asChild variant="secondary">
              <Link href={`/print/slips?ids=${order.id}`} target="_blank">
                <Printer className="size-4" /> Bordereau
              </Link>
            </Button>
            {canWrite && isEditable(order.status) ? (
              <Button asChild>
                <Link href={`/dashboard/orders/${order.id}/edit`}>
                  <Pencil className="size-4" /> Modifier
                </Link>
              </Button>
            ) : null}
          </>
        }
      />

      <div className="mb-5 flex flex-wrap items-center gap-2">
        <OrderStatusBadge status={order.status} />
        <Badge tone={CONFIRMATION_META[order.confirmationStatus].tone} dot>
          {CONFIRMATION_META[order.confirmationStatus].label}
          {order.postponedUntil ? ` · rappel le ${formatDate(order.postponedUntil)}` : ""}
        </Badge>
        {order.trackingNumber ? (
          <Badge tone="outline">
            <Truck className="size-3" /> {order.trackingNumber}
          </Badge>
        ) : null}
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
        <div className="min-w-0 space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Étape suivante</CardTitle>
            </CardHeader>
            <CardContent>
              <StatusActions
                orderId={order.id}
                status={order.status}
                canWrite={canWrite}
                canCorrect={can(ctx, "orders:correct")}
                remitted={Boolean(order.codRemittance)}
                carrierRemitsCod={order.deliveryConfig?.remitsCod ?? false}
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Articles</CardTitle>
              <span className="text-[12px] text-[var(--foreground-muted)]">
                {order.items.reduce((a, i) => a + i.quantity, 0)} article(s)
              </span>
            </CardHeader>
            <CardContent className="space-y-3">
              {order.items.map((item) => (
                <div key={item.id} className="flex items-start justify-between gap-3 border-b border-[var(--border)] pb-3 last:border-0 last:pb-0">
                  <div className="flex min-w-0 items-start gap-2.5">
                    <span className="grid size-8 shrink-0 place-items-center rounded-[8px] bg-[var(--surface-muted)]">
                      <Package className="size-4 text-[var(--foreground-muted)]" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-[13.5px] font-medium">{item.name}</p>
                      <p className="text-[11.5px] text-[var(--foreground-muted)]">
                        {item.sku ? `${item.sku} · ` : ""}
                        {item.quantity} × {money(item.unitPrice)}
                      </p>
                      {item.productId && item.stockTaken < item.quantity && !finished && order.status !== "CANCELLED" ? (
                        <p className="text-[11.5px] font-medium text-warning-700">
                          {item.stockTaken} sur {item.quantity} réservé(s) en stock
                        </p>
                      ) : null}
                    </div>
                  </div>
                  <span className="tabular shrink-0 text-[13px] font-medium">{money(item.lineTotal)}</span>
                </div>
              ))}

              <dl className="space-y-1.5 border-t border-[var(--border)] pt-3 text-[13px]">
                <div className="flex justify-between">
                  <dt className="text-[var(--foreground-muted)]">Sous-total</dt>
                  <dd className="tabular">{money(order.subtotal)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[var(--foreground-muted)]">Livraison</dt>
                  <dd className="tabular">{money(order.shippingFee)}</dd>
                </div>
                {order.discount > 0 ? (
                  <div className="flex justify-between">
                    <dt className="text-[var(--foreground-muted)]">Remise</dt>
                    <dd className="tabular text-danger-600">− {money(order.discount)}</dd>
                  </div>
                ) : null}
                <div className="flex justify-between border-t border-[var(--border)] pt-2 text-[15px] font-semibold">
                  <dt>Total COD</dt>
                  <dd className="tabular">{money(order.total)}</dd>
                </div>
              </dl>
            </CardContent>
          </Card>

          {order.notes || order.internalNotes ? (
            <Card>
              <CardHeader>
                <CardTitle>Notes</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-[12.5px]">
                {[
                  { label: "Pour la livraison", text: order.notes },
                  { label: "Interne", text: order.internalNotes },
                ].map((n) =>
                  n.text ? (
                    <div key={n.label}>
                      <p className="text-[11.5px] font-medium text-[var(--foreground-muted)]">{n.label}</p>
                      <p className="mt-0.5 whitespace-pre-wrap">{n.text}</p>
                    </div>
                  ) : null,
                )}
              </CardContent>
            </Card>
          ) : null}

          <Card>
            <CardHeader>
              <CardTitle>Historique</CardTitle>
              <span className="text-[12px] text-[var(--foreground-muted)]">{order.events.length} événement(s)</span>
            </CardHeader>
            <CardContent className="p-0">
              <ol className="relative px-5">
                {order.events.map((e, i) => (
                  <li key={e.id} className="relative flex gap-3 pb-4 last:pb-4">
                    {i < order.events.length - 1 ? (
                      <span className="absolute start-[5px] top-3.5 h-full w-px bg-[var(--border)]" aria-hidden />
                    ) : null}
                    <span className={`relative mt-1.5 size-2.5 shrink-0 rounded-full ring-1 ${EVENT_DOT[e.type] ?? "bg-ink-300 ring-ink-200"}`} />
                    <div className="min-w-0 flex-1">
                      <p className="whitespace-pre-wrap text-[12.5px] leading-snug">{e.message}</p>
                      <p className="mt-0.5 text-[11px] text-[var(--foreground-muted)]">
                        {formatDateTime(e.createdAt)}
                        {e.actorName ? ` · ${e.actorName}` : ""}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
              {canWrite ? <NoteComposer orderId={order.id} /> : null}
            </CardContent>
          </Card>
        </div>

        <div className="min-w-0 space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Client</CardTitle>
              <Link href={`/dashboard/customers/${order.customer.id}`} className="text-[12px] font-medium text-[var(--brand)] hover:underline">
                Fiche client
              </Link>
            </CardHeader>
            <CardContent className="space-y-2 text-[13px]">
              <p className="flex flex-wrap items-center gap-2 font-medium">
                {order.customer.name} <Badge tone={risk.tone}>{risk.label}</Badge>
              </p>
              {risk.level !== "new" ? <p className="text-[12px] text-[var(--foreground-muted)]">{risk.reason}</p> : null}
              <p className="flex items-center gap-2 text-[var(--foreground-muted)]">
                <Phone className="size-3.5" />
                <a href={`tel:${order.customer.phone.replace(/\s/g, "")}`} className="tabular hover:underline">
                  {order.customer.phone}
                </a>
              </p>
              {order.customer.email ? (
                <p className="flex items-center gap-2 text-[var(--foreground-muted)]">
                  <Mail className="size-3.5" /> {order.customer.email}
                </p>
              ) : null}
              <p className="flex items-start gap-2 text-[var(--foreground-muted)]">
                <MapPin className="mt-0.5 size-3.5 shrink-0" />
                <span>
                  {order.address ?? "Adresse non renseignée"}
                  <br />
                  {order.city}
                </span>
              </p>
            </CardContent>
          </Card>

          {awaitingConfirmation ? (
            <ConfirmationPanel
              orderId={order.id}
              current={order.confirmationStatus}
              phone={order.customer.phone}
              canConfirm={canConfirm}
              channels={{ whatsapp: messaging.whatsapp.configured, sms: messaging.sms.configured }}
              whatsappUrl={whatsappLink(
                order.customer.phone,
                confirmationMessage({
                  customerName: order.customer.name,
                  businessName: ctx.business.name,
                  reference: order.reference,
                  total: money(order.codAmount),
                }),
              )}
            />
          ) : null}

          <ShipmentPanel
            key={order.trackingNumber ?? "none"}
            orderId={order.id}
            trackingNumber={order.trackingNumber}
            configs={configs}
            defaultConfigId={order.deliveryConfigId}
            canShip={order.status === "CONFIRMED" || order.status === "READY_FOR_SHIPMENT"}
            manualStatuses={MANUAL_SHIPMENT_STATUSES}
            shipments={order.shipments.map((s) => ({
              id: s.id,
              trackingNumber: s.trackingNumber,
              status: s.status,
              providerName: s.providerName,
              isDemo: s.isDemo,
              canSync: getAdapter(s.providerKey)?.capabilities.tracking ?? false,
            }))}
            canWrite={can(ctx, "delivery:write")}
          />

          {order.shipments[0]?.events.length ? (
            <Card>
              <CardHeader>
                <CardTitle>Suivi du colis</CardTitle>
                <Clock className="size-4 text-[var(--foreground-muted)]" />
              </CardHeader>
              <CardContent className="space-y-2">
                {order.shipments[0].events.map((ev) => (
                  <div key={ev.id} className="flex items-start gap-2 text-[12.5px]">
                    <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-cyan-500" />
                    <div>
                      <p>{ev.message}</p>
                      <p className="text-[11px] text-[var(--foreground-muted)]">
                        {formatDateTime(ev.occurredAt)}
                        {ev.location ? ` · ${ev.location}` : ""}
                      </p>
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          ) : null}

          <Card>
            <CardHeader>
              <CardTitle>Paiement</CardTitle>
              <CircleDollarSign className="size-4 text-[var(--foreground-muted)]" />
            </CardHeader>
            <CardContent className="space-y-2.5 text-[12.5px]">
              <div className="flex justify-between">
                <span className="text-[var(--foreground-muted)]">Montant COD</span>
                <span className="tabular font-medium">{money(order.codAmount)}</span>
              </div>
              {order.codCollectedAt ? (
                <p className="rounded-[9px] bg-success-50 px-3 py-2 text-success-700">
                  {money(order.codCollectedAmount)} encaissés le {formatDate(order.codCollectedAt)}
                  {order.codRemittance?.reference ? ` · versement ${order.codRemittance.reference}` : ""}
                </p>
              ) : order.status === "DELIVERED" ? (
                <p className="rounded-[9px] bg-warning-50 px-3 py-2 text-warning-700">
                  À recevoir{order.deliveryConfig ? ` de ${order.deliveryConfig.label}` : ""}.{" "}
                  {can(ctx, "finance:write") ? (
                    <Link href="/dashboard/finance/cod" className="font-medium underline">
                      Enregistrer le versement
                    </Link>
                  ) : null}
                </p>
              ) : null}
              {finished && can(ctx, "finance:write") ? <DeliveryCostField orderId={order.id} cost={order.deliveryCost} /> : null}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
