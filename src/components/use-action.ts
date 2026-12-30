"use client";

import * as React from "react";
import { unstable_rethrow, useRouter } from "next/navigation";
import { toast } from "sonner";

export type ActionResult = { ok: boolean; message?: string; warning?: string };

const FAILED = "L'action a échoué. Vérifiez votre connexion et vos droits, puis réessayez.";

/**
 * Run a server action from a button: tracks which one is busy, reports the outcome, refreshes the
 * page. A dropped connection or an expired session is reported too, instead of a stuck spinner.
 */
export function useAction() {
  const router = useRouter();
  const [busy, setBusy] = React.useState<string | null>(null);

  const run = async (key: string, action: () => Promise<ActionResult>): Promise<boolean> => {
    setBusy(key);
    try {
      const res = await action();
      if (res.ok) {
        toast.success(res.message ?? "Enregistré");
        if (res.warning) toast.warning(res.warning);
        router.refresh();
      } else toast.error(res.message ?? "L'action a échoué.");
      return res.ok;
    } catch {
      toast.error(FAILED);
      return false;
    } finally {
      setBusy(null);
    }
  };

  return { busy, run };
}

/** `useActionState` for forms, with the same reporting as `useAction`. */
export function useFormAction<S extends ActionResult>(
  action: (prev: S, formData: FormData) => Promise<S>,
  onSuccess?: (state: S) => void,
) {
  const router = useRouter();
  return React.useActionState<S, FormData>(
    async (prev, formData) => {
      try {
        const res = await action(prev, formData);
        if (res.ok) {
          toast.success(res.message ?? "Enregistré");
          onSuccess?.(res);
          router.refresh();
        } else if (res.message) toast.error(res.message);
        return res;
      } catch (error) {
        unstable_rethrow(error);
        toast.error(FAILED);
        return prev;
      }
    },
    { ok: false } as Awaited<S>,
  );
}
