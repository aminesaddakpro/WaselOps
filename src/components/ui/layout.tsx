import * as React from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";

export function PageHeader({
  title,
  description,
  actions,
  breadcrumbs,
  eyebrow,
}: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
  breadcrumbs?: { label: string; href?: string }[];
  eyebrow?: string;
}) {
  return (
    <div className="mb-6">
      {breadcrumbs && breadcrumbs.length > 0 ? (
        <nav aria-label="Fil d'Ariane" className="mb-2 flex flex-wrap items-center gap-1.5 text-[12px] text-[var(--foreground-muted)]">
          {breadcrumbs.map((b, i) => (
            <React.Fragment key={`${b.label}-${i}`}>
              {i > 0 ? <span aria-hidden>/</span> : null}
              {b.href ? (
                <Link href={b.href} className="hover:text-[var(--foreground)] hover:underline">
                  {b.label}
                </Link>
              ) : (
                <span className="text-[var(--foreground)]">{b.label}</span>
              )}
            </React.Fragment>
          ))}
        </nav>
      ) : null}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          {eyebrow ? (
            <p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--brand)]">{eyebrow}</p>
          ) : null}
          <h1 className="text-[22px] font-semibold tracking-[-0.02em] sm:text-[26px]">{title}</h1>
          {description ? (
            <p className="mt-1 max-w-2xl text-[13.5px] leading-relaxed text-[var(--foreground-muted)]">{description}</p>
          ) : null}
        </div>
        {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
}: {
  icon?: React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center justify-center px-6 py-14 text-center", className)}>
      {icon ? (
        <div className="mb-4 grid size-12 place-items-center rounded-[12px] border border-[var(--border)] bg-[var(--surface-muted)] text-[var(--foreground-muted)]">
          {icon}
        </div>
      ) : null}
      <h3 className="text-[15px] font-semibold">{title}</h3>
      {description ? (
        <p className="mt-1.5 max-w-sm text-[13px] leading-relaxed text-[var(--foreground-muted)]">{description}</p>
      ) : null}
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}

export function SectionTitle({
  children,
  action,
  className,
}: {
  children: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex items-center justify-between gap-3 px-5 pt-5 pb-3", className)}>
      <h2 className="text-[15px] font-semibold tracking-[-0.01em]">{children}</h2>
      {action}
    </div>
  );
}

export function ErrorState({ title, description }: { title: string; description?: string }) {
  return (
    <div className="rounded-[14px] border border-danger-100 bg-danger-50 p-5">
      <h3 className="text-[14px] font-semibold text-danger-700">{title}</h3>
      {description ? <p className="mt-1 text-[13px] text-danger-600">{description}</p> : null}
    </div>
  );
}

export function InfoBanner({
  tone = "info",
  title,
  children,
  icon,
}: {
  tone?: "info" | "warning" | "success" | "neutral";
  title?: string;
  children: React.ReactNode;
  icon?: React.ReactNode;
}) {
  const tones = {
    info: "border-brand-200 bg-brand-50 text-brand-900",
    warning: "border-warning-100 bg-warning-50 text-warning-700",
    success: "border-success-100 bg-success-50 text-success-700",
    neutral: "border-[var(--border)] bg-[var(--surface-muted)] text-[var(--foreground)]",
  } as const;
  return (
    <div className={cn("flex gap-3 rounded-[12px] border px-4 py-3 text-[13px] leading-relaxed", tones[tone])}>
      {icon ? <div className="mt-0.5 shrink-0">{icon}</div> : null}
      <div>
        {title ? <p className="font-semibold">{title}</p> : null}
        <div className={title ? "mt-0.5" : undefined}>{children}</div>
      </div>
    </div>
  );
}
