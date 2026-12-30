import type { StatusTone } from "@/lib/domain/order-status";

/**
 * Return risk of a customer, from their finished orders only. Deliberately simple and explainable:
 * an agent on the phone must be able to say why a customer is flagged.
 */
export type RiskLevel = "new" | "good" | "medium" | "high";

export type CustomerHistory = { delivered: number; returned: number; isBlacklisted: boolean };

export type CustomerRisk = { level: RiskLevel; label: string; reason: string; tone: StatusTone };

export function customerRisk({ delivered, returned, isBlacklisted }: CustomerHistory): CustomerRisk {
  if (isBlacklisted) {
    return { level: "high", label: "Liste noire", reason: "Ce client est dans votre liste noire.", tone: "red" };
  }
  const finished = delivered + returned;
  if (finished === 0) {
    return { level: "new", label: "Nouveau client", reason: "Aucune commande terminée pour l'instant.", tone: "grey" };
  }
  const rate = returned / finished;
  const history = `${returned} retour${returned > 1 ? "s" : ""} sur ${finished} commande${finished > 1 ? "s" : ""} terminée${finished > 1 ? "s" : ""}.`;
  if (returned >= 2 && rate >= 0.5) return { level: "high", label: "Risque élevé", reason: history, tone: "red" };
  if (returned >= 1 && rate >= 1 / 3) return { level: "medium", label: "À surveiller", reason: history, tone: "amber" };
  return { level: "good", label: delivered >= 2 ? "Client fidèle" : "Client fiable", reason: history, tone: "green" };
}
