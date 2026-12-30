"use client";

import * as React from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

const ITEMS = [
  {
    q: "Qu'est-ce que le paiement à la livraison (COD) et comment WaselOps le gère-t-il ?",
    a: "Le COD signifie que le client paie en espèces à la réception du colis. WaselOps suit chaque commande jusqu'à la livraison, et ne compte le montant comme revenu qu'au moment où il est réellement encaissé. Les commandes en transit ou annulées n'apparaissent jamais comme du bénéfice.",
  },
  {
    q: "Dois-je connecter un transporteur pour commencer ?",
    a: "Non. Un transporteur démo est inclus pour tester le cycle complet (création, transit, livraison, retour), et le mode manuel vous permet de saisir vos numéros de suivi vous-même. Les intégrations réelles s'ajoutent depuis Paramètres → Transporteurs.",
  },
  {
    q: "Mes données sont-elles séparées de celles des autres boutiques ?",
    a: "Oui. Chaque commande, client, produit et configuration appartient à une seule boutique. Le filtrage est appliqué côté serveur pour chaque requête, pas seulement dans l'interface.",
  },
  {
    q: "Puis-je importer mes commandes existantes ?",
    a: "Oui. L'import CSV accepte vos colonnes (nom, téléphone, ville, adresse, produit, quantité, prix, livraison), valide chaque ligne avant création et vous montre exactement ce qui sera importé.",
  },
  {
    q: "Comment est calculé mon bénéfice ?",
    a: "Bénéfice net = COD encaissé − coûts produits des commandes livrées − frais de livraison (livrées et retours) − dépenses enregistrées (publicité, emballage, salaires, logiciels). Le modèle est documenté dans l'application, page Finances.",
  },
  {
    q: "Puis-je inviter mon équipe ?",
    a: "Oui, selon votre plan. Les rôles (propriétaire, administrateur, gestionnaire de commandes, agent de confirmation, analyste financier) disposent de permissions distinctes, vérifiées côté serveur.",
  },
];

export function Faq() {
  const [open, setOpen] = React.useState<number | null>(0);

  return (
    <div className="divide-y divide-[var(--border)] rounded-[14px] border border-[var(--border)] bg-[var(--surface)]">
      {ITEMS.map((item, i) => (
        <div key={item.q}>
          <button
            type="button"
            onClick={() => setOpen(open === i ? null : i)}
            aria-expanded={open === i}
            className="flex w-full items-center justify-between gap-4 px-5 py-4 text-start"
          >
            <span className="text-[13.5px] font-medium">{item.q}</span>
            <ChevronDown className={cn("size-4 shrink-0 text-[var(--foreground-muted)] transition-transform", open === i && "rotate-180")} />
          </button>
          {open === i ? (
            <p className="px-5 pb-4 text-[13px] leading-relaxed text-[var(--foreground-muted)]">{item.a}</p>
          ) : null}
        </div>
      ))}
    </div>
  );
}
