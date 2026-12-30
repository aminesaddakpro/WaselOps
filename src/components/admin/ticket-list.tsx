"use client";

import * as React from "react";
import { Button } from "@/components/ui/button";
import { NativeSelect, Textarea } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useAction } from "@/components/use-action";
import { replyToTicketAction } from "@/app/admin/actions";
import { TICKET_PRIORITIES, TICKET_STATUSES } from "@/lib/domain/tickets";
import { formatDateTime } from "@/lib/utils";

type Ticket = {
  id: string;
  subject: string;
  message: string;
  status: string;
  priority: string;
  adminReply: string | null;
  createdAt: Date;
  business: { name: string };
  user: { name: string; email: string };
};

function TicketCard({ ticket: t }: { ticket: Ticket }) {
  const { busy, run } = useAction();
  const [reply, setReply] = React.useState("");
  const [status, setStatus] = React.useState(t.status === "OPEN" ? "RESOLVED" : t.status);
  const meta = TICKET_STATUSES[t.status];
  const priority = TICKET_PRIORITIES[t.priority];

  return (
    <Card>
      <CardContent className="space-y-2.5 py-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-[13.5px] font-semibold">{t.subject}</p>
            <p className="text-[11.5px] text-[var(--foreground-muted)]">
              {t.business.name} · {t.user.name} ({t.user.email}) · {formatDateTime(t.createdAt)}
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <Badge tone={priority?.tone ?? "grey"}>Priorité {(priority?.label ?? t.priority).toLowerCase()}</Badge>
            <Badge tone={meta?.tone ?? "grey"}>{meta?.label ?? t.status}</Badge>
          </div>
        </div>
        <p className="whitespace-pre-wrap rounded-[8px] bg-[var(--surface-muted)] px-3 py-2 text-[12.5px]">{t.message}</p>
        {t.adminReply ? (
          <p className="whitespace-pre-wrap rounded-[8px] bg-brand-50 px-3 py-2 text-[12.5px] text-brand-900">
            <strong>Dernière réponse :</strong> {t.adminReply}
          </p>
        ) : null}
        <form
          className="flex flex-col gap-2 sm:flex-row"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await run("reply", () => replyToTicketAction(t.id, reply, status))) setReply("");
          }}
        >
          <Textarea
            rows={2}
            aria-label={`Réponse à « ${t.subject} »`}
            placeholder={t.adminReply ? "Nouvelle réponse (remplace la précédente)…" : "Réponse au client…"}
            value={reply}
            onChange={(e) => setReply(e.target.value)}
            className="flex-1"
          />
          <div className="flex gap-2 sm:flex-col">
            <NativeSelect aria-label="Statut après la réponse" value={status} onChange={(e) => setStatus(e.target.value)} className="h-9 w-[130px] text-[12px]">
              {Object.entries(TICKET_STATUSES).map(([key, s]) => (
                <option key={key} value={key}>
                  {s.label}
                </option>
              ))}
            </NativeSelect>
            <Button type="submit" size="sm" loading={busy !== null} disabled={!reply.trim() && status === t.status}>
              {reply.trim() ? "Répondre" : "Mettre à jour"}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

export function TicketList({ tickets }: { tickets: Ticket[] }) {
  if (tickets.length === 0) {
    return (
      <Card>
        <CardContent className="py-10 text-center text-[13px] text-[var(--foreground-muted)]">Aucun ticket.</CardContent>
      </Card>
    );
  }
  return (
    <div className="space-y-3">
      {tickets.map((t) => (
        <TicketCard key={t.id} ticket={t} />
      ))}
    </div>
  );
}
