import type { Metadata } from "next";
import Link from "next/link";
import { inspectInviteAction, type InviteState } from "./actions";
import { AcceptInviteForm } from "./invite-form";
import { getAuthContext } from "@/lib/auth/context";

export const metadata: Metadata = { title: "Invitation" };

export default async function InvitePage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  const ctx = await getAuthContext();
  const info: InviteState = token ? await inspectInviteAction(token) : { ok: false, message: "Lien d'invitation manquant." };

  if (!info.ok) {
    return (
      <div>
        <h1 className="text-[24px] font-semibold tracking-[-0.02em]">Invitation invalide</h1>
        <p className="mt-2 text-[13.5px] text-[var(--foreground-muted)]">{info.message}</p>
        <p className="mt-4 text-[13px]">
          <Link href="/login" className="font-medium text-[var(--brand)] hover:underline">
            Se connecter
          </Link>
        </p>
      </div>
    );
  }

  return (
    <div>
      <h1 className="text-[26px] font-semibold tracking-[-0.025em]">Rejoindre une équipe</h1>
      <p className="mt-1.5 mb-6 text-[13.5px] text-[var(--foreground-muted)]">
        {info.email ? `Invitation pour ${info.email}` : "Invitation à une boutique WaselOps"}
      </p>
      <AcceptInviteForm
        token={token!}
        businessName={info.businessName}
        roleLabel={info.roleLabel}
        defaultName={info.name}
        needsAccount={Boolean(info.needsAccount) && !ctx}
      />
    </div>
  );
}
