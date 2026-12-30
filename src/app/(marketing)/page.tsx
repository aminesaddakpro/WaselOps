import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  PackageX,
  PhoneOff,
  ClipboardList,
  Wallet,
  Truck,
  PhoneCall,
  BarChart3,
  Users,
  ShoppingBag,
  FileSpreadsheet,
  ShieldCheck,
  Globe2,
} from "lucide-react";
import { AppPreview } from "@/components/marketing/app-preview";
import { Button } from "@/components/ui/button";
import { prisma } from "@/lib/db";
import { formatMoney } from "@/lib/money";
import { Faq } from "@/components/marketing/faq";

export const metadata: Metadata = {
  title: { absolute: "WaselOps — Prenez le contrôle de votre business COD" },
  description:
    "Gérez vos commandes, confirmez vos clients, suivez vos livraisons et comprenez votre vraie rentabilité depuis une seule plateforme.",
};

export const dynamic = "force-dynamic";

const PROBLEMS = [
  { icon: FileSpreadsheet, title: "Commandes éparpillées", body: "WhatsApp, Instagram, tableurs, cahiers : chaque vente crée une nouvelle feuille à recopier." },
  { icon: PhoneOff, title: "Clients injoignables", body: "Des commandes jamais confirmées qui partent quand même en livraison." },
  { icon: PackageX, title: "Colis retournés", body: "Chaque retour coûte la livraison aller-retour et immobilise votre stock." },
  { icon: Wallet, title: "Bénéfice inconnu", body: "Le chiffre d'affaires affiché n'est pas ce que vous gagnez réellement." },
];

const FEATURES = [
  {
    icon: ClipboardList,
    title: "Commandes centralisées",
    body: "Création, import CSV, recherche, filtres par statut, ville et transporteur. Chaque changement de statut est historisé.",
  },
  {
    icon: PhoneCall,
    title: "Confirmation avant expédition",
    body: "Une file d'appels dédiée avec les résultats possibles : confirmée, sans réponse, annulée. Les retours baissent.",
  },
  {
    icon: Truck,
    title: "Livraisons suivies",
    body: "Créez l'expédition, obtenez un numéro de suivi et suivez les événements. Mode démo intégré, mode manuel toujours disponible.",
  },
  {
    icon: BarChart3,
    title: "Rentabilité réelle",
    body: "COD encaissé, coûts produits, frais de livraison et publicité : le bénéfice net, pas seulement le chiffre d'affaires.",
  },
  {
    icon: Users,
    title: "Clients et fidélité",
    body: "Historique par client, clients fidèles, clients à risque et liste noire pour arrêter d'expédier à perte.",
  },
  {
    icon: ShoppingBag,
    title: "Catalogue et stock",
    body: "Prix de vente, coût d'achat, stock et seuil d'alerte. Les marges se calculent à partir de vos vrais coûts.",
  },
];

const STEPS = [
  { n: "01", title: "Créez votre compte", body: "Nom de la boutique, ville, devise. Un catalogue de démarrage est prêt en quelques secondes." },
  { n: "02", title: "Ajoutez vos commandes", body: "Saisie manuelle ou import CSV de vos commandes existantes, avec validation ligne par ligne." },
  { n: "03", title: "Confirmez et expédiez", body: "Appelez, confirmez, créez l'expédition. Le statut de la commande suit le colis." },
  { n: "04", title: "Lisez vos chiffres", body: "Bénéfice net, taux de livraison, retours et performance par transporteur." },
];

