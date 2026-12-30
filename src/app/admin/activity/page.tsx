import type { Metadata } from "next";
import { requirePlatformAdmin } from "@/lib/auth/context";
import { prisma } from "@/lib/db";
import { PageHeader } from "@/components/ui/layout";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, THead, TBody, TR, TH, TD, TableEmpty } from "@/components/ui/table";
import { formatDateTime } from "@/lib/utils";

export const metadata: Metadata = { title: "Journal d'activité" };

export default async function AdminActivityPage() {
  await requirePlatformAdmin();
  const [activity, audits] = await Promise.all([
    prisma.activityLog.findMany({ orderBy: { createdAt: "desc" }, take: 80 }),
    prisma.adminAuditLog.findMany({ orderBy: { createdAt: "desc" }, take: 40 }),
  ]);

  return (
    <div>
      <PageHeader title="Journal d'activité" description="Traçabilité des opérations et des actions administratives." />

      <div className="grid gap-4 lg:grid-cols-[1fr_400px]">
        <Card>
          <CardContent className="p-0">
            <Table>
              <THead>
                <TR className="hover:bg-transparent">
                  <TH>Action</TH>
                  <TH>Acteur</TH>
                  <TH>Entité</TH>
                  <TH className="text-end">Date</TH>
                </TR>
              </THead>
              <TBody>
                {activity.length === 0 ? (
                  <TableEmpty colSpan={4}>Aucune activité.</TableEmpty>
                ) : (
                  activity.map((a) => (
                    <TR key={a.id}>
                      <TD className="font-mono text-[11.5px]">{a.action}</TD>
                      <TD className="text-[12px]">{a.actorName ?? "Système"}</TD>
                      <TD className="text-[11.5px] text-[var(--foreground-muted)]">
                        {a.entityType}
                        {a.entityId ? <span className="block truncate font-mono text-[10.5px]">{a.entityId.slice(0, 12)}…</span> : null}
                      </TD>
                      <TD className="text-end text-[11px] text-ink-400">{formatDateTime(a.createdAt)}</TD>
                    </TR>
                  ))
                )}
              </TBody>
            </Table>
          </CardContent>
        </Card>

        <Card className="self-start">
          <CardContent className="space-y-2 py-4">
            <p className="px-1 text-[12px] font-semibold uppercase tracking-wide text-[var(--foreground-muted)]">
              Actions administratives
            </p>
            {audits.length === 0 ? (
              <p className="px-1 text-[12.5px] text-[var(--foreground-muted)]">Aucune action.</p>
            ) : (
              audits.map((a) => (
                <div key={a.id} className="rounded-[8px] bg-[var(--surface-muted)] px-3 py-2">
                  <p className="flex items-center justify-between gap-2 text-[12px]">
                    <span className="font-mono">{a.action}</span>
                    <Badge tone="outline">{a.targetType}</Badge>
                  </p>
                  <p className="mt-0.5 text-[11px] text-ink-400">{formatDateTime(a.createdAt)}</p>
                  {a.reason ? <p className="mt-0.5 text-[11.5px]">{a.reason}</p> : null}
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
