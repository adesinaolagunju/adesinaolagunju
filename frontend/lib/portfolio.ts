import type { components } from "./schema.generated";
import { formatRange, safeExternalUrl, safeMediaUrl } from "@/lib/career";

export { formatRange };

export type PublicPortfolio = components["schemas"]["PublicPortfolio"];
type ClassificationFields = { classification?: string; application_category?: string; operating_system?: string };
export type PublicProjectSummary = components["schemas"]["PublicProjectSummary"] & ClassificationFields;
export type PublicProjectDetail = components["schemas"]["PublicProjectDetail"] & ClassificationFields;
export type PublicTechnology = components["schemas"]["PublicTechnology"];
export type PublicProjectMedia = components["schemas"]["PublicProjectMedia"];
export type PublicMetric = components["schemas"]["PublicMetric"];
export type PublicLink = components["schemas"]["PublicLink"];
export type PublicSection = components["schemas"]["PublicSection"];

export function portfolioExternalUrl(value: unknown): string | null {
  return safeExternalUrl(value);
}

/** The label shown as a badge on a case study: Independent, Team or Client. */
export function workTypeLabel(value: string): string {
  return value === "team" ? "Team" : value === "client" ? "Client" : "Independent";
}

export function portfolioMediaUrl(value: unknown): string | null {
  return safeMediaUrl(value);
}
