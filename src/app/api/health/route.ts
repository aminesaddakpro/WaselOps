import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

/** For uptime checks: 200 when the app can reach its database, 503 otherwise. */
export async function GET() {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return NextResponse.json({ status: "ok" });
  } catch (error) {
    console.error("[health]", error);
    return NextResponse.json({ status: "unavailable" }, { status: 503 });
  }
}
