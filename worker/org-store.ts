import { organizationKindLabel, type OrganizationOffer } from "../src/lib/org-offers";
import type { FeedJob } from "./jobs";

/** Sous-ensemble de l’API Cloudflare KV utilisé pour les offres des organisations. */
export interface OrganizationKv {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
  delete?(key: string): Promise<void>;
  list?(options?: { prefix?: string; limit?: number; cursor?: string }): Promise<{
    keys: Array<{ name: string }>;
    list_complete?: boolean;
    cursor?: string;
  }>;
}

export interface StoredOrganizationOffer extends OrganizationOffer {
  ownerId: string;
  createdAt: string;
}

export const OFFER_PREFIX = "org-offer:";
export const MAX_PUBLIC_OFFERS = 200;
export const MAX_OFFERS_PER_ACCOUNT = 20;

function isStoredOffer(value: unknown): value is StoredOrganizationOffer {
  if (!value || typeof value !== "object") return false;
  const offer = value as Partial<StoredOrganizationOffer>;
  return typeof offer.id === "string" && typeof offer.title === "string" && typeof offer.organization === "string"
    && typeof offer.description === "string" && typeof offer.location === "string"
    && typeof offer.ownerId === "string" && typeof offer.publishedAt === "string"
    && typeof offer.organizationKind === "string";
}

/** Retire le propriétaire avant diffusion et indique au client si l’offre lui appartient. */
export function publicOrganizationOffer(offer: StoredOrganizationOffer, viewerId?: string): OrganizationOffer {
  const publicFields: Partial<StoredOrganizationOffer> = { ...offer };
  delete publicFields.ownerId;
  delete publicFields.createdAt;
  return { ...(publicFields as OrganizationOffer), localOnly: false, mine: Boolean(viewerId && viewerId === offer.ownerId) };
}

async function listKeys(kv: OrganizationKv): Promise<string[]> {
  if (!kv.list) return [];
  const keys: string[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < 3; page += 1) {
    const result = await kv.list({ prefix: OFFER_PREFIX, limit: 100, cursor });
    keys.push(...result.keys.map((key) => key.name));
    if (result.list_complete !== false || !result.cursor) break;
    cursor = result.cursor;
  }
  return keys.slice(0, MAX_PUBLIC_OFFERS);
}

/** Liste toutes les offres publiques (hors échéance dépassée), les plus récentes d’abord. */
export async function listOrganizationOffers(kv: OrganizationKv | undefined, viewerId?: string, today = new Date().toISOString().slice(0, 10)): Promise<OrganizationOffer[]> {
  if (!kv?.list) return [];
  const keys = await listKeys(kv);
  if (!keys.length) return [];
  const values = await Promise.allSettled(keys.map((key) => kv.get(key)));
  const offers: OrganizationOffer[] = [];
  for (const result of values) {
    if (result.status !== "fulfilled" || !result.value) continue;
    try {
      const parsed = JSON.parse(result.value) as unknown;
      if (!isStoredOffer(parsed)) continue;
      if (parsed.closingAt && parsed.closingAt < today) continue;
      offers.push(publicOrganizationOffer(parsed, viewerId));
    } catch {
      // Une entrée KV illisible n’empêche pas d’afficher les autres offres.
    }
  }
  return offers.sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
}

export async function countOffersOwnedBy(kv: OrganizationKv, ownerId: string): Promise<number> {
  if (!kv.list) return 0;
  const keys = await listKeys(kv);
  const values = await Promise.allSettled(keys.map((key) => kv.get(key)));
  let count = 0;
  for (const result of values) {
    if (result.status !== "fulfilled" || !result.value) continue;
    try {
      const parsed = JSON.parse(result.value) as unknown;
      if (isStoredOffer(parsed) && parsed.ownerId === ownerId) count += 1;
    } catch {
      // Entrée ignorée.
    }
  }
  return count;
}

export async function getStoredOffer(kv: OrganizationKv, id: string): Promise<StoredOrganizationOffer | null> {
  try {
    const raw = await kv.get(`${OFFER_PREFIX}${id}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    return isStoredOffer(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export async function putStoredOffer(kv: OrganizationKv, offer: StoredOrganizationOffer): Promise<void> {
  await kv.put(`${OFFER_PREFIX}${offer.id}`, JSON.stringify(offer));
}

export async function deleteStoredOffer(kv: OrganizationKv, id: string): Promise<void> {
  if (!kv.delete) throw new Error("Suppression indisponible");
  await kv.delete(`${OFFER_PREFIX}${id}`);
}

/** Transforme les offres des organisations en annonces comparables au profil du candidat. */
export function organizationOffersToFeedJobs(offers: OrganizationOffer[]): FeedJob[] {
  return offers.map((offer) => ({
    title: offer.title,
    url: offer.applyUrl || `mailto:${offer.applyEmail}`,
    organization: offer.organization,
    location: offer.location,
    publishedAt: (offer.publishedAt || "").slice(0, 10),
    closingAt: offer.closingAt,
    summary: `${offer.description} ${organizationKindLabel(offer.organizationKind)} · ${offer.sector} · ${offer.contractType} · ${offer.workMode}`.trim(),
    source: "Organisations AUBAINE",
    activeListing: true,
  }));
}