export default async function HomePage() {
  const plans = await prisma.subscriptionPlan.findMany({
    where: { isActive: true, isPublic: true },
    orderBy: { sortOrder: "asc" },
  });

  return (
    <>

      {/* HERO — one screen, the product is the work */}
      <section className="relative overflow-hidden bg-navy-950 text-white">
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.14]"
          style={{
            backgroundImage:
              "linear-gradient(to right, #ffffff 1px, transparent 1px), linear-gradient(to bottom, #ffffff 1px, transparent 1px)",
            backgroundSize: "64px 64px",
            maskImage: "radial-gradient(ellipse at 50% 0%, black 40%, transparent 78%)",
            WebkitMaskImage: "radial-gradient(ellipse at 50% 0%, black 40%, transparent 78%)",
          }}
          aria-hidden
        />
        <div className="pointer-events-none absolute -top-40 start-1/3 size-[520px] rounded-full bg-brand-600/25 blur-[130px]" aria-hidden />

        <div className="relative mx-auto grid w-full max-w-6xl items-center gap-12 px-5 pb-16 pt-14 lg:grid-cols-[1.05fr_1fr] lg:pb-24 lg:pt-20">
          <div className="enter">
            <p className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.06] px-3 py-1 text-[11.5px] font-medium text-cyan-300">
              <span className="size-1.5 rounded-full bg-cyan-400" />
              Plateforme d&apos;opérations COD · Maroc
            </p>
            <h1 className="mt-5 font-[family-name:var(--font-display)] text-[38px] font-bold leading-[1.08] tracking-[-0.035em] sm:text-[46px] lg:text-[52px]">
              Prenez le contrôle de votre business COD.
            </h1>
            <p className="mt-5 max-w-xl text-[15px] leading-relaxed text-white/65 sm:text-[16px]">
              Gérez vos commandes, confirmez vos clients, suivez vos livraisons et comprenez votre vraie rentabilité depuis une
              seule plateforme. Pensé pour le paiement à la livraison.
            </p>

            <div className="mt-7 flex flex-col gap-2.5 sm:flex-row">
              <Button asChild size="lg" className="bg-white text-navy-950 hover:bg-white/90">
                <Link href="/register">
                  Commencer gratuitement <ArrowRight className="size-4" />
                </Link>
              </Button>
              <Button asChild size="lg" variant="ghost" className="border border-white/15 text-white hover:bg-white/10">
                <Link href="/#features">Voir les fonctionnalités</Link>
              </Button>
            </div>

            <ul className="mt-7 flex flex-wrap gap-x-5 gap-y-2 text-[12.5px] text-white/55">
              {["Sans carte bancaire", "Plan gratuit disponible", "Données isolées par boutique"].map((t) => (
                <li key={t} className="flex items-center gap-1.5">
                  <CheckCircle2 className="size-3.5 text-cyan-400" />
                  {t}
                </li>
              ))}
            </ul>
          </div>

          <div className="enter-2 lg:pl-4">
            <AppPreview />
          </div>
        </div>
      </section>

      {/* PROBLEM */}
      <section className="border-b border-[var(--border)] bg-[var(--background)] py-16 sm:py-20">
        <div className="mx-auto w-full max-w-6xl px-5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-brand-600">Le problème</p>
          <h2 className="mt-2 max-w-2xl text-[28px] font-semibold leading-tight tracking-[-0.025em] sm:text-[34px]">
            Vendre en COD, c&apos;est gérer une opération, pas seulement une boutique.
          </h2>
          <p className="mt-3 max-w-2xl text-[14px] leading-relaxed text-[var(--foreground-muted)]">
            La plupart des vendeurs marocains gèrent leurs commandes sur WhatsApp et dans un tableur. Le résultat : des
            informations perdues et une marge qui s&apos;évapore sans qu&apos;on sache où.
          </p>
          <div className="mt-9 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {PROBLEMS.map((p) => (
              <div key={p.title} className="rounded-[12px] border border-[var(--border)] bg-[var(--surface)] p-4">
                <p.icon className="size-5 text-danger-500" />
                <h3 className="mt-3 text-[14px] font-semibold">{p.title}</h3>
                <p className="mt-1 text-[12.5px] leading-relaxed text-[var(--foreground-muted)]">{p.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* FEATURES */}
      <section id="features" className="border-b border-[var(--border)] bg-[var(--surface)] py-16 sm:py-20">
        <div className="mx-auto w-full max-w-6xl px-5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-brand-600">La solution</p>
          <h2 className="mt-2 max-w-2xl text-[28px] font-semibold leading-tight tracking-[-0.025em] sm:text-[34px]">
            Tout votre cycle de vente dans un seul endroit.
          </h2>
          <div className="mt-9 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f) => (
              <div
                key={f.title}
                className="group rounded-[14px] border border-[var(--border)] bg-[var(--surface)] p-5 transition-all hover:-translate-y-0.5 hover:border-[var(--border-strong)] hover:shadow-[var(--shadow-raised)]"
              >
                <span className="grid size-9 place-items-center rounded-[10px] bg-brand-50 text-brand-600 transition-colors group-hover:bg-brand-600 group-hover:text-white">
                  <f.icon className="size-[18px]" />
                </span>
                <h3 className="mt-3.5 text-[15px] font-semibold">{f.title}</h3>
                <p className="mt-1.5 text-[13px] leading-relaxed text-[var(--foreground-muted)]">{f.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* HOW IT WORKS */}
      <section id="how" className="border-b border-[var(--border)] bg-[var(--background)] py-16 sm:py-20">
        <div className="mx-auto w-full max-w-6xl px-5">
          <div className="grid gap-10 lg:grid-cols-[0.9fr_1.1fr]">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-brand-600">Comment ça marche</p>
              <h2 className="mt-2 text-[28px] font-semibold leading-tight tracking-[-0.025em] sm:text-[34px]">
                Opérationnel en moins d&apos;une heure.
              </h2>
              <p className="mt-3 text-[14px] leading-relaxed text-[var(--foreground-muted)]">
                Aucune installation, aucun intégrateur. Vous créez votre compte, vous importez vos commandes et vous pilotez.
              </p>
              <div className="mt-7 rounded-[12px] border border-[var(--border)] bg-[var(--surface)] p-4">
                <p className="flex items-center gap-2 text-[12.5px] font-medium">
                  <ShieldCheck className="size-4 text-success-600" /> Isolation des données par boutique
                </p>
                <p className="mt-1.5 text-[12px] leading-relaxed text-[var(--foreground-muted)]">
                  Chaque requête est filtrée côté serveur. Une boutique ne peut jamais voir les commandes d&apos;une autre, même
                  avec un lien direct.
                </p>
              </div>
            </div>
            <ol className="space-y-3">
              {STEPS.map((s) => (
                <li key={s.n} className="flex gap-4 rounded-[12px] border border-[var(--border)] bg-[var(--surface)] p-4">
                  <span className="font-[family-name:var(--font-display)] text-[15px] font-bold text-brand-300">{s.n}</span>
                  <div>
                    <h3 className="text-[14px] font-semibold">{s.title}</h3>
                    <p className="mt-0.5 text-[12.5px] leading-relaxed text-[var(--foreground-muted)]">{s.body}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      {/* BENEFITS */}
      <section className="border-b border-[var(--border)] bg-[var(--surface)] py-16 sm:py-20">
        <div className="mx-auto w-full max-w-6xl px-5">
          <div className="grid gap-10 lg:grid-cols-2 lg:items-center">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-brand-600">Pour les vendeurs marocains</p>
              <h2 className="mt-2 text-[28px] font-semibold leading-tight tracking-[-0.025em] sm:text-[34px]">
                Conçu pour le COD, pas adapté après coup.
              </h2>
              <ul className="mt-6 space-y-3">
                {[
                  "Montants en dirham marocain (MAD) par défaut, avec d'autres devises configurables.",
                  "Statuts de commande qui suivent le cycle COD : à confirmer, expédiée, en transit, livrée, retournée.",
                  "Transporteurs : mode démo intégré pour tester, mode manuel pour vos livraisons locales.",
                  "Le COD n'est compté comme revenu que lorsqu'il est réellement encaissé.",
                  "Rôles séparés : agents de confirmation, gestionnaires, analystes financiers.",
                ].map((t) => (
                  <li key={t} className="flex gap-2.5">
                    <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success-600" />
                    <span className="text-[13.5px] leading-relaxed">{t}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="rounded-[14px] border border-[var(--border)] bg-[var(--background)] p-6">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--foreground-muted)]">
                Ce que vous voyez chaque jour
              </p>
              <div className="mt-4 space-y-3">
                {[
                  { label: "Taux de livraison", value: "68,4 %", hint: "241 livrées sur 352 colis clos", width: "68%" },
                  { label: "Taux de retour", value: "12,1 %", hint: "43 retours sur la période", width: "12%" },
                  { label: "Marge nette", value: "31,7 %", hint: "après coûts, livraison et publicité", width: "32%" },
                ].map((m) => (
                  <div key={m.label}>
                    <div className="flex items-baseline justify-between">
                      <span className="text-[12.5px] text-[var(--foreground-muted)]">{m.label}</span>
                      <span className="tabular text-[14px] font-semibold">{m.value}</span>
                    </div>
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-ink-100">
                      <div className="h-full rounded-full bg-brand-500" style={{ width: m.width }} />
                    </div>
                    <p className="mt-1 text-[11px] text-ink-400">{m.hint}</p>
                  </div>
                ))}
              </div>
              <p className="mt-4 border-t border-[var(--border)] pt-3 text-[11px] text-ink-400">
                Valeurs d&apos;illustration. Dans WaselOps, chaque indicateur est calculé depuis vos propres commandes.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* PRICING PREVIEW */}
      <section className="border-b border-[var(--border)] bg-[var(--background)] py-16 sm:py-20">
        <div className="mx-auto w-full max-w-6xl px-5">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-brand-600">Tarifs</p>
              <h2 className="mt-2 text-[28px] font-semibold leading-tight tracking-[-0.025em] sm:text-[34px]">
                Commencez gratuitement, montez en puissance ensuite.
              </h2>
            </div>
            <Button asChild variant="ghost" size="sm">
              <Link href="/pricing">
                Comparer les plans <ArrowRight className="size-3.5" />
              </Link>
            </Button>
          </div>

          <div className="mt-8 grid gap-4 md:grid-cols-3">
            {plans.map((p, i) => (
              <div
                key={p.id}
                className={`rounded-[14px] border bg-[var(--surface)] p-5 ${
                  i === 1 ? "border-brand-500 ring-1 ring-brand-500/25" : "border-[var(--border)]"
                }`}
              >
                {i === 1 ? (
                  <span className="mb-2 inline-block rounded-full bg-brand-600 px-2 py-0.5 text-[10.5px] font-semibold text-white">
                    Recommandé
                  </span>
                ) : null}
                <h3 className="text-[15px] font-semibold">{p.name}</h3>
                <p className="mt-1 text-[12px] leading-snug text-[var(--foreground-muted)]">{p.description}</p>
                <p className="mt-4 text-[26px] font-bold tracking-[-0.03em] tabular">
                  {p.priceMonthly === 0 ? "Gratuit" : formatMoney(p.priceMonthly)}
                  {p.priceMonthly > 0 ? <span className="text-[12px] font-normal text-[var(--foreground-muted)]"> /mois</span> : null}
                </p>
                <p className="mt-1 text-[11.5px] text-[var(--foreground-muted)]">
                  {p.orderLimit < 0 ? "Commandes illimitées" : `${p.orderLimit.toLocaleString("fr-FR")} commandes/mois`} ·{" "}
                  {p.memberLimit < 0 ? "utilisateurs illimités" : `${p.memberLimit} utilisateur${p.memberLimit > 1 ? "s" : ""}`}
                </p>
                <Button asChild className="mt-5 w-full" variant={i === 1 ? "primary" : "secondary"} size="sm">
                  <Link href="/register">{p.priceMonthly === 0 ? "Commencer" : "Choisir ce plan"}</Link>
                </Button>
              </div>
            ))}
          </div>
          <p className="mt-4 text-[11.5px] text-ink-400">
            Tarifs de lancement en dirham marocain, non validés par le marché. Modifiables à tout moment depuis l&apos;administration.
          </p>
        </div>
      </section>

      {/* FAQ */}
      <section className="border-b border-[var(--border)] bg-[var(--surface)] py-16 sm:py-20">
        <div className="mx-auto grid w-full max-w-6xl gap-10 px-5 lg:grid-cols-[0.8fr_1.2fr]">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-brand-600">Questions fréquentes</p>
            <h2 className="mt-2 text-[28px] font-semibold leading-tight tracking-[-0.025em] sm:text-[34px]">
              Ce que les vendeurs demandent avant de commencer.
            </h2>
          </div>
          <Faq />
        </div>
      </section>

      {/* CTA */}
      <section className="relative overflow-hidden bg-navy-950 py-16 text-white sm:py-20">
        <div className="pointer-events-none absolute inset-0 opacity-10" aria-hidden>
          <div className="absolute -left-20 top-0 size-[360px] rounded-full bg-brand-500 blur-[120px]" />
          <div className="absolute -right-10 bottom-0 size-[300px] rounded-full bg-cyan-400 blur-[110px]" />
        </div>
        <div className="relative mx-auto flex w-full max-w-4xl flex-col items-center px-5 text-center">
          <Globe2 className="size-6 text-cyan-400" />
          <h2 className="mt-4 font-[family-name:var(--font-display)] text-[30px] font-bold leading-tight tracking-[-0.03em] sm:text-[38px]">
            Chaque commande sous contrôle, dès aujourd&apos;hui.
          </h2>
          <p className="mt-3 max-w-xl text-[14px] leading-relaxed text-white/60">
            Créez votre compte gratuitement. Importez vos premières commandes et découvrez le bénéfice réel de votre boutique.
          </p>
          <div className="mt-7 flex flex-col gap-2.5 sm:flex-row">
            <Button asChild size="lg" className="bg-white text-navy-950 hover:bg-white/90">
              <Link href="/register">
                Créer mon compte <ArrowRight className="size-4" />
              </Link>
            </Button>
            <Button asChild size="lg" variant="ghost" className="border border-white/15 text-white hover:bg-white/10">
              <Link href="/contact">Parler à l&apos;équipe</Link>
            </Button>
          </div>
        </div>
      </section>

    </>
  );
}
