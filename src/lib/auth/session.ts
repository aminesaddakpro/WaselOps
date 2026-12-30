import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { SignJWT, jwtVerify } from "jose";
import { prisma } from "@/lib/db";
import { env } from "@/lib/env";
import { randomToken, sha256 } from "@/lib/crypto";

export const SESSION_COOKIE = "waselops_session";
const SESSION_TTL_DAYS = 14;
const SESSION_TTL_MS = SESSION_TTL_DAYS * 24 * 60 * 60 * 1000;

function secret(): Uint8Array {
  return new TextEncoder().encode(env.AUTH_SECRET);
}

export type SessionPayload = {
  userId: string;
  sessionId: string;
  /** Shop chosen in this session, when the user belongs to several. */
  activeBusinessId: string | null;
};

/**
 * Sessions are opaque random tokens stored hashed in the database, plus a signed JWT in the
 * cookie that carries only the session id. Revocation is immediate because the DB row is
 * authoritative.
 */
export async function createSession(
  userId: string,
  meta: { ip?: string | null; userAgent?: string | null; activeBusinessId?: string | null } = {},
): Promise<string> {
  const token = randomToken(32);
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  const session = await prisma.session.create({
    data: {
      tokenHash: sha256(token),
      userId,
      expiresAt,
      ipAddress: meta.ip ?? null,
      userAgent: meta.userAgent?.slice(0, 400) ?? null,
      activeBusinessId: meta.activeBusinessId ?? null,
    },
  });

  const jwt = await new SignJWT({ sid: session.id, tok: token })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(userId)
    .setIssuedAt()
    .setExpirationTime(Math.floor(expiresAt.getTime() / 1000))
    .sign(secret());

  const store = await cookies();
  store.set(SESSION_COOKIE, jwt, {
    httpOnly: true,
    sameSite: "lax",
    secure: env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  });

  await prisma.user.update({ where: { id: userId }, data: { lastLoginAt: new Date(), failedLoginCount: 0, lockedUntil: null } });
  return session.id;
}

export const readSessionCookie = cache(async (): Promise<SessionPayload | null> => {
  const store = await cookies();
  const raw = store.get(SESSION_COOKIE)?.value;
  if (!raw) return null;
  try {
    const { payload } = await jwtVerify(raw, secret());
    const sid = payload.sid as string | undefined;
    const tok = payload.tok as string | undefined;
    const sub = payload.sub as string | undefined;
    if (!sid || !tok || !sub) return null;

    const session = await prisma.session.findUnique({
      where: { id: sid },
      select: { id: true, userId: true, tokenHash: true, expiresAt: true, activeBusinessId: true },
    });
    if (!session) return null;
    if (session.expiresAt.getTime() < Date.now()) return null;
    if (session.tokenHash !== sha256(tok)) return null;
    if (session.userId !== sub) return null;
    return { userId: session.userId, sessionId: session.id, activeBusinessId: session.activeBusinessId };
  } catch {
    return null;
  }
});

export async function destroySession(): Promise<void> {
  const payload = await readSessionCookie();
  if (payload) {
    await prisma.session.delete({ where: { id: payload.sessionId } }).catch(() => undefined);
  }
  const store = await cookies();
  store.delete(SESSION_COOKIE);
}

export async function destroyAllUserSessions(userId: string): Promise<void> {
  await prisma.session.deleteMany({ where: { userId } });
}

/** Sign out everywhere except here, after a password change. */
export async function destroyOtherSessions(userId: string, keepSessionId: string): Promise<number> {
  const { count } = await prisma.session.deleteMany({ where: { userId, id: { not: keepSessionId } } });
  return count;
}

/** Housekeeping: drop this user's expired sessions. Called at each sign-in. */
export async function purgeExpiredSessions(userId: string): Promise<void> {
  await prisma.session.deleteMany({ where: { userId, expiresAt: { lt: new Date() } } });
}
