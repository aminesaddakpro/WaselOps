import Link from "next/link";
import { CheckCircle2, TrendingUp, Truck, ShieldCheck } from "lucide-react";
import { WaselWordmark } from "@/components/brand";

const POINTS = [
  { icon: CheckCircle2, text: "Confirmez chaque commande avant l'expédition" },
  { icon: Truck, text: "Suivez vos colis et vos retours au même endroit" },
  { icon: TrendingUp, text: "Calculez votre bénéfice réel, livraisons et pub incluses" },
  { icon: ShieldCheck, text: "Vos données isolées par boutique, sans mélange" },
];

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1fr_1.05fr]">
      <div className="flex flex-col px-6 py-8 sm:px-10 lg:px-14">
        <Link href="/" className="mb-10 inline-flex w-fit rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]">
          <WaselWordmark />
        </Link>
        <div className="mx-auto flex w-full max-w-[400px] flex-1 flex-col justify-center pb-12">{children}</div>
        <p className="text-center text-[12px] text-[var(--foreground-muted)] lg:text-start">
          © {new Date().getFullYear()} WaselOps ·{" "}
          <Link href="/legal/terms" className="hover:underline">Conditions</Link> ·{" "}
          <Link href="/legal/privacy" className="hover:underline">Confidentialité</Link>
        </p>
      </div>

      <div className="relative hidden overflow-hidden border-s border-[var(--border)] bg-navy-950 lg:block">
        <div
          className="absolute inset-0 opacity-[0.16]"
          style={{
            backgroundImage:
              "linear-gradient(to right, #ffffff 1px, transparent 1px), linear-gradient(to bottom, #ffffff 1px, transparent 1px)",
            backgroundSize: "56px 56px",
          }}
          aria-hidden
        />
        <div className="absolute -right-24 top-1/4 size-[420px] rounded-full bg-brand-600/25 blur-[120px]" aria-hidden />
        <div className="absolute -left-16 bottom-0 size-[320px] rounded-full bg-cyan-500/15 blur-[100px]" aria-hidden />

        <div className="relative flex h-full flex-col justify-between p-14 text-white">
          <div className="max-w-md">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-cyan-400">Opérations COD · Maroc</p>
            <h2 className="mt-4 font-[family-name:var(--font-display)] text-[32px] font-bold leading-[1.15] tracking-[-0.03em]">
              De la commande à la livraison. Chaque opération sous contrôle.
            </h2>
            <p className="mt-4 text-[14px] leading-relaxed text-white/65">
              WaselOps remplace vos tableurs et vos conversations éparpillées par un seul tableau de bord opérationnel.
            </p>
          </div>

          <ul className="mt-10 space-y-3.5">
            {POINTS.map((p) => (
              <li key={p.text} className="flex items-start gap-3">
                <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-lg bg-white/8 ring-1 ring-white/10">
                  <p.icon className="size-3.5 text-cyan-400" />
                </span>
                <span className="text-[13.5px] leading-snug text-white/80">{p.text}</span>
              </li>
            ))}
          </ul>

          <div className="mt-10 rounded-[14px] border border-white/10 bg-white/[0.04] p-4">
            <p className="text-[12.5px] leading-relaxed text-white/60">
              Paiement à la livraison, dirham marocain par défaut, équipe, transporteurs et finances dans une seule interface en français.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
