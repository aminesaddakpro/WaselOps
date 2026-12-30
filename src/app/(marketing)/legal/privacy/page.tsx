import type { Metadata } from "next";

export const metadata: Metadata = { title: "Politique de confidentialité" };

const SECTIONS = [
  {
    title: "Données que nous traitons",
    items: [
      "Compte : nom, email, téléphone, mot de passe haché (Argon2id), adresse IP et agent utilisateur de connexion.",
      "Boutique : nom, coordonnées, ville, devise et préférences d'onboarding.",
      "Données opérationnelles que vous saisissez : commandes, clients (nom, téléphone, adresse), produits, dépenses et journaux d'activité.",
      "Configuration technique : identifiants de transporteurs, chiffrés au repos avec AES-256-GCM.",
    ],
  },
  {
    title: "Finalités",
    items: [
      "Fournir le service de gestion des commandes et des livraisons.",
      "Authentifier les utilisateurs et sécuriser les comptes.",
      "Calculer les statistiques et rapports financiers de votre boutique.",
      "Vous notifier des événements opérationnels et de facturation.",
    ],
  },
  {
    title: "Isolation des données",
    items: [
      "Chaque enregistrement métier est rattaché à une seule boutique.",
      "Toutes les requêtes sont filtrées par boutique côté serveur ; le filtrage d'interface n'est jamais utilisé comme sécurité.",
      "L'accès administrateur de la plateforme porte sur des données agrégées et est journalisé.",
    ],
  },
  {
    title: "Conservation",
    items: [
      "Les données sont conservées pendant la durée de vie du compte, puis supprimées sur demande ou après la période de rétention applicable.",
      "Les journaux d'activité et d'audit sont conservés pour la sécurité et la traçabilité.",
    ],
  },
  {
    title: "Sous-traitants",
    items: [
      "Hébergement et base de données PostgreSQL.",
      "Fournisseur d'email transactionnel, si configuré.",
      "Stockage d'images (Cloudinary ou compatible), si configuré.",
      "Fournisseur WhatsApp/SMS et passerelle de paiement, uniquement si vous les configurez.",
    ],
  },
  {
    title: "Vos droits",
    items: [
      "Accès, rectification et suppression de vos données depuis votre espace ou par demande au support.",
      "Export de vos commandes, clients et rapports au format CSV.",
      "Opposition au traitement marketing : nous n'envoyons pas de newsletter sans inscription explicite.",
    ],
  },
  {
    title: "Sécurité",
    items: [
      "Mots de passe hachés avec Argon2id, sessions signées et révocables, limitation du débit sur les endpoints sensibles.",
      "Chiffrement des identifiants de transporteurs, validation des entrées côté serveur, en-têtes de sécurité HTTP.",
      "Journalisation des actions sensibles (changements de statut, suppression, administration).",
    ],
  },
];

export default function PrivacyPage() {
  return (
      <section className="bg-[var(--surface)] py-14 sm:py-20">
        <div className="mx-auto w-full max-w-3xl px-5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-brand-600">Légal</p>
          <h1 className="mt-2 text-[32px] font-semibold tracking-[-0.03em]">Politique de confidentialité</h1>
          <p className="mt-2 text-[12.5px] text-[var(--foreground-muted)]">
            Modèle à faire valider par un conseil juridique avant lancement commercial.
          </p>
          <div className="mt-8 space-y-6">
            {SECTIONS.map((s) => (
              <section key={s.title}>
                <h2 className="text-[15px] font-semibold">{s.title}</h2>
                <ul className="mt-1.5 space-y-1.5">
                  {s.items.map((i) => (
                    <li key={i} className="text-[13.5px] leading-relaxed text-[var(--foreground-muted)]">
                      · {i}
                    </li>
                  ))}
                </ul>
              </section>
            ))}
            <p className="border-t border-[var(--border)] pt-5 text-[13px] text-[var(--foreground-muted)]">
              Contact pour toute demande relative aux données : contact@waselops.example
            </p>
          </div>
        </div>
      </section>
  );
}
