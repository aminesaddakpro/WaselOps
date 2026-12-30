import type { Metadata } from "next";
import Link from "next/link";
import { Truck, PackageCheck, PackageX, AlertTriangle, Gauge, ExternalLink } from "lucide-react";
import { requirePermission, can } from "@/lib/auth/context";
import { prisma } from "@/lib/db";
import { PageHeader, EmptyState, InfoBanner } from "@/components/ui/layout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, THead, TBody, TR, TH, TD, TableEmpty } from "@/components/ui/table";
import { SHIPMENT_STATUS_META } from "@/lib/domain/order-status";
import { getAdapter } from "@/lib/integrations/delivery/registry";
import { formatDate } from "@/lib/utils";
import { SyncShipmentButton } from "@/components/delivery/sync-button";

export const metadata: Metadata = { title: "Livraisons" };

export default async function DeliveryPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const ctx = await requirePermission("delivery:read");
  const sp = await searchParams;
  const tab = sp.tab === "delivered" || sp.tab === "returned" ? sp.tab : "active";
  const canConfigure = can(ctx, "settings:read");

  const statusFilter =
    tab === "delivered"
      ? { in: ["DELIVERED"] as const }
      : tab === "returned"
        ? { in: ["RETURNED", "FAILED"] as const }
        : { in: ["PENDING", "CREATED", "PICKED_UP", "IN_TRANSIT", "OUT_FOR_DELIVERY"] as const };

  const [shipments, providerStats, counts] = await Promise.all([
    prisma.shipment.findMany({
      where: { businessId: ctx.business.id, status: statusFilter as never },
      orderBy: { createdAt: "desc" },
      take: 100,
      include: {
        order: { select: { id: true, reference: true, city: true, total: true, customer: { select: { name: true, phone: true } } } },
        events: { orderBy: { occurredAt: "desc" }, take: 1 },
      },
    }),
    prisma.order.groupBy({
      by: ["deliveryConfigId", "status"],
      where: { businessId: ctx.business.id, deliveryConfigId: { not: null } },
      _count: { _all: true },
    }),
    prisma.shipment.groupBy({
      by: ["status"],
      where: { businessId: ctx.business.id },
      _count: { _all: true },
    }),
  ]);

  const configs = await prisma.deliveryConfiguration.findMany({
    where: { businessId: ctx.business.id },
    select: { id: true, label: true, provider: { select: { name: true, isDemo: true } } },
  });

  const providerRows = configs.map((c) => {
    const rows = providerStats.filter((s) => s.deliveryConfigId === c.id);
    const total = rows.reduce((a, r) => a + r._count._all, 0);
    const delivered = rows.find((r) => r.status === "DELIVERED")?._count._all ?? 0;
    const returned = rows.find((r) => r.status === "RETURNED")?._count._all ?? 0;
    const finished = delivered + returned;
    return {
      id: c.id,
      label: c.label,
      provider: c.provider.name,
      isDemo: c.provider.isDemo,
      total,
      delivered,
      returned,
      successRate: finished ? (delivered / finished) * 100 : null,
    };
  });

  const countMap = Object.fromEntries(counts.map((c) => [c.status, c._count._all]));
  const activeCount = ["PENDING", "CREATED", "PICKED_UP", "IN_TRANSIT", "OUT_FOR_DELIVERY"].reduce(
    (a, s) => a + (countMap[s] ?? 0),
    0,
  );

  const TABS = [
    { id: "active", label: `En cours (${activeCount})` },
    { id: "delivered", label: `Livrées (${countMap.DELIVERED ?? 0})` },
    { id: "returned", label: `Retours et échecs (${(countMap.RETURNED ?? 0) + (countMap.FAILED ?? 0)})` },
  ];

  return (
    <div>
      <PageHeader
        breadcrumbs={[{ label: "Tableau de bord", href: "/dashboard" }, { label: "Livraisons" }]}
        title="Livraisons"
        description="Expéditions, suivi et performance des transporteurs. Le mode démo est clairement identifié."
        actions={
          canConfigure ? (
            <Button asChild variant="secondary">
              <Link href="/dashboard/settings/delivery">Configurer un transporteur</Link>
            </Button>
          ) : null
        }
      />

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: "En cours", value: activeCount, icon: Truck, tone: "text-brand-600" },
          { label: "Livrées", value: countMap.DELIVERED ?? 0, icon: PackageCheck, tone: "text-success-600" },
          { label: "Retours et échecs", value: (countMap.RETURNED ?? 0) + (countMap.FAILED ?? 0), icon: PackageX, tone: "text-danger-600" },
          { label: "À enlever", value: countMap.PENDING ?? 0, icon: AlertTriangle, tone: "text-warning-600" },
        ].map((s) => (
          <div key={s.label} className="rounded-[12px] border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
            <div className="flex items-center justify-between">
              <p className="text-[11.5px] text-[var(--foreground-muted)]">{s.label}</p>
              <s.icon className={`size-4 ${s.tone}`} />
            </div>
            <p className="mt-1 text-[20px] font-semibold tabular tracking-[-0.02em]">{s.value}</p>
          </div>
        ))}
      </div>

      <div className="mb-4">
        <InfoBanner tone="info" title="Transporteurs">
          {providerRows.length === 0
            ? "Aucun transporteur configuré. Ajoutez-en un dans Paramètres → Livraison."
            : providerRows.some((p) => p.isDemo)
              ? "Un transporteur en mode démo est actif : ses événements sont simulés localement, aucune donnée n'est envoyée à un transporteur réel."
              : "Transporteurs configurés pour votre boutique."}
        </InfoBanner>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
        <Card>
          <CardHeader>
            <div className="flex gap-1">
              {TABS.map((t) => (
                <Link
                  key={t.id}
                  href={`?tab=${t.id}`}
                  className={`rounded-[8px] px-3 py-1.5 text-[12.5px] font-medium transition-colors ${
                    tab === t.id ? "bg-[var(--brand)] text-[var(--brand-foreground)]" : "text-[var(--foreground-muted)] hover:bg-[var(--surface-muted)]"
                  }`}
                >
                  {t.label}
                </Link>
              ))}
            </div>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <THead>
                <TR className="hover:bg-transparent">
                  <TH>Suivi</TH>
                  <TH>Commande</TH>
                  <TH>Statut</TH>
                  <TH className="hidden md:table-cell">Dernier événement</TH>
                  <TH className="w-24" />
                </TR>
              </THead>
              <TBody>
                {shipments.length === 0 ? (
                  <TableEmpty colSpan={5}>
                    <EmptyState
                      icon={<Truck className="size-5" />}
                      title="Aucune expédition"
                      description="Créez une expédition depuis une commande confirmée pour la suivre ici."
                    />
                  </TableEmpty>
                ) : (
                  shipments.map((s) => (
                    <TR key={s.id}>
                      <TD>
                        <span className="font-mono text-[12px]">{s.trackingNumber ?? "—"}</span>
                        <span className="mt-0.5 flex items-center gap-1 text-[11px] text-[var(--foreground-muted)]">
                          {s.providerName}
                          {s.isDemo ? <Badge tone="amber">démo</Badge> : null}
                        </span>
                      </TD>
                      <TD>
                        <Link href={`/dashboard/orders/${s.order.id}`} className="font-mono text-[12px] hover:text-[var(--brand)] hover:underline">
                          {s.order.reference}
                        </Link>
                        <span className="block text-[11.5px] text-[var(--foreground-muted)]">
                          {s.order.customer.name} · {s.order.city}
                        </span>
                      </TD>
                      <TD>
                        <Badge tone={SHIPMENT_STATUS_META[s.status].tone} dot>
                          {SHIPMENT_STATUS_META[s.status].label}
                        </Badge>
                      </TD>
                      <TD className="hidden max-w-[260px] md:table-cell">
                        {s.events[0] ? (
                          <>
                            <span className="block truncate text-[12px]">{s.events[0].message}</span>
                            <span className="text-[11px] text-ink-400">{formatDate(s.events[0].occurredAt)}</span>
                          </>
                        ) : (
                          <span className="text-[12px] text-ink-400">—</span>
                        )}
                      </TD>
                      <TD>
                        <div className="flex items-center justify-end gap-1">
                          {can(ctx, "delivery:write") && tab === "active" && getAdapter(s.providerKey)?.capabilities.tracking ? (
                            <SyncShipmentButton shipmentId={s.id} />
                          ) : null}
                          <Button asChild variant="ghost" size="icon-sm" aria-label="Voir la commande">
                            <Link href={`/dashboard/orders/${s.order.id}`}>
                              <ExternalLink className="size-3.5" />
                            </Link>
                          </Button>
                        </div>
                      </TD>
                    </TR>
                  ))
                )}
              </TBody>
            </Table>
          </CardContent>
        </Card>

        <Card className="self-start">
          <CardHeader>
            <div>
              <CardTitle>Performance transporteurs</CardTitle>
              <p className="mt-0.5 text-[12px] text-[var(--foreground-muted)]">Taux de livraison par transporteur</p>
            </div>
            <Gauge className="size-4 text-[var(--foreground-muted)]" />
          </CardHeader>
          <CardContent className="space-y-3">
            {providerRows.length === 0 ? (
              <p className="py-6 text-center text-[12.5px] text-[var(--foreground-muted)]">Aucune donnée.</p>
            ) : (
              providerRows.map((p) => (
                <div key={p.id}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-[12.5px] font-medium">
                      {p.label}
                      {p.isDemo ? <Badge tone="amber">démo</Badge> : null}
                    </span>
                    <span className="tabular text-[12px] font-semibold">{p.successRate === null ? "—" : `${p.successRate.toFixed(0)} %`}</span>
                  </div>
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-ink-100">
                    <div className="h-full rounded-full bg-success-500" style={{ width: `${p.successRate ?? 0}%` }} />
                  </div>
                  <p className="mt-1 text-[11px] text-[var(--foreground-muted)]">
                    {p.total} commandes · {p.delivered} livrés · {p.returned} retours
                  </p>
                </div>
              ))
            )}
            {canConfigure ? (
              <Button asChild variant="secondary" size="sm" className="w-full">
                <Link href="/dashboard/settings/delivery">Gérer les transporteurs</Link>
              </Button>
            ) : null}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
