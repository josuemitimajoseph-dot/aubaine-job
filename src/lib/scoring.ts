export interface MatchFactors {
  skills: number;
  experience: number;
  education: number;
  location: number;
  conditions: number;
  careerFit: number;
  disqualified?: boolean;
}

export const MATCH_WEIGHTS = {
  skills: 30,
  experience: 20,
  education: 15,
  location: 15,
  conditions: 10,
  careerFit: 10,
} as const;

export function calculateMatchScore(factors: MatchFactors): number {
  if (factors.disqualified) return 0;
  const score =
    clamp(factors.skills) * MATCH_WEIGHTS.skills +
    clamp(factors.experience) * MATCH_WEIGHTS.experience +
    clamp(factors.education) * MATCH_WEIGHTS.education +
    clamp(factors.location) * MATCH_WEIGHTS.location +
    clamp(factors.conditions) * MATCH_WEIGHTS.conditions +
    clamp(factors.careerFit) * MATCH_WEIGHTS.careerFit;
  return Math.round(score);
}

function clamp(value: number): number {
  return Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
}

export function matchBand(score: number): string {
  if (score >= 90) return "Priorité exceptionnelle";
  if (score >= 80) return "Très bonne correspondance";
  if (score >= 70) return "Correspondance intéressante";
  if (score >= 60) return "Candidature secondaire";
  return "À écarter par défaut";
}
