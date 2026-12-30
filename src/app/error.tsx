"use client";

import * as React from "react";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function AppError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  React.useEffect(() => {
    console.error("[app error]", error);
  }, [error]);

  return (
    <div className="grid min-h-[70dvh] place-items-center px-6">
      <div className="max-w-md text-center">
        <div className="mx-auto mb-5 grid size-12 place-items-center rounded-full bg-danger-50 text-danger-600">
          <AlertTriangle className="size-6" />
        </div>
        <h1 className="text-[24px] font-semibold tracking-[-0.02em]">Une erreur est survenue</h1>
        <p className="mt-2 text-[13.5px] text-[var(--foreground-muted)]">
          Cette page n&apos;a pas pu s&apos;afficher. Réessayez ; si le problème continue, transmettez la référence ci-dessous au support.
        </p>
        {error.digest ? <p className="mt-2 font-mono text-[11px] text-ink-400">Référence : {error.digest}</p> : null}
        <Button className="mt-6" onClick={() => retry()}>
          Réessayer
        </Button>
      </div>
    </div>
  );
}
