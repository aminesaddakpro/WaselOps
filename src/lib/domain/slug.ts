import "server-only";
import type { Prisma, PrismaClient } from "@prisma/client";
import { randomToken } from "@/lib/crypto";
import { slugify } from "@/lib/utils";

/** A shop address nobody else uses. Names without Latin letters (Arabic) fall back to "boutique". */
export async function uniqueSlug(
  tx: Prisma.TransactionClient | PrismaClient,
  name: string,
  ownBusinessId?: string,
): Promise<string> {
  const base = slugify(name) || "boutique";
  const taken = await tx.business.findFirst({ where: { slug: base, id: { not: ownBusinessId } }, select: { id: true } });
  if (!taken) return base;
  const suffix = randomToken(8).toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 6);
  return `${base}-${suffix}`;
}
