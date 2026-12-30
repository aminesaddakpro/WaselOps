import type { Metadata } from "next";
import Link from "next/link";
import { Bell, CheckCheck } from "lucide-react";
import { requireAuth } from "@/lib/auth/context";
import { prisma } from "@/lib/db";
import { PageHeader, EmptyState } from "@/components/ui/layout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { RelativeTime } from "@/components/ui/relative-time";
import { NotificationActions } from "@/components/notifications/notification-actions";
import { markAllNotificationsRead } from "@/app/dashboard/notifications-actions";

export const metadata: Metadata = { title: "Notifications" };

export default async function NotificationsPage() {
  const ctx = await requireAuth();
  const notifications = await prisma.notification.findMany({
    where: { userId: ctx.user.id },
    orderBy: { createdAt: "desc" },
    take: 100,
  });

  const unread = notifications.filter((n) => !n.readAt).length;

  return (
    <div>
      <PageHeader
        breadcrumbs={[{ label: "Tableau de bord", href: "/dashboard" }, { label: "Notifications" }]}
        title="Notifications"
        description={`${unread} non lue(s) sur ${notifications.length}`}
        actions={
          unread > 0 ? (
            <form action={markAllNotificationsRead}>
              <Button type="submit" variant="secondary" size="md">
                <CheckCheck className="size-4" /> Tout marquer comme lu
              </Button>
            </form>
          ) : null
        }
      />

      <Card>
        <CardContent className="p-0">
          {notifications.length === 0 ? (
            <EmptyState icon={<Bell className="size-5" />} title="Aucune notification" description="Les événements importants apparaîtront ici." />
          ) : (
            <ul className="divide-y divide-[var(--border)]">
              {notifications.map((n) => (
                <li key={n.id} className={`flex items-start gap-3 px-5 py-3.5 ${!n.readAt ? "bg-brand-50/40" : ""}`}>
                  <span className={`mt-1.5 size-2 shrink-0 rounded-full ${n.readAt ? "bg-ink-300" : "bg-brand-500"}`} aria-hidden />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-[13.5px] font-medium">{n.title}</p>
                      {!n.readAt ? <Badge tone="blue">Nouveau</Badge> : null}
                    </div>
                    {n.body ? <p className="mt-0.5 text-[12.5px] text-[var(--foreground-muted)]">{n.body}</p> : null}
                    <p className="mt-1 text-[11px] text-ink-400">
                      <RelativeTime value={n.createdAt} />
                    </p>
                    {n.link ? (
                      <Link href={n.link} className="mt-1 inline-block text-[12px] font-medium text-[var(--brand)] hover:underline">
                        Ouvrir
                      </Link>
                    ) : null}
                  </div>
                  <NotificationActions id={n.id} read={Boolean(n.readAt)} />
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
