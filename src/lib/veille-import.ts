import type { ApplicationRecord } from "../types";

/** Format produit par `veille-emploi/export-jobs.mjs`. */
export interface VeilleOffer {
  title: string;
  url: string;
  source: string;
  location: string;
  points: number;
  discoveredAt: string;
}

export interface VeilleExport {
  format: string;
  exportedAt?: string;
  count?: number;
  offers: VeilleOffer[];
}

const ALLOWED_HOSTS = new Set([
  "reliefweb.int",
  "www.reliefweb.int",
  "humanitairejobs.org",
  "www.humanitairejobs.org",
  "emploi.cd",
  "www.emploi.cd",
  "linkedin.com",
  "www.linkedin.com",
  "cd.linkedin.com",
  "africarrieres.com",
  "www.africarrieres.com",
  "unjobsapp.org",
  "www.unjobsapp.org",
  "jobrapide.org",
  "www.jobrapide.org",
  "untalent.org",
  "www.untalent.org",
  "careers.un.org",
  "ubscongo.com",
  "www.ubscongo.com",
]);

function isSafeOfferUrl(value: unknown): value is string {
  if (typeof value !== "string" || !/^https:\/\//i.test(value)) return false;
  try {
    return ALLOWED_HOSTS.has(new URL(value).hostname.toLowerCase());
  } catch {
    return false;
  }
}

/** Valide un export local sans réseau et sans toucher aux coordonnées du candidat. */
export function parseVeilleExport(text: string): VeilleOffer[] {
  let payload: unknown;
  try {
    payload = JSON.parse(text);
  } catch {
    throw new Error("Fichier veille illisible : JSON invalide.");
  }
  if (!payload || typeof payload !== "object") throw new Error("Fichier veille invalide.");
  const exportPayload = payload as Partial<VeilleExport>;
  if (exportPayload.format !== "aubaine-veille-emploi/v1" || !Array.isArray(exportPayload.offers)) {
    throw new Error("Format de veille non reconnu. Exportez depuis AUBAINE VEILLE EMPLOI.");
  }
  const seen = new Set<string>();
  const offers: VeilleOffer[] = [];
  for (const entry of exportPayload.offers) {
    if (!entry || typeof entry !== "object") continue;
    const raw = entry as Partial<VeilleOffer>;
    const title = typeof raw.title === "string" ? raw.title.trim().slice(0, 240) : "";
    const url = isSafeOfferUrl(raw.url) ? raw.url : "";
    if (title.length < 8 || !url || seen.has(url)) continue;
    seen.add(url);
    offers.push({
      title,
      url,
      source: typeof raw.source === "string" ? raw.source.slice(0, 60) : "veille locale",
      location: typeof raw.location === "string" ? raw.location.slice(0, 120) : "RDC",
      points: Number.isFinite(Number(raw.points)) ? Number(raw.points) : 0,
      discoveredAt: typeof raw.discoveredAt === "string" ? raw.discoveredAt.slice(0, 40) : "",
    });
  }
  if (!offers.length) throw new Error("Aucune offre valide dans cet export de veille.");
  return offers;
}

/** Crée une fiche à relire : statut `discovered`, aucune coordonnée transmise. */
export function veilleOfferToApplication(offer: VeilleOffer): ApplicationRecord {
  const now = new Date().toISOString();
  const points = Math.max(0, Math.round(Number(offer.points) || 0));
  return {
    id: crypto.randomUUID(),
    company: "Organisation à vérifier",
    role: offer.title,
    location: offer.location || "RDC",
    source: `veille locale · ${offer.source || "source inconnue"}`,
    url: offer.url,
    publishedAt: "",
    contractType: "",
    workMode: "",
    salary: "",
    matchScore: null,
    matchFactors: null,
    disqualifierReason: "",
    status: "discovered",
    appliedAt: "",
    jobDescription: `Offre détectée par AUBAINE VEILLE EMPLOI (score indicatif ${points}). Lisez l’annonce source pour la description complète et la date limite.`,
    cvVersion: "",
    coverLetter: "",
    recruiterMessage: "",
    recruiterContact: "",
    followUpAt: "",
    notes: `Importée de la veille locale le ${now}. Score indicatif : ${points}. Découverte : ${offer.discoveredAt || "date inconnue"}. Aucune candidature envoyée.`,
    isDemo: false,
    createdAt: now,
    updatedAt: now,
  };
}
