"use client";

import * as React from "react";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { useAction } from "@/components/use-action";
import { formatMoney } from "@/lib/money";
import { FEATURE_LABELS, describeLimit, isUnlimited } from "@/lib/domain/plans";
import { changePlanAction, cancelSubscriptionAction, resumeSubscriptionAction } from "@/app/dashboard/billing/actions";
import { cn } from "@/lib/utils";

type Cycle = "MONTHLY" | "ANNUAL";

type PlanView = {
  code: string;
  name: string;
  description: string;
  priceMonthly: number;
  priceYearly: number;
  orderLimit: number;
  memberLimit: number;
  features: string[];
};

export function PlanSwitcher({
  plans,
  currentCode,
  currentCycle,
  cancelAtPeriodEnd,
  periodEnd,
  mode,
}: {
  plans: PlanView[];
  currentCode: string;
  currentCycle: Cycle;
  cancelAtPeriodEnd: boolean;
  /** Already formatted. */
  periodEnd: string | null;
  /** "closed": no payment is possible, paid plans cannot be chosen. */
  mode: "test" | "live" | "closed";
}) {
  const { busy, run } = useAction();
  const [cycle, setCycle] = React.useState<Cycle>(currentCycle);
  const [choosing, setChoosing] = React.useState<PlanView | null>(null);
  const [cancelling, setCancelling] = React.useState(false);
  const isPaid = (plans.find((p) => p.code === currentCode)?.priceMonthly ?? 0) > 0;

  return (
    <div>
      <div role="group" aria-label="Période de facturation" className="mb-4 flex w-fit rounded-[10px] border border-[var(--border)] bg-[var(--surface-muted)] p-1">
        {(["MONTHLY", "ANNUAL"] as const).map((c) => (
          <button
            key={c}
            type="button"
            aria-pressed={cycle === c}
            onClick={() => setCycle(c)}
            className={cn(
              "rounded-[7px] px-3 py-1.5 text-[12.5px] font-medium transition-colors",
              cycle === c ? "bg-[var(--surface)] shadow-sm" : "text-[var(--foreground-muted)]",
            )}
          >
            {c === "MONTHLY" ? "Mensuel" : "Annuel"}
          </button>
        ))}
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        {plans.map((p) => {
          const price = cycle === "ANNUAL" ? p.priceYearly : p.priceMonthly;
          const saved = cycle === "ANNUAL" ? p.priceMonthly * 12 - p.priceYearly : 0;
          const isPlan = p.code === currentCode;
          // Same plan, other billing period: still a real change for a paid plan.
          const isCurrent = isPlan && (p.priceMonthly === 0 || cycle === currentCycle);
          const isClosed = !isCurrent && mode === "closed" && p.priceMonthly > 0;
          return (
            <Card key={p.code} className={cn("relative flex flex-col", isPlan && "border-[var(--brand)] ring-1 ring-[var(--brand)]/25")}>
              {isPlan ? (
                <span className="absolute -top-2.5 start-4 rounded-full bg-[var(--brand)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--brand-foreground)]">
                  Plan actuel
                </span>
              ) : null}
              <CardHeader>
                <div>
                  <CardTitle>{p.name}</CardTitle>
                  <p className="mt-0.5 text-[12px] leading-snug text-[var(--foreground-muted)]">{p.description}</p>
                </div>
              </CardHeader>
              <CardContent className="flex flex-1 flex-col gap-4">
                <div>
                  <p className="text-[26px] font-bold tracking-[-0.03em] tabular">
                    {price === 0 ? "Gratuit" : formatMoney(price)}
                    {price > 0 ? <span className="text-[12px] font-normal text-[var(--foreground-muted)]"> /{cycle === "ANNUAL" ? "an" : "mois"}</span> : null}
                  </p>
                  {saved > 0 ? <p className="text-[11.5px] font-medium text-success-600">{formatMoney(saved)} économisés par an</p> : null}
                  <p className="mt-0.5 text-[11.5px] text-[var(--foreground-muted)]">
                    {describeLimit(p.orderLimit)} · {isUnlimited(p.memberLimit) ? "utilisateurs illimités" : `${p.memberLimit} utilisateur${p.memberLimit > 1 ? "s" : ""}`}
                  </p>
                </div>
                <ul className="flex-1 space-y-1.5">
                  {p.features.map((f) => (
                    <li key={f} className="flex items-start gap-2 text-[12.5px]">
                      <Check className="mt-0.5 size-3.5 shrink-0 text-success-600" />
                      {FEATURE_LABELS[f as keyof typeof FEATURE_LABELS] ?? f}
                    </li>
                  ))}
                </ul>
                <Button className="w-full" variant={isCurrent ? "secondary" : "primary"} disabled={isCurrent || isClosed} onClick={() => setChoosing(p)}>
                  {isCurrent ? "Plan actuel" : isClosed ? "Bientôt disponible" : isPlan ? `Passer en ${cycle === "ANNUAL" ? "annuel" : "mensuel"}` : "Choisir ce plan"}
                </Button>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {isPaid ? (
        <div className="mt-6">
          {cancelAtPeriodEnd ? (
            <Button variant="secondary" size="sm" loading={busy === "resume"} onClick={() => run("resume", resumeSubscriptionAction)}>
              Réactiver le renouvellement
            </Button>
          ) : (
            <Button variant="ghost" size="sm" className="text-danger-600" onClick={() => setCancelling(true)}>
              Annuler le renouvellement
            </Button>
          )}
        </div>
      ) : null}

      <Dialog open={choosing !== null} onOpenChange={(open) => !open && setChoosing(null)}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>
              Passer au plan {choosing?.name}
              {choosing && choosing.priceMonthly > 0 ? ` ${cycle === "ANNUAL" ? "annuel" : "mensuel"}` : ""} ?
            </DialogTitle>
            <DialogDescription>
              {mode === "test"
                ? "Mode test : le changement est immédiat et une facture de TEST est créée si le plan est payant. Aucune carte n'est débitée."
                : mode === "closed"
                  ? "Le changement est immédiat."
                  : "Vous serez redirigé vers la passerelle de paiement pour régler le changement de plan."}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setChoosing(null)}>
              Annuler
            </Button>
            <Button
              loading={busy === "change"}
              onClick={async () => {
                if (choosing) await run("change", () => changePlanAction(choosing.code, cycle));
                setChoosing(null);
              }}
            >
              {mode === "test" ? "Confirmer (mode test)" : mode === "closed" ? "Confirmer" : "Continuer vers le paiement"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={cancelling} onOpenChange={setCancelling}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>Annuler le renouvellement ?</DialogTitle>
            <DialogDescription>
              Votre plan reste actif{periodEnd ? ` jusqu'au ${periodEnd}` : " jusqu'à la fin de la période"}, puis la boutique passe au plan
              gratuit. Vos données sont conservées. Vous pouvez changer d&apos;avis d&apos;ici là.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setCancelling(false)}>
              Garder mon plan
            </Button>
            <Button
              variant="danger"
              loading={busy === "cancel"}
              onClick={async () => {
                if (await run("cancel", cancelSubscriptionAction)) setCancelling(false);
              }}
            >
              Annuler le renouvellement
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
