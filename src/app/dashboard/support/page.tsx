import type { Metadata } from "next";
import { requireAuth } from "@/lib/auth/context";
import { prisma } from "@/lib/db";
import { PageHeader, EmptyState } from "@/components/ui/layout";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { LifeBuoy } from "lucide-react";
import { TICKET_STATUSES } from "@/lib/domain/tickets";
import { formatDateTime } from "@/lib/utils";
import { SupportForm } from "@/components/support/support-form";

export const metadata: Metadata = { title: "Support" };

export default async function SupportPage() {
  const ctx = await requireAuth();
  const tickets = await prisma.supportTicket.findMany({
    where: { businessId: ctx.business.id },
    orderBy: { createdAt: "desc" },
    take: 30,
  });

  return (
    <div>
      <PageHeader
        breadcrumbs={[{ label: "Tableau de bord", href: "/dashboard" }, { label: "Support" }]}
        title="Support"
        description="Une question, un blocage, une demande d'évolution ? Écrivez-nous."
      />

      <div className="grid gap-4 lg:grid-cols-[1fr_400px]">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Vos demandes</CardTitle>
              <CardDescription>Historique de vos échanges avec l&apos;équipe WaselOps</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="p-0">
            {tickets.length === 0 ? (
              <EmptyState icon={<LifeBuoy className="size-5" />} title="Aucune demande" description="Vos tickets apparaîtront ici." />
            ) : (
              <ul className="divide-y divide-[var(--border)]">
                {tickets.map((t) => (
                  <li key={t.id} className="px-5 py-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-[13.5px] font-medium">{t.subject}</p>
                      <Badge tone={TICKET_STATUSES[t.status]?.tone ?? "grey"}>{TICKET_STATUSES[t.status]?.label ?? t.status}</Badge>
                    </div>
                    <p className="mt-1 whitespace-pre-wrap text-[12.5px] text-[var(--foreground-muted)]">{t.message}</p>
                    {t.adminReply ? (
                      <div className="mt-2 rounded-[9px] bg-brand-50 px-3 py-2">
                        <p className="text-[11px] font-semibold text-brand-800">Réponse WaselOps</p>
                        <p className="mt-0.5 whitespace-pre-wrap text-[12.5px] text-brand-900">{t.adminReply}</p>
                      </div>
                    ) : null}
                    <p className="mt-1.5 text-[11px] text-ink-400">{formatDateTime(t.createdAt)}</p>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <SupportForm />
      </div>
    </div>
  );
}
