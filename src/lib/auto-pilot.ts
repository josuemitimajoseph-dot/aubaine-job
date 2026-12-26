import type { ApplicationRecord } from "../types";
import type { DiscoveredJob } from "./job-discovery";

const STORAGE_KEY = "aubaine-job-auto-pilot-v1";
const LOCK_KEY = "aubaine-job-auto-pilot-lock";

export interface AutoPilotSettings {
  enabled: boolean;
  lastRunAt: string;
  maxOffers: number;
  minRelevance: number;
}

/** Seuil minimal : le pilotage automatique n’ajoute que des offres au profil réellement correspondant. */
export const MIN_AUTO_RELEVANCE = 45;

export const DEFAULT_AUTO_PILOT: AutoPilotSettings = {
  enabled: true,
  lastRunAt: "",
  maxOffers: 3,
  minRelevance: MIN_AUTO_RELEVANCE,
};

export function loadAutoPilot(): AutoPilotSettings {
  if (typeof localStorage === "undefined") return DEFAULT_AUTO_PILOT;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_AUTO_PILOT;
    const parsed = JSON.parse(raw) as Partial<AutoPilotSettings>;
    return {
      enabled: typeof parsed.enabled === "boolean" ? parsed.enabled : DEFAULT_AUTO_PILOT.enabled,
      lastRunAt: typeof parsed.lastRunAt === "string" ? parsed.lastRunAt : "",
      maxOffers: Number.isInteger(parsed.maxOffers) ? Math.min(10, Math.max(1, parsed.maxOffers as number)) : DEFAULT_AUTO_PILOT.maxOffers,
      minRelevance: Number.isInteger(parsed.minRelevance)
        ? Math.min(80, Math.max(MIN_AUTO_RELEVANCE, parsed.minRelevance as number))
        : DEFAULT_AUTO_PILOT.minRelevance,
    };
  } catch {
    return DEFAULT_AUTO_PILOT;
  }
}

export function saveAutoPilot(settings: AutoPilotSettings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Le pilotage reste actif pour cette session même si le stockage est indisponible.
  }
}

/** Évite que plusieurs onglets lancent le même cycle quotidien. */
export function acquireAutoPilotLock(): boolean {
  try {
    const held = Date.parse(localStorage.getItem(LOCK_KEY) ?? "");
    if (!Number.isNaN(held) && Date.now() - held < 10 * 60 * 1000) return false;
    localStorage.setItem(LOCK_KEY, new Date().toISOString());
    return true;
  } catch {
    return true;
  }
}

export function releaseAutoPilotLock(): void {
  try {
    localStorage.removeItem(LOCK_KEY);
  } catch {
    // Rien à nettoyer si le stockage est indisponible.
  }
}

export function isAutoPilotDue(settings: AutoPilotSettings, now = Date.now()): boolean {
  if (!settings.enabled) return false;
  const last = Date.parse(settings.lastRunAt);
  return Number.isNaN(last) || now - last >= 24 * 60 * 60 * 1000;
}

function isDuplicate(job: DiscoveredJob, applications: ApplicationRecord[]): boolean {
  return applications.some((item) =>
    (job.url !== "" && item.url.trim() === job.url) ||
    (item.company.trim().toLocaleLowerCase("fr") === job.organization.trim().toLocaleLowerCase("fr") &&
      item.role.trim().toLocaleLowerCase("fr") === job.title.trim().toLocaleLowerCase("fr")),
  );
}

/**
 * Sélectionne uniquement des offres marquées comme liées au profil et au-dessus
 * du seuil de pertinence, sans jamais les envoyer ni modifier l’offre.
 */
export function pickAutoJobs(jobs: DiscoveredJob[], applications: ApplicationRecord[], settings: AutoPilotSettings): DiscoveredJob[] {
  const threshold = Math.max(MIN_AUTO_RELEVANCE, settings.minRelevance);
  return jobs
    .filter((job) => job.profileMatched !== false && job.relevance >= threshold && !isDuplicate(job, applications))
    .slice(0, settings.maxOffers);
}
