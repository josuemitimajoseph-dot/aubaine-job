import {
  validateOrganizationOffer,
  type OrganizationOffer,
  type OrganizationOfferInput,
} from "./org-offers";
import { supabase } from "./supabase";

const LOCAL_OFFERS_KEY = "aubaine-job-org-offers-v1";

type StoredOffer = OrganizationOffer & { ownerId?: string };

function readLocalOffers(): StoredOffer[] {
  try {
    const raw = localStorage.getItem(LOCAL_OFFERS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? parsed.filter(isOfferShape).map((offer) => ({ ...offer, localOnly: true })) : [];
  } catch {
    return [];
  }
}

function writeLocalOffers(offers: StoredOffer[]): void {
  try {
    localStorage.setItem(LOCAL_OFFERS_KEY, JSON.stringify(offers));
  } catch {
    // Stockage indisponible : la publication locale reste affichée pour la session si possible.
  }
}

function isOfferShape(value: unknown): value is StoredOffer {
  if (!value || typeof value !== "object") return false;
  const offer = value as Partial<StoredOffer>;
  return typeof offer.id === "string" && typeof offer.title === "string" && typeof offer.organization === "string"
    && typeof offer.description === "string" && typeof offer.location === "string"
    && typeof offer.organizationKind === "string" && typeof offer.publishedAt === "string";
}

function sortOffers(offers: OrganizationOffer[]): OrganizationOffer[] {
  return [...offers].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
}

async function authHeaders(json: boolean): Promise<Record<string, string> | null> {
  if (!supabase) return null;
  try {
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (!token) return null;
    return json
      ? { "content-type": "application/json", authorization: `Bearer ${token}` }
      : { authorization: `Bearer ${token}` };
  } catch {
    return null;
  }
}

export interface OrganizationOffersResult {
  offers: OrganizationOffer[];
  storage: "cloud" | "local";
}

/**
 * Charge les offres publiées par les organisations et communautés.
 * L’API publique est privilégiée ; en mode local ou hors ligne, les offres de
 * ce navigateur prennent le relais sans jamais bloquer la page.
 */
export async function loadOrganizationOffers(): Promise<OrganizationOffersResult> {
  const local = readLocalOffers().map((offer) => ({ ...offer, mine: true, localOnly: true }));
  try {
    const headers = await authHeaders(false);
    const response = await fetch("/api/org/offers", { headers: headers ?? undefined });
    if (!response.ok) throw new Error("Offres indisponibles");
    const payload = await response.json() as { offers?: unknown };
    if (!Array.isArray(payload.offers)) throw new Error("Réponse invalide");
    const remote = payload.offers
      .filter(isOfferShape)
      .map((offer) => ({ ...offer, localOnly: false }));
    return { offers: sortOffers([...local, ...remote]), storage: "cloud" };
  } catch {
    return { offers: sortOffers(local), storage: "local" };
  }
}

/** Publie une offre : via l’API sécurisée si une session existe, sinon dans ce navigateur. */
export async function publishOrganizationOffer(input: OrganizationOfferInput): Promise<OrganizationOffer> {
  const validation = validateOrganizationOffer(input);
  if (!validation.valid || !validation.value) {
    throw new Error(validation.errors[0] ?? "Offre invalide.");
  }
  const headers = await authHeaders(true);
  if (headers) {
    const response = await fetch("/api/org/offers", {
      method: "POST",
      headers,
      body: JSON.stringify(validation.value),
    });
    const payload = await response.json().catch(() => null) as { offer?: OrganizationOffer; error?: string } | null;
    if (!response.ok || !payload?.offer) {
      throw new Error(payload?.error ?? "La publication a échoué. Réessayez dans un instant.");
    }
    return { ...payload.offer, mine: true, localOnly: false };
  }
  const local: StoredOffer = {
    ...validation.value,
    id: crypto.randomUUID(),
    publishedAt: new Date().toISOString(),
    mine: true,
    localOnly: true,
  };
  writeLocalOffers([local, ...readLocalOffers().filter((offer) => offer.id !== local.id)]);
  return local;
}

/** Supprime une offre locale ou une offre distante dont le compte est propriétaire. */
export async function removeOrganizationOffer(id: string): Promise<void> {
  const local = readLocalOffers();
  if (local.some((offer) => offer.id === id)) {
    writeLocalOffers(local.filter((offer) => offer.id !== id));
    return;
  }
  const headers = await authHeaders(false);
  if (!headers) throw new Error("Connectez-vous pour gérer vos offres publiées.");
  const response = await fetch(`/api/org/offers/${encodeURIComponent(id)}`, { method: "DELETE", headers });
  if (!response.ok) {
    const payload = await response.json().catch(() => null) as { error?: string } | null;
    throw new Error(payload?.error ?? "Suppression impossible. Réessayez dans un instant.");
  }
}
