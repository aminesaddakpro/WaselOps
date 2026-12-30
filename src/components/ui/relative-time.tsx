"use client";

import * as React from "react";
import { formatDate, formatRelative } from "@/lib/utils";

function everyMinute(onChange: () => void) {
  const id = setInterval(onChange, 60_000);
  return () => clearInterval(id);
}

/**
 * Renders a stable absolute date on the server and the first client paint, then switches to a
 * relative label after mount. This keeps hydration deterministic regardless of timezone or
 * the few hundred milliseconds between server render and hydration.
 */
export function RelativeTime({ value, className }: { value: Date | string; className?: string }) {
  const iso = typeof value === "string" ? value : value.toISOString();
  const label = React.useSyncExternalStore(everyMinute, () => formatRelative(iso), () => formatDate(iso));

  return (
    <span className={className}>
      {label}
    </span>
  );
}
