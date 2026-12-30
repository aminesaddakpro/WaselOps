import type { Metadata } from "next";
import Link from "next/link";
import { Building2, Users, CreditCard, TrendingUp, ArrowRight, Activity, UserPlus } from "lucide-react";
import { requirePlatformAdmin } from "@/lib/auth/context";
import { prisma } from "@/lib/db";
import { PageHeader } from "@/components/ui/layout";
import { StatCard } from "@/components/dashboard/stat-card";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { formatMoney } from "@/lib/money";
import { addDays, formatDate } from "@/lib/utils";
import { RelativeTime } from "@/components/ui/relative-time";

export const metadata: Metadata = { title: "Vue d'ensemble" };

export default async function AdminHomePage() {
  await requirePlatformAdmin();

  const thirtyDaysAgo = addDays(new Date(), -30);
  const [businesses, activeBusinesses, newBusinesses, users, subscriptions, recentBusinesses, recentActivity, tickets] = await Promise.all([
    prisma.business.count(),
    prisma.business.count({ where: { isSuspended: false } }),
    prisma.business.count({ where: { createdAt: { gte: thirtyDaysAgo } } }),
    prisma.user.count(),
    prisma.subscription.findMany({
      select: { status: true, billingCycle: true, cancelAtPeriodEnd: true, plan: { select: { name: true, priceMonthly: true, priceYearly: true } } },
    }),
    prisma.business.findMany({
      orderBy: { createdAt: "desc" },
      take: 8,
      select: { id: true, name: true, city: true, createdAt: true, isSuspended: true, subscription: { include: { plan: true } } },
    }),
    prisma.activityLog.findMany({ orderBy: { createdAt: "desc" }, take: 10, select: { id: true, action: true, actorName: true, createdAt: true } }),
    prisma.supportTicket.count({ where: { status: { in: ["OPEN", "IN_PROGRESS"] } } }),
  ]);

  const activeSubs = subscriptions.filter((s) => s.status === "ACTIVE");
  const mrr = activeSubs.reduce((acc, s) => acc + (s.billingCycle === "ANNUAL" ? Math.round(s.plan.priceYearly / 12) : s.plan.priceMonthly), 0);
  const cancellations = subscriptions.filter((s) => s.cancelAtPeriodEnd).length;

  const planDistribution = new Map<string, number>();
  for (const s of subscriptions) {
    planDistribution.set(s.plan.name, (planDistribution.get(s.plan.name) ?? 0) + 1);
  }

  return (
    <div>
      <PageHeader
        eyebrow="Plateforme"
        title="Vue d'ensemble"
        description="État de WaselOps : boutiques, utilisateurs, abonnements et activité."
        actions={
          <Link href="/admin/businesses" className="text-[12.5px] font-medium text-[var(--brand)] hover:underline">
            Gérer les boutiques →
          </Link>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Boutiques" value={String(businesses)} icon={Building2} tone="brand" hint={`${activeBusinesses} actives`} />
        <StatCard label="Utilisateurs" value={String(users)} icon={Users} hint={`+${newBusinesses} boutiques / 30 j`} />
        <StatCard label="MRR estimé" value={formatMoney(mrr)} icon={TrendingUp} tone="success" hint={`${activeSubs.length} abonnements actifs`} />
        <StatCard label="Tickets ouverts" value={String(tickets)} icon={Activity} tone={tickets > 0 ? "warning" : "default"} href="/admin/support" />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Nouvelles boutiques</CardTitle>
            <UserPlus className="size-4 text-[var(--foreground-muted)]" />
          </CardHeader>
          <CardContent className="p-0">
            <ul className="divide-y divide-[var(--border)]">
              {recentBusinesses.map((b) => (
                <li key={b.id}>
                  <Link href={`/admin/businesses/${b.id}`} className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-[var(--surface-muted)]">
                    <div className="min-w-0">
                      <p className="flex items-center gap-2 text-[13px] font-medium">
                        <span className="truncate">{b.name}</span>
                        {b.isSuspended ? <Badge tone="red">Suspendue</Badge> : null}
                      </p>
                      <p className="text-[11.5px] text-[var(--foreground-muted)]">
                        {b.city ?? "—"} · inscrite <RelativeTime value={b.createdAt} />
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge tone="outline">{b.subscription?.plan.name ?? "—"}</Badge>
                      <ArrowRight className="size-3.5 text-ink-400" />
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Répartition des plans</CardTitle>
            <CreditCard className="size-4 text-[var(--foreground-muted)]" />
          </CardHeader>
          <CardContent className="space-y-2.5">
            {Array.from(planDistribution.entries()).map(([name, count]) => (
              <div key={name}>
                <div className="flex items-center justify-between text-[12.5px]">
                  <span>{name}</span>
                  <span className="tabular font-medium">{count}</span>
                </div>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-ink-100">
                  <div
                    className="h-full rounded-full bg-brand-500"
                    style={{ width: `${subscriptions.length ? (count / subscriptions.length) * 100 : 0}%` }}
                  />
                </div>
              </div>
            ))}
            <p className="border-t border-[var(--border)] pt-2.5 text-[11.5px] text-[var(--foreground-muted)]">
              {cancellations} abonnement(s) en fin de période
            </p>
          </CardContent>
        </Card>
      </div>

      <Card className="mt-4">
        <CardHeader>
          <CardTitle>Activité récente de la plateforme</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {recentActivity.length === 0 ? (
            <p className="px-5 pb-5 text-[13px] text-[var(--foreground-muted)]">Aucune activité pour le moment.</p>
          ) : null}
          <ul className="divide-y divide-[var(--border)]">
            {recentActivity.map((a) => (
              <li key={a.id} className="flex items-center justify-between gap-3 px-5 py-2.5 text-[12.5px]">
                <span>
                  <strong className="font-medium">{a.actorName ?? "Système"}</strong>{" "}
                  <span className="text-[var(--foreground-muted)]">{a.action}</span>
                </span>
                <span className="shrink-0 text-[11px] text-ink-400">{formatDate(a.createdAt)}</span>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}
