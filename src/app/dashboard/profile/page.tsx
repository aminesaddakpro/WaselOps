import type { Metadata } from "next";
import { requireAuth } from "@/lib/auth/context";
import { ROLE_DESCRIPTIONS, ROLE_LABELS } from "@/lib/auth/rbac";
import { prisma } from "@/lib/db";
import { PageHeader } from "@/components/ui/layout";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatDateTime } from "@/lib/utils";
import { PasswordForm, ProfileForm, ResendVerification, SignOutOthers } from "./profile-forms";

export const metadata: Metadata = { title: "Mon profil" };

/** "Chrome · Windows" out of a user agent, enough to recognise one's own devices. */
function deviceName(userAgent: string | null): string {
  if (!userAgent) return "Appareil inconnu";
  const browser = [
    ["Edg/", "Edge"],
    ["OPR/", "Opera"],
    ["Firefox/", "Firefox"],
    ["Chrome/", "Chrome"],
    ["Safari/", "Safari"],
  ].find(([key]) => userAgent.includes(key))?.[1];
  const system = [
    ["Android", "Android"],
    ["iPhone", "iPhone"],
    ["iPad", "iPad"],
    ["Windows", "Windows"],
    ["Mac OS X", "macOS"],
    ["Linux", "Linux"],
  ].find(([key]) => userAgent.includes(key))?.[1];
  return [browser ?? "Navigateur", system].filter(Boolean).join(" · ");
}

export default async function ProfilePage() {
  const ctx = await requireAuth();
  const sessions = await prisma.session.findMany({
    where: { userId: ctx.user.id, expiresAt: { gt: new Date() } },
    orderBy: { createdAt: "desc" },
    take: 20,
    select: { id: true, userAgent: true, createdAt: true },
  });

  return (
    <div>
      <PageHeader
        breadcrumbs={[{ label: "Tableau de bord", href: "/dashboard" }, { label: "Mon profil" }]}
        title="Mon profil"
        description="Votre identité, votre mot de passe et vos appareils connectés."
      />
      <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
        <div className="space-y-4">
          <ProfileForm name={ctx.user.name} email={ctx.user.email} />
          <PasswordForm />
        </div>
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Adresse email</CardTitle>
              <Badge tone={ctx.user.emailVerifiedAt ? "green" : "amber"}>{ctx.user.emailVerifiedAt ? "Vérifiée" : "À vérifier"}</Badge>
            </CardHeader>
            <CardContent className="space-y-3 text-[12.5px] text-[var(--foreground-muted)]">
              {ctx.user.emailVerifiedAt ? (
                <p>Elle sert à vous connecter et à réinitialiser votre mot de passe.</p>
              ) : (
                <>
                  <p>Confirmez votre adresse pour être sûr de pouvoir récupérer votre compte.</p>
                  <ResendVerification />
                </>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Vos accès</CardTitle>
            </CardHeader>
            <CardContent className="text-[12.5px]">
              <p className="font-medium">
                {ROLE_LABELS[ctx.role]} · {ctx.business.name}
              </p>
              <p className="mt-1 leading-relaxed text-[var(--foreground-muted)]">{ROLE_DESCRIPTIONS[ctx.role]}</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Appareils connectés</CardTitle>
              <Badge tone="outline">{sessions.length}</Badge>
            </CardHeader>
            <CardContent className="space-y-3">
              <ul className="space-y-2">
                {sessions.map((s) => (
                  <li key={s.id} className="flex items-start justify-between gap-2 text-[12.5px]">
                    <span>
                      <span className="block font-medium">{deviceName(s.userAgent)}</span>
                      <span className="text-[11.5px] text-[var(--foreground-muted)]">Connecté le {formatDateTime(s.createdAt)}</span>
                    </span>
                    {s.id === ctx.sessionId ? <Badge tone="green">Cet appareil</Badge> : null}
                  </li>
                ))}
              </ul>
              {sessions.length > 1 ? <SignOutOthers /> : null}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
