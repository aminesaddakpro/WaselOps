import type { Metadata } from "next";
import { requirePermission, can } from "@/lib/auth/context";
import { countCustomerSegments, CUSTOMERS_PER_PAGE, listCustomers } from "@/lib/queries/customers";
import { PageHeader } from "@/components/ui/layout";
import { StatCard } from "@/components/dashboard/stat-card";
import { CustomersTable } from "@/components/customers/customers-table";

export const metadata: Metadata = { title: "Clients" };

export default async function CustomersPage({
  searchParams,
}: {
  searchParams: Promise<{ segment?: string; q?: string; page?: string }>;
}) {
  const ctx = await requirePermission("customers:read");
  const sp = await searchParams;
  const [data, counts] = await Promise.all([listCustomers(ctx.business.id, sp), countCustomerSegments(ctx.business.id)]);

  return (
    <div>
      <PageHeader
        breadcrumbs={[{ label: "Tableau de bord", href: "/dashboard" }, { label: "Clients" }]}
        title="Clients"
        description="Votre base client COD : historique, fidélité et risque de retour."
      />
      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatCard label="Clients" value={String(counts.all)} href="/dashboard/customers" />
        <StatCard label="Fidèles" value={String(counts.repeat)} hint="2 commandes livrées ou plus" href="/dashboard/customers?segment=repeat" />
        <StatCard label="À risque" value={String(counts.risk)} hint="au moins un retour" href="/dashboard/customers?segment=risk" />
        <StatCard label="Liste noire" value={String(counts.blacklist)} href="/dashboard/customers?segment=blacklist" />
      </div>
      <CustomersTable
        {...data}
        perPage={CUSTOMERS_PER_PAGE}
        q={sp.q ?? ""}
        canWrite={can(ctx, "customers:write")}
        canExport={can(ctx, "customers:export")}
      />
    </div>
  );
}
