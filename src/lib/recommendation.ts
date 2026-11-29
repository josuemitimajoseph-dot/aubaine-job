import type { ApplicationRecord } from "../types";

export type Recommendation = "recommended" | "below" | "unrated";

export const RECOMMENDATION_LABELS: Record<Recommendation, string> = {
  recommended: "Recommandée",
  below: "Sous le seuil",
  unrated: "Non évaluée",
};

/**
 * Compare the transparent match score with the threshold saved in the search
 * preferences. A disqualifier is never compensated, even if a threshold of 0
 * were configured. Applications without a score stay explicitly "unrated".
 */
export function getRecommendation(
  application: ApplicationRecord,
  scoreThreshold: number,
): Recommendation {
  if (application.matchScore === null) return "unrated";
  if (application.matchFactors?.disqualified) return "below";
  const threshold = Number.isFinite(scoreThreshold)
    ? Math.max(0, Math.min(100, scoreThreshold))
    : 70;
  return application.matchScore >= threshold ? "recommended" : "below";
}
