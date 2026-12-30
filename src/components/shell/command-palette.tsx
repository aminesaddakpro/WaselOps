"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { CornerDownLeft, Loader2, Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { globalSearchAction, type SearchHit } from "@/app/dashboard/session-actions";

export type NavEntry = { label: string; href: string; group: string };

const plain = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase();

export function CommandPalette({ open, onOpenChange, items }: { open: boolean; onOpenChange: (open: boolean) => void; items: NavEntry[] }) {
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-[60] bg-navy-950/40 backdrop-blur-[2px]" />
        <DialogPrimitive.Content
          aria-describedby={undefined}
          className="fixed left-1/2 top-[12vh] z-[60] w-[calc(100vw-2rem)] max-w-lg -translate-x-1/2 overflow-hidden rounded-[14px] border border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-overlay)] focus:outline-none"
        >
          <DialogPrimitive.Title className="sr-only">Recherche rapide</DialogPrimitive.Title>
          <Palette items={items} onClose={() => onOpenChange(false)} />
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

/** Mounted only while the dialog is open, so every opening starts from an empty search. */
function Palette({ items, onClose }: { items: NavEntry[]; onClose: () => void }) {
  const router = useRouter();
  const listId = React.useId();
  const [query, setQuery] = React.useState("");
  const [active, setActive] = React.useState(0);
  const [found, setFound] = React.useState<{ query: string; hits: SearchHit[] }>({ query: "", hits: [] });

  const q = query.trim();
  const searching = q.length >= 2 && found.query !== q;

  React.useEffect(() => {
    if (q.length < 2) return;
    let current = true;
    const timer = setTimeout(async () => {
      const hits = await globalSearchAction(q).catch(() => []);
      if (current) setFound({ query: q, hits });
    }, 220);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [q]);

  const needle = plain(q);
  const pages: SearchHit[] = items
    .filter((i) => !needle || plain(i.label).includes(needle))
    .slice(0, needle ? 5 : 9)
    .map((i) => ({ ...i, detail: null }));
  const results = [...(q.length >= 2 ? found.hits : []), ...pages];
  const selected = Math.min(active, results.length - 1);

  const go = (hit: SearchHit | undefined) => {
    if (!hit) return;
    onClose();
    router.push(hit.href);
  };

  return (
    <>
      <div className="flex items-center gap-2 border-b border-[var(--border)] px-4">
        {searching ? (
          <Loader2 className="size-4 animate-spin text-[var(--foreground-muted)]" aria-hidden />
        ) : (
          <Search className="size-4 text-[var(--foreground-muted)]" aria-hidden />
        )}
        <input
          autoFocus
          value={query}
          role="combobox"
          aria-expanded
          aria-controls={listId}
          aria-activedescendant={results.length ? `${listId}-${selected}` : undefined}
          aria-label="Rechercher"
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setActive(Math.min(selected + 1, results.length - 1));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setActive(Math.max(selected - 1, 0));
            } else if (e.key === "Enter") {
              e.preventDefault();
              go(results[selected]);
            }
          }}
          placeholder="Commande, téléphone, client, produit, page…"
          className="h-12 flex-1 bg-transparent text-[14px] outline-none placeholder:text-ink-400"
        />
      </div>
      <ul id={listId} role="listbox" aria-label="Résultats" className="max-h-[min(360px,55vh)] overflow-y-auto p-1.5">
        {results.length === 0 ? (
          <li className="px-3 py-6 text-center text-[13px] text-[var(--foreground-muted)]">
            {searching ? "Recherche…" : "Aucun résultat."}
          </li>
        ) : (
          results.map((hit, i) => (
            <li
              key={`${hit.group}-${hit.href}`}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === selected}
              onMouseMove={() => setActive(i)}
              onClick={() => go(hit)}
              className={cn(
                "flex cursor-pointer items-center justify-between gap-3 rounded-[8px] px-3 py-2 text-[13.5px]",
                i === selected && "bg-[var(--surface-muted)]",
              )}
            >
              <span className="min-w-0">
                <span className="block truncate">{hit.label}</span>
                {hit.detail ? <span className="block truncate text-[11.5px] text-[var(--foreground-muted)]">{hit.detail}</span> : null}
              </span>
              <span className="shrink-0 text-[11.5px] text-[var(--foreground-muted)]">{hit.group}</span>
            </li>
          ))
        )}
      </ul>
      <div className="flex items-center gap-3 border-t border-[var(--border)] px-4 py-2 text-[11px] text-[var(--foreground-muted)]">
        <span className="flex items-center gap-1">
          <CornerDownLeft className="size-3" /> Entrée pour ouvrir
        </span>
        <span>Échap pour fermer</span>
      </div>
    </>
  );
}
