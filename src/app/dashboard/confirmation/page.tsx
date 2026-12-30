import type { Metadata } from "next";
import Link from "next/link";
import { PhoneCall, Clock } from "lucide-react";
import { requirePermission } from "@/lib/auth/context";
import { getConfirmationQueue } from "@/lib/queries/confirmation";
import { PageHeader, EmptyState } from "@/components/ui/layout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { StatCard } from "@/components/dashboard/stat-card";
import { CONFIRMATION_META } from "@/lib/domain/order-status";
import { formatPercent } from "@/lib/money";
import { RelativeTime } from "@/components/ui/relative-time";
import { messagingStatus } from "@/lib/integrations/messaging";
import { ConfirmationQueueRow } from "@/components/orders/confirmation-queue";

export const metadata: Metadata = { title: "Confirmation des commandes" };

export default async function ConfirmationPage() {
  const ctx = await requirePermission("orders:confirm");
  const messaging = messagingStatus();
  const queue = await getConfirmationQueue(ctx.business.id);

  return (
    <div>
      <PageHeader
        breadcrumbs={[{ label: "Tableau de bord", href: "/dashboard" }, { label: "Confirmation" }]}
        title="Confirmation des commandes"
        description="Appelez, confirmez, reportez : chaque tentative est historisée pour réduire les retours."
      />

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="À appeler maintenant" value={String(queue.total)} />
        <StatCard label="Reportées à plus tard" value={String(queue.postponed)} hint="reviennent le jour prévu" />
        <StatCard label="Taux de confirmation" value={queue.rate === null ? "—" : formatPercent(queue.rate, 0)} hint="des réponses définitives" />
        <StatCard label="Refusées ou injoignables" value={String(queue.refused)} />
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>À confirmer</CardTitle>
              <p className="mt-0.5 text-[12px] text-[var(--foreground-muted)]">
                {queue.total > queue.orders.length
                  ? `Les ${queue.orders.length} plus anciennes sur ${queue.total}`
                  : "De la plus ancienne à la plus récente"}
              </p>
            </div>
            <Badge tone="amber">{queue.total}</Badge>
          </CardHeader>
          <CardContent className="p-0">
            {queue.orders.length === 0 ? (
              <EmptyState
                icon={<PhoneCall className="size-5" />}
                title="Aucun appel en attente"
                description={
                  queue.postponed > 0
                    ? `${queue.postponed} commande(s) reportée(s) reviendront ici le jour prévu.`
                    : "Toutes les commandes ont été traitées."
                }
                action={
                  <Button asChild variant="secondary" size="sm">
                    <Link href="/dashboard/orders">Voir toutes les commandes</Link>
                  </Button>
                }
              />
            ) : (
              <ul className="divide-y divide-[var(--border)]">
                {queue.orders.map((o) => (
                  <ConfirmationQueueRow
                    key={o.id}
                    order={o}
                    businessName={ctx.business.name}
                    channels={{ whatsapp: messaging.whatsapp.configured, sms: messaging.sms.configured }}
                  />
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card className="self-start">
          <CardHeader>
            <CardTitle>Dernières tentatives</CardTitle>
            <Clock className="size-4 text-[var(--foreground-muted)]" />
          </CardHeader>
          <CardContent className="space-y-2.5">
            {queue.attempts.length === 0 ? (
              <p className="py-6 text-center text-[12.5px] text-[var(--foreground-muted)]">Aucune tentative enregistrée.</p>
            ) : (
              queue.attempts.map((a) => (
                <div key={a.id} className="rounded-[9px] bg-[var(--surface-muted)] px-3 py-2">
                  <div className="flex items-center justify-between gap-2">
                    <Badge tone={CONFIRMATION_META[a.outcome].tone} dot>
                      {CONFIRMATION_META[a.outcome].label}
                    </Badge>
                    {a.reference ? (
                      <Link href={`/dashboard/orders/${a.orderId}`} className="font-mono text-[11px] hover:underline">
                        {a.reference}
                      </Link>
                    ) : null}
                  </div>
                  <p className="mt-1 text-[11.5px] text-[var(--foreground-muted)]">
                    {a.user?.name ?? "Système"} · <RelativeTime value={a.createdAt} />
                  </p>
                  {a.notes ? <p className="mt-0.5 truncate text-[11.5px]">{a.notes}</p> : null}
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
