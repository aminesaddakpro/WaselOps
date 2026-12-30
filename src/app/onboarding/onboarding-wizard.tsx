"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Check, Store, ShoppingBag, Camera, Globe, Truck, Sparkles } from "lucide-react";
import { ActionForm } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { FormAlert } from "@/components/ui/form-alert";
import { Field, Input, NativeSelect } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { CURRENCIES } from "@/lib/money";
import {
  saveOnboardingStepAction,
  skipOnboardingAction,
  type OnboardingState,
} from "./actions";

type AdapterInfo = {
  key: string;
  name: string;
  description: string;
  isDemo: boolean;
};

const STEPS = [
  { id: 1, title: "Votre boutique", subtitle: "Identité et coordonnées" },
  { id: 2, title: "Type d'activité", subtitle: "Ce que vous vendez" },
  { id: 3, title: "Volume mensuel", subtitle: "Vos commandes par mois" },
  { id: 4, title: "Devise", subtitle: "Votre monnaie de facturation" },
  { id: 5, title: "Livraison", subtitle: "Votre transporteur" },
  { id: 6, title: "Premières commandes", subtitle: "Importer ou créer" },
];

const BUSINESS_TYPES = [
  { value: "INSTAGRAM", label: "Vente sur Instagram", icon: Camera },
  { value: "FACEBOOK", label: "Vente sur Facebook", icon: ShoppingBag },
  { value: "STORE", label: "Boutique en ligne", icon: Globe },
  { value: "DROPSHIPPING", label: "Dropshipping COD", icon: Store },
  { value: "AGENCY", label: "Agence multi-boutiques", icon: Sparkles },
];

const VOLUMES = ["Moins de 100", "100 – 500", "500 – 2 000", "Plus de 2 000"];

