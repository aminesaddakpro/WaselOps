import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatMoney, formatPercent } from "@/lib/money";

export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = "default",
  delta,
  href,
  className,
}: {
  label: string;
  value: string;
  hint?: string;
  icon?: LucideIcon;
  tone?: "default" | "brand" | "success" | "warning" | "danger" | "cyan";
  delta?: { value: number; label?: string } | null;
  href?: string;
  className?: string;
}) {
  const tones = {
    default: "text-ink-500 bg-[var(--surface-muted)]",
    brand: "text-brand-600 bg-brand-50",
    success: "text-success-600 bg-success-50",
    warning: "text-warning-600 bg-warning-50",
    danger: "text-danger-600 bg-danger-50",
    cyan: "text-cyan-600 bg-cyan-500/10",
  } as const;

  const body = (
    <>
      <div className="flex items-start justify-between gap-3">
        <p className="text-[12px] font-medium text-[var(--foreground-muted)]">{label}</p>
        {Icon ? (
          <span className={cn("grid size-7 shrink-0 place-items-center rounded-[7px]", tones[tone])}>
            <Icon className="size-[15px]" strokeWidth={2} />
          </span>
        ) : null}
      </div>
      <p className="mt-2 text-[24px] font-semibold leading-none tracking-[-0.03em] tabular">{value}</p>
      <div className="mt-2 flex items-center gap-1.5">
        {delta ? (
          <span
            className={cn(
              "inline-flex items-center gap-0.5 text-[11.5px] font-semibold",
              delta.value >= 0 ? "text-success-600" : "text-danger-600",
            )}
          >
            {delta.value >= 0 ? <ArrowUpRight className="size-3" /> : <ArrowDownRight className="size-3" />}
            <span className="sr-only">{delta.value >= 0 ? "en hausse de" : "en baisse de"}</span>
            {formatPercent(Math.abs(delta.value), 0)}
          </span>
        ) : null}
        {hint ? <span className="text-[11.5px] text-[var(--foreground-muted)]">{hint}</span> : null}
      </div>
    </>
  );

  const base =
    "rounded-[14px] border border-[var(--border)] bg-[var(--surface)] p-4 shadow-[var(--shadow-card)] transition-all";

  if (href) {
    return (
      <Link href={href} className={cn(base, "hover:-translate-y-0.5 hover:border-[var(--border-strong)] hover:shadow-[var(--shadow-raised)]", className)}>
        {body}
      </Link>
    );
  }
  return <div className={cn(base, className)}>{body}</div>;
}

export function MetricRow({
  label,
  value,
  emphasis,
  hint,
  sign,
  currency,
}: {
  label: string;
  value: number;
  emphasis?: boolean;
  hint?: string;
  sign?: "plus" | "minus";
  currency: string;
}) {
  const shown = sign === "minus" ? -value : value;
  return (
    <div
      className={cn(
        "flex items-center justify-between gap-4 py-2",
        emphasis && "border-t border-[var(--border)] pt-3 font-semibold",
      )}
    >
      <span className={cn("text-[13px]", emphasis ? "" : "text-[var(--foreground-muted)]")}>
        {label}
        {hint ? <span className="ms-1.5 text-[11px] font-normal text-ink-400">{hint}</span> : null}
      </span>
      <span
        className={cn(
          "tabular text-[13.5px]",
          emphasis && (value >= 0 ? "text-success-600" : "text-danger-600"),
        )}
      >
        {formatMoney(shown, currency)}
      </span>
    </div>
  );
}
