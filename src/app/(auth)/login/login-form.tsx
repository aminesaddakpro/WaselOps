"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ActionForm } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { FormAlert } from "@/components/ui/form-alert";
import { Field, Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { loginAction, type ActionState } from "@/app/(auth)/actions";

export function LoginForm() {
  const router = useRouter();
  const [state, formAction, pending] = React.useActionState<ActionState, FormData>(loginAction, { ok: false });

  React.useEffect(() => {
    if (state.ok && state.redirectTo) router.push(state.redirectTo);
  }, [state, router]);

  return (
    <ActionForm action={formAction} className="space-y-4">
      <FormAlert state={state} />
      <Field label="Email professionnel" htmlFor="email" required error={state.errors?.email}>
        <Input id="email" name="email" type="email" autoComplete="email" required placeholder="vous@boutique.ma" />
      </Field>
      <Field label="Mot de passe" htmlFor="password" required error={state.errors?.password}>
        <PasswordInput id="password" name="password" autoComplete="current-password" required />
      </Field>
      <div className="text-end">
        <Link href="/forgot-password" className="text-[13px] font-medium text-[var(--brand)] hover:underline">
          Mot de passe oublié ?
        </Link>
      </div>

      <Button type="submit" size="lg" className="w-full" loading={pending || state.ok}>
        Se connecter
      </Button>

      <p className="text-center text-[13px] text-[var(--foreground-muted)]">
        Pas encore de compte ?{" "}
        <Link href="/register" className="font-medium text-[var(--brand)] hover:underline">
          Créer un compte
        </Link>
      </p>
    </ActionForm>
  );
}
