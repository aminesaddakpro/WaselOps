import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { ORDER_STATUS_META, type StatusTone } from "@/lib/domain/order-status";
import { formatMoney } from "@/lib/money";
import { RelativeTime } from "@/components/ui/relative-time";
import type { OrderStatus } from "@prisma/client";

export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  const meta = ORDER_STATUS_META[status];
  return (
    <Badge tone={meta.tone} dot>
      {meta.label}
    </Badge>
  );
}

export function StatusBadge({ tone, children, dot }: { tone: StatusTone; children: React.ReactNode; dot?: boolean }) {
  return (
    <Badge tone={tone} dot={dot}>
      {children}
    </Badge>
  );
}

export function RecentOrdersTable({
  orders,
}: {
  orders: {
    id: string;
    reference: string;
    status: OrderStatus;
    total: number;
    currency: string;
    city: string;
    createdAt: Date;
    customer: { name: string };
  }[];
}) {
  return (
    <div className="divide-y divide-[var(--border)]">
      {orders.map((o) => (
        <Link
          key={o.id}
          href={`/dashboard/orders/${o.id}`}
          className="flex items-center gap-3 px-5 py-3 transition-colors hover:bg-[var(--surface-muted)]/70"
        >
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className="font-mono text-[12px] font-medium text-[var(--foreground)]">{o.reference}</span>
              <OrderStatusBadge status={o.status} />
            </div>
            <p className="mt-0.5 truncate text-[12.5px] text-[var(--foreground-muted)]">
              {o.customer.name} · {o.city}
            </p>
          </div>
          <div className="text-end">
            <p className="tabular text-[13px] font-medium">{formatMoney(o.total, o.currency)}</p>
            <p className="text-[11px] text-ink-400">
              <RelativeTime value={o.createdAt} />
            </p>
          </div>
        </Link>
      ))}
    </div>
  );
}

const ACTION_LABELS: Record<string, string> = {
  "order.created": "a créé une commande",
  "order.status_changed": "a changé le statut d'une commande",
  "order.updated": "a modifié une commande",
  "orders.imported": "a importé des commandes",
  "order.confirmation": "a mis à jour une confirmation",
  "order.deleted": "a supprimé une commande",
  "customer.created": "a ajouté un client",
  "customer.updated": "a modifié un client",
  "customer.deleted": "a supprimé un client",
  "product.created": "a ajouté un produit",
  "product.updated": "a modifié un produit",
  "product.deleted": "a supprimé un produit",
  "shipment.created": "a créé une expédition",
  "shipment.synced": "a synchronisé une expédition",
  "shipment.tracking_updated": "a modifié un numéro de suivi",
  "shipment.status_updated": "a mis à jour une expédition",
  "shipment.cancelled": "a annulé une expédition",
  "expense.created": "a enregistré une dépense",
  "expense.deleted": "a supprimé une dépense",
  "remittance.recorded": "a enregistré un versement COD",
  "remittance.deleted": "a annulé un versement COD",
  "team.invited": "a invité un membre",
  "team.role_changed": "a modifié un rôle",
  "team.removed": "a retiré un membre",
  "team.joined": "a rejoint l'équipe",
  "billing.plan_changed": "a changé d'abonnement",
  "billing.canceled": "a annulé le renouvellement de l'abonnement",
  "delivery.configured": "a configuré un transporteur",
  "account.registered": "a créé le compte",
  "onboarding.completed": "a terminé la configuration",
  "catalog.seeded": "a initialisé le catalogue",
  "settings.updated": "a modifié les paramètres",
};

export function ActivityFeed({
  items,
}: {
  items: { id: string; action: string; actorName: string | null; entityType: string; createdAt: Date }[];
}) {
  if (items.length === 0) {
    return <p className="px-5 py-8 text-center text-[13px] text-[var(--foreground-muted)]">Aucune activité récente.</p>;
  }
  return (
    <ol className="relative px-5 py-1">
      {items.map((item, i) => (
        <li key={item.id} className="relative flex gap-3 pb-4 last:pb-1">
          {i < items.length - 1 ? (
            <span className="absolute start-[5px] top-3.5 h-full w-px bg-[var(--border)]" aria-hidden />
          ) : null}
          <span className="relative mt-1.5 size-2.5 shrink-0 rounded-full border-2 border-[var(--surface)] bg-brand-400 ring-1 ring-brand-200" />
          <div className="min-w-0">
            <p className="text-[12.5px] leading-snug">
              <span className="font-medium">{item.actorName ?? "Système"}</span>{" "}
              <span className="text-[var(--foreground-muted)]">{ACTION_LABELS[item.action] ?? "a effectué une opération"}</span>
            </p>
            <p className="mt-0.5 text-[11px] text-ink-400">
              <RelativeTime value={item.createdAt} />
            </p>
          </div>
        </li>
      ))}
    </ol>
  );
}
