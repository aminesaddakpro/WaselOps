import type { Metadata } from "next";
import Link from "next/link";
import { Truck, Mail, MessageCircle, CreditCard, UserRound } from "lucide-react";
import { requirePermission, can } from "@/lib/auth/context";
import { prisma } from "@/lib/db";
import { PageHeader, InfoBanner } from "@/components/ui/layout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { BusinessForm } from "./settings-forms";
import { emailStatus } from "@/lib/integrations/email";
import { storageStatus } from "@/lib/integrations/storage";
import { messagingStatus } from "@/lib/integrations/messaging";
import { billingMode } from "@/lib/integrations/payments";

export const metadata: Metadata = { title: "Paramètres" };

export default async function SettingsPage() {
  const ctx = await requirePermission("settings:read");
  const messaging = messagingStatus();
  const orders = await prisma.order.count({ where: { businessId: ctx.business.id }, take: 1 });

  const integrations = [
    { name: "Email", on: emailStatus().configured, active: "SMTP", missing: "Les emails restent sur le serveur (.mail-outbox)" },
    { name: "Images", on: storageStatus().configured, active: "Cloudinary", missing: "Stockées localement, en développement seulement" },
    { name: "WhatsApp", on: messaging.whatsapp.configured, active: "Cloud API", missing: "Envoi depuis le téléphone de l'agent" },
    { name: "SMS", on: messaging.sms.configured, active: "Passerelle HTTP", missing: "Aucun SMS n'est envoyé" },
    { name: "Paiement", on: billingMode().mode === "live", active: "Passerelle active", missing: "Mode test, aucun débit" },
  ];

  const links = [
    { href: "/dashboard/profile", label: "Mon profil et mot de passe", icon: UserRound, show: true },
    { href: "/dashboard/billing", label: "Abonnement et factures", icon: CreditCard, show: can(ctx, "billing:read") },
    { href: "/dashboard/support", label: "Support", icon: MessageCircle, show: true },
    { href: "/legal/privacy", label: "Confidentialité", icon: Mail, show: true },
  ].filter((l) => l.show);

  return (
    <div>
      <PageHeader
        breadcrumbs={[{ label: "Tableau de bord", href: "/dashboard" }, { label: "Paramètres" }]}
        title="Paramètres"
        description="Votre boutique, vos transporteurs et l'état des intégrations."
      />

      <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
        <div className="space-y-4">
          <BusinessForm
            business={{
              name: ctx.business.name,
              phone: ctx.business.phone,
              email: ctx.business.email,
              city: ctx.business.city,
              address: ctx.business.address,
              currency: ctx.business.currency,
              logoUrl: ctx.business.logoUrl,
            }}
            hasOrders={orders > 0}
            canManage={can(ctx, "settings:manage")}
          />
          <InfoBanner tone="neutral" title="Données et isolation">
            Chaque boutique ne voit que ses propres commandes, clients, produits et finances. Le contrôle est fait sur le serveur, à chaque
            requête.
          </InfoBanner>
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Transporteurs</CardTitle>
              <Truck className="size-4 text-[var(--foreground-muted)]" />
            </CardHeader>
            <CardContent>
              <p className="mb-3 text-[12px] leading-relaxed text-[var(--foreground-muted)]">
                Coûts de livraison et de retour, encaissement du COD et identifiants API chiffrés.
              </p>
              <Button asChild variant="secondary" size="sm" className="w-full">
                <Link href="/dashboard/settings/delivery">Gérer les transporteurs</Link>
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Intégrations</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {integrations.map((i) => (
                <div key={i.name} className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[12.5px] font-medium">{i.name}</p>
                    <p className="text-[11px] leading-snug text-[var(--foreground-muted)]">{i.on ? i.active : i.missing}</p>
                  </div>
                  <Badge tone={i.on ? "green" : "grey"}>{i.on ? "Active" : "Non configurée"}</Badge>
                </div>
              ))}
              <p className="border-t border-[var(--border)] pt-2.5 text-[11px] leading-relaxed text-[var(--foreground-muted)]">
                Elles se configurent sur le serveur, par la personne qui héberge WaselOps.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Liens utiles</CardTitle>
            </CardHeader>
            <CardContent className="space-y-1.5 text-[12.5px]">
              {links.map((l) => (
                <Link key={l.href} href={l.href} className="flex items-center gap-2 py-1 hover:text-[var(--brand)]">
                  <l.icon className="size-3.5" /> {l.label}
                </Link>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
