import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getAdminIdentity } from "@/lib/auth/context";
import { AdminNav } from "@/components/admin/admin-nav";

export const metadata: Metadata = { title: "Administration" };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const admin = await getAdminIdentity();
  if (!admin) redirect("/login");

  return (
    <div className="min-h-dvh bg-[var(--background)]">
      <AdminNav adminName={admin.name} />
      <div className="lg:ps-[240px]">
        <main className="mx-auto w-full max-w-[1400px] px-4 py-6 sm:px-6 lg:px-8">{children}</main>
      </div>
    </div>
  );
}