export function OnboardingWizard({
  business,
  initialStep,
  adapters,
}: {
  business: { name: string; phone: string | null; city: string | null; businessType: string | null; monthlyVolume: string | null; currency: string };
  initialStep: number;
  adapters: AdapterInfo[];
}) {
  const router = useRouter();
  const [step, setStep] = React.useState(Math.min(6, Math.max(1, initialStep || 1)));
  // The outcome is tied to the step it came from: one success must move forward exactly one step.
  const [saved, formAction, pending] = React.useActionState<OnboardingState & { step: number }, FormData>(
    async (prev, formData) => {
      const res = await saveOnboardingStepAction(step, prev, formData);
      if (res.ok) {
        if (step < 6) setStep(step + 1);
        else router.push("/dashboard");
        router.refresh();
      }
      return { ...res, step };
    },
    { ok: false, step: 0 },
  );
  const state: OnboardingState = saved.step === step && !saved.ok ? saved : { ok: false };

  const progress = ((step - 1) / 5) * 100;

  return (
    <div className="mx-auto w-full max-w-3xl">
      <div className="mb-8">
        <div className="mb-3 flex items-center justify-between text-[12px] font-medium text-[var(--foreground-muted)]">
          <span>Étape {step} sur 6</span>
          <span>{STEPS[step - 1].title}</span>
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-ink-100">
          <div
            className="h-full rounded-full bg-[var(--brand)] transition-all duration-500"
            style={{ width: `${Math.max(progress, 6)}%` }}
          />
        </div>
        <ol className="mt-4 hidden justify-between gap-2 sm:flex">
          {STEPS.map((s) => (
            <li key={s.id} className="flex items-center gap-1.5 text-[11.5px]">
              <span
                className={cn(
                  "grid size-5 place-items-center rounded-full text-[10px] font-semibold",
                  s.id < step && "bg-success-500 text-white",
                  s.id === step && "bg-[var(--brand)] text-[var(--brand-foreground)]",
                  s.id > step && "bg-ink-100 text-ink-500",
                )}
              >
                {s.id < step ? <Check className="size-3" /> : s.id}
              </span>
              <span className={s.id === step ? "font-medium text-[var(--foreground)]" : "text-[var(--foreground-muted)]"}>
                {s.title}
              </span>
            </li>
          ))}
        </ol>
      </div>

      <div className="rounded-[16px] border border-[var(--border)] bg-[var(--surface)] p-6 shadow-[var(--shadow-card)] sm:p-8">
        <h2 className="text-[20px] font-semibold tracking-[-0.02em]">{STEPS[step - 1].title}</h2>
        <p className="mt-1 mb-6 text-[13.5px] text-[var(--foreground-muted)]">{STEPS[step - 1].subtitle}</p>

        <ActionForm action={formAction} className="space-y-5">
          <FormAlert state={state} />
          {step === 1 ? (
            <>
              <Field label="Nom de la boutique" htmlFor="businessName" required error={state.errors?.businessName}>
                <Input id="businessName" name="businessName" defaultValue={business.name} required />
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Téléphone" htmlFor="phone" error={state.errors?.phone}>
                  <Input id="phone" name="phone" type="tel" defaultValue={business.phone ?? ""} placeholder="0612345678" />
                </Field>
                <Field label="Ville" htmlFor="city" error={state.errors?.city}>
                  <Input id="city" name="city" defaultValue={business.city ?? ""} placeholder="Casablanca" />
                </Field>
              </div>
            </>
          ) : null}

          {step === 2 ? (
            <fieldset>
              <legend className="sr-only">Type d&apos;activité</legend>
              <div className="grid gap-2.5 sm:grid-cols-2">
                {BUSINESS_TYPES.map((t) => (
                  <label
                    key={t.value}
                    className="flex cursor-pointer items-center gap-3 rounded-[11px] border border-[var(--border)] p-3.5 transition-colors has-[:checked]:border-[var(--brand)] has-[:checked]:bg-brand-50/60 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[var(--ring)]"
                  >
                    <input
                      type="radio"
                      name="businessType"
                      value={t.value}
                      defaultChecked={business.businessType === t.value}
                      className="sr-only"
                    />
                    <t.icon className="size-4 text-[var(--foreground-muted)]" />
                    <span className="text-[13.5px] font-medium">{t.label}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          ) : null}

          {step === 3 ? (
            <fieldset>
              <legend className="sr-only">Volume mensuel</legend>
              <div className="grid gap-2.5 sm:grid-cols-2">
                {VOLUMES.map((v) => (
                  <label
                    key={v}
                    className="flex cursor-pointer items-center gap-3 rounded-[11px] border border-[var(--border)] p-3.5 transition-colors has-[:checked]:border-[var(--brand)] has-[:checked]:bg-brand-50/60 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[var(--ring)]"
                  >
                    <input
                      type="radio"
                      name="monthlyVolume"
                      value={v}
                      defaultChecked={business.monthlyVolume === v}
                      className="sr-only"
                    />
                    <span className="text-[13.5px] font-medium">{v} commandes</span>
                  </label>
                ))}
              </div>
            </fieldset>
          ) : null}

          {step === 4 ? (
            <Field label="Devise de facturation" htmlFor="currency" required>
              <NativeSelect id="currency" name="currency" defaultValue={business.currency}>
                {CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.label}
                  </option>
                ))}
              </NativeSelect>
              <p className="mt-2 text-[12px] text-[var(--foreground-muted)]">
                La devise par défaut est le dirham marocain (MAD). Tous les montants de votre compte l&apos;utiliseront.
              </p>
            </Field>
          ) : null}

          {step === 5 ? (
            <div className="space-y-3">
              {adapters.map((a, i) => (
                <label
                  key={a.key}
                  className="flex cursor-pointer items-start gap-3 rounded-[11px] border border-[var(--border)] p-3.5 transition-colors has-[:checked]:border-[var(--brand)] has-[:checked]:bg-brand-50/60 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[var(--ring)]"
                >
                    <input type="radio" name="providerKey" value={a.key} defaultChecked={i === 0} className="sr-only" />
                    <Truck className="mt-0.5 size-4 text-[var(--foreground-muted)]" />
                    <span className="flex-1">
                      <span className="flex items-center gap-2 text-[13.5px] font-medium">
                        {a.name}
                        {a.isDemo ? (
                          <span className="rounded-full bg-warning-100 px-1.5 py-0.5 text-[10px] font-semibold text-warning-700">
                            MODE DÉMO
                          </span>
                        ) : null}
                      </span>
                      <span className="mt-0.5 block text-[12px] leading-relaxed text-[var(--foreground-muted)]">
                        {a.description}
                      </span>
                    </span>
                </label>
              ))}
              <p className="text-[12px] text-[var(--foreground-muted)]">
                Vous pourrez en ajouter d&apos;autres et saisir leurs coûts dans Paramètres → Transporteurs.
              </p>
            </div>
          ) : null}

          {step === 6 ? (
            <div className="space-y-4">
              <div className="rounded-[11px] border border-[var(--border)] bg-[var(--surface-muted)] p-4">
                <p className="text-[13.5px] font-medium">Votre compte est prêt</p>
                <p className="mt-1 text-[12.5px] leading-relaxed text-[var(--foreground-muted)]">
                  Nous avons créé trois produits de démarrage et un transporteur démo pour que vous puissiez tester
                  immédiatement. Modifiez ou supprimez-les à tout moment.
                </p>
              </div>
              <ul className="space-y-2 text-[13px]">
                <li className="flex items-center gap-2">
                  <Check className="size-4 text-success-600" /> Créer une commande depuis Commandes → Nouvelle commande
                </li>
                <li className="flex items-center gap-2">
                  <Check className="size-4 text-success-600" /> Importer un fichier CSV existant
                </li>
                <li className="flex items-center gap-2">
                  <Check className="size-4 text-success-600" /> Configurer votre équipe et vos accès
                </li>
              </ul>
            </div>
          ) : null}

          <div className="flex flex-col-reverse items-center gap-3 border-t border-[var(--border)] pt-5 sm:flex-row sm:justify-between">
            <div className="flex items-center gap-2">
              {step > 1 ? (
                <Button type="button" variant="ghost" size="sm" onClick={() => setStep((s) => Math.max(1, s - 1))}>
                  <ArrowLeft className="size-4" /> Retour
                </Button>
              ) : null}
              {step < 6 ? (
                <Button type="button" variant="ghost" size="sm" onClick={() => setStep((s) => Math.min(6, s + 1))}>
                  Passer
                </Button>
              ) : null}
            </div>
            <Button type="submit" loading={pending}>
              {step < 6 ? "Continuer" : "Terminer et ouvrir le tableau de bord"}
              <ArrowRight className="size-4" />
            </Button>
          </div>
        </ActionForm>
      </div>

      <form action={skipOnboardingAction} className="mt-4 text-center">
        <Button type="submit" variant="link" size="sm" className="text-[12.5px] text-[var(--foreground-muted)]">
          Ignorer la configuration pour l&apos;instant
        </Button>
      </form>
    </div>
  );
}
