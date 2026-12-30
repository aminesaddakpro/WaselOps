"use client";

import * as React from "react";
import Link from "next/link";
import { ActionForm } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { FormAlert } from "@/components/ui/form-alert";
import { Field, Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { forgotPasswordAction, resetPasswordAction, type ActionState } from "@/app/(auth)/actions";

export function ForgotPasswordForm() {
  const [state, formAction, pending] = React.useActionState<ActionState, FormData>(forgotPasswordAction, { ok: false });

  return (
    <ActionForm action={formAction} className="space-y-4">
      <FormAlert state={state} />
      <Field label="Email" htmlFor="email" required error={state.errors?.email}>
        <Input id="email" name="email" type="email" required autoComplete="email" placeholder="vous@boutique.ma" />
      </Field>
      <Button type="submit" size="lg" className="w-full" loading={pending}>
        {state.ok ? "Renvoyer le lien" : "Envoyer le lien"}
      </Button>
      <p className="text-center text-[13px] text-[var(--foreground-muted)]">
        <Link href="/login" className="font-medium text-[var(--brand)] hover:underline">
          Retour à la connexion
        </Link>
      </p>
    </ActionForm>
  );
}

export function ResetPasswordForm({ token }: { token: string }) {
  const [state, formAction, pending] = React.useActionState<ActionState, FormData>(resetPasswordAction, { ok: false });

  if (state.ok) {
    return (
      <div className="space-y-4">
        <FormAlert state={state} />
        <Button asChild size="lg" className="w-full">
          <Link href="/login">Se connecter</Link>
        </Button>
      </div>
    );
  }

  return (
    <ActionForm action={formAction} className="space-y-4">
      <input type="hidden" name="token" value={token} />
      <FormAlert state={state} />
      <Field
        label="Nouveau mot de passe"
        htmlFor="password"
        required
        error={state.errors?.password}
        hint="8 caractères, une lettre et un chiffre minimum"
      >
        <PasswordInput id="password" name="password" required minLength={8} autoComplete="new-password" />
      </Field>
      <Button type="submit" size="lg" className="w-full" loading={pending}>
        Mettre à jour le mot de passe
      </Button>
    </ActionForm>
  );
}
