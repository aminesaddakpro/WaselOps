import type { Metadata } from "next";
import { requirePermission, can } from "@/lib/auth/context";
import { prisma } from "@/lib/db";
import { PageHeader } from "@/components/ui/layout";
import { ProductsTable, CategoryQuickAdd } from "@/components/products/products-table";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatMoney } from "@/lib/money";

export const metadata: Metadata = { title: "Produits" };

export default async function ProductsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { q } = await searchParams;
  const initialQuery = typeof q === "string" ? q : "";
  const ctx = await requirePermission("products:read");
  const [products, categories, soldStats] = await Promise.all([
    prisma.product.findMany({
      where: { businessId: ctx.business.id },
      orderBy: { createdAt: "desc" },
      include: { category: { select: { id: true, name: true } } },
    }),
    prisma.category.findMany({ where: { businessId: ctx.business.id }, orderBy: { name: "asc" } }),
    prisma.orderItem.groupBy({
      by: ["productId"],
      where: { order: { businessId: ctx.business.id, status: "DELIVERED" }, productId: { not: null } },
      _sum: { quantity: true },
    }),
  ]);

  const statsMap = new Map(
    soldStats.map((s) => [s.productId!, s._sum.quantity ?? 0]),
  );

  const rows = products.map((p) => {
    const margin = p.price > 0 ? ((p.price - p.cost) / p.price) * 100 : 0;
    return {
      id: p.id,
      name: p.name,
      sku: p.sku,
      description: p.description,
      imageUrl: p.imageUrl,
      price: p.price,
      cost: p.cost,
      stock: p.stock,
      lowStockThreshold: p.lowStockThreshold,
      isActive: p.isActive,
      categoryId: p.categoryId,
      category: p.category,
      sold: statsMap.get(p.id) ?? 0,
      margin,
    };
  });

  const lowStock = rows.filter((p) => p.stock > 0 && p.stock <= p.lowStockThreshold).length;
  const outOfStock = rows.filter((p) => p.stock === 0).length;
  const inventoryValue = rows.reduce((a, p) => a + p.stock * p.cost, 0);

  return (
    <div>
      <PageHeader
        breadcrumbs={[{ label: "Tableau de bord", href: "/dashboard" }, { label: "Produits" }]}
        title="Produits"
        description="Catalogue, stock et performance. Les coûts saisis ici alimentent le calcul de votre bénéfice réel."
      />

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: "Produits actifs", value: String(rows.filter((p) => p.isActive).length) },
          { label: "Stock faible", value: String(lowStock) },
          { label: "En rupture", value: String(outOfStock) },
          { label: "Valeur du stock", value: formatMoney(inventoryValue, ctx.business.currency) },
        ].map((s) => (
          <div key={s.label} className="rounded-[12px] border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
            <p className="text-[11.5px] text-[var(--foreground-muted)]">{s.label}</p>
            <p className="mt-1 text-[20px] font-semibold tabular tracking-[-0.02em]">{s.value}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_280px]">
        <ProductsTable
          key={initialQuery}
          initialQuery={initialQuery}
          products={rows}
          categories={categories}
          canWrite={can(ctx, "products:write")}
        />
        <Card className="self-start">
          <CardHeader>
            <CardTitle>Catégories</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {categories.length === 0 ? (
              <p className="text-[12.5px] text-[var(--foreground-muted)]">Aucune catégorie pour le moment.</p>
            ) : (
              <ul className="space-y-1.5">
                {categories.map((c) => (
                  <li key={c.id} className="flex items-center justify-between rounded-[8px] bg-[var(--surface-muted)] px-3 py-1.5 text-[12.5px]">
                    <span>{c.name}</span>
                    <span className="tabular text-[11.5px] text-[var(--foreground-muted)]">
                      {rows.filter((p) => p.categoryId === c.id).length}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {can(ctx, "products:write") ? <CategoryQuickAdd /> : null}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
