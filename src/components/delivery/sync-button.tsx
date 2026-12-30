"use client";

import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAction } from "@/components/use-action";
import { syncShipmentAction } from "@/app/dashboard/delivery/actions";

export function SyncShipmentButton({ shipmentId }: { shipmentId: string }) {
  const { busy, run } = useAction();
  return (
    <Button
      variant="ghost"
      size="icon-sm"
      aria-label="Synchroniser le suivi"
      loading={busy !== null}
      onClick={() => run("sync", () => syncShipmentAction(shipmentId))}
    >
      {busy === null ? <RefreshCw className="size-3.5" /> : null}
    </Button>
  );
}
