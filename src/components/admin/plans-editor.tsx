"use client";

import { ActionForm } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { Field, Input, Label } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/controls";
import { formatMoney } from "@/lib/money";
import { useFormAction } from "@/components/use-action";
import { updatePlanAction } from "@/app/admin/actions";

type Plan = {
  id: string;
  code: string;
  name: string;
  description: string | null;
  priceMonthly: number;
  priceYearly: number;
  orderLimit: number;
  memberLimit: number;
  isActive: boolean;
  isPublic: boolean;
  subscribers: number;
};

function PlanEditor({ plan }: { plan: Plan }) {
  const [, formAction, pending] = useFormAction(updatePlanAction.bind(null, plan.id));

  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>
            {plan.name} <span className="font-mono text-[11px] font-normal text-[var(--foreground-muted)]">{plan.code}</span>
          </CardTitle>
          <p className="mt-0.5 text-[12px] text-[var(--foreground-muted)]">
            {plan.subscribers} abonné(s) · actuellement {formatMoney(plan.priceMonthly)}/mois
          </p>
        </div>
      </CardHeader>
      <CardContent>
        <ActionForm action={formAction} className="space-y-3">
          <Field label="Nom affiché" htmlFor={`name-${plan.id}`}>
            <Input id={`name-${plan.id}`} name="name" defaultValue={plan.name} />
          </Field>
          <div className="grid grid-cols-2 gap-2.5">
            <Field label="Prix mensuel (MAD)" htmlFor={`pm-${plan.id}`}>
              <Input id={`pm-${plan.id}`} name="priceMonthly" type="number" step="0.01" min={0} defaultValue={(plan.priceMonthly / 100).toFixed(2)} />
            </Field>
            <Field label="Prix annuel (MAD)" htmlFor={`py-${plan.id}`}>
              <Input id={`py-${plan.id}`} name="priceYearly" type="number" step="0.01" min={0} defaultValue={(plan.priceYearly / 100).toFixed(2)} />
            </Field>
            <Field label="Commandes (-1 = ∞)" htmlFor={`ol-${plan.id}`}>
              <Input id={`ol-${plan.id}`} name="orderLimit" type="number" defaultValue={plan.orderLimit} />
            </Field>
            <Field label="Utilisateurs (-1 = ∞)" htmlFor={`ml-${plan.id}`}>
              <Input id={`ml-${plan.id}`} name="memberLimit" type="number" min={-1} defaultValue={plan.memberLimit} />
            </Field>
          </div>
          <div className="flex items-center justify-between rounded-[9px] border border-[var(--border)] px-3 py-2">
            <Label htmlFor={`active-${plan.id}`} className="text-[12.5px]">
              Plan actif
            </Label>
            <Switch id={`active-${plan.id}`} name="isActive" value="on" defaultChecked={plan.isActive} />
          </div>
          <div className="flex items-center justify-between rounded-[9px] border border-[var(--border)] px-3 py-2">
            <Label htmlFor={`public-${plan.id}`} className="text-[12.5px]">
              Visible publiquement
            </Label>
            <Switch id={`public-${plan.id}`} name="isPublic" value="on" defaultChecked={plan.isPublic} />
          </div>
          <Button type="submit" size="sm" loading={pending} className="w-full">
            Enregistrer
          </Button>
        </ActionForm>
      </CardContent>
    </Card>
  );
}

export function PlansEditor({ plans }: { plans: Plan[] }) {
  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {plans.map((p) => (
        <PlanEditor key={p.id} plan={p} />
      ))}
    </div>
  );
}
