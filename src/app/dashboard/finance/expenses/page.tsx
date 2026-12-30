import type { Metadata } from "next";
import { requirePermission, can } from "@/lib/auth/context";
import { prisma } from "@/lib/db";
import { getExpenses } from "@/lib/queries/finance";
import { PageHeader } from "@/components/ui/layout";
import { StatCard } from "@/components/dashboard/stat-card";
import { ExpensesManager } from "@/components/finance/expenses-manager";
import { formatMoney } from "@/lib/money";
import { businessDayKey, businessDayStart } from "@/lib/utils";

export const metadata: Metadata = { title: "Dépenses" };

export default async function ExpensesPage() {
  const ctx = await requirePermission("finance:read");
  const businessId = ctx.business.id;
  const monthStart = businessDayStart(`${businessDayKey(new Date()).slice(0, 7)}-01`)!;
  const [expenses, all, month] = await Promise.all([
    getExpenses(businessId),
    prisma.expense.aggregate({ where: { businessId }, _sum: { amount: true }, _count: true }),
    prisma.expense.aggregate({ where: { businessId, incurredAt: { gte: monthStart } }, _sum: { amount: true } }),
  ]);

  return (
    <div>
      <PageHeader
        breadcrumbs={[{ label: "Finances", href: "/dashboard/finance" }, { label: "Dépenses" }]}
        title="Dépenses"
        description="Chaque dépense enregistrée réduit votre bénéfice net. La publicité est souvent le poste le plus important."
      />
      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
        <StatCard label="Ce mois" value={formatMoney(month._sum.amount ?? 0, ctx.business.currency)} />
        <StatCard label="Total enregistré" value={formatMoney(all._sum.amount ?? 0, ctx.business.currency)} />
        <StatCard label="Nombre de dépenses" value={String(all._count)} />
      </div>
      <ExpensesManager expenses={expenses} canWrite={can(ctx, "finance:write")} />
    </div>
  );
}
