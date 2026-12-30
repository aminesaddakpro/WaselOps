import type { Metadata } from "next";
import { requirePlatformAdmin } from "@/lib/auth/context";
import { prisma } from "@/lib/db";
import { PageHeader } from "@/components/ui/layout";
import { TicketList } from "@/components/admin/ticket-list";

export const metadata: Metadata = { title: "Support" };

export default async function AdminSupportPage() {
  await requirePlatformAdmin();
  const tickets = await prisma.supportTicket.findMany({
    orderBy: [{ status: "asc" }, { createdAt: "desc" }],
    take: 60,
    include: {
      business: { select: { name: true } },
      user: { select: { name: true, email: true } },
    },
  });

  return (
    <div>
      <PageHeader title="Support" description="Demandes des boutiques, réponses et suivi des statuts." />
      <TicketList tickets={tickets} />
    </div>
  );
}
