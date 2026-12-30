"use client";

import { cn } from "@/lib/utils";

/**
 * WaselOps mark: a route node with three delivery lanes converging into one node.
 * Built as inline SVG so it scales and inherits colour.
 */
export function WaselMark({ className, size = 32 }: { className?: string; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden
      className={cn("shrink-0", className)}
    >
      <rect width="32" height="32" rx="9" fill="currentColor" />
      <path
        d="M8 10.5h4.2c2.6 0 3.9 1.4 3.9 3.7v3.6c0 2.3 1.3 3.7 3.9 3.7H24"
        stroke="white"
        strokeWidth="2.1"
        strokeLinecap="round"
        opacity="0.55"
      />
      <path d="M8 16h7" stroke="white" strokeWidth="2.1" strokeLinecap="round" opacity="0.35" />
      <path
        d="M8 21.5h4.2c2.6 0 3.9-1.4 3.9-3.7"
        stroke="white"
        strokeWidth="2.1"
        strokeLinecap="round"
        opacity="0.35"
      />
      <circle cx="23.5" cy="16" r="4.5" fill="#22d3ee" />
      <circle cx="23.5" cy="16" r="1.9" fill="white" />
    </svg>
  );
}

export function WaselWordmark({ className, size = 30 }: { className?: string; size?: number }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <WaselMark size={size} className="text-navy-900" />
      <span className="font-[family-name:var(--font-display)] text-[19px] font-bold tracking-[-0.03em]">
        Wasel<span className="text-brand-600">Ops</span>
      </span>
    </span>
  );
}
