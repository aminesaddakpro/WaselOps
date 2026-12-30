import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getAuthContext } from "@/lib/auth/context";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Connexion" };

export default async function LoginPage() {
  const ctx = await getAuthContext();
  if (ctx) redirect("/dashboard");

  return (
    <div>
      <h1 className="text-[26px] font-semibold tracking-[-0.025em]">Content de vous revoir</h1>
      <p className="mt-1.5 mb-7 text-[13.5px] text-[var(--foreground-muted)]">
        Connectez-vous pour retrouver vos commandes et vos livraisons.
      </p>
      <LoginForm />
    </div>
  );
}
