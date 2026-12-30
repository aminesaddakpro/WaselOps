import Link from "next/link";
import { ConfirmationControls } from "@/components/orders/order-detail-actions";
import { Badge } from "@/components/ui/badge";
import { RelativeTime } from "@/components/ui/relative-time";
import { confirmationMessage, whatsappLink } from "@/lib/confirmation-message";
import { CONFIRMATION_META } from "@/lib/domain/order-status";
import type { CustomerRisk } from "@/lib/domain/risk";
import { formatMoney } from "@/lib/money";
import { formatDate } from "@/lib/utils";
import type { ConfirmationStatus } from "@prisma/client";

export type QueueOrder = {
  id: string;
  reference: string;
  confirmationStatus: ConfirmationStatus;
  codAmount: number;
  currency: string;
  city: string;
  address: string | null;
  createdAt: Date;
  postponedUntil: Date | null;
  customer: { name: string; phone: string };
  items: { name: string; quantity: number }[];
  attempts: number;
  risk: CustomerRisk;
};

export function ConfirmationQueueRow({
  order,
  businessName,
  channels,
}: {
  order: QueueOrder;
  businessName: string;
  channels: { whatsapp: boolean; sms: boolean };
}) {
  const amount = formatMoney(order.codAmount, order.currency);
  return (
    <li className="px-4 py-4">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Link href={`/dashboard/orders/${order.id}`} className="font-mono text-[12px] font-medium hover:text-[var(--brand)] hover:underline">
              {order.reference}
            </Link>
            <Badge tone={CONFIRMATION_META[order.confirmationStatus].tone} dot>
              {CONFIRMATION_META[order.confirmationStatus].label}
            </Badge>
            {order.risk.level !== "new" ? (
              <Badge tone={order.risk.tone} title={order.risk.reason}>
                {order.risk.label}
              </Badge>
            ) : null}
            <span className="text-[11px] text-ink-400">
              <RelativeTime value={order.createdAt} />
              {order.attempts > 0 ? ` · ${order.attempts} tentative${order.attempts > 1 ? "s" : ""}` : ""}
              {order.postponedUntil ? ` · à rappeler le ${formatDate(order.postponedUntil)}` : ""}
            </span>
          </div>
          <p className="mt-1.5 text-[14px] font-medium">
            {order.customer.name} · <span className="tabular">{order.customer.phone}</span>
          </p>
          <p className="mt-0.5 text-[12.5px] text-[var(--foreground-muted)]">
            {order.items.map((i) => `${i.quantity}× ${i.name}`).join(", ")}
          </p>
          <p className="text-[12.5px] text-[var(--foreground-muted)]">{[order.address, order.city].filter(Boolean).join(", ")}</p>
          {order.risk.level === "high" || order.risk.level === "medium" ? (
            <p className={`mt-1 text-[12px] ${order.risk.level === "high" ? "text-danger-600" : "text-warning-700"}`}>{order.risk.reason}</p>
          ) : null}
        </div>
        <span className="tabular text-[15px] font-semibold">{amount}</span>
      </div>
      <ConfirmationControls
        orderId={order.id}
        phone={order.customer.phone}
        channels={channels}
        whatsappUrl={whatsappLink(
          order.customer.phone,
          confirmationMessage({ customerName: order.customer.name, businessName, reference: order.reference, total: amount }),
        )}
      />
    </li>
  );
}
