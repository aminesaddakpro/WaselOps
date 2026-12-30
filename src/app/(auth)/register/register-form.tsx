"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check } from "lucide-react";
import { ActionForm } from "@/components/ui/action-form";
import { FormAlert } from "@/components/ui/form-alert";
import { PasswordInput } from "@/components/ui/password-input";
import { Button } from "@/components/ui/button";
import { Field, Input, NativeSelect } from "@/components/ui/input";
import { MOROCCAN_CITIES } from "@/lib/domain/order-status";
import { registerAction, type ActionState } from "../actions";

const RULES = [
  { test: (v: string) => v.length >= 8, label: "8 caractères minimum" },
  { test: (v: string) => /[a-zA-Z]/.test(v), label: "Au moins une lettre" },
  { test: (v: string) => /[0-9]/.test(v), label: "Au moins un chiffre" },
];

export function RegisterForm() {
  const router = useRouter();
  const [state, formAction, pending] = React.useActionState<ActionState, FormData>(registerAction, { ok: false });
  const [password, setPassword] = React.useState("");

  React.useEffect(() => {
    if (state.ok && state.redirectTo) router.push(state.redirectTo);
  }, [state, router]);

  return (
    <ActionForm action={formAction} className="space-y-4">
      <FormAlert state={state} />

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Nom complet" htmlFor="name" required error={state.errors?.name}>
          <Input id="name" name="name" autoComplete="name" required placeholder="Yassine El Amrani" />
        </Field>
        <Field label="Nom de la boutique" htmlFor="businessName" required error={state.errors?.businessName}>
          <Input id="businessName" name="businessName" autoComplete="organization" required placeholder="Atlas Store" />
        </Field>
      </div>

      <Field label="Email professionnel" htmlFor="email" required error={state.errors?.email}>
        <Input id="email" name="email" type="email" autoComplete="email" required placeholder="vous@boutique.ma" />
      </Field>

      <Field label="Téléphone" htmlFor="phone" required error={state.errors?.phone} hint="Format marocain, ex. 0612345678">
        <Input id="phone" name="phone" type="tel" autoComplete="tel" required placeholder="0612345678" />
      </Field>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Pays" htmlFor="country" required error={state.errors?.country}>
          <NativeSelect id="country" name="country" defaultValue="MA" required>
            <option value="MA">Maroc</option>
            <option value="DZ">Algérie</option>
            <option value="TN">Tunisie</option>
            <option value="EG">Égypte</option>
            <option value="FR">France</option>
            <option value="AE">Émirats arabes unis</option>
          </NativeSelect>
        </Field>
        <Field label="Ville" htmlFor="city" required error={state.errors?.city}>
          <Input id="city" name="city" list="cities" required placeholder="Casablanca" />
          <datalist id="cities">
            {MOROCCAN_CITIES.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </Field>
      </div>

      <Field label="Mot de passe" htmlFor="password" required error={state.errors?.password}>
        <PasswordInput
          id="password"
          name="password"
          autoComplete="new-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <ul className="mt-2 grid gap-1 sm:grid-cols-3">
          {RULES.map((r) => {
            const ok = r.test(password);
            return (
              <li
                key={r.label}
                className={`flex items-center gap-1.5 text-[11.5px] ${ok ? "text-success-600" : "text-[var(--foreground-muted)]"}`}
              >
                <Check className={`size-3 ${ok ? "opacity-100" : "opacity-35"}`} />
                {r.label}
              </li>
            );
          })}
        </ul>
      </Field>

      <label className="flex items-start gap-2.5 text-[12.5px] leading-relaxed text-[var(--foreground-muted)]">
        <input type="checkbox" name="acceptTerms" required className="mt-0.5 size-3.5 rounded border-[var(--border-strong)]" />
        <span>
          J&apos;accepte les{" "}
          <Link href="/legal/terms" className="font-medium text-[var(--brand)] hover:underline" target="_blank">
            conditions d&apos;utilisation
          </Link>{" "}
          et la{" "}
          <Link href="/legal/privacy" className="font-medium text-[var(--brand)] hover:underline" target="_blank">
            politique de confidentialité
          </Link>
          .
        </span>
      </label>
      {state.errors?.acceptTerms ? <p className="text-[12px] text-danger-600">{state.errors.acceptTerms}</p> : null}

      <Button type="submit" size="lg" className="w-full" loading={pending || state.ok}>
        Créer mon compte
      </Button>

      <p className="text-center text-[13px] text-[var(--foreground-muted)]">
        Déjà un compte ?{" "}
        <Link href="/login" className="font-medium text-[var(--brand)] hover:underline">
          Se connecter
        </Link>
      </p>
    </ActionForm>
  );
}
