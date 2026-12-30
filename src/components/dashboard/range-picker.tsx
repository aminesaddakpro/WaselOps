"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { CalendarRange } from "lucide-react";
import { NativeSelect, Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const OPTIONS = [
  { value: "7d", label: "7 jours" },
  { value: "30d", label: "30 jours" },
  { value: "90d", label: "90 jours" },
  { value: "month", label: "Ce mois" },
  { value: "custom", label: "Personnalisé" },
];

export function RangePicker({ value, from, to }: { value: string; from?: string; to?: string }) {
  const router = useRouter();
  const params = useSearchParams();
  const [custom, setCustom] = React.useState(value === "custom");
  const [f, setF] = React.useState(from ?? "");
  const [t, setT] = React.useState(to ?? "");

  const apply = (range: string) => {
    const next = new URLSearchParams(params.toString());
    next.set("range", range);
    if (range === "custom") {
      if (f) next.set("from", f);
      if (t) next.set("to", t);
    } else {
      next.delete("from");
      next.delete("to");
    }
    router.push(`?${next.toString()}`);
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="relative">
        <CalendarRange className="pointer-events-none absolute start-2.5 top-1/2 size-3.5 -translate-y-1/2 text-[var(--foreground-muted)]" />
        <NativeSelect
          aria-label="Période"
          value={custom ? "custom" : value}
          onChange={(e) => {
            const v = e.target.value;
            setCustom(v === "custom");
            if (v !== "custom") apply(v);
          }}
          className="h-9 w-[150px] ps-8 text-[13px]"
        >
          {OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </NativeSelect>
      </div>
      {custom ? (
        <div className={cn("flex items-center gap-1.5")}>
          <Input type="date" value={f} onChange={(e) => setF(e.target.value)} className="h-9 w-[140px] text-[12.5px]" aria-label="Du" />
          <span className="text-[12px] text-[var(--foreground-muted)]">→</span>
          <Input type="date" value={t} onChange={(e) => setT(e.target.value)} className="h-9 w-[140px] text-[12.5px]" aria-label="Au" />
          <Button size="sm" variant="secondary" disabled={!f && !t} onClick={() => apply("custom")}>
            OK
          </Button>
        </div>
      ) : null}
    </div>
  );
}
