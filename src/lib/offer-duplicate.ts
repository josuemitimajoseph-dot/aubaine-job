import type { ApplicationRecord, ApplicationStatus } from "../types";

export const APPLIED_STATUSES = new Set<ApplicationStatus>([
  "submitted", "confirmation_unverified", "follow_up", "interview", "rejected", "offer_received",
]);

const TRACKING_PARAMS = /^(utm_|ref$|source$|fbclid$|gclid$|ved$|sca_esv$)/i;

export function normalizeOfferText(value: string): string {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("fr")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\brdc\b/g, "republique democratique du congo")
    .trim()
    .replace(/\s+/g, " ");
}

export function canonicalOfferUrl(value: string): string {
  const raw = String(value || "").trim();
  if (!raw) return "";
  try {
    const url = new URL(raw);
    url.hash = "";
    for (const key of [...url.searchParams.keys()]) {
      if (TRACKING_PARAMS.test(key)) url.searchParams.delete(key);
    }
    url.searchParams.sort();
    return url.toString().replace(/\/$/, "");
  } catch {
    return raw.replace(/#.*$/, "").replace(/\/$/, "");
  }
}

export interface OfferIdentity {
  url?: string;
  company?: string;
  role?: string;
}

/** Retrouve un dossier déjà enregistré pour la même offre, par lien ou par couple poste/entreprise. */
export function findDuplicateOffer(
  applications: ApplicationRecord[],
  candidate: OfferIdentity,
): ApplicationRecord | null {
  const url = canonicalOfferUrl(candidate.url || "");
  const company = normalizeOfferText(candidate.company || "");
  const role = normalizeOfferText(candidate.role || "");
  return applications.find((item) => {
    const sameUrl = Boolean(url) && canonicalOfferUrl(item.url) === url;
    const itemCompany = normalizeOfferText(item.company);
    const itemRole = normalizeOfferText(item.role);
    const samePair = Boolean(company && role) && itemCompany === company && itemRole === role;
    // Une même page peut annoncer plusieurs postes distincts (ex. 6 postes ARPS-RDC).
    // Le lien seul ne suffit donc pas si le poste et l'organisation sont tous deux renseignés et différents.
    const genericCompany = !itemCompany || /organisation a verifier|a verifier/i.test(itemCompany)
      || !company || /organisation a verifier|a verifier/i.test(company);
    const sameUrlSingleOffer = sameUrl && (genericCompany || !role || !itemRole || itemRole === role
      || itemRole.includes(role) || role.includes(itemRole));
    return samePair || sameUrlSingleOffer;
  }) ?? null;
}

export function isAlreadyApplied(application: ApplicationRecord | null): boolean {
  return Boolean(application && APPLIED_STATUSES.has(application.status));
}

export function duplicateOfferMessage(duplicate: ApplicationRecord): string {
  const prefix = isAlreadyApplied(duplicate)
    ? "Vous avez déjà postulé à cette offre"
    : "Ce dossier existe déjà";
  return `${prefix} : « ${duplicate.role} — ${duplicate.company} » (${duplicate.status}). Aucun doublon créé.`;
}
