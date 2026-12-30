"use client";

import { Toaster as SonnerToaster } from "sonner";

export function Toaster() {
  return (
    <SonnerToaster
      position="bottom-right"
      closeButton
      toastOptions={{
        classNames: {
          toast:
            "!rounded-[12px] !border !border-[var(--border)] !bg-[var(--surface)] !text-[var(--foreground)] !shadow-[var(--shadow-overlay)]",
          description: "!text-[var(--foreground-muted)]",
          actionButton: "!bg-[var(--brand)] !text-[var(--brand-foreground)]",
          cancelButton: "!bg-[var(--surface-muted)] !text-[var(--foreground)]",
        },
      }}
    />
  );
}
