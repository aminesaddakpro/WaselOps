import type { Metadata } from "next";

export const metadata: Metadata = { title: "Conditions d'utilisation" };

const SECTIONS = [
  {
    title: "1. Objet",
    body: "WaselOps est un logiciel en ligne (SaaS) destiné à la gestion des commandes en paiement à la livraison (COD). L'utilisation du service implique l'acceptation pleine et entière des présentes conditions.",
  },
  {
    title: "2. Compte et accès",
    body: "Vous êtes responsable de l'exactitude des informations fournies lors de l'inscription et de la confidentialité de vos identifiants. Toute action réalisée depuis votre compte est réputée effectuée par vous. Les comptes de membres invités sont placés sous la responsabilité du propriétaire de la boutique.",
  },
  {
    title: "3. Données de vos clients",
    body: "Vous restez responsable de traitement des données personnelles de vos clients que vous saisissez dans WaselOps. Vous vous engagez à disposer d'une base légale pour les collecter et à respecter la législation applicable, notamment la loi 09-08 relative à la protection des données personnelles au Maroc.",
  },
  {
    title: "4. Abonnements et paiement",
    body: "Les plans payants sont facturés par période mensuelle ou annuelle. Les prix affichés sont en dirham marocain et peuvent évoluer ; les changements n'affectent pas la période déjà réglée. En l'absence de passerelle de paiement configurée, l'application fonctionne en mode test clairement identifié : aucun paiement réel n'est effectué.",
  },
  {
    title: "5. Utilisation acceptable",
    body: "Il est interdit d'utiliser WaselOps pour des activités illicites, de tenter d'accéder aux données d'une autre boutique, de contourner les limites de son plan ou de perturber le service.",
  },
  {
    title: "6. Disponibilité et support",
    body: "Nous nous efforçons de maintenir le service disponible en continu, sans garantie de disponibilité absolue. Les interruptions planifiées sont annoncées lorsque possible. Le support est accessible depuis votre espace.",
  },
  {
    title: "7. Résiliation",
    body: "Vous pouvez annuler le renouvellement de votre abonnement à tout moment depuis votre espace. Les données restent accessibles jusqu'à la fin de la période en cours, puis peuvent être supprimées après un délai raisonnable sur demande.",
  },
  {
    title: "8. Limitation de responsabilité",
    body: "WaselOps fournit un outil de gestion. Les décisions commerciales, les relations avec vos clients et vos transporteurs, ainsi que les obligations fiscales et douanières, relèvent de votre responsabilité.",
  },
  {
    title: "9. Droit applicable",
    body: "Les présentes conditions sont soumises au droit marocain. Tout litige relève des juridictions compétentes de Casablanca, sous réserve d'une solution amiable préalable.",
  },
];

export default function TermsPage() {
  return (
      <section className="bg-[var(--surface)] py-14 sm:py-20">
        <div className="mx-auto w-full max-w-3xl px-5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-brand-600">Légal</p>
          <h1 className="mt-2 text-[32px] font-semibold tracking-[-0.03em]">Conditions d&apos;utilisation</h1>
          <p className="mt-2 text-[12.5px] text-[var(--foreground-muted)]">
            Modèle à faire valider par un conseil juridique avant lancement commercial.
          </p>
          <div className="mt-8 space-y-6">
            {SECTIONS.map((s) => (
              <section key={s.title}>
                <h2 className="text-[15px] font-semibold">{s.title}</h2>
                <p className="mt-1.5 text-[13.5px] leading-relaxed text-[var(--foreground-muted)]">{s.body}</p>
              </section>
            ))}
          </div>
        </div>
      </section>
  );
}
