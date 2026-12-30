"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bell, Check, ChevronsUpDown, LogOut, Menu, Moon, Search, Settings, Sun, User as UserIcon } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { cn, initials } from "@/lib/utils";
import { RelativeTime } from "@/components/ui/relative-time";
import { useAction } from "@/components/use-action";
import { useTheme } from "@/components/shell/theme";
import { ROLE_LABELS } from "@/lib/auth/rbac";
import { logoutAction } from "@/app/(auth)/actions";
import { markAllNotificationsRead, markNotificationRead } from "@/app/dashboard/notifications-actions";
import { switchBusinessAction } from "@/app/dashboard/session-actions";
import type { Role } from "@prisma/client";

export type NotificationItem = {
  id: string;
  title: string;
  body: string | null;
  link: string | null;
  readAt: string | null;
  createdAt: string;
};

export type ShopOption = { id: string; name: string; role: Role };

export function Topbar({
  user,
  business,
  businesses,
  planName,
  canSeeSettings,
  unreadCount,
  notifications,
  onOpenSidebar,
  onOpenSearch,
}: {
  user: { name: string; email: string };
  business: { id: string; name: string };
  businesses: ShopOption[];
  planName: string;
  canSeeSettings: boolean;
  unreadCount: number;
  notifications: NotificationItem[];
  onOpenSidebar: () => void;
  onOpenSearch: () => void;
}) {
  const router = useRouter();
  const { dark, setDark } = useTheme();
  const { busy, run } = useAction();

  const switchTo = async (id: string) => {
    // A full load: nothing from the previous shop may stay on screen or in the router cache.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- see above
    if (await run("switch", () => switchBusinessAction(id))) window.location.assign("/dashboard");
  };

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-2 border-b border-[var(--border)] bg-[var(--surface)]/85 px-4 backdrop-blur-md sm:gap-3 sm:px-6 print:hidden">
      <button
        type="button"
        onClick={onOpenSidebar}
        className="grid size-9 shrink-0 place-items-center rounded-md text-[var(--foreground-muted)] hover:bg-[var(--surface-muted)] lg:hidden"
        aria-label="Ouvrir le menu"
      >
        <Menu className="size-5" />
      </button>

      {businesses.length > 1 ? (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              disabled={busy === "switch"}
              className="flex min-w-0 items-center gap-1.5 rounded-[8px] px-2 py-1.5 text-[13.5px] font-semibold hover:bg-[var(--surface-muted)]"
              aria-label={`Boutique active : ${business.name}. Changer de boutique`}
            >
              <span className="max-w-[120px] truncate sm:max-w-[200px]">{business.name}</span>
              <ChevronsUpDown className="size-3.5 shrink-0 text-[var(--foreground-muted)]" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-64">
            <DropdownMenuLabel>Vos boutiques</DropdownMenuLabel>
            {businesses.map((b) => (
              <DropdownMenuItem key={b.id} disabled={b.id === business.id} className="data-[disabled]:opacity-100" onSelect={() => switchTo(b.id)}>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{b.name}</span>
                  <span className="block text-[11.5px] text-[var(--foreground-muted)]">{ROLE_LABELS[b.role]}</span>
                </span>
                {b.id === business.id ? <Check /> : null}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      ) : (
        <span className="hidden min-w-0 truncate text-[13.5px] font-semibold md:block">{business.name}</span>
      )}
      <span className="hidden shrink-0 rounded-full border border-[var(--border)] bg-[var(--surface-muted)] px-2 py-0.5 text-[11px] font-medium text-[var(--foreground-muted)] md:block">
        {planName}
      </span>

      <button
        type="button"
        onClick={onOpenSearch}
        aria-keyshortcuts="Control+K Meta+K"
        className="ms-auto flex h-9 min-w-0 max-w-[280px] flex-1 items-center gap-2 rounded-[9px] border border-[var(--border)] bg-[var(--surface-muted)] px-3 text-[13px] text-[var(--foreground-muted)] transition-colors hover:border-[var(--border-strong)] sm:min-w-[220px] sm:flex-none"
      >
        <Search className="size-4 shrink-0" />
        <span className="truncate">Rechercher…</span>
        <kbd className="ms-auto hidden items-center gap-0.5 rounded border border-[var(--border)] bg-[var(--surface)] px-1.5 py-0.5 text-[10px] font-medium sm:flex">
          Ctrl K
        </kbd>
      </button>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            className="relative shrink-0"
            aria-label={`Notifications${unreadCount ? `, ${unreadCount} non lues` : ""}`}
          >
            <Bell className="size-[18px]" />
            {unreadCount > 0 ? (
              <span className="absolute -end-0.5 -top-0.5 grid h-4 min-w-4 place-items-center px-1 rounded-full bg-danger-500 text-[9.5px] font-bold text-white">
                {unreadCount > 9 ? "9+" : unreadCount}
              </span>
            ) : null}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent className="w-[min(340px,calc(100vw-1.5rem))]" align="end">
          <DropdownMenuLabel>Notifications</DropdownMenuLabel>
          <div className="max-h-[360px] overflow-y-auto">
            {notifications.length === 0 ? (
              <p className="px-3 py-8 text-center text-[13px] text-[var(--foreground-muted)]">Aucune notification.</p>
            ) : (
              notifications.map((n) => (
                <DropdownMenuItem
                  key={n.id}
                  className={cn("items-start", !n.readAt && "bg-brand-50/60")}
                  onSelect={() => {
                    // Losing a read receipt is harmless, blocking the navigation on it is not.
                    if (!n.readAt) void markNotificationRead(n.id).catch(() => undefined);
                    if (n.link) router.push(n.link);
                  }}
                >
                  <span className={cn("mt-1.5 size-1.5 shrink-0 rounded-full", n.readAt ? "bg-ink-300" : "bg-brand-500")} aria-hidden />
                  <span className="min-w-0">
                    <span className="block text-[13px] font-medium leading-snug">{n.title}</span>
                    {n.body ? <span className="mt-0.5 block truncate text-[12px] text-[var(--foreground-muted)]">{n.body}</span> : null}
                    <span className="mt-0.5 block text-[11px] text-ink-400">
                      <RelativeTime value={n.createdAt} />
                    </span>
                  </span>
                </DropdownMenuItem>
              ))
            )}
          </div>
          <DropdownMenuSeparator />
          {unreadCount > 0 ? (
            <DropdownMenuItem onSelect={() => void markAllNotificationsRead().catch(() => undefined)}>
              <Check /> Tout marquer comme lu
            </DropdownMenuItem>
          ) : null}
          <DropdownMenuItem asChild>
            <Link href="/dashboard/notifications">
              <Bell /> Voir toutes les notifications
            </Link>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            className="flex shrink-0 items-center gap-2 rounded-full p-0.5 transition-opacity hover:opacity-85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
            aria-label="Menu du compte"
          >
            <span className="grid size-8 place-items-center rounded-full bg-navy-900 text-[12px] font-semibold text-white">
              {initials(user.name)}
            </span>
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent className="w-60">
          <DropdownMenuLabel>
            <span className="block truncate text-[13px] font-semibold normal-case tracking-normal text-[var(--foreground)]">{user.name}</span>
            <span className="block truncate text-[11.5px] font-normal normal-case tracking-normal text-[var(--foreground-muted)]">
              {user.email}
            </span>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem asChild>
            <Link href="/dashboard/profile">
              <UserIcon /> Mon profil
            </Link>
          </DropdownMenuItem>
          {canSeeSettings ? (
            <DropdownMenuItem asChild>
              <Link href="/dashboard/settings">
                <Settings /> Paramètres
              </Link>
            </DropdownMenuItem>
          ) : null}
          <DropdownMenuItem
            onSelect={(e) => {
              e.preventDefault();
              setDark(!dark);
            }}
          >
            {dark ? <Sun /> : <Moon />} {dark ? "Thème clair" : "Thème sombre"}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="danger" onSelect={() => logoutAction()}>
            <LogOut /> Se déconnecter
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </header>
  );
}
