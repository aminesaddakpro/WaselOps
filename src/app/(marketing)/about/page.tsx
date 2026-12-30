import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Target, ShieldCheck, Layers, Compass } from "lucide-react";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "À propos",
  description: "Pourquoi WaselOps existe : structurer les opérations COD des vendeurs marocains.",
};

const PRINCIPLES = [
  { icon: Target, title: "Un problème réel", body: "Les vendeurs COD perdent de l'argent sur des commandes mal confirmées, des retours non suivis et des marges mal calculées." },
  { icon: ShieldCheck, title: "Sécurité d'abord", body: "Isolation stricte des données par boutique, permissions vérifiées côté serveur, journalisation des actions sensibles." },
  { icon: Layers, title: "Honnêteté technique", body: "Aucune intégration n'est présentée comme active si elle ne l'est pas. Le mode démo est toujours identifié." },
  { icon: Compass, title: "Pensé pour évoluer", body: "Architecture modulaire : transporteurs, paiement, messagerie et stockage sont des interfaces remplaçables." },
];

export default function AboutPage() {
  return (
    <>
      <section className="border-b border-[var(--border)] bg-[var(--background)] py-14 sm:py-20">
        <div className="mx-auto w-full max-w-4xl px-5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-brand-600">À propos</p>
          <h1 className="mt-2 text-[32px] font-semibold leading-tight tracking-[-0.03em] sm:text-[42px]">
            WaselOps est né d&apos;un constat simple sur le e-commerce marocain.
          </h1>
          <p className="mt-4 max-w-2xl text-[14.5px] leading-relaxed text-[var(--foreground-muted)]">
            Une grande partie des ventes en ligne au Maroc se fait en paiement à la livraison. Le vendeur doit donc gérer bien
            plus qu&apos;une boutique : confirmer chaque commande par téléphone, organiser l&apos;expédition, suivre les colis,
            gérer les retours et comprendre sa marge réelle. La plupart le font avec WhatsApp et un tableur.
          </p>
          <p className="mt-3 max-w-2xl text-[14.5px] leading-relaxed text-[var(--foreground-muted)]">
            WaselOps rassemble ces opérations dans un seul outil, avec une règle : chaque chiffre affiché doit correspondre à une
            donnée réelle en base, et chaque intégration doit être honnêtement étiquetée.
          </p>
        </div>
      </section>

      <section className="bg-[var(--surface)] py-14 sm:py-16">
        <div className="mx-auto w-full max-w-4xl px-5">
          <h2 className="text-[22px] font-semibold tracking-[-0.02em]">Nos principes de conception</h2>
          <div className="mt-6 grid gap-4 sm:grid-cols-2">
            {PRINCIPLES.map((p) => (
              <div key={p.title} className="rounded-[12px] border border-[var(--border)] p-4">
                <p.icon className="size-5 text-brand-600" />
                <h3 className="mt-2.5 text-[14px] font-semibold">{p.title}</h3>
                <p className="mt-1 text-[12.5px] leading-relaxed text-[var(--foreground-muted)]">{p.body}</p>
              </div>
            ))}
          </div>

          <div className="mt-10 rounded-[14px] border border-[var(--border)] bg-[var(--background)] p-6">
            <h2 className="text-[16px] font-semibold">Où nous en sommes</h2>
            <p className="mt-2 text-[13px] leading-relaxed text-[var(--foreground-muted)]">
              WaselOps est en phase de lancement. Les fonctionnalités décrites sur ce site sont implémentées dans l&apos;application :
              gestion des commandes, confirmation, clients, produits, finances, abonnements, équipe et administration. Les
              intégrations vers des transporteurs, une passerelle de paiement ou WhatsApp nécessitent des identifiants fournis par
              ces prestataires et fonctionnent en mode démo en leur absence.
            </p>
            <p className="mt-3 text-[13px] leading-relaxed text-[var(--foreground-muted)]">
              Nous ne publions pas de témoignages clients tant que nous n&apos;avons pas d&apos;utilisateurs réels disposés à en
              fournir.
            </p>
            <Button asChild className="mt-5" size="sm">
              <Link href="/register">
                Essayer WaselOps <ArrowRight className="size-3.5" />
              </Link>
            </Button>
          </div>
        </div>
      </section>
    </>
  );
}
