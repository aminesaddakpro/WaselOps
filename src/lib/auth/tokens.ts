import "server-only";
import type { AuthToken, AuthTokenType, Prisma } from "@prisma/client";
import { randomToken, sha256 } from "@/lib/crypto";
import { prisma } from "@/lib/db";

/** Create a one-time link token. Earlier unused tokens of the same kind stop working. */
export async function issueToken(input: { type: AuthTokenType; userId: string; email: string; hours: number }): Promise<string> {
  const token = randomToken(32);
  await prisma.$transaction([
    prisma.authToken.updateMany({
      where: { userId: input.userId, type: input.type, usedAt: null },
      data: { usedAt: new Date() },
    }),
    prisma.authToken.create({
      data: {
        tokenHash: sha256(token),
        type: input.type,
        userId: input.userId,
        email: input.email,
        expiresAt: new Date(Date.now() + input.hours * 3_600_000),
      },
    }),
  ]);
  return token;
}

/**
 * Mark a token as used and return it, or null when it is unknown, expired or already used. The
 * conditional update makes this atomic: the same link opened twice at once only works once.
 */
export async function consumeToken(tx: Prisma.TransactionClient, token: string, type: AuthTokenType): Promise<AuthToken | null> {
  const tokenHash = sha256(token);
  const { count } = await tx.authToken.updateMany({
    where: { tokenHash, type, usedAt: null, expiresAt: { gt: new Date() } },
    data: { usedAt: new Date() },
  });
  return count === 1 ? tx.authToken.findUnique({ where: { tokenHash } }) : null;
}
