import { redirect } from "next/navigation";
import { can, getAuthContext } from "@/lib/auth/context";
import { prisma } from "@/lib/db";
import { AppShell } from "@/components/shell/app-shell";
import { CurrencyProvider } from "@/components/currency";
import { ROLE_PERMISSIONS, type Permission } from "@/lib/auth/rbac";
import { getSubscription } from "@/lib/domain/usage";
import { confirmationQueueWhere } from "@/lib/queries/confirmation";

const NAV_ITEMS: { label: string; href: string; group: string; permission?: Permission }[] = [
  { label: "Tableau de bord", href: "/dashboard", group: "Page" },
  { label: "Nouvelle commande", href: "/dashboard/orders/new", group: "Action", permission: "orders:write" },
  { label: "Commandes", href: "/dashboard/orders", group: "Page", permission: "orders:read" },
  { label: "Confirmation", href: "/dashboard/confirmation", group: "Page", permission: "orders:confirm" },
  { label: "Livraisons", href: "/dashboard/delivery", group: "Page", permission: "delivery:read" },
  { label: "Clients", href: "/dashboard/customers", group: "Page", permission: "customers:read" },
  { label: "Produits", href: "/dashboard/products", group: "Page", permission: "products:read" },
  { label: "Finances", href: "/dashboard/finance", group: "Page", permission: "finance:read" },
  { label: "Versements COD", href: "/dashboard/finance/cod", group: "Page", permission: "finance:read" },
  { label: "Importer des commandes", href: "/dashboard/orders/import", group: "Action", permission: "orders:import" },
  { label: "Dépenses", href: "/dashboard/finance/expenses", group: "Page", permission: "finance:read" },
  { label: "Rapports", href: "/dashboard/finance/reports", group: "Page", permission: "finance:read" },
  { label: "Équipe", href: "/dashboard/team", group: "Page", permission: "team:read" },
  { label: "Abonnement", href: "/dashboard/billing", group: "Page", permission: "billing:read" },
  { label: "Paramètres", href: "/dashboard/settings", group: "Réglages", permission: "settings:read" },
  { label: "Transporteurs", href: "/dashboard/settings/delivery", group: "Réglages", permission: "settings:read" },
  { label: "Mon profil", href: "/dashboard/profile", group: "Réglages" },
  { label: "Notifications", href: "/dashboard/notifications", group: "Page" },
  { label: "Support", href: "/dashboard/support", group: "Page" },
];

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const ctx = await getAuthContext();
  if (!ctx) redirect("/login");
  // Only someone who can finish the setup is sent there: an invited agent would be stuck on it.
  if (!ctx.business.onboardedAt && can(ctx, "settings:manage")) redirect("/onboarding");

  const [subscription, unreadCount, notifications, pendingConfirmation, activeShipments] = await Promise.all([
    getSubscription(ctx.business.id),
    prisma.notification.count({ where: { userId: ctx.user.id, readAt: null } }),
    prisma.notification.findMany({
      where: { userId: ctx.user.id },
      orderBy: { createdAt: "desc" },
      take: 8,
      select: { id: true, title: true, body: true, link: true, readAt: true, createdAt: true },
    }),
    prisma.order.count({ where: confirmationQueueWhere(ctx.business.id) }),
    prisma.shipment.count({
      where: {
        businessId: ctx.business.id,
        status: { in: ["PENDING", "CREATED", "PICKED_UP", "IN_TRANSIT", "OUT_FOR_DELIVERY"] },
      },
    }),
  ]);

  return (
    <CurrencyProvider currency={ctx.business.currency}>
      <AppShell
        user={{ name: ctx.user.name, email: ctx.user.email }}
        business={{ id: ctx.business.id, name: ctx.business.name }}
        businesses={ctx.businesses}
        planName={subscription?.plan.name ?? "Free"}
        permissions={Array.from(ROLE_PERMISSIONS[ctx.role])}
        isPlatformAdmin={ctx.user.isPlatformAdmin}
        badges={{ pendingConfirmation, activeShipments }}
        unreadCount={unreadCount}
        notifications={notifications.map((n) => ({
          ...n,
          createdAt: n.createdAt.toISOString(),
          readAt: n.readAt ? n.readAt.toISOString() : null,
        }))}
        navItems={NAV_ITEMS.filter((i) => !i.permission || can(ctx, i.permission)).map(({ label, href, group }) => ({ label, href, group }))}
      >
        {children}
      </AppShell>
    </CurrencyProvider>
  );
}
