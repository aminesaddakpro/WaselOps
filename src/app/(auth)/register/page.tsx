import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getAuthContext } from "@/lib/auth/context";
import { RegisterForm } from "./register-form";

export const metadata: Metadata = { title: "Créer un compte" };

export default async function RegisterPage() {
  const ctx = await getAuthContext();
  if (ctx) redirect("/dashboard");

  return (
    <div>
      <h1 className="text-[26px] font-semibold tracking-[-0.025em]">Créez votre compte WaselOps</h1>
      <p className="mt-1.5 mb-7 text-[13.5px] text-[var(--foreground-muted)]">
        Gratuit pour démarrer. Aucune carte bancaire requise.
      </p>
      <RegisterForm />
    </div>
  );
}
