import type { Metadata } from "next";
import { requirePlatformAdmin } from "@/lib/auth/context";
import { prisma } from "@/lib/db";
import { PageHeader, InfoBanner } from "@/components/ui/layout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { emailStatus } from "@/lib/integrations/email";
import { storageStatus } from "@/lib/integrations/storage";
import { messagingStatus } from "@/lib/integrations/messaging";
import { billingMode } from "@/lib/integrations/payments";

export const metadata: Metadata = { title: "Paramètres plateforme" };

export default async function AdminSettingsPage() {
  await requirePlatformAdmin();
  const settings = await prisma.platformSetting.findMany();

  const email = emailStatus();
  const storage = storageStatus();
  const messaging = messagingStatus();
  const billing = billingMode();

  const rows = [
    { name: "Base de données", value: "PostgreSQL (Prisma)", ok: true },
    { name: "Email transactionnel", value: email.configured ? "SMTP configuré" : "Boîte de développement", ok: email.configured },
    { name: "Stockage d'images", value: storage.configured ? "Cloudinary" : "Local", ok: storage.configured },
    { name: "WhatsApp", value: messaging.whatsapp.configured ? "Configuré" : "Non configuré", ok: messaging.whatsapp.configured },
    { name: "SMS", value: messaging.sms.configured ? "Configuré" : "Non configuré", ok: messaging.sms.configured },
    { name: "Paiement", value: billing.label, ok: billing.mode === "live" },
  ];

  return (
    <div>
      <PageHeader title="Paramètres plateforme" description="État des services et paramètres globaux de WaselOps." />

      <InfoBanner tone="neutral" title="Configuration par variables d'environnement">
        Les identifiants d&apos;intégration sont lus depuis l&apos;environnement serveur et ne sont jamais stockés en clair ni exposés
        à l&apos;interface. Consultez .env.example pour la liste complète.
      </InfoBanner>

      <Card className="mt-4">
        <CardHeader>
          <CardTitle>Services</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {rows.map((r) => (
            <div key={r.name} className="flex items-center justify-between gap-3 border-b border-[var(--border)] py-2 last:border-0">
              <span className="text-[13px]">{r.name}</span>
              <span className={`text-[12.5px] font-medium ${r.ok ? "text-success-600" : "text-warning-600"}`}>{r.value}</span>
            </div>
          ))}
        </CardContent>
      </Card>

      {settings.length > 0 ? (
        <Card className="mt-4">
          <CardHeader>
            <CardTitle>Paramètres enregistrés</CardTitle>
          </CardHeader>
          <CardContent>
            <pre className="overflow-x-auto rounded-[8px] bg-[var(--surface-muted)] p-3 text-[11.5px]">
              {JSON.stringify(settings, null, 2)}
            </pre>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
