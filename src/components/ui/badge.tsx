import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11.5px] font-medium leading-5 whitespace-nowrap",
  {
    variants: {
      tone: {
        grey: "border-ink-200 bg-ink-100 text-ink-600",
        blue: "border-brand-200 bg-brand-50 text-brand-700",
        cyan: "border-cyan-500/30 bg-cyan-500/10 text-cyan-700",
        indigo: "border-indigo-200 bg-indigo-50 text-indigo-700",
        green: "border-success-100 bg-success-50 text-success-700",
        amber: "border-warning-100 bg-warning-50 text-warning-700",
        red: "border-danger-100 bg-danger-50 text-danger-700",
        outline: "border-[var(--border-strong)] bg-transparent text-[var(--foreground-muted)]",
      },
    },
    defaultVariants: { tone: "grey" },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {
  dot?: boolean;
}

const DOT: Record<string, string> = {
  grey: "bg-ink-400",
  blue: "bg-brand-500",
  cyan: "bg-cyan-500",
  indigo: "bg-indigo-500",
  green: "bg-success-500",
  amber: "bg-warning-500",
  red: "bg-danger-500",
  outline: "bg-ink-400",
};

export function Badge({ className, tone = "grey", dot, children, ...props }: BadgeProps) {
  return (
    <span className={cn(badgeVariants({ tone }), className)} {...props}>
      {dot ? <span className={cn("size-1.5 rounded-full", DOT[tone ?? "grey"])} aria-hidden /> : null}
      {children}
    </span>
  );
}
