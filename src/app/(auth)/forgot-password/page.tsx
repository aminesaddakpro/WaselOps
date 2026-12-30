import type { Metadata } from "next";
import { ForgotPasswordForm } from "../password-forms";

export const metadata: Metadata = { title: "Mot de passe oublié" };

export default function ForgotPasswordPage() {
  return (
    <div>
      <h1 className="text-[26px] font-semibold tracking-[-0.025em]">Mot de passe oublié</h1>
      <p className="mt-1.5 mb-7 text-[13.5px] text-[var(--foreground-muted)]">
        Saisissez votre email : nous vous enverrons un lien de réinitialisation valable 2 heures.
      </p>
      <ForgotPasswordForm />
    </div>
  );
}
