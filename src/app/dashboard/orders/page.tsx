import type { Metadata } from "next";
import Link from "next/link";
import { Plus, Upload } from "lucide-react";
import { requirePermission } from "@/lib/auth/context";
import { can } from "@/lib/auth/context";
import { listOrders } from "@/lib/queries/orders";
import { PageHeader } from "@/components/ui/layout";
import { Button } from "@/components/ui/button";
import { OrdersTable } from "@/components/orders/orders-table";

export const metadata: Metadata = { title: "Commandes" };

export default async function OrdersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const ctx = await requirePermission("orders:read");
  const sp = await searchParams;

  const data = await listOrders(ctx.business.id, sp);

  const exportParams = new URLSearchParams();
  for (const k of ["q", "status", "confirmation", "city", "provider", "from", "to", "sort"]) {
    if (sp[k]) exportParams.set(k, sp[k]!);
  }

  return (
    <div>
      <PageHeader
        breadcrumbs={[{ label: "Tableau de bord", href: "/dashboard" }, { label: "Commandes" }]}
        title="Commandes"
        description="Chaque commande, de la confirmation à la livraison, avec son historique complet."
        actions={
          <>
            {can(ctx, "orders:import") ? (
              <Button asChild variant="secondary">
                <Link href="/dashboard/orders/import">
                  <Upload className="size-4" /> Importer
                </Link>
              </Button>
            ) : null}
            {can(ctx, "orders:write") ? (
              <Button asChild>
                <Link href="/dashboard/orders/new">
                  <Plus className="size-4" /> Nouvelle commande
                </Link>
              </Button>
            ) : null}
          </>
        }
      />

      <OrdersTable
        orders={data.orders}
        total={data.total}
        page={data.page}
        pageCount={data.pageCount}
        cities={data.cities}
        configs={data.configs}
        perPage={data.perPage}
        canWrite={can(ctx, "orders:write")}
        canDelete={can(ctx, "orders:delete")}
        canExport={can(ctx, "orders:export")}
        statusCounts={data.statusCounts}
        exportQuery={exportParams.toString()}
      />
    </div>
  );
}
