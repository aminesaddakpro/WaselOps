"use client";

import * as React from "react";
import { ActionForm } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { Field, Input, NativeSelect, Textarea } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { useFormAction } from "@/components/use-action";
import { CURRENCIES } from "@/lib/money";
import { updateBusinessAction } from "@/app/dashboard/settings/actions";

export function BusinessForm({
  business,
  hasOrders,
  canManage,
}: {
  business: {
    name: string;
    phone: string | null;
    email: string | null;
    city: string | null;
    address: string | null;
    currency: string;
    logoUrl: string | null;
  };
  hasOrders: boolean;
  canManage: boolean;
}) {
  const [state, formAction, pending] = useFormAction(updateBusinessAction);
  const [currency, setCurrency] = React.useState(business.currency);

  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Boutique</CardTitle>
          <CardDescription>Le nom et le logo apparaissent sur vos bordereaux d&apos;expédition.</CardDescription>
        </div>
      </CardHeader>
      <CardContent>
        <ActionForm action={formAction}>
          <fieldset disabled={!canManage} className="space-y-3.5">
            <div className="grid gap-3.5 sm:grid-cols-2">
              <Field label="Nom de la boutique" htmlFor="bName" required error={state.errors?.name}>
                <Input id="bName" name="name" defaultValue={business.name} maxLength={120} required />
              </Field>
              <Field label="Téléphone" htmlFor="bPhone" error={state.errors?.phone}>
                <Input id="bPhone" name="phone" type="tel" defaultValue={business.phone ?? ""} />
              </Field>
              <Field label="Email" htmlFor="bEmail" error={state.errors?.email}>
                <Input id="bEmail" name="email" type="email" defaultValue={business.email ?? ""} />
              </Field>
              <Field label="Ville" htmlFor="bCity" error={state.errors?.city}>
                <Input id="bCity" name="city" defaultValue={business.city ?? ""} />
              </Field>
              <Field label="Devise" htmlFor="bCurrency" required error={state.errors?.currency}>
                <NativeSelect id="bCurrency" name="currency" value={currency} onChange={(e) => setCurrency(e.target.value)}>
                  {CURRENCIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.label}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
              <Field label="Adresse du logo" htmlFor="bLogo" error={state.errors?.logoUrl} hint="Lien https:// vers une image">
                <Input id="bLogo" name="logoUrl" defaultValue={business.logoUrl ?? ""} placeholder="https://…" />
              </Field>
            </div>
            {hasOrders && currency !== business.currency ? (
              <p role="alert" className="rounded-[9px] border border-warning-100 bg-warning-50 px-3 py-2 text-[12px] leading-relaxed text-warning-700">
                Vos montants existants ne seront pas convertis : 100 {business.currency} s&apos;affichera 100 {currency}.
              </p>
            ) : null}
            <Field label="Adresse" htmlFor="bAddress" error={state.errors?.address}>
              <Textarea id="bAddress" name="address" rows={2} maxLength={300} defaultValue={business.address ?? ""} />
            </Field>
            {canManage ? (
              <Button type="submit" loading={pending}>
                Enregistrer
              </Button>
            ) : (
              <p className="text-[12px] text-[var(--foreground-muted)]">Seul un administrateur peut modifier ces informations.</p>
            )}
          </fieldset>
        </ActionForm>
      </CardContent>
    </Card>
  );
}
