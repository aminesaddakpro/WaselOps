"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  ShoppingCart,
  Users,
  Package,
  PhoneCall,
  Truck,
  Wallet,
  HandCoins,
  CreditCard,
  UserCog,
  Settings,
  LifeBuoy,
  ShieldCheck,
  X,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { WaselWordmark } from "@/components/brand";
import type { Permission } from "@/lib/auth/rbac";

type NavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  permission?: Permission;
  badgeKey?: "pendingConfirmation" | "activeShipments";
};

const NAV_GROUPS: { label: string; items: NavItem[] }[] = [
  {
    label: "Opérations",
    items: [
      { href: "/dashboard", label: "Tableau de bord", icon: LayoutDashboard },
      { href: "/dashboard/orders", label: "Commandes", icon: ShoppingCart, permission: "orders:read" },
      { href: "/dashboard/confirmation", label: "Confirmation", icon: PhoneCall, permission: "orders:confirm", badgeKey: "pendingConfirmation" },
      { href: "/dashboard/delivery", label: "Livraisons", icon: Truck, permission: "delivery:read", badgeKey: "activeShipments" },
    ],
  },
  {
    label: "Catalogue",
    items: [
      { href: "/dashboard/customers", label: "Clients", icon: Users, permission: "customers:read" },
      { href: "/dashboard/products", label: "Produits", icon: Package, permission: "products:read" },
    ],
  },
  {
    label: "Analyse",
    items: [
      { href: "/dashboard/finance", label: "Finances", icon: Wallet, permission: "finance:read" },
      { href: "/dashboard/finance/cod", label: "Versements COD", icon: HandCoins, permission: "finance:read" },
    ],
  },
  {
    label: "Compte",
    items: [
      { href: "/dashboard/team", label: "Équipe", icon: UserCog, permission: "team:read" },
      { href: "/dashboard/billing", label: "Abonnement", icon: CreditCard, permission: "billing:read" },
      { href: "/dashboard/settings", label: "Paramètres", icon: Settings, permission: "settings:read" },
      { href: "/dashboard/support", label: "Support", icon: LifeBuoy },
    ],
  },
];

export function Sidebar({
  permissions,
  isPlatformAdmin,
  badges,
  mobileOpen,
  onClose,
}: {
  permissions: Permission[];
  isPlatformAdmin: boolean;
  badges: { pendingConfirmation: number; activeShipments: number };
  mobileOpen: boolean;
  onClose: () => void;
}) {
  const pathname = usePathname();
  const allowed = React.useMemo(() => new Set(permissions), [permissions]);
  // The most specific entry wins: "Versements COD" lives under "Finances".
  const current = NAV_GROUPS.flatMap((g) => g.items.map((i) => i.href))
    .filter((href) => pathname === href || (href !== "/dashboard" && pathname.startsWith(`${href}/`)))
    .sort((a, b) => b.length - a.length)[0];

  return (
    <>
      {mobileOpen ? (
        <div
          className="fixed inset-0 z-40 bg-navy-950/40 backdrop-blur-[1px] lg:hidden"
          onClick={onClose}
          aria-hidden
        />
      ) : null}
      <aside
        className={cn(
          "fixed inset-y-0 start-0 z-50 flex w-[264px] flex-col border-e border-[var(--border)] bg-[var(--surface)] transition-[transform,visibility] duration-200 lg:translate-x-0 print:hidden",
          mobileOpen ? "translate-x-0" : "-translate-x-full max-lg:invisible rtl:translate-x-full",
        )}
        aria-label="Navigation principale"
      >
        <div className="flex h-16 items-center justify-between px-5">
          <Link href="/dashboard" className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] rounded-md">
            <WaselWordmark size={28} />
          </Link>
          <button
            type="button"
            onClick={onClose}
            className="grid size-8 place-items-center rounded-md text-[var(--foreground-muted)] hover:bg-[var(--surface-muted)] lg:hidden"
            aria-label="Fermer le menu"
          >
            <X className="size-4" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 pb-4">
          {NAV_GROUPS.map((group) => {
            const items = group.items.filter((i) => !i.permission || allowed.has(i.permission));
            if (items.length === 0) return null;
            return (
              <div key={group.label} className="mt-4 first:mt-2">
                <p className="px-2.5 pb-1.5 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-ink-400">
                  {group.label}
                </p>
                <ul className="space-y-0.5">
                  {items.map((item) => {
                    const active = item.href === current;
                    const badge = item.badgeKey ? badges[item.badgeKey] : 0;
                    return (
                      <li key={item.href}>
                        <Link
                          href={item.href}
                          onClick={onClose}
                          aria-current={active ? "page" : undefined}
                          className={cn(
                            "group flex items-center gap-2.5 rounded-[9px] px-2.5 py-[7px] text-[13.5px] font-medium transition-colors",
                            active
                              ? "bg-brand-50 text-brand-700"
                              : "text-[var(--foreground-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--foreground)]",
                          )}
                        >
                          <item.icon
                            className={cn("size-[17px]", active ? "text-brand-600" : "text-ink-400 group-hover:text-ink-600")}
                            strokeWidth={2}
                          />
                          <span className="flex-1 truncate">{item.label}</span>
                          {badge > 0 ? (
                            <span
                              className={cn(
                                "min-w-[20px] rounded-full px-1.5 py-0.5 text-center text-[10.5px] font-semibold tabular",
                                active ? "bg-brand-600 text-white" : "bg-ink-100 text-ink-600",
                              )}
                            >
                              {badge > 99 ? "99+" : badge}
                            </span>
                          ) : null}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}

          {isPlatformAdmin ? (
            <div className="mt-4 border-t border-[var(--border)] pt-4">
              <Link
                href="/admin"
                onClick={onClose}
                className="flex items-center gap-2.5 rounded-[9px] px-2.5 py-[7px] text-[13.5px] font-medium text-[var(--foreground-muted)] transition-colors hover:bg-[var(--surface-muted)] hover:text-[var(--foreground)]"
              >
                <ShieldCheck className="size-[17px] text-ink-400" strokeWidth={2} />
                Administration
              </Link>
            </div>
          ) : null}
        </nav>

        <div className="border-t border-[var(--border)] p-3">
          <div className="rounded-[10px] bg-gradient-to-br from-navy-900 to-navy-800 p-3.5 text-white">
            <p className="text-[12px] font-semibold">De la commande à la livraison</p>
            <p className="mt-0.5 text-[11.5px] leading-snug text-white/60">
              Chaque opération sous contrôle, chaque dirham expliqué.
            </p>
          </div>
        </div>
      </aside>
    </>
  );
}
