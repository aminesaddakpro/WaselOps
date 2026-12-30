import "server-only";
import { NextResponse } from "next/server";
import { AuthError, requirePermissionApi, type AuthContext } from "@/lib/auth/context";
import type { Permission } from "@/lib/auth/rbac";
import { toCsv } from "@/lib/csv";
import { businessDayKey } from "@/lib/utils";

type Export = { name: string; rows: (string | number | null | undefined)[][] };

/** A permission-checked CSV download. Only authentication problems are reported as such. */
export function csvExport(permission: Permission, build: (ctx: AuthContext, params: URLSearchParams) => Promise<Export>) {
  return async function GET(request: Request) {
    try {
      const ctx = await requirePermissionApi(permission);
      const { name, rows } = await build(ctx, new URL(request.url).searchParams);
      return new NextResponse(toCsv(rows), {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="waselops-${name}-${businessDayKey(new Date())}.csv"`,
          "Cache-Control": "no-store",
        },
      });
    } catch (error) {
      if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status });
      console.error("[csvExport]", error);
      return NextResponse.json({ error: "L'export a échoué. Réessayez." }, { status: 500 });
    }
  };
}

/** Centimes as a plain decimal, the form spreadsheets read as a number. */
export const amount = (centimes: number) => (centimes / 100).toFixed(2);
