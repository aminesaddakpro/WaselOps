"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ShieldCheck, Building2, Users, CreditCard, LifeBuoy, Settings, ArrowLeft, ScrollText, Menu, X } from "lucide-react";
import { WaselMark } from "@/components/brand";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "/admin", label: "Vue d'ensemble", icon: ShieldCheck },
  { href: "/admin/businesses", label: "Boutiques", icon: Building2 },
  { href: "/admin/users", label: "Utilisateurs", icon: Users },
  { href: "/admin/plans", label: "Plans", icon: CreditCard },
  { href: "/admin/support", label: "Support", icon: LifeBuoy },
  { href: "/admin/activity", label: "Journal", icon: ScrollText },
  { href: "/admin/settings", label: "Paramètres", icon: Settings },
];

export function AdminNav({ adminName }: { adminName: string }) {
  const pathname = usePathname();
  const [open, setOpen] = React.useState(false);

  return (
    <>
      <div className="flex h-16 items-center gap-3 border-b border-[var(--border)] bg-navy-950 px-4 text-white lg:hidden">
        <button type="button" onClick={() => setOpen(true)} className="grid size-9 place-items-center rounded-md hover:bg-white/10" aria-label="Ouvrir le menu">
          <Menu className="size-5" />
        </button>
        <span className="flex items-center gap-2 text-[14px] font-semibold">
          <WaselMark size={22} className="text-white/15" /> WaselOps Admin
        </span>
      </div>

      {open ? <div className="fixed inset-0 z-40 bg-black/40 lg:hidden" onClick={() => setOpen(false)} aria-hidden /> : null}

      <aside
        className={cn(
          "fixed inset-y-0 start-0 z-50 flex w-[240px] flex-col bg-navy-950 text-white transition-transform lg:translate-x-0",
          open ? "translate-x-0" : "-translate-x-full rtl:translate-x-full",
        )}
      >
        <div className="flex h-16 items-center justify-between px-4">
          <span className="flex items-center gap-2 text-[14px] font-semibold">
            <WaselMark size={24} className="text-white/15" /> Admin
          </span>
          <button type="button" onClick={() => setOpen(false)} className="lg:hidden" aria-label="Fermer">
            <X className="size-4" />
          </button>
        </div>
        <p className="px-4 pb-2 text-[10.5px] uppercase tracking-[0.12em] text-white/40">Plateforme</p>
        <nav className="flex-1 space-y-0.5 px-2">
          {NAV.map((item) => {
            const active = item.href === "/admin" ? pathname === "/admin" : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setOpen(false)}
                className={cn(
                  "flex items-center gap-2.5 rounded-[9px] px-2.5 py-2 text-[13px] font-medium transition-colors",
                  active ? "bg-white/10 text-white" : "text-white/60 hover:bg-white/5 hover:text-white",
                )}
              >
                <item.icon className="size-4" />
                {item.label}
              </Link>
            );
          })}
        </nav>
        <div className="border-t border-white/10 p-3">
          <p className="truncate px-1 text-[11.5px] text-white/50">{adminName}</p>
          <Link href="/dashboard" className="mt-2 flex items-center gap-1.5 rounded-[8px] px-1 py-1.5 text-[12px] text-white/70 hover:text-white">
            <ArrowLeft className="size-3.5" /> Retour à l&apos;espace boutique
          </Link>
        </div>
      </aside>
    </>
  );
}
