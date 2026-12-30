import type { Metadata } from "next";
import { requirePlatformAdmin } from "@/lib/auth/context";
import { prisma } from "@/lib/db";
import { PageHeader, InfoBanner } from "@/components/ui/layout";
import { PlansEditor } from "@/components/admin/plans-editor";

export const metadata: Metadata = { title: "Plans" };

export default async function AdminPlansPage() {
  await requirePlatformAdmin();
  const plans = await prisma.subscriptionPlan.findMany({
    orderBy: { sortOrder: "asc" },
    include: { _count: { select: { subscriptions: true } } },
  });

  return (
    <div>
      <PageHeader
        title="Plans d'abonnement"
        description="Tarifs, limites et disponibilité. Les changements s'appliquent immédiatement aux boutiques concernées."
      />
      <div className="mb-4">
        <InfoBanner tone="warning" title="Prix de départ non validés par le marché">
          Les tarifs initiaux sont des propositions. Ajustez-les selon vos tests commerciaux ; les abonnements existants suivent le
          plan, pas un prix figé.
        </InfoBanner>
      </div>
      <PlansEditor
        plans={plans.map((p) => ({
          id: p.id,
          code: p.code,
          name: p.name,
          description: p.description,
          priceMonthly: p.priceMonthly,
          priceYearly: p.priceYearly,
          orderLimit: p.orderLimit,
          memberLimit: p.memberLimit,
          isActive: p.isActive,
          isPublic: p.isPublic,
          subscribers: p._count.subscriptions,
        }))}
      />
    </div>
  );
}
