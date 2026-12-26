import type { ApplicationRecord, MasterProfile, SearchPreferences } from "../types";
import { buildProfileSignals, matchJobToProfile, type MatchableJob, type ProfileForMatching } from "./job-match";
import { supabase } from "./supabase";

export interface DiscoveredJob {
  title: string;
  url: string;
  organization: string;
  location: string;
  publishedAt: string;
  closingAt: string;
  summary: string;
  relevance: number;
  matchingTerms: string[];
  source: string;
  /** Toujours vrai pour les offres renvoyées par la recherche approfondie. */
  profileMatched?: boolean;
  profileReasons?: string[];
}

export interface DiscoveryResult {
  jobs: DiscoveredJob[];
  source: string;
  method: string;
  feedsAvailable: number;
  feedsRequested: number;
  searchedAt: string;
  /** Requêtes et sources réellement utilisées pour ce candidat. */
  queries?: string[];
  /** Offres analysées avant filtrage par le profil. */
  totalFound?: number;
  /** Offres écartées parce qu’elles ne correspondent pas au profil. */
  excluded?: number;
  organizationOffers?: number;
}

/** Champs du profil maître utiles à la correspondance, sans aucune coordonnée. */
export function profileForMatching(
  profile: MasterProfile,
  preferences: Pick<SearchPreferences, "targetTitles" | "sectors"> = { targetTitles: "", sectors: "" },
): ProfileForMatching {
  return {
    targetTitles: preferences.targetTitles,
    sectors: preferences.sectors,
    headline: profile.headline,
    summary: profile.summary,
    skills: profile.skills,
    experience: profile.experience,
    education: profile.education,
    certifications: profile.certifications,
    languages: profile.languages,
    achievements: profile.achievements,
  };
}

/** Vérifie côté navigateur qu’une offre reste bien liée au profil avant tout ajout groupé. */
export function jobMatchesProfile(
  job: Pick<DiscoveredJob, "title" | "organization" | "location" | "summary"> | MatchableJob,
  profile: MasterProfile,
  preferences: Pick<SearchPreferences, "targetTitles" | "sectors"> = { targetTitles: "", sectors: "" },
): boolean {
  const signals = buildProfileSignals(profileForMatching(profile, preferences));
  return matchJobToProfile(signals, job).relevant;
}

const DRC_CITIES = new Set([
  "kinshasa", "lubumbashi", "goma", "bukavu", "bunia", "butembo", "kolwezi", "mbuji-mayi",
  "kananga", "kisangani", "matadi", "uvira", "beni", "kikwit", "tshikapa", "boma", "kindu",
  "isiro", "gemena", "kalemie", "mbandaka", "kiwanja", "rutshuru", "walikale", "shabunda",
]);

/** Vérifie qu'une offre correspond au lieu demandé, sans inventer de localisation absente de l'annonce. */
export function isJobInRegion(job: DiscoveredJob, locations: string): boolean {
  const normalized = locations.toLocaleLowerCase("fr");
  const terms = [...new Set([
    ...locations.toLocaleLowerCase("fr").split(/[,;\n]/).map((value) => value.trim()).filter((value) => value.length >= 3),
    ...(/congo|rdc/i.test(locations) || [...DRC_CITIES].some((city) => normalized.includes(city)) ? ["congo", "rdc"] : []),
  ])];
  const haystack = `${job.location} ${job.title}`.toLocaleLowerCase("fr");
  return terms.some((term) => haystack.includes(term.replace(/[à-ÿ]/g, (char) => char.normalize("NFD")[0])));
}

/** Crée une fiche de suivi à relire ; aucune donnée n'est transmise à l'employeur. */
export function discoveredJobToApplication(job: DiscoveredJob): ApplicationRecord {
  const now = new Date().toISOString();
  return {
    id: crypto.randomUUID(),
    company: job.organization || "Organisation à vérifier",
    role: job.title,
    location: job.location,
    source: job.source,
    url: job.url,
    publishedAt: job.publishedAt,
    contractType: "",
    workMode: "",
    salary: "",
    matchScore: null,
    matchFactors: null,
    disqualifierReason: "",
    status: "discovered",
    appliedAt: "",
    jobDescription: job.summary,
    cvVersion: "",
    coverLetter: "",
    recruiterMessage: "",
    recruiterContact: "",
    followUpAt: "",
    notes: `Échéance annoncée : ${job.closingAt || "à vérifier sur le site source"}. Vérifier la description complète et les critères sur le site source avant de préparer le dossier.`,
    isDemo: false,
    createdAt: now,
    updatedAt: now,
  };
}

export async function discoverJobs(profile: MasterProfile, preferences: SearchPreferences): Promise<DiscoveryResult> {
  if (!supabase) throw new Error("Connectez votre espace pour lancer une recherche d’offres.");
  const { data } = await supabase.auth.getSession();
  if (!data.session?.access_token) throw new Error("Session expirée. Reconnectez-vous.");
  // Les coordonnées du candidat ne sont jamais nécessaires à une recherche.
  const profileText = [profile.headline, profile.summary, profile.skills, profile.experience, profile.education, profile.languages]
    .filter(Boolean).join("\n").slice(0, 1800);
  if (profileText.trim().length < 10) throw new Error("Complétez votre profil maître ou importez un CV avant de chercher.");
  const fields = profileForMatching(profile);
  const profileFields: ProfileForMatching = {
    headline: (fields.headline ?? "").slice(0, 140),
    summary: (fields.summary ?? "").slice(0, 700),
    skills: (fields.skills ?? "").slice(0, 500),
    experience: (fields.experience ?? "").slice(0, 900),
    education: (fields.education ?? "").slice(0, 400),
    certifications: (fields.certifications ?? "").slice(0, 250),
    languages: (fields.languages ?? "").slice(0, 200),
    achievements: (fields.achievements ?? "").slice(0, 200),
  };
  const response = await fetch("/api/jobs/discover", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${data.session.access_token}` },
    body: JSON.stringify({
      profileFields,
      targetTitles: preferences.targetTitles,
      sectors: preferences.sectors,
      locations: preferences.locations,
      recencyDays: preferences.recencyDays,
    }),
  });
  const payload = await response.json().catch(() => null) as (DiscoveryResult & { error?: string }) | null;
  if (!response.ok || !payload || !Array.isArray(payload.jobs)) {
    throw new Error(payload?.error ?? "La recherche n’a pas abouti. Réessayez ou ouvrez les sites directement.");
  }
  return payload;
}
