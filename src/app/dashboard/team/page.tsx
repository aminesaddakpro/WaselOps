import type { Metadata } from "next";
import { requirePermission, can } from "@/lib/auth/context";
import { prisma } from "@/lib/db";
import { PageHeader, InfoBanner } from "@/components/ui/layout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PERMISSIONS, ROLE_DESCRIPTIONS, ROLE_LABELS, ROLE_PERMISSIONS } from "@/lib/auth/rbac";
import { TeamManager } from "@/components/team/team-manager";
import { emailStatus } from "@/lib/integrations/email";
import { getUsage } from "@/lib/domain/usage";

export const metadata: Metadata = { title: "Équipe" };

export default async function TeamPage() {
  const ctx = await requirePermission("team:read");
  const [members, invites, usage] = await Promise.all([
    prisma.businessMember.findMany({
      where: { businessId: ctx.business.id },
      include: { user: { select: { id: true, name: true, email: true, lastLoginAt: true, avatarUrl: true } } },
      orderBy: { createdAt: "asc" },
    }),
    prisma.authToken.findMany({
      where: { businessId: ctx.business.id, type: "TEAM_INVITE", usedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: "desc" },
    }),
    getUsage(ctx.business.id),
  ]);

  const canManage = can(ctx, "team:manage");

  return (
    <div>
      <PageHeader
        breadcrumbs={[{ label: "Tableau de bord", href: "/dashboard" }, { label: "Équipe" }]}
        title="Équipe"
        description="Invitez vos collaborateurs et donnez-leur uniquement les droits nécessaires. Les permissions sont vérifiées côté serveur."
      />

      <div className="mb-4">
        <InfoBanner tone="info" title="Rôles et permissions">
          {usage.membersCount} / {usage.memberLimit < 0 ? "∞" : usage.memberLimit} utilisateur(s) ·{" "}
          {emailStatus().configured
            ? "Les invitations sont envoyées par email."
            : "Email non configuré : les invitations sont écrites sur le serveur, dans le dossier .mail-outbox."}
        </InfoBanner>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
        <TeamManager
          members={members.map((m) => ({
            id: m.id,
            role: m.role,
            isActive: m.isActive,
            joinedAt: m.joinedAt,
            user: m.user,
            isSelf: m.user.id === ctx.user.id,
          }))}
          invites={invites.map((i) => ({
            id: i.id,
            email: i.email ?? "",
            role: String((i.payload as { role?: string } | null)?.role ?? "ORDER_MANAGER"),
            expiresAt: i.expiresAt,
            createdAt: i.createdAt,
          }))}
          canManage={canManage}
        />

        <Card className="self-start">
          <CardHeader>
            <CardTitle>Matrice des rôles</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {(Object.keys(ROLE_LABELS) as (keyof typeof ROLE_LABELS)[]).map((role) => (
              <div key={role} className="rounded-[9px] border border-[var(--border)] p-3">
                <p className="text-[12.5px] font-semibold">{ROLE_LABELS[role]}</p>
                <p className="mt-0.5 text-[11.5px] leading-relaxed text-[var(--foreground-muted)]">{ROLE_DESCRIPTIONS[role]}</p>
                <p className="mt-1.5 text-[10.5px] text-ink-400">
                  {ROLE_PERMISSIONS[role].size} permission(s) sur {PERMISSIONS.length}
                </p>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
