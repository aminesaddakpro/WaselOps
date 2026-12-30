import type { SubscriptionPlan } from "@prisma/client";

/**
 * Plan feature keys. Plan rows in the database carry a `features` JSON array of these keys,
 * so the admin panel can change what a plan includes without a deploy.
 */
export const PLAN_FEATURES = {
  BASIC_DASHBOARD: "basic_dashboard",
  ADVANCED_ANALYTICS: "advanced_analytics",
  CUSTOMERS: "customers",
  PRODUCTS: "products",
  DELIVERY_TRACKING: "delivery_tracking",
  CSV_IO: "csv_io",
  ADVANCED_FILTERS: "advanced_filters",
  MULTI_USER: "multi_user",
  FINANCIAL_REPORTS: "financial_reports",
  AUTOMATIONS: "automations",
  PRIORITY_SUPPORT: "priority_support",
  ADVANCED_DELIVERY: "advanced_delivery",
} as const;

export type PlanFeature = (typeof PLAN_FEATURES)[keyof typeof PLAN_FEATURES];

export const FEATURE_LABELS: Record<PlanFeature, string> = {
  basic_dashboard: "Tableau de bord de base",
  advanced_analytics: "Analytique avancée",
  customers: "Gestion des clients",
  products: "Catalogue produits",
  delivery_tracking: "Suivi des livraisons",
  csv_io: "Import / export CSV",
  advanced_filters: "Filtres avancés",
  multi_user: "Équipe multi-utilisateurs",
  financial_reports: "Rapports financiers avancés",
  automations: "Automatisations",
  priority_support: "Support prioritaire",
  advanced_delivery: "Intégrations livraison avancées",
};

export function planFeatures(plan: Pick<SubscriptionPlan, "features">): PlanFeature[] {
  const raw = plan.features;
  if (!Array.isArray(raw)) return [];
  return raw.filter((f): f is PlanFeature => typeof f === "string" && f in FEATURE_LABELS);
}

export function planHasFeature(plan: Pick<SubscriptionPlan, "features">, feature: PlanFeature): boolean {
  return planFeatures(plan).includes(feature);
}

export const DEFAULT_PLANS = [
  {
    code: "FREE",
    name: "Free",
    description: "Pour démarrer et tester WaselOps sur vos premières commandes.",
    priceMonthly: 0,
    priceYearly: 0,
    orderLimit: 50,
    memberLimit: 1,
    sortOrder: 0,
    features: [PLAN_FEATURES.BASIC_DASHBOARD],
  },
  {
    code: "PRO",
    name: "Pro",
    description: "Pour les vendeurs actifs qui veulent piloter leurs opérations au quotidien.",
    priceMonthly: 14900,
    priceYearly: 149000,
    orderLimit: 1500,
    memberLimit: 3,
    sortOrder: 1,
    features: [
      PLAN_FEATURES.BASIC_DASHBOARD,
      PLAN_FEATURES.ADVANCED_ANALYTICS,
      PLAN_FEATURES.CUSTOMERS,
      PLAN_FEATURES.PRODUCTS,
      PLAN_FEATURES.DELIVERY_TRACKING,
      PLAN_FEATURES.CSV_IO,
      PLAN_FEATURES.ADVANCED_FILTERS,
    ],
  },
  {
    code: "BUSINESS",
    name: "Business",
    description: "Pour les équipes et les boutiques à fort volume qui ont besoin de contrôle total.",
    priceMonthly: 29900,
    priceYearly: 299000,
    orderLimit: 10000,
    memberLimit: 15,
    sortOrder: 2,
    features: [
      PLAN_FEATURES.BASIC_DASHBOARD,
      PLAN_FEATURES.ADVANCED_ANALYTICS,
      PLAN_FEATURES.CUSTOMERS,
      PLAN_FEATURES.PRODUCTS,
      PLAN_FEATURES.DELIVERY_TRACKING,
      PLAN_FEATURES.CSV_IO,
      PLAN_FEATURES.ADVANCED_FILTERS,
      PLAN_FEATURES.MULTI_USER,
      PLAN_FEATURES.FINANCIAL_REPORTS,
      PLAN_FEATURES.AUTOMATIONS,
      PLAN_FEATURES.PRIORITY_SUPPORT,
      PLAN_FEATURES.ADVANCED_DELIVERY,
    ],
  },
] as const;

export const UNLIMITED = -1;

export function isUnlimited(limit: number): boolean {
  return limit < 0;
}

export function describeLimit(limit: number, unit = "commandes"): string {
  return isUnlimited(limit) ? `${unit} illimitées` : `${limit.toLocaleString("fr-FR")} ${unit}/mois`;
}
