"use client";

import * as React from "react";
import { ActionForm } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { Field, Input, NativeSelect, Textarea } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useFormAction } from "@/components/use-action";
import { createTicketAction } from "@/app/dashboard/support/actions";

export function SupportForm() {
  const form = React.useRef<HTMLFormElement>(null);
  const [, formAction, pending] = useFormAction(createTicketAction, () => form.current?.reset());

  return (
    <Card className="self-start">
      <CardHeader>
        <CardTitle>Nouvelle demande</CardTitle>
      </CardHeader>
      <CardContent>
        <ActionForm ref={form} action={formAction} className="space-y-3.5">
          <Field label="Sujet" htmlFor="sSubject" required>
            <Input id="sSubject" name="subject" minLength={4} maxLength={160} required placeholder="Ex. Import CSV avec colonnes personnalisées" />
          </Field>
          <Field label="Priorité" htmlFor="sPriority">
            <NativeSelect id="sPriority" name="priority" defaultValue="NORMAL">
              <option value="LOW">Basse</option>
              <option value="NORMAL">Normale</option>
              <option value="HIGH">Haute</option>
            </NativeSelect>
          </Field>
          <Field label="Message" htmlFor="sMessage" required>
            <Textarea id="sMessage" name="message" rows={6} minLength={10} maxLength={4000} required placeholder="Décrivez votre demande en détail…" />
          </Field>
          <Button type="submit" className="w-full" loading={pending}>
            Envoyer la demande
          </Button>
        </ActionForm>
      </CardContent>
    </Card>
  );
}
