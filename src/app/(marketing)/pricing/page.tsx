import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";
import { prisma } from "@/lib/db";
import { Button } from "@/components/ui/button";
import { formatMoney } from "@/lib/money";
import { FEATURE_LABELS, planFeatures, type PlanFeature } from "@/lib/domain/plans";

export const metadata: Metadata = {
  title: "Tarifs",
  description: "Plans Free, Pro et Business en dirham marocain. Commencez gratuitement.",
};

export const dynamic = "force-dynamic";

export default async function PricingPage() {
  const plans = await prisma.subscriptionPlan.findMany({
    where: { isActive: true, isPublic: true },
    orderBy: { sortOrder: "asc" },
  });

  return (
    <>
      <section className="border-b border-[var(--border)] bg-[var(--background)] py-14 sm:py-20">
        <div className="mx-auto w-full max-w-6xl px-5 text-center">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-brand-600">Tarifs</p>
          <h1 className="mx-auto mt-2 max-w-2xl text-[32px] font-semibold leading-tight tracking-[-0.03em] sm:text-[42px]">
            Un plan pour chaque étape de votre boutique.
          </h1>
          <p className="mx-auto mt-3 max-w-xl text-[14px] leading-relaxed text-[var(--foreground-muted)]">
            Commencez gratuitement, passez à un plan supérieur quand votre volume augmente. Facturation mensuelle ou annuelle.
          </p>
        </div>
      </section>

      <section className="bg-[var(--surface)] py-14 sm:py-16">
        <div className="mx-auto w-full max-w-6xl px-5">
          <div className="grid gap-5 lg:grid-cols-3">
            {plans.map((p, i) => {
              const features = planFeatures(p);
              return (
                <div
                  key={p.id}
                  className={`flex flex-col rounded-[16px] border bg-[var(--surface)] p-6 ${
                    i === 1 ? "border-brand-500 shadow-[var(--shadow-raised)] ring-1 ring-brand-500/20" : "border-[var(--border)]"
                  }`}
                >
                  {i === 1 ? (
                    <span className="mb-3 inline-flex w-fit rounded-full bg-brand-600 px-2.5 py-0.5 text-[10.5px] font-semibold text-white">
                      Recommandé
                    </span>
                  ) : null}
                  <h2 className="text-[17px] font-semibold">{p.name}</h2>
                  <p className="mt-1 min-h-[36px] text-[12.5px] leading-snug text-[var(--foreground-muted)]">{p.description}</p>

                  <div className="mt-5">
                    <p className="text-[34px] font-bold leading-none tracking-[-0.03em] tabular">
                      {p.priceMonthly === 0 ? "Gratuit" : formatMoney(p.priceMonthly)}
                      {p.priceMonthly > 0 ? <span className="ms-1 text-[13px] font-normal text-[var(--foreground-muted)]">/mois</span> : null}
                    </p>
                    {p.priceYearly > 0 ? (
                      <p className="mt-1 text-[11.5px] text-[var(--foreground-muted)]">
                        ou {formatMoney(p.priceYearly)} / an
                      </p>
                    ) : null}
                  </div>

                  <ul className="mt-5 flex-1 space-y-2">
                    <li className="flex items-start gap-2 text-[13px]">
                      <Check className="mt-0.5 size-3.5 shrink-0 text-success-600" />
                      {p.orderLimit < 0 ? "Commandes illimitées" : `${p.orderLimit.toLocaleString("fr-FR")} commandes / mois`}
                    </li>
                    <li className="flex items-start gap-2 text-[13px]">
                      <Check className="mt-0.5 size-3.5 shrink-0 text-success-600" />
                      {p.memberLimit < 0 ? "Utilisateurs illimités" : `${p.memberLimit} utilisateur${p.memberLimit > 1 ? "s" : ""}`}
                    </li>
                    {features.map((f: PlanFeature) => (
                      <li key={f} className="flex items-start gap-2 text-[13px]">
                        <Check className="mt-0.5 size-3.5 shrink-0 text-success-600" />
                        {FEATURE_LABELS[f]}
                      </li>
                    ))}
                  </ul>

                  <Button asChild className="mt-6 w-full" variant={i === 1 ? "primary" : "secondary"}>
                    <Link href="/register">
                      {p.priceMonthly === 0 ? "Commencer gratuitement" : `Choisir ${p.name}`}
                      <ArrowRight className="size-3.5" />
                    </Link>
                  </Button>
                </div>
              );
            })}
          </div>

          <div className="mt-10 rounded-[14px] border border-[var(--border)] bg-[var(--background)] p-5">
            <h2 className="text-[14px] font-semibold">Bon à savoir</h2>
            <ul className="mt-2.5 space-y-1.5 text-[12.5px] leading-relaxed text-[var(--foreground-muted)]">
              <li>· Les prix sont en dirham marocain (MAD) et constituent des tarifs de lancement, non encore validés par le marché.</li>
              <li>· La limite de commandes s&apos;applique par mois, y compris avec un abonnement annuel ; elle est calculée depuis vos commandes réelles.</li>
              <li>· Le changement de plan est immédiat. En l&apos;absence de passerelle de paiement configurée, l&apos;application fonctionne en mode test clairement identifié.</li>
              <li>· Aucune carte bancaire n&apos;est demandée pour le plan gratuit.</li>
            </ul>
          </div>
        </div>
      </section>
    </>
  );
}
