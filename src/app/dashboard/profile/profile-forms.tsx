"use client";

import * as React from "react";
import { ActionForm } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { useAction, useFormAction } from "@/components/use-action";
import { resendVerificationAction } from "@/app/(auth)/actions";
import { signOutOtherDevicesAction } from "@/app/dashboard/session-actions";
import { changePasswordAction, updateProfileAction } from "@/app/dashboard/settings/actions";

export function ProfileForm({ name, email }: { name: string; email: string }) {
  const [state, formAction, pending] = useFormAction(updateProfileAction);
  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Profil</CardTitle>
          <CardDescription>Votre nom affiché dans l&apos;équipe et l&apos;historique.</CardDescription>
        </div>
      </CardHeader>
      <CardContent>
        <ActionForm action={formAction} className="space-y-3.5">
          <Field label="Nom complet" htmlFor="pName" required error={state.errors?.name}>
            <Input id="pName" name="name" defaultValue={name} autoComplete="name" maxLength={120} required />
          </Field>
          <Field label="Email" htmlFor="pEmail" hint="Contactez le support pour changer d'email.">
            <Input id="pEmail" value={email} disabled readOnly />
          </Field>
          <Button type="submit" loading={pending}>
            Enregistrer
          </Button>
        </ActionForm>
      </CardContent>
    </Card>
  );
}

export function PasswordForm() {
  const form = React.useRef<HTMLFormElement>(null);
  const [state, formAction, pending] = useFormAction(changePasswordAction, () => form.current?.reset());
  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Mot de passe</CardTitle>
          <CardDescription>Le changer déconnecte vos autres appareils.</CardDescription>
        </div>
      </CardHeader>
      <CardContent>
        <ActionForm ref={form} action={formAction} className="space-y-3.5">
          <Field label="Mot de passe actuel" htmlFor="currentPassword" required error={state.errors?.currentPassword}>
            <PasswordInput id="currentPassword" name="currentPassword" required autoComplete="current-password" />
          </Field>
          <Field
            label="Nouveau mot de passe"
            htmlFor="newPassword"
            required
            error={state.errors?.newPassword}
            hint="8 caractères, une lettre et un chiffre minimum"
          >
            <PasswordInput id="newPassword" name="newPassword" required minLength={8} autoComplete="new-password" />
          </Field>
          <Button type="submit" loading={pending}>
            Mettre à jour
          </Button>
        </ActionForm>
      </CardContent>
    </Card>
  );
}

export function SignOutOthers() {
  const { busy, run } = useAction();
  return (
    <Button variant="secondary" size="sm" className="w-full" loading={busy !== null} onClick={() => run("sessions", signOutOtherDevicesAction)}>
      Déconnecter les autres appareils
    </Button>
  );
}

export function ResendVerification() {
  const { busy, run } = useAction();
  return (
    <Button variant="secondary" size="sm" className="w-full" loading={busy !== null} onClick={() => run("verify", resendVerificationAction)}>
      Renvoyer l&apos;email de vérification
    </Button>
  );
}
