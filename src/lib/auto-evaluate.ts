import { calculateMatchScore } from "./scoring";
import type { MatchFactors, MasterProfile } from "../types";
import { supabase } from "./supabase";

export interface EvaluationResult {
  matchScore: number;
  matchFactors: MatchFactors;
  disqualifierReason: string;
}

export function profileEvaluationText(profile: MasterProfile): string {
  return [
    profile.headline, profile.summary, profile.skills, profile.experience, profile.education,
    profile.certifications, profile.otherQualifications, profile.languages, profile.achievements,
  ].filter(Boolean).join("\n").slice(0, 2200);
}

export async function evaluateApplication(
  profileText: string,
  job: { role: string; company: string; location: string; jobDescription: string; notes: string },
): Promise<EvaluationResult> {
  if (!supabase) throw new Error("Connectez-vous pour évaluer les offres.");
  const { data } = await supabase.auth.getSession();
  if (!data.session?.access_token) throw new Error("Session expirée. Reconnectez-vous.");
  const response = await fetch("/api/ai/evaluate", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${data.session.access_token}` },
    body: JSON.stringify({
      profile: profileText,
      title: job.role,
      company: job.company,
      location: job.location,
      description: [job.jobDescription, job.notes].filter(Boolean).join("\n").slice(0, 1200),
    }),
  });
  const payload = await response.json().catch(() => null) as {
    factors?: Record<string, number>;
    disqualified?: boolean;
    disqualifierReason?: string;
    error?: string;
  } | null;
  if (!response.ok || !payload?.factors || Object.keys(payload.factors).length === 0) throw new Error(payload?.error ?? "Évaluation indisponible.");
  const factors: MatchFactors = {
    skills: Number(payload.factors.skills) || 0,
    experience: Number(payload.factors.experience) || 0,
    education: Number(payload.factors.education) || 0,
    location: Number(payload.factors.location) || 0,
    conditions: Number(payload.factors.conditions) || 0,
    careerFit: Number(payload.factors.careerFit) || 0,
    disqualified: payload.disqualified === true,
  };
  return {
    matchFactors: factors,
    matchScore: factors.disqualified ? 0 : calculateMatchScore(factors),
    disqualifierReason: (payload.disqualifierReason ?? "").slice(0, 240),
  };
}
