import type { Metadata } from "next";
import Link from "next/link";
import {
  ShoppingCart,
  PhoneCall,
  PackageCheck,
  Truck,
  PackageX,
  TrendingUp,
  Wallet,
  Percent,
  Plus,
  Upload,
  ArrowRight,
  Clock,
  CircleDollarSign,
} from "lucide-react";
import { can, requireAuth } from "@/lib/auth/context";
import { getDashboardData, resolveRange } from "@/lib/queries/dashboard";
import { getPreviousSummary } from "@/lib/queries/finance";
import { StatCard } from "@/components/dashboard/stat-card";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/layout";
import { OrdersTrendChart, RevenueChart, StatusPieChart, ProviderBarChart } from "@/components/charts/charts";
import { ActivityFeed, RecentOrdersTable } from "@/components/dashboard/widgets";
import { ORDER_STATUS_COLORS, ORDER_STATUS_META } from "@/lib/domain/order-status";
import { formatMoney, formatNumber, formatPercent } from "@/lib/money";
import { RangePicker } from "@/components/dashboard/range-picker";
import { getUsage } from "@/lib/domain/usage";

export const metadata: Metadata = { title: "Tableau de bord" };

/** Change against the previous period. Null when there is nothing meaningful to compare with. */
function change(now: number, before: number) {
  return before > 0 ? { value: ((now - before) / before) * 100 } : null;
}

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ range?: string; from?: string; to?: string }>;
}) {
  const ctx = await requireAuth();
  const sp = await searchParams;
  const range = resolveRange(sp.range, sp.from, sp.to);
  const preset = range.preset;
  const showFinance = can(ctx, "finance:read");
  const canCreate = can(ctx, "orders:write");
  const canImport = can(ctx, "orders:import");
  const money = (v: number) => formatMoney(v, ctx.business.currency);

  const [data, usage, previous] = await Promise.all([
    getDashboardData(ctx.business.id, range),
    getUsage(ctx.business.id),
    getPreviousSummary(ctx.business.id, range),
  ]);

  const { counts, finance } = data;
  const statusSeries = Object.entries(counts)
    .filter(([, v]) => v > 0)
    .map(([status, value]) => ({
      status: status as keyof typeof ORDER_STATUS_META,
      value,
      name: ORDER_STATUS_META[status as keyof typeof ORDER_STATUS_META].label,
    }));

  const hasOrders = Object.values(counts).some((v) => v > 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--brand)]">Vue d&apos;ensemble</p>
          <h1 className="mt-1 text-[24px] font-semibold tracking-[-0.025em] sm:text-[28px]">
            Bonjour {ctx.user.name.split(" ")[0]}
          </h1>
          <p className="mt-1 text-[13.5px] text-[var(--foreground-muted)]">
            {range.label} · {formatNumber(finance.orderCount)} commande{finance.orderCount > 1 ? "s" : ""} ·{" "}
            {counts.PENDING_CONFIRMATION + counts.NEW} à traiter
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <RangePicker value={preset} from={sp.from} to={sp.to} />
          {canImport ? (
            <Button asChild variant="secondary" size="md">
              <Link href="/dashboard/orders/import">
                <Upload className="size-4" /> Importer
              </Link>
            </Button>
          ) : null}
          {canCreate ? (
            <Button asChild size="md">
              <Link href="/dashboard/orders/new">
                <Plus className="size-4" /> Nouvelle commande
              </Link>
            </Button>
          ) : null}
        </div>
      </div>

      {!hasOrders ? (
        <Card>
          <EmptyState
            icon={<ShoppingCart className="size-5" />}
            title="Aucune commande sur cette période"
            description="Créez votre première commande ou importez un fichier CSV pour voir vos statistiques se remplir automatiquement."
            action={
              <div className="flex flex-wrap justify-center gap-2">
                {canCreate ? (
                  <Button asChild>
                    <Link href="/dashboard/orders/new">
                      <Plus className="size-4" /> Créer une commande
                    </Link>
                  </Button>
                ) : null}
                {canImport ? (
                  <Button asChild variant="secondary">
                    <Link href="/dashboard/orders/import">
                      <Upload className="size-4" /> Importer un CSV
                    </Link>
                  </Button>
                ) : null}
              </div>
            }
          />
        </Card>
      ) : null}

      {/* KPI grid */}
      <section aria-label="Indicateurs clés">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard
            label="Commandes"
            value={formatNumber(finance.orderCount)}
            icon={ShoppingCart}
            tone="brand"
            delta={change(finance.orderCount, previous.orderCount)}
            hint="vs période précédente"
            href="/dashboard/orders"
          />
          <StatCard
            label="À confirmer"
            value={formatNumber(counts.NEW + counts.PENDING_CONFIRMATION)}
            icon={PhoneCall}
            tone="warning"
            hint="action requise"
            href="/dashboard/confirmation"
          />
          <StatCard
            label="En livraison"
            value={formatNumber(counts.SHIPPED + counts.IN_TRANSIT + counts.OUT_FOR_DELIVERY)}
            icon={Truck}
            tone="cyan"
            hint="colis en cours"
            href="/dashboard/delivery"
          />
          <StatCard
            label="Livrées"
            value={formatNumber(counts.DELIVERED)}
            icon={PackageCheck}
            tone="success"
            hint={finance.deliveredCount + finance.returnedCount > 0 ? `${formatPercent(finance.deliverySuccessRate)} de réussite` : "aucun colis terminé"}
            href="/dashboard/orders?status=DELIVERED"
          />
          <StatCard
            label="Retours"
            value={formatNumber(counts.RETURNED)}
            icon={PackageX}
            tone="danger"
            hint={finance.deliveredCount + finance.returnedCount > 0 ? `${formatPercent(finance.returnRate)} des colis terminés` : "aucun colis terminé"}
            href="/dashboard/orders?status=RETURNED"
          />
          {showFinance ? (
            <>
              <StatCard
                label="CA livré"
                value={money(finance.deliveredRevenue)}
                icon={TrendingUp}
                tone="success"
                delta={change(finance.deliveredRevenue, previous.deliveredRevenue)}
                hint="commandes livrées"
              />
              <StatCard
                label="COD encaissé"
                value={money(finance.codCollected)}
                icon={CircleDollarSign}
                tone="cyan"
                delta={change(finance.codCollected, previous.codCollected)}
                hint={
                  finance.outstandingCod > 0
                    ? `${money(finance.outstandingCod)} à recevoir`
                    : finance.codCollected > 0
                      ? "rien en attente"
                      : "aucun encaissement"
                }
                href="/dashboard/finance/cod"
              />
              <StatCard
                label="Bénéfice net estimé"
                value={money(finance.netProfit)}
                icon={Wallet}
                tone={finance.netProfit >= 0 ? "success" : "danger"}
                delta={change(finance.netProfit, previous.netProfit)}
                hint={finance.codCollected > 0 ? `marge ${formatPercent(finance.profitMargin)}` : undefined}
                href="/dashboard/finance"
              />
            </>
          ) : null}
        </div>
      </section>

      {/* Usage bar */}
      {usage.ordersRemaining !== null ? (
        <div className="flex flex-col gap-3 rounded-[12px] border border-[var(--border)] bg-[var(--surface)] px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <Percent className="size-4 text-[var(--foreground-muted)]" />
            <div>
              <p className="text-[12.5px] font-medium">
                {formatNumber(usage.ordersThisPeriod)} / {formatNumber(usage.orderLimit)} commandes utilisées ce mois
              </p>
              <div className="mt-1.5 h-1.5 w-[220px] overflow-hidden rounded-full bg-ink-100">
                <div
                  className={`h-full rounded-full ${usage.percentUsed > 85 ? "bg-danger-500" : usage.percentUsed > 60 ? "bg-warning-500" : "bg-brand-500"}`}
                  style={{ width: `${Math.max(2, usage.percentUsed)}%` }}
                />
              </div>
            </div>
          </div>
          {can(ctx, "billing:read") ? (
            <Button asChild variant="ghost" size="sm">
              <Link href="/dashboard/billing">
                Gérer l&apos;abonnement <ArrowRight className="size-3.5" />
              </Link>
            </Button>
          ) : null}
        </div>
      ) : null}

      {/* Charts */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <div>
              <CardTitle>Commandes dans le temps</CardTitle>
              <CardDescription>Créées et livrées, jour par jour</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <OrdersTrendChart data={data.days} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Répartition par statut</CardTitle>
              <CardDescription>Où en sont vos commandes</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            {statusSeries.length > 0 ? (
              <>
                <StatusPieChart data={statusSeries} />
                <ul className="mt-3 grid grid-cols-2 gap-x-5 gap-y-1.5">
                  {[...statusSeries]
                    .sort((a, b) => b.value - a.value)
                    .map((s) => (
                      <li key={s.status} className="flex items-center justify-between text-[12px]">
                        <span className="flex items-center gap-2 text-[var(--foreground-muted)]">
                          <span
                            className="size-2 rounded-full"
                            style={{ background: ORDER_STATUS_COLORS[s.status] }}
                          />
                          {s.name}
                        </span>
                        <span className="tabular font-medium">{s.value}</span>
                      </li>
                    ))}
                </ul>
              </>
            ) : (
              <p className="py-10 text-center text-[13px] text-[var(--foreground-muted)]">Pas encore de données.</p>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        {showFinance ? (
          <Card className="lg:col-span-2">
            <CardHeader>
              <div>
                <CardTitle>Revenus et encaissements</CardTitle>
                <CardDescription>CA des commandes livrées vs COD réellement encaissé</CardDescription>
              </div>
              <Badge tone="outline">{ctx.business.currency}</Badge>
            </CardHeader>
            <CardContent>
              <RevenueChart data={data.days} />
            </CardContent>
          </Card>
        ) : null}

        <Card className={showFinance ? undefined : "lg:col-span-3"}>
          <CardHeader>
            <div>
              <CardTitle>Performance transporteurs</CardTitle>
              <CardDescription>Livrées vs retournées</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            {data.providers.length > 0 ? (
              <ProviderBarChart data={data.providers} />
            ) : (
              <p className="py-10 text-center text-[13px] text-[var(--foreground-muted)]">
                Aucune expédition sur la période.
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <div>
              <CardTitle>Commandes récentes</CardTitle>
              <CardDescription>Les dernières opérations enregistrées</CardDescription>
            </div>
            <Button asChild variant="ghost" size="sm">
              <Link href="/dashboard/orders">
                Tout voir <ArrowRight className="size-3.5" />
              </Link>
            </Button>
          </CardHeader>
          {data.recentOrders.length > 0 ? (
            <RecentOrdersTable orders={data.recentOrders} />
          ) : (
            <EmptyState title="Aucune commande" description="Vos prochaines commandes apparaîtront ici." />
          )}
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Activité récente</CardTitle>
              <CardDescription>Journal des opérations</CardDescription>
            </div>
            <Clock className="size-4 text-[var(--foreground-muted)]" />
          </CardHeader>
          <ActivityFeed items={data.recentActivity} />
        </Card>
      </div>

      {data.topProducts.length > 0 ? (
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Meilleurs produits</CardTitle>
              <CardDescription>Par quantité livrée sur la période</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <div className="space-y-2.5">
              {data.topProducts.map((p, i) => {
                const max = data.topProducts[0].quantity || 1;
                return (
                  <div key={p.name} className="flex items-center gap-3">
                    <span className="w-4 text-[11px] font-semibold text-ink-400 tabular">{i + 1}</span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-3">
                        <p className="truncate text-[13px] font-medium">{p.name}</p>
                        <p className="tabular shrink-0 text-[12px] text-[var(--foreground-muted)]">
                          {p.quantity} · {money(p.revenue)}
                        </p>
                      </div>
                      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-ink-100">
                        <div className="h-full rounded-full bg-brand-500" style={{ width: `${(p.quantity / max) * 100}%` }} />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
