import type { Role } from "@prisma/client";

/**
 * Permission matrix. Server-side enforcement is the source of truth; the UI only uses this
 * to decide what to render.
 */
export const PERMISSIONS = [
  "orders:read",
  "orders:write",
  "orders:delete",
  "orders:correct",
  "orders:confirm",
  "orders:export",
  "orders:import",
  "customers:read",
  "customers:write",
  "customers:export",
  "products:read",
  "products:write",
  "delivery:read",
  "delivery:write",
  "delivery:configure",
  "finance:read",
  "finance:write",
  "reports:export",
  "team:read",
  "team:manage",
  "billing:read",
  "billing:manage",
  "settings:read",
  "settings:manage",
  "notifications:read",
] as const;

export type Permission = (typeof PERMISSIONS)[number];

export const ROLE_LABELS: Record<Role, string> = {
  OWNER: "Propriétaire",
  ADMIN: "Administrateur",
  ORDER_MANAGER: "Gestionnaire de commandes",
  CONFIRMATION_AGENT: "Agent de confirmation",
  FINANCIAL_ANALYST: "Analyste financier",
};

export const ROLE_DESCRIPTIONS: Record<Role, string> = {
  OWNER: "Contrôle total du compte, de la facturation et de l'équipe.",
  ADMIN: "Gère les opérations, l'équipe et les paramètres, hors facturation.",
  ORDER_MANAGER: "Crée et traite les commandes, clients, produits et livraisons.",
  CONFIRMATION_AGENT: "Confirme les commandes par téléphone et met à jour les statuts.",
  FINANCIAL_ANALYST: "Consulte les rapports financiers et les dépenses, sans modifier les opérations.",
};

const ORDER_MANAGER: Permission[] = [
  "orders:read",
  "orders:write",
  "orders:delete",
  "orders:confirm",
  "orders:export",
  "orders:import",
  "customers:read",
  "customers:write",
  "customers:export",
  "products:read",
  "products:write",
  "delivery:read",
  "delivery:write",
  "finance:read",
  "reports:export",
  "notifications:read",
  "settings:read",
];

const CONFIRMATION_AGENT: Permission[] = [
  "orders:read",
  "orders:write",
  "orders:confirm",
  "customers:read",
  "products:read",
  "delivery:read",
  "notifications:read",
];

const FINANCIAL_ANALYST: Permission[] = [
  "orders:read",
  "customers:read",
  "products:read",
  "delivery:read",
  "finance:read",
  "finance:write",
  "reports:export",
  "notifications:read",
  "settings:read",
];

const ADMIN: Permission[] = [
  "orders:read",
  "orders:write",
  "orders:delete",
  "orders:correct",
  "orders:confirm",
  "orders:export",
  "orders:import",
  "customers:read",
  "customers:write",
  "customers:export",
  "products:read",
  "products:write",
  "delivery:read",
  "delivery:write",
  "delivery:configure",
  "finance:read",
  "finance:write",
  "reports:export",
  "team:read",
  "team:manage",
  "billing:read",
  "settings:read",
  "settings:manage",
  "notifications:read",
];

export const ROLE_PERMISSIONS: Record<Role, ReadonlySet<Permission>> = {
  OWNER: new Set(PERMISSIONS),
  ADMIN: new Set(ADMIN),
  ORDER_MANAGER: new Set(ORDER_MANAGER),
  CONFIRMATION_AGENT: new Set(CONFIRMATION_AGENT),
  FINANCIAL_ANALYST: new Set(FINANCIAL_ANALYST),
};

export function roleHasPermission(role: Role, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].has(permission);
}

export function roleHasAny(role: Role, permissions: Permission[]): boolean {
  return permissions.some((p) => roleHasPermission(role, p));
}

export const ASSIGNABLE_ROLES: Role[] = ["ADMIN", "ORDER_MANAGER", "CONFIRMATION_AGENT", "FINANCIAL_ANALYST"];
