import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";

export const metadata = { title: "Page introuvable" };

export default function NotFound() {
  return (
    <div className="grid min-h-[70dvh] place-items-center px-6">
      <div className="max-w-md text-center">
        <div className="mx-auto mb-5 grid size-12 place-items-center rounded-full bg-warning-50 text-warning-600">
          <AlertTriangle className="size-6" />
        </div>
        <h1 className="text-[24px] font-semibold tracking-[-0.02em]">Page introuvable</h1>
        <p className="mt-2 text-[13.5px] text-[var(--foreground-muted)]">
          Cette page n&apos;existe pas, ou vous n&apos;avez pas accès à cette ressource.
        </p>
        <div className="mt-6 flex justify-center gap-2">
          <Button asChild variant="secondary">
            <Link href="/">Accueil</Link>
          </Button>
          <Button asChild>
            <Link href="/dashboard">Tableau de bord</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
