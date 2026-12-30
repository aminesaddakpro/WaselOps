import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Link from "next/link";
import { can, getAuthContext } from "@/lib/auth/context";
import { WaselWordmark } from "@/components/brand";
import { adapterCatalog } from "@/lib/integrations/delivery/registry";
import { OnboardingWizard } from "./onboarding-wizard";
import { logoutAction } from "../(auth)/actions";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Configuration de votre compte" };

export default async function OnboardingPage() {
  const ctx = await getAuthContext();
  if (!ctx) redirect("/login");
  if (ctx.business.onboardedAt || !can(ctx, "settings:manage")) redirect("/dashboard");

  const adapters = adapterCatalog().filter((a) => a.key !== "HTTP_CARRIER");

  return (
    <div className="min-h-dvh bg-[var(--background)]">
      <header className="flex h-16 items-center justify-between border-b border-[var(--border)] bg-[var(--surface)] px-4 sm:px-8">
        <Link href="/">
          <WaselWordmark size={28} />
        </Link>
        <div className="flex items-center gap-3">
          <span className="hidden text-[12.5px] text-[var(--foreground-muted)] sm:inline">{ctx.user.email}</span>
          <form action={logoutAction}>
            <Button type="submit" variant="ghost" size="sm">
              Se déconnecter
            </Button>
          </form>
        </div>
      </header>
      <div className="px-4 py-10 sm:px-8 sm:py-14">
        <OnboardingWizard
          business={{
            name: ctx.business.name,
            phone: ctx.business.phone,
            city: ctx.business.city,
            businessType: ctx.business.businessType,
            monthlyVolume: ctx.business.monthlyVolume,
            currency: ctx.business.currency,
          }}
          initialStep={ctx.business.onboardingStep + 1}
          adapters={adapters}
        />
      </div>
    </div>
  );
}
