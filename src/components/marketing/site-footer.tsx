import Link from "next/link";
import { WaselWordmark } from "@/components/brand";

const COLUMNS = [
  {
    title: "Produit",
    links: [
      { href: "/#features", label: "Fonctionnalités" },
      { href: "/pricing", label: "Tarifs" },
      { href: "/#how", label: "Comment ça marche" },
      { href: "/register", label: "Créer un compte" },
    ],
  },
  {
    title: "Entreprise",
    links: [
      { href: "/about", label: "À propos" },
      { href: "/contact", label: "Contact" },
      { href: "/legal/terms", label: "Conditions d'utilisation" },
      { href: "/legal/privacy", label: "Confidentialité" },
    ],
  },
  {
    title: "Accès",
    links: [
      { href: "/login", label: "Connexion" },
      { href: "/register", label: "Inscription" },
      { href: "/dashboard/support", label: "Support" },
    ],
  },
];

export function SiteFooter() {
  return (
    <footer className="border-t border-[var(--border)] bg-[var(--surface)]">
      <div className="mx-auto w-full max-w-6xl px-5 py-12">
        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
          <div>
            <WaselWordmark size={28} />
            <p className="mt-3 max-w-xs text-[13px] leading-relaxed text-[var(--foreground-muted)]">
              De la commande à la livraison. Chaque opération sous contrôle. La plateforme COD pensée pour les vendeurs
              marocains.
            </p>
            <p className="mt-4 text-[12px] text-ink-400">Casablanca, Maroc · contact@waselops.example</p>
          </div>
          {COLUMNS.map((col) => (
            <div key={col.title}>
              <p className="text-[12px] font-semibold uppercase tracking-wider text-[var(--foreground)]">{col.title}</p>
              <ul className="mt-3 space-y-2">
                {col.links.map((l) => (
                  <li key={l.href}>
                    <Link href={l.href} className="text-[13px] text-[var(--foreground-muted)] transition-colors hover:text-[var(--foreground)]">
                      {l.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="mt-10 flex flex-col gap-2 border-t border-[var(--border)] pt-6 text-[12px] text-[var(--foreground-muted)] sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} WaselOps. Tous droits réservés.</p>
          <p>Paiement à la livraison · Dirham marocain (MAD)</p>
        </div>
      </div>
    </footer>
  );
}
