import type { Metadata } from "next";
import { requirePermission, can } from "@/lib/auth/context";
import { prisma } from "@/lib/db";
import { decryptJson } from "@/lib/crypto";
import { PageHeader, InfoBanner } from "@/components/ui/layout";
import { adapterCatalog } from "@/lib/integrations/delivery/registry";
import { DeliverySettings } from "@/components/settings/delivery-settings";

export const metadata: Metadata = { title: "Transporteurs" };

export default async function DeliverySettingsPage() {
  const ctx = await requirePermission("settings:read");

  const configs = await prisma.deliveryConfiguration.findMany({
    where: { businessId: ctx.business.id },
    include: { provider: { select: { key: true, name: true, isDemo: true } } },
    orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
  });

  const configsView = configs.map((c) => {
    let credentialKeys: string[] = [];
    if (c.credentialsCipher) {
      try {
        credentialKeys = Object.keys(decryptJson<Record<string, string>>(c.credentialsCipher));
      } catch {
        credentialKeys = [];
      }
    }
    return {
      id: c.id,
      label: c.label,
      isActive: c.isActive,
      isDefault: c.isDefault,
      remitsCod: c.remitsCod,
      deliveryCost: c.deliveryCost,
      returnCost: c.returnCost,
      provider: c.provider,
      credentialKeys,
    };
  });

  return (
    <div>
      <PageHeader
        breadcrumbs={[
          { label: "Paramètres", href: "/dashboard/settings" },
          { label: "Transporteurs" },
        ]}
        title="Transporteurs"
        description="Choisissez comment vos colis sont expédiés et suivis. Les identifiants restent chiffrés et privés à votre boutique."
      />

      <div className="mb-4">
        <InfoBanner tone="info" title="À propos des intégrations">
          WaselOps fournit un mode démo complet (cycle de livraison simulé) et un mode manuel. Les intégrations vers de vrais
          transporteurs s&apos;ajoutent via l&apos;interface d&apos;intégration : aucun point d&apos;accès réel n&apos;est inventé.
        </InfoBanner>
      </div>

      <DeliverySettings
        adapters={adapterCatalog()}
        configs={configsView}
        canManage={can(ctx, "delivery:configure")}
      />
    </div>
  );
}
