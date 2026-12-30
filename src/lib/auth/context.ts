import "server-only";
import { cache } from "react";
import { forbidden, redirect } from "next/navigation";
import type { Business, Role, User } from "@prisma/client";
import { prisma } from "@/lib/db";
import { readSessionCookie } from "@/lib/auth/session";
import { roleHasPermission, type Permission } from "@/lib/auth/rbac";

export type AuthContext = {
  user: Pick<User, "id" | "email" | "name" | "avatarUrl" | "isPlatformAdmin" | "locale" | "emailVerifiedAt">;
  business: Business;
  membershipId: string;
  role: Role;
  sessionId: string;
  /** Every shop the user can switch to, the active one included. */
  businesses: { id: string; name: string; role: Role }[];
};

export class AuthError extends Error {
  status: number;
  code: string;
  constructor(message: string, status = 401, code = "UNAUTHORIZED") {
    super(message);
    this.status = status;
    this.code = code;
  }
}

/** The shop chosen in this session when it is still usable, otherwise the first usable one. */
export function pickMembership<T extends { businessId: string }>(memberships: T[], activeBusinessId: string | null): T | null {
  return memberships.find((m) => m.businessId === activeBusinessId) ?? memberships[0] ?? null;
}

/**
 * Resolve the authenticated user and their active business. Returns null when unauthenticated.
 * Memoised per request.
 */
export const getAuthContext = cache(async (): Promise<AuthContext | null> => {
  const session = await readSessionCookie();
  if (!session) return null;

  const user = await prisma.user.findUnique({
    where: { id: session.userId },
    select: {
      id: true,
      email: true,
      name: true,
      avatarUrl: true,
      isPlatformAdmin: true,
      locale: true,
      emailVerifiedAt: true,
      memberships: {
        // A suspended shop must not lock its members out of their other shops.
        where: { isActive: true, business: { isSuspended: false } },
        orderBy: { createdAt: "asc" },
        include: { business: true },
      },
    },
  });
  if (!user) return null;

  const { memberships, ...userFields } = user;
  const membership = pickMembership(memberships, session.activeBusinessId);
  if (!membership) return null;

  return {
    user: userFields,
    business: membership.business,
    membershipId: membership.id,
    role: membership.role,
    sessionId: session.sessionId,
    businesses: memberships.map((m) => ({ id: m.businessId, name: m.business.name, role: m.role })),
  };
});

/** For pages: redirect to login when unauthenticated. */
export async function requireAuth(): Promise<AuthContext> {
  const ctx = await getAuthContext();
  if (!ctx) redirect("/login");
  return ctx;
}

/** For server actions and API routes: throw instead of redirect. */
export async function requireAuthApi(): Promise<AuthContext> {
  const ctx = await getAuthContext();
  if (!ctx) throw new AuthError("Session expirée. Reconnectez-vous.", 401);
  return ctx;
}

/** For pages: render the 403 page when the role lacks the permission. */
export async function requirePermission(permission: Permission): Promise<AuthContext> {
  const ctx = await requireAuth();
  if (!roleHasPermission(ctx.role, permission)) forbidden();
  return ctx;
}

export async function requirePermissionApi(permission: Permission): Promise<AuthContext> {
  const ctx = await requireAuthApi();
  if (!roleHasPermission(ctx.role, permission)) {
    throw new AuthError("Vous n'avez pas les droits pour cette action.", 403, "FORBIDDEN");
  }
  return ctx;
}

export function can(ctx: AuthContext, permission: Permission): boolean {
  return roleHasPermission(ctx.role, permission);
}

export type AdminIdentity = { id: string; email: string; name: string };

/**
 * The signed-in platform admin, or null. Independent of any shop: an admin may legitimately have no
 * membership.
 */
export const getAdminIdentity = cache(async (): Promise<AdminIdentity | null> => {
  const session = await readSessionCookie();
  if (!session) return null;
  const user = await prisma.user.findUnique({
    where: { id: session.userId },
    select: { id: true, email: true, name: true, isPlatformAdmin: true },
  });
  return user?.isPlatformAdmin ? { id: user.id, email: user.email, name: user.name } : null;
});

export async function requirePlatformAdmin(): Promise<AdminIdentity> {
  const admin = await getAdminIdentity();
  if (admin) return admin;
  redirect((await readSessionCookie()) ? "/dashboard" : "/login");
}
