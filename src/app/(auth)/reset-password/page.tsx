import type { Metadata } from "next";
import Link from "next/link";
import { ResetPasswordForm } from "../password-forms";

export const metadata: Metadata = { title: "Réinitialiser le mot de passe" };

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;

  if (!token) {
    return (
      <div>
        <h1 className="text-[26px] font-semibold tracking-[-0.025em]">Lien invalide</h1>
        <p className="mt-2 text-[13.5px] text-[var(--foreground-muted)]">
          Ce lien de réinitialisation est incomplet.{" "}
          <Link href="/forgot-password" className="font-medium text-[var(--brand)] hover:underline">
            Demander un nouveau lien
          </Link>
          .
        </p>
      </div>
    );
  }

  return (
    <div>
      <h1 className="text-[26px] font-semibold tracking-[-0.025em]">Nouveau mot de passe</h1>
      <p className="mt-1.5 mb-7 text-[13.5px] text-[var(--foreground-muted)]">
        Choisissez un mot de passe solide. Toutes vos sessions actives seront déconnectées.
      </p>
      <ResetPasswordForm token={token} />
    </div>
  );
}
