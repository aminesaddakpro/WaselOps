type Tone = "amber" | "blue" | "green" | "grey" | "red";

export const TICKET_STATUSES: Record<string, { label: string; tone: Tone }> = {
  OPEN: { label: "Ouvert", tone: "amber" },
  IN_PROGRESS: { label: "En cours", tone: "blue" },
  RESOLVED: { label: "Résolu", tone: "green" },
  CLOSED: { label: "Fermé", tone: "grey" },
};

export const TICKET_PRIORITIES: Record<string, { label: string; tone: Tone }> = {
  LOW: { label: "Basse", tone: "grey" },
  NORMAL: { label: "Normale", tone: "blue" },
  HIGH: { label: "Haute", tone: "red" },
};
