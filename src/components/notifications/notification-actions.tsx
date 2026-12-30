"use client";

import { Check, Trash2 } from "lucide-react";
import { toast } from "sonner";
import * as React from "react";
import { Button } from "@/components/ui/button";
import { markNotificationRead, deleteNotification } from "@/app/dashboard/notifications-actions";

export function NotificationActions({ id, read }: { id: string; read: boolean }) {
  const [pending, startTransition] = React.useTransition();
  const run = (action: (id: string) => Promise<void>) =>
    startTransition(async () => {
      try {
        await action(id);
      } catch {
        toast.error("L'action a échoué. Vérifiez votre connexion.");
      }
    });

  return (
    <div className="flex items-center gap-1">
      {!read ? (
        <Button variant="ghost" size="icon-sm" aria-label="Marquer comme lu" disabled={pending} onClick={() => run(markNotificationRead)}>
          <Check className="size-3.5" />
        </Button>
      ) : null}
      <Button variant="ghost" size="icon-sm" aria-label="Supprimer la notification" disabled={pending} onClick={() => run(deleteNotification)}>
        <Trash2 className="size-3.5 text-ink-400" />
      </Button>
    </div>
  );
}
