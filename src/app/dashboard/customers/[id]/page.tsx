import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Phone, Mail, MapPin, Plus } from "lucide-react";
import { can, requirePermission } from "@/lib/auth/context";
import { customerRisk } from "@/lib/domain/risk";
import { EditCustomerButton } from "@/components/customers/customers-table";
import { getCustomerDetail } from "@/lib/queries/customers";
import { PageHeader } from "@/components/ui/layout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, THead, TBody, TR, TH, TD, TableEmpty } from "@/components/ui/table";
import { OrderStatusBadge } from "@/components/dashboard/widgets";
import { StatCard } from "@/components/dashboard/stat-card";
import { formatMoney } from "@/lib/money";
import { formatDate } from "@/lib/utils";

export const metadata: Metadata = { title: "Fiche client" };

export default async function CustomerDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requirePermission("customers:read");
  const { id } = await params;
  const customer = await getCustomerDetail(ctx.business.id, id);
  if (!customer) notFound();

  const delivered = customer.orders.filter((o) => o.status === "DELIVERED");
  const returned = customer.orders.filter((o) => o.status === "RETURNED");
  const risk = customerRisk({ delivered: delivered.length, returned: returned.length, isBlacklisted: customer.isBlacklisted });
  const money = (v: number) => formatMoney(v, ctx.business.currency);
  const totalSpent = delivered.reduce((a, o) => a + (o.codCollectedAt ? o.codCollectedAmount : o.total), 0);
  const avg = delivered.length ? Math.round(totalSpent / delivered.length) : 0;

  return (
    <div>
      <PageHeader
        breadcrumbs={[
          { label: "Clients", href: "/dashboard/customers" },
          { label: customer.name },
        ]}
        title={customer.name}
        description={`Client depuis le ${formatDate(customer.createdAt)}`}
        actions={
          <>
            {can(ctx, "orders:write") ? (
              <Button asChild variant="secondary">
                <Link href={`/dashboard/orders/new?customer=${customer.id}`}>
                  <Plus className="size-4" /> Nouvelle commande
                </Link>
              </Button>
            ) : null}
            {can(ctx, "customers:write") ? (
              <EditCustomerButton
                customer={{
                  id: customer.id,
                  name: customer.name,
                  phone: customer.phone,
                  email: customer.email,
                  city: customer.city,
                  address: customer.address,
                  notes: customer.notes,
                  tags: customer.tags,
                  isBlacklisted: customer.isBlacklisted,
                }}
              />
            ) : null}
          </>
        }
      />

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Commandes" value={String(customer.orders.length)} />
        <StatCard label="Livrées" value={String(delivered.length)} tone="success" />
        <StatCard label="Retours" value={String(returned.length)} tone={returned.length ? "danger" : "default"} />
        <StatCard label="Total dépensé" value={money(totalSpent)} tone="brand" hint={avg ? `panier moyen ${money(avg)}` : undefined} />
      </div>

      <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
        <Card>
          <CardHeader>
            <CardTitle>Coordonnées</CardTitle>
            <Badge tone={risk.tone}>{risk.label}</Badge>
          </CardHeader>
          <CardContent className="space-y-2.5 text-[13px]">
            {risk.level !== "new" ? <p className="text-[12.5px] text-[var(--foreground-muted)]">{risk.reason}</p> : null}
            <p className="flex items-center gap-2">
              <Phone className="size-3.5 text-[var(--foreground-muted)]" />
              <a href={`tel:${customer.phone.replace(/\s/g, "")}`} className="hover:underline">
                {customer.phone}
              </a>
            </p>
            {customer.email ? (
              <p className="flex items-center gap-2">
                <Mail className="size-3.5 text-[var(--foreground-muted)]" />
                {customer.email}
              </p>
            ) : null}
            <p className="flex items-start gap-2">
              <MapPin className="mt-0.5 size-3.5 shrink-0 text-[var(--foreground-muted)]" />
              <span>
                {customer.address ?? "Adresse non renseignée"}
                <br />
                {customer.city}
              </span>
            </p>
            {customer.tags.length ? (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {customer.tags.map((t) => (
                  <Badge key={t} tone="outline">
                    {t}
                  </Badge>
                ))}
              </div>
            ) : null}
            {customer.notes ? (
              <div className="border-t border-[var(--border)] pt-2.5">
                <p className="text-[11px] font-medium uppercase tracking-wide text-[var(--foreground-muted)]">Notes</p>
                <p className="mt-1 whitespace-pre-wrap text-[12.5px]">{customer.notes}</p>
              </div>
            ) : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Historique des commandes</CardTitle>
            <span className="text-[12px] text-[var(--foreground-muted)]">{customer.orders.length} commande(s)</span>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <THead>
                <TR className="hover:bg-transparent">
                  <TH>Référence</TH>
                  <TH>Produits</TH>
                  <TH>Statut</TH>
                  <TH className="text-end">Montant</TH>
                  <TH>Date</TH>
                </TR>
              </THead>
              <TBody>
                {customer.orders.length === 0 ? (
                  <TableEmpty colSpan={5}>Aucune commande pour ce client.</TableEmpty>
                ) : (
                  customer.orders.map((o) => (
                    <TR key={o.id}>
                      <TD>
                        <Link href={`/dashboard/orders/${o.id}`} className="font-mono text-[12px] hover:text-[var(--brand)] hover:underline">
                          {o.reference}
                        </Link>
                      </TD>
                      <TD className="max-w-[220px] truncate text-[12.5px]">{o.items.map((i) => i.name).join(", ")}</TD>
                      <TD>
                        <OrderStatusBadge status={o.status} />
                      </TD>
                      <TD className="text-end tabular text-[12.5px]">{money(o.total)}</TD>
                      <TD className="text-[12px] text-[var(--foreground-muted)]">{formatDate(o.placedAt)}</TD>
                    </TR>
                  ))
                )}
              </TBody>
            </Table>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
