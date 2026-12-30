import Link from "next/link";
import { LockKeyhole } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function Forbidden() {
  return (
    <div className="grid min-h-[70dvh] place-items-center px-6">
      <div className="max-w-md text-center">
        <div className="mx-auto mb-5 grid size-12 place-items-center rounded-full bg-warning-50 text-warning-600">
          <LockKeyhole className="size-6" />
        </div>
        <h1 className="text-[24px] font-semibold tracking-[-0.02em]">Accès réservé</h1>
        <p className="mt-2 text-[13.5px] text-[var(--foreground-muted)]">
          Votre rôle ne donne pas accès à cette page. Le propriétaire ou un administrateur de la boutique peut le modifier dans Équipe.
        </p>
        <Button asChild className="mt-6">
          <Link href="/dashboard">Retour au tableau de bord</Link>
        </Button>
      </div>
    </div>
  );
}
