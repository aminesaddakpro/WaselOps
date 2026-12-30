"use client";

import * as React from "react";
import { Check, UserPlus, MoreHorizontal, Trash2, Mail, Shield, Clock } from "lucide-react";
import { ActionForm } from "@/components/ui/action-form";
import { useAction, useFormAction } from "@/components/use-action";
import { Button } from "@/components/ui/button";
import { Field, Input, NativeSelect } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, THead, TBody, TR, TH, TD } from "@/components/ui/table";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter, DialogBody } from "@/components/ui/dialog";
import { ROLE_LABELS, ASSIGNABLE_ROLES } from "@/lib/auth/rbac";
import { initials, formatDate } from "@/lib/utils";
import { inviteMemberAction, changeMemberRoleAction, removeMemberAction, revokeInviteAction } from "@/app/dashboard/billing/actions";
import type { Role } from "@prisma/client";

type Member = {
  id: string;
  role: Role;
  isActive: boolean;
  joinedAt: Date;
  isSelf: boolean;
  user: { id: string; name: string; email: string; lastLoginAt: Date | null; avatarUrl: string | null };
};

type Invite = { id: string; email: string; role: string; expiresAt: Date; createdAt: Date };

export function TeamManager({
  members,
  invites,
  canManage,
}: {
  members: Member[];
  invites: Invite[];
  canManage: boolean;
}) {
  const { busy, run } = useAction();
  const [inviteOpen, setInviteOpen] = React.useState(false);
  const [removing, setRemoving] = React.useState<Member | null>(null);
  const [state, formAction, pending] = useFormAction(inviteMemberAction, () => setInviteOpen(false));

  return (
    <>
      <div className="space-y-4">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Membres</CardTitle>
              <p className="mt-0.5 text-[12px] text-[var(--foreground-muted)]">{members.length} personne(s) dans la boutique</p>
            </div>
            {canManage ? (
              <Button size="sm" onClick={() => setInviteOpen(true)}>
                <UserPlus className="size-3.5" /> Inviter
              </Button>
            ) : null}
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <THead>
                <TR className="hover:bg-transparent">
                  <TH>Membre</TH>
                  <TH>Rôle</TH>
                  <TH className="hidden md:table-cell">Dernière connexion</TH>
                  <TH className="hidden sm:table-cell">Depuis</TH>
                  <TH className="w-10" />
                </TR>
              </THead>
              <TBody>
                {members.map((m) => (
                  <TR key={m.id}>
                    <TD>
                      <div className="flex items-center gap-2.5">
                        <span className="grid size-8 place-items-center rounded-full bg-navy-900 text-[11px] font-semibold text-white">
                          {initials(m.user.name)}
                        </span>
                        <div>
                          <p className="text-[13px] font-medium">
                            {m.user.name} {m.isSelf ? <span className="text-[11px] text-[var(--foreground-muted)]">(vous)</span> : null}
                          </p>
                          <p className="text-[11.5px] text-[var(--foreground-muted)]">{m.user.email}</p>
                        </div>
                      </div>
                    </TD>
                    <TD>
                      <Badge tone={m.role === "OWNER" ? "blue" : "outline"}>{ROLE_LABELS[m.role]}</Badge>
                      {!m.isActive ? <Badge tone="grey" className="ms-1">Inactif</Badge> : null}
                    </TD>
                    <TD className="hidden md:table-cell text-[12px] text-[var(--foreground-muted)]">
                      {m.user.lastLoginAt ? formatDate(m.user.lastLoginAt) : "Jamais"}
                    </TD>
                    <TD className="hidden sm:table-cell text-[12px] text-[var(--foreground-muted)]">{formatDate(m.joinedAt)}</TD>
                    <TD>
                      {canManage && m.role !== "OWNER" && !m.isSelf ? (
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon-sm" aria-label={`Actions pour ${m.user.name}`}>
                              <MoreHorizontal className="size-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent>
                            <DropdownMenuLabel>Changer le rôle</DropdownMenuLabel>
                            {ASSIGNABLE_ROLES.map((r) => (
                              <DropdownMenuItem key={r} onSelect={() => run(m.id, () => changeMemberRoleAction(m.id, r))} disabled={busy === m.id || r === m.role}>
                                {r === m.role ? <Check /> : <Shield />} {ROLE_LABELS[r]}
                              </DropdownMenuItem>
                            ))}
                            <DropdownMenuSeparator />
                            <DropdownMenuItem variant="danger" onSelect={() => setRemoving(m)}>
                              <Trash2 /> Retirer
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      ) : null}
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </CardContent>
        </Card>

        {invites.length > 0 ? (
          <Card>
            <CardHeader>
              <CardTitle>Invitations en attente</CardTitle>
              <Badge tone="amber">{invites.length}</Badge>
            </CardHeader>
            <CardContent className="space-y-2">
              {invites.map((i) => (
                <div key={i.id} className="flex items-center justify-between gap-3 rounded-[9px] bg-[var(--surface-muted)] px-3 py-2">
                  <div className="flex items-center gap-2 text-[12.5px]">
                    <Mail className="size-3.5 text-[var(--foreground-muted)]" />
                    <span className="font-medium">{i.email}</span>
                    <Badge tone="outline">{ROLE_LABELS[i.role as Role] ?? i.role}</Badge>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="flex items-center gap-1 text-[11px] text-ink-400">
                      <Clock className="size-3" /> expire le {formatDate(i.expiresAt)}
                    </span>
                    {canManage ? (
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label="Annuler l'invitation"
                        loading={busy === i.id}
                        onClick={() => run(i.id, () => revokeInviteAction(i.id))}
                      >
                        {busy !== i.id ? <Trash2 className="size-3.5" /> : null}
                      </Button>
                    ) : null}
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        ) : null}
      </div>

      <Dialog open={inviteOpen} onOpenChange={setInviteOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Inviter un collaborateur</DialogTitle>
            <DialogDescription>Un lien d&apos;invitation valable 7 jours sera envoyé par email.</DialogDescription>
          </DialogHeader>
          <ActionForm action={formAction}>
            <DialogBody className="space-y-3.5">
              <Field label="Nom complet" htmlFor="tName" required error={state.errors?.name}>
                <Input id="tName" name="name" required />
              </Field>
              <Field label="Email" htmlFor="tEmail" required error={state.errors?.email}>
                <Input id="tEmail" name="email" type="email" required />
              </Field>
              <Field label="Rôle" htmlFor="tRole" required error={state.errors?.role}>
                <NativeSelect id="tRole" name="role" defaultValue="ORDER_MANAGER">
                  {ASSIGNABLE_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {ROLE_LABELS[r]}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
            </DialogBody>
            <DialogFooter>
              <Button type="button" variant="secondary" onClick={() => setInviteOpen(false)}>
                Annuler
              </Button>
              <Button type="submit" loading={pending}>
                Envoyer l&apos;invitation
              </Button>
            </DialogFooter>
          </ActionForm>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(removing)} onOpenChange={(v) => !v && setRemoving(null)}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>Retirer ce membre ?</DialogTitle>
            <DialogDescription>
              {removing?.user.name} perdra immédiatement l&apos;accès à la boutique. Ses actions passées restent dans le journal.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setRemoving(null)}>
              Annuler
            </Button>
            <Button
              variant="danger"
              loading={busy === "remove"}
              onClick={async () => {
                if (removing && (await run("remove", () => removeMemberAction(removing.id)))) setRemoving(null);
              }}
            >
              Retirer
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
