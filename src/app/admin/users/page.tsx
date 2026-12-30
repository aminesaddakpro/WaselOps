import type { Metadata } from "next";
import { requirePlatformAdmin } from "@/lib/auth/context";
import { prisma } from "@/lib/db";
import { PageHeader } from "@/components/ui/layout";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, THead, TBody, TR, TH, TD, TableEmpty } from "@/components/ui/table";
import { ROLE_LABELS } from "@/lib/auth/rbac";
import { formatDate } from "@/lib/utils";

export const metadata: Metadata = { title: "Utilisateurs" };

export default async function AdminUsersPage() {
  await requirePlatformAdmin();
  const users = await prisma.user.findMany({
    orderBy: { createdAt: "desc" },
    take: 200,
    select: {
      id: true,
      name: true,
      email: true,
      isPlatformAdmin: true,
      emailVerifiedAt: true,
      lastLoginAt: true,
      createdAt: true,
      memberships: { select: { role: true, business: { select: { name: true } } } },
    },
  });

  return (
    <div>
      <PageHeader title="Utilisateurs" description="Comptes de la plateforme et leurs rattachements. Aucun mot de passe n'est consultable." />
      <Card>
        <CardContent className="p-0">
          <Table>
            <THead>
              <TR className="hover:bg-transparent">
                <TH>Utilisateur</TH>
                <TH>Boutique(s)</TH>
                <TH>Rôle</TH>
                <TH className="hidden md:table-cell">Email vérifié</TH>
                <TH className="hidden sm:table-cell">Dernière connexion</TH>
              </TR>
            </THead>
            <TBody>
              {users.length === 0 ? (
                <TableEmpty colSpan={5}>Aucun utilisateur.</TableEmpty>
              ) : (
                users.map((u) => (
                  <TR key={u.id}>
                    <TD>
                      <p className="text-[13px] font-medium">
                        {u.name} {u.isPlatformAdmin ? <Badge tone="blue">Admin</Badge> : null}
                      </p>
                      <p className="text-[11.5px] text-[var(--foreground-muted)]">{u.email}</p>
                    </TD>
                    <TD className="text-[12.5px]">{u.memberships.map((m) => m.business.name).join(", ") || "—"}</TD>
                    <TD className="text-[12px] text-[var(--foreground-muted)]">{u.memberships.map((m) => ROLE_LABELS[m.role]).join(", ") || "—"}</TD>
                    <TD className="hidden md:table-cell">
                      <Badge tone={u.emailVerifiedAt ? "green" : "amber"}>{u.emailVerifiedAt ? "Oui" : "Non"}</Badge>
                    </TD>
                    <TD className="hidden sm:table-cell text-[12px] text-[var(--foreground-muted)]">
                      {u.lastLoginAt ? formatDate(u.lastLoginAt) : "Jamais"}
                    </TD>
                  </TR>
                ))
              )}
            </TBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
