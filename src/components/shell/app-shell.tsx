"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Sidebar } from "@/components/shell/sidebar";
import { Topbar, type NotificationItem, type ShopOption } from "@/components/shell/topbar";
import { CommandPalette, type NavEntry } from "@/components/shell/command-palette";
import type { Permission } from "@/lib/auth/rbac";

const REFRESH_AFTER_MS = 30_000;

export function AppShell({
  user,
  business,
  businesses,
  planName,
  permissions,
  isPlatformAdmin,
  badges,
  unreadCount,
  notifications,
  navItems,
  children,
}: {
  user: { name: string; email: string };
  business: { id: string; name: string };
  businesses: ShopOption[];
  planName: string;
  permissions: Permission[];
  isPlatformAdmin: boolean;
  badges: { pendingConfirmation: number; activeShipments: number };
  unreadCount: number;
  notifications: NotificationItem[];
  navItems: NavEntry[];
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [sidebarOpen, setSidebarOpen] = React.useState(false);
  const [searchOpen, setSearchOpen] = React.useState(false);

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Refresh the figures when the user comes back to the tab, unless they only left for a moment.
  React.useEffect(() => {
    let last = Date.now();
    const onFocus = () => {
      if (Date.now() - last < REFRESH_AFTER_MS) return;
      last = Date.now();
      router.refresh();
    };
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [router]);

  return (
    <div className="min-h-dvh bg-[var(--background)] print:bg-white">
      <a
        href="#contenu"
        className="sr-only z-[70] rounded-[10px] bg-[var(--brand)] px-4 py-2 text-[13px] font-medium text-[var(--brand-foreground)] focus:not-sr-only focus:fixed focus:start-4 focus:top-3"
      >
        Aller au contenu
      </a>
      <Sidebar
        permissions={permissions}
        isPlatformAdmin={isPlatformAdmin}
        badges={badges}
        mobileOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />
      <div className="lg:ps-[264px] print:ps-0">
        <Topbar
          user={user}
          business={business}
          businesses={businesses}
          planName={planName}
          canSeeSettings={permissions.includes("settings:read")}
          unreadCount={unreadCount}
          notifications={notifications}
          onOpenSidebar={() => setSidebarOpen(true)}
          onOpenSearch={() => setSearchOpen(true)}
        />
        <main id="contenu" tabIndex={-1} className="mx-auto w-full max-w-[1400px] px-4 py-6 outline-none sm:px-6 lg:px-8">
          {children}
        </main>
      </div>
      <CommandPalette open={searchOpen} onOpenChange={setSearchOpen} items={navItems} />
    </div>
  );
}
