import type { ApplicationRecord } from "../types";
import type { DiscoveredJob } from "./job-discovery";

/** Types d’organisations et de communautés autorisés à publier gratuitement. */
export const ORGANIZATION_KINDS = [
  { value: "company", label: "Entreprise" },
  { value: "ngo", label: "ONG / organisation internationale" },
  { value: "association", label: "Association" },
  { value: "school", label: "École / université" },
  { value: "cooperative", label: "Coopérative" },
  { value: "community", label: "Communauté / groupe local" },
  { value: "other", label: "Autre organisation" },
] as const;

export type OrganizationKind = (typeof ORGANIZATION_KINDS)[number]["value"];

export const CONTRACT_TYPES = ["CDI", "CDD", "Stage", "Consultance", "Volontariat", "Temps partiel", "Autre"] as const;
export const WORK_MODES = ["Présentiel", "Hybride", "À distance"] as const;

export interface OrganizationOfferInput {
  title: string;
  organization: string;
  organizationKind: OrganizationKind;
  location: string;
  sector: string;
  contractType: string;
  workMode: string;
  description: string;
  applyUrl: string;
  applyEmail: string;
  closingAt: string;
}

export interface OrganizationOffer extends OrganizationOfferInput {
  id: string;
  publishedAt: string;
  /** Vrai si l’offre appartient au compte connecté (calculé par le Worker, jamais l’identifiant). */
  mine?: boolean;
  /** Vrai pour une offre enregistrée uniquement dans ce navigateur. */
  localOnly?: boolean;
}

export const EMPTY_ORGANIZATION_OFFER: OrganizationOfferInput = {
  title: "",
  organization: "",
  organizationKind: "company",
  location: "",
  sector: "",
  contractType: "CDI",
  workMode: "Présentiel",
  description: "",
  applyUrl: "",
  applyEmail: "",
  closingAt: "",
};

export function organizationKindLabel(kind: string): string {
  return ORGANIZATION_KINDS.find((entry) => entry.value === kind)?.label ?? "Organisation";
}

function clean(value: unknown): string {
  return typeof value === "string" ? value.replace(/\r\n/g, "\n").trim() : "";
}

function isSafeApplyUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return (url.protocol === "https:" || url.protocol === "http:") && url.hostname.includes(".");
  } catch {
    return false;
  }
}

function isEmail(value: string): boolean {
  return value.length <= 160 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export interface OfferValidation {
  valid: boolean;
  errors: string[];
  value?: OrganizationOfferInput;
}

/**
 * Valide et nettoie une offre d’organisation. Utilisé par le formulaire
 * (mode local) et par le Worker avant tout enregistrement public.
 */
export function validateOrganizationOffer(
  raw: Partial<Record<keyof OrganizationOfferInput, unknown>>,
  today = new Date().toISOString().slice(0, 10),
): OfferValidation {
  const errors: string[] = [];
  const title = clean(raw.title);
  const organization = clean(raw.organization);
  const kind = clean(raw.organizationKind) || "company";
  const location = clean(raw.location);
  const sector = clean(raw.sector);
  const contractType = clean(raw.contractType);
  const workMode = clean(raw.workMode);
  const description = clean(raw.description);
  const applyUrl = clean(raw.applyUrl);
  const applyEmail = clean(raw.applyEmail);
  const closingAt = clean(raw.closingAt);

  if (title.length < 4 || title.length > 140) errors.push("L’intitulé du poste doit contenir entre 4 et 140 caractères.");
  if (organization.length < 2 || organization.length > 120) errors.push("Le nom de l’organisation doit contenir entre 2 et 120 caractères.");
  if (!ORGANIZATION_KINDS.some((entry) => entry.value === kind)) errors.push("Type d’organisation invalide.");
  if (location.length < 2 || location.length > 120) errors.push("Indiquez la ville ou le pays (2 à 120 caractères).");
  if (sector.length > 80) errors.push("Le secteur ne doit pas dépasser 80 caractères.");
  if (contractType.length > 40 || workMode.length > 40) errors.push("Type de contrat ou modalité trop long.");
  if (description.length < 20 || description.length > 3000) errors.push("La description doit contenir entre 20 et 3000 caractères.");
  if (applyUrl && (applyUrl.length > 500 || !isSafeApplyUrl(applyUrl))) {
    errors.push("Le lien de candidature doit être une adresse http(s) complète et valide.");
  }
  if (applyEmail && !isEmail(applyEmail)) errors.push("L’adresse e-mail de candidature est invalide.");
  if (!applyUrl && !applyEmail) errors.push("Ajoutez un lien ou une adresse e-mail pour recevoir les candidatures.");
  if (closingAt) {
    if (!isIsoDate(closingAt)) errors.push("La date limite doit être une date valide (AAAA-MM-JJ).");
    else if (closingAt < today) errors.push("La date limite est déjà passée.");
  }
  if (errors.length) return { valid: false, errors };
  return {
    valid: true,
    errors: [],
    value: {
      title,
      organization,
      organizationKind: kind as OrganizationKind,
      location,
      sector,
      contractType,
      workMode,
      description,
      applyUrl,
      applyEmail,
      closingAt,
    },
  };
}

/** Convertit une offre publiée en offre découvrable (même forme que la recherche approfondie). */
export function orgOfferToDiscoveredJob(offer: OrganizationOffer): DiscoveredJob {
  return {
    title: offer.title,
    url: offer.applyUrl || `mailto:${offer.applyEmail}`,
    organization: offer.organization,
    location: offer.location,
    publishedAt: (offer.publishedAt || "").slice(0, 10),
    closingAt: offer.closingAt,
    summary: offer.description,
    relevance: 0,
    matchingTerms: [],
    source: "Organisations AUBAINE",
  };
}

/** Crée une fiche de suivi à relire : aucune candidature n’est envoyée automatiquement. */
export function orgOfferToApplication(offer: OrganizationOffer): ApplicationRecord {
  const now = new Date().toISOString();
  const kind = organizationKindLabel(offer.organizationKind);
  return {
    id: crypto.randomUUID(),
    company: offer.organization,
    role: offer.title,
    location: offer.location,
    source: `Organisations AUBAINE · ${kind}`,
    url: offer.applyUrl,
    publishedAt: (offer.publishedAt || "").slice(0, 10),
    contractType: offer.contractType,
    workMode: offer.workMode,
    salary: "",
    matchScore: null,
    matchFactors: null,
    disqualifierReason: "",
    status: "discovered",
    appliedAt: "",
    jobDescription: offer.description,
    cvVersion: "",
    coverLetter: "",
    recruiterMessage: "",
    recruiterContact: offer.applyEmail,
    followUpAt: "",
    notes: `Offre publiée par ${offer.organization} (${kind})${offer.sector ? ` · Secteur : ${offer.sector}` : ""}. Échéance annoncée : ${offer.closingAt || "à vérifier auprès de l’organisation"}. Vérifiez l’annonce complète avant de préparer votre dossier. Aucune candidature envoyée.`,
    isDemo: false,
    createdAt: now,
    updatedAt: now,
  };
}
