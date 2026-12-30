import type { Metadata } from "next";
import { requirePermission } from "@/lib/auth/context";
import { PageHeader, InfoBanner } from "@/components/ui/layout";
import { ImportWizard } from "./import-wizard";
import { getUsage } from "@/lib/domain/usage";
import { formatNumber } from "@/lib/money";

export const metadata: Metadata = { title: "Importer des commandes" };

export default async function ImportPage() {
  const ctx = await requirePermission("orders:import");
  const usage = await getUsage(ctx.business.id);

  return (
    <div>
      <PageHeader
        breadcrumbs={[
          { label: "Commandes", href: "/dashboard/orders" },
          { label: "Importer" },
        ]}
        title="Importer des commandes"
        description="Importez un fichier CSV existant : chaque ligne est validée avant création, rien n'est importé à l'aveugle."
      />

      {usage.ordersRemaining !== null ? (
        <div className="mb-4">
          <InfoBanner tone="info" title="Limite de votre plan">
            {formatNumber(usage.ordersThisPeriod)} commandes utilisées sur {formatNumber(usage.orderLimit)} cette période ·{" "}
            {formatNumber(usage.ordersRemaining)} restantes.
          </InfoBanner>
        </div>
      ) : null}

      <ImportWizard />
    </div>
  );
}
