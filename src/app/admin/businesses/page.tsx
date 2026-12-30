import type { Metadata } from "next";
import Link from "next/link";
import { Search } from "lucide-react";
import { requirePlatformAdmin } from "@/lib/auth/context";
import { prisma } from "@/lib/db";
import { PageHeader } from "@/components/ui/layout";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Table, THead, TBody, TR, TH, TD, TableEmpty } from "@/components/ui/table";
import { formatMoney } from "@/lib/money";
import { formatDate } from "@/lib/utils";

export const metadata: Metadata = { title: "Boutiques" };

export default async function AdminBusinessesPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await requirePlatformAdmin();
  const sp = await searchParams;
  const q = sp.q?.trim();

  const businesses = await prisma.business.findMany({
    where: q
      ? {
          OR: [
            { name: { contains: q, mode: "insensitive" } },
            { slug: { contains: q, mode: "insensitive" } },
            { email: { contains: q, mode: "insensitive" } },
            { city: { contains: q, mode: "insensitive" } },
          ],
        }
      : undefined,
    orderBy: { createdAt: "desc" },
    take: 100,
    include: {
      subscription: { include: { plan: true } },
      _count: { select: { members: true, orders: true, customers: true } },
    },
  });

  return (
    <div>
      <PageHeader
        title="Boutiques"
        description="Toutes les boutiques de la plateforme. L'accès aux données client détaillées est limité et journalisé."
      />

      <form className="mb-4 flex max-w-md gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-[var(--foreground-muted)]" />
          <Input name="q" defaultValue={q} placeholder="Nom, slug, email, ville…" className="ps-9" />
        </div>
        <Button type="submit" variant="secondary">
          Rechercher
        </Button>
      </form>

      <Card>
        <CardContent className="p-0">
          <Table>
            <THead>
              <TR className="hover:bg-transparent">
                <TH>Boutique</TH>
                <TH>Plan</TH>
                <TH className="text-end">Membres</TH>
                <TH className="text-end hidden sm:table-cell">Commandes</TH>
                <TH className="text-end hidden sm:table-cell">Clients</TH>
                <TH className="hidden md:table-cell">Inscription</TH>
                <TH>État</TH>
              </TR>
            </THead>
            <TBody>
              {businesses.length === 0 ? (
                <TableEmpty colSpan={7}>Aucune boutique trouvée.</TableEmpty>
              ) : (
                businesses.map((b) => (
                  <TR key={b.id}>
                    <TD>
                      <Link href={`/admin/businesses/${b.id}`} className="text-[13px] font-medium hover:underline">
                        {b.name}
                      </Link>
                      <span className="block text-[11.5px] text-[var(--foreground-muted)]">
                        {b.city ?? "—"} · {b.slug}
                      </span>
                    </TD>
                    <TD>
                      <Badge tone="outline">{b.subscription?.plan.name ?? "—"}</Badge>
                      {b.subscription?.plan ? (
                        <span className="mt-0.5 block text-[10.5px] text-ink-400">
                          {formatMoney(b.subscription.plan.priceMonthly)}/mois
                        </span>
                      ) : null}
                    </TD>
                    <TD className="text-end tabular text-[12.5px]">{b._count.members}</TD>
                    <TD className="text-end tabular text-[12.5px] hidden sm:table-cell">{b._count.orders}</TD>
                    <TD className="text-end tabular text-[12.5px] hidden sm:table-cell">{b._count.customers}</TD>
                    <TD className="hidden md:table-cell text-[12px] text-[var(--foreground-muted)]">{formatDate(b.createdAt)}</TD>
                    <TD>
                      <Badge tone={b.isSuspended ? "red" : "green"}>{b.isSuspended ? "Suspendue" : "Active"}</Badge>
                    </TD>
                  </TR>
                ))
              )}
            </TBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
