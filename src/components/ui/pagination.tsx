"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";

export function Pagination({
  page,
  pageCount,
  perPage,
  total,
  noun,
  pending,
  onPage,
}: {
  page: number;
  pageCount: number;
  perPage: number;
  total: number;
  noun: string;
  pending?: boolean;
  onPage: (page: number) => void;
}) {
  return (
    <nav
      aria-label="Pagination"
      className="flex flex-col items-center justify-between gap-2 border-t border-[var(--border)] px-4 py-3 sm:flex-row"
    >
      <p className="text-[12px] text-[var(--foreground-muted)]" aria-live="polite">
        {total === 0 ? "0" : `${(page - 1) * perPage + 1}–${Math.min(page * perPage, total)}`} sur {total} {noun}
      </p>
      <div className="flex items-center gap-1">
        <Button variant="secondary" size="icon-sm" disabled={page <= 1 || pending} onClick={() => onPage(page - 1)} aria-label="Page précédente">
          <ChevronLeft className="size-4 flip-rtl" />
        </Button>
        <span className="px-2 text-[12.5px] tabular">
          {page} / {pageCount}
        </span>
        <Button variant="secondary" size="icon-sm" disabled={page >= pageCount || pending} onClick={() => onPage(page + 1)} aria-label="Page suivante">
          <ChevronRight className="size-4 flip-rtl" />
        </Button>
      </div>
    </nav>
  );
}
