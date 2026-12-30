"use client";

import * as React from "react";
import { ActionForm } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { FormAlert } from "@/components/ui/form-alert";
import { Field, Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { acceptInviteAction, type InviteState } from "./actions";

export function AcceptInviteForm({
  token,
  businessName,
  roleLabel,
  needsAccount,
  defaultName,
}: {
  token: string;
  businessName?: string;
  roleLabel?: string;
  needsAccount: boolean;
  defaultName?: string;
}) {
  const [state, formAction, pending] = React.useActionState<InviteState, FormData>(acceptInviteAction.bind(null, token), { ok: false });

  return (
    <ActionForm action={formAction} className="space-y-4">
      <FormAlert state={state} />
      <p className="text-[13.5px] leading-relaxed text-[var(--foreground-muted)]">
        Vous êtes invité à rejoindre <strong className="text-[var(--foreground)]">{businessName}</strong>
        {roleLabel ? ` en tant que : ${roleLabel}` : ""}.{" "}
        {needsAccount ? "Créez votre accès pour accepter." : "Votre compte WaselOps existant sera utilisé."}
      </p>

      {needsAccount ? (
        <>
          <Field label="Votre nom" htmlFor="iName" required>
            <Input id="iName" name="name" defaultValue={defaultName ?? ""} autoComplete="name" required />
          </Field>
          <Field label="Mot de passe" htmlFor="iPassword" required hint="8 caractères, une lettre et un chiffre minimum">
            <PasswordInput id="iPassword" name="password" required minLength={8} autoComplete="new-password" />
          </Field>
        </>
      ) : null}

      <Button type="submit" size="lg" className="w-full" loading={pending}>
        Rejoindre l&apos;équipe
      </Button>
    </ActionForm>
  );
}
