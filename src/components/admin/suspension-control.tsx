"use client";

import * as React from "react";
import { Ban, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter, DialogBody } from "@/components/ui/dialog";
import { Field, Textarea } from "@/components/ui/input";
import { useAction } from "@/components/use-action";
import { setBusinessSuspensionAction } from "@/app/admin/actions";

export function SuspensionControl({ businessId, suspended, name }: { businessId: string; suspended: boolean; name: string }) {
  const { busy, run } = useAction();
  const [open, setOpen] = React.useState(false);
  const [reason, setReason] = React.useState("");

  return (
    <>
      <Button variant={suspended ? "success" : "danger"} onClick={() => setOpen(true)}>
        {suspended ? <CheckCircle2 className="size-4" /> : <Ban className="size-4" />}
        {suspended ? "Réactiver" : "Suspendre"}
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>{suspended ? `Réactiver « ${name} » ?` : `Suspendre « ${name} » ?`}</DialogTitle>
            <DialogDescription>
              {suspended
                ? "La boutique et ses membres retrouveront immédiatement l'accès."
                : "Les membres perdront l'accès à la boutique. Les données sont conservées. L'action est journalisée."}
            </DialogDescription>
          </DialogHeader>
          {!suspended ? (
            <DialogBody>
              <Field label="Motif (obligatoire)" htmlFor="suspendReason" required>
                <Textarea id="suspendReason" value={reason} onChange={(e) => setReason(e.target.value)} rows={2} />
              </Field>
            </DialogBody>
          ) : null}
          <DialogFooter>
            <Button variant="secondary" onClick={() => setOpen(false)}>
              Annuler
            </Button>
            <Button
              variant={suspended ? "success" : "danger"}
              loading={busy !== null}
              onClick={async () => {
                if (!(await run("suspend", () => setBusinessSuspensionAction(businessId, !suspended, reason)))) return;
                setOpen(false);
                setReason("");
              }}
            >
              Confirmer
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
