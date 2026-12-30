import type { Metadata } from "next";
import Link from "next/link";
import { CheckCircle2, XCircle } from "lucide-react";
import { verifyEmailAction } from "@/app/(auth)/actions";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Vérification de l'email" };

export default async function VerifyEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;
  const result = token ? await verifyEmailAction(token) : { ok: false, message: "Lien de vérification manquant." };

  return (
    <div className="text-center">
      <div
        className={`mx-auto mb-5 grid size-12 place-items-center rounded-full ${
          result.ok ? "bg-success-50 text-success-600" : "bg-danger-50 text-danger-600"
        }`}
      >
        {result.ok ? <CheckCircle2 className="size-6" /> : <XCircle className="size-6" />}
      </div>
      <h1 className="text-[24px] font-semibold tracking-[-0.02em]">
        {result.ok ? "Email vérifié" : "Vérification impossible"}
      </h1>
      <p className="mt-2 text-[13.5px] text-[var(--foreground-muted)]">{result.message}</p>
      <Button asChild className="mt-6">
        <Link href="/dashboard">Aller au tableau de bord</Link>
      </Button>
    </div>
  );
}
