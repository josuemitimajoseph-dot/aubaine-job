import { describe, expect, it } from "vitest";
import type { OrganizationOffer } from "../src/lib/org-offers";
import {
  MAX_PUBLIC_OFFERS,
  OFFER_PREFIX,
  countOffersOwnedBy,
  deleteStoredOffer,
  getStoredOffer,
  listOrganizationOffers,
  organizationOffersToFeedJobs,
  publicOrganizationOffer,
  putStoredOffer,
  type OrganizationKv,
  type StoredOrganizationOffer,
} from "./org-store";

/** Faux KV compatible avec list/get/put/delete et pagination par curseur. */
export class MemoryKv implements OrganizationKv {
  store = new Map<string, string>();
  pageSize = 100;

  constructor(entries: Record<string, string> = {}) {
    for (const [key, value] of Object.entries(entries)) this.store.set(key, value);
  }

  async get(key: string): Promise<string | null> {
    return this.store.get(key) ?? null;
  }

  async put(key: string, value: string): Promise<void> {
    this.store.set(key, value);
  }

  async delete(key: string): Promise<void> {
    this.store.delete(key);
  }

  async list(options: { prefix?: string; limit?: number; cursor?: string } = {}) {
    const prefix = options.prefix ?? "";
    const all = [...this.store.keys()].filter((key) => key.startsWith(prefix)).sort();
    const start = options.cursor ? Number(options.cursor) : 0;
    const size = Math.min(options.limit ?? this.pageSize, this.pageSize);
    const page = all.slice(start, start + size);
    const next = start + size;
    const complete = next >= all.length;
    return {
      keys: page.map((name) => ({ name })),
      list_complete: complete,
      cursor: complete ? undefined : String(next),
    };
  }
}

function storedOffer(overrides: Partial<StoredOrganizationOffer> = {}): StoredOrganizationOffer {
  return {
    id: "11111111-1111-4111-8111-111111111111",
    title: "Data Manager DHIS2",
    organization: "ONG Exemple",
    organizationKind: "ngo",
    location: "Goma, RDC",
    sector: "Santé",
    contractType: "CDI",
    workMode: "Présentiel",
    description: "Gestion des données de santé et tableaux de bord.",
    applyUrl: "https://exemple.org/offre",
    applyEmail: "",
    closingAt: "",
    publishedAt: "2026-12-20T10:00:00.000Z",
    ownerId: "user-1",
    createdAt: "2026-12-20T10:00:00.000Z",
    ...overrides,
  };
}

function publicOffer(overrides: Partial<OrganizationOffer> = {}): OrganizationOffer {
  const base = storedOffer();
  const { ownerId: _ownerId, createdAt: _createdAt, ...fields } = base;
  return { ...fields, ...overrides };
}

describe("stockage KV des offres des organisations", () => {
  it("retire le propriétaire et calcule la propriété pour le visiteur", () => {
    const offer = storedOffer();
    const anonymous = publicOrganizationOffer(offer);
    expect(anonymous).not.toHaveProperty("ownerId");
    expect(anonymous).not.toHaveProperty("createdAt");
    expect(anonymous.mine).toBe(false);
    expect(anonymous.localOnly).toBe(false);
    expect(publicOrganizationOffer(offer, "user-1").mine).toBe(true);
    expect(publicOrganizationOffer(offer, "user-2").mine).toBe(false);
  });

  it("écrit, lit et supprime une offre", async () => {
    const kv = new MemoryKv();
    const offer = storedOffer();
    await putStoredOffer(kv, offer);
    expect(await getStoredOffer(kv, offer.id)).toEqual(offer);
    await deleteStoredOffer(kv, offer.id);
    expect(await getStoredOffer(kv, offer.id)).toBeNull();
    await expect(deleteStoredOffer({ get: async () => null, put: async () => undefined }, offer.id)).rejects.toThrow("Suppression indisponible");
  });

  it("ignore les entrées KV illisibles ou de forme invalide", async () => {
    const kv = new MemoryKv({
      [`${OFFER_PREFIX}corrompue`]: "{pas du json",
      [`${OFFER_PREFIX}incomplete`]: JSON.stringify({ id: "x" }),
    });
    expect(await getStoredOffer(kv, "corrompue")).toBeNull();
    expect(await getStoredOffer(kv, "incomplete")).toBeNull();
    expect(await listOrganizationOffers(kv, "user-1", "2026-12-26")).toEqual([]);
  });

  it("liste les offres triées, exclut les échéances dépassées et signale les offres du visiteur", async () => {
    const kv = new MemoryKv();
    await putStoredOffer(kv, storedOffer());
    await putStoredOffer(kv, storedOffer({
      id: "22222222-2222-4222-8222-222222222222",
      title: "Chargé de suivi-évaluation",
      ownerId: "user-2",
      publishedAt: "2026-12-22T10:00:00.000Z",
    }));
    await putStoredOffer(kv, storedOffer({
      id: "33333333-3333-4333-8333-333333333333",
      title: "Offre expirée",
      closingAt: "2026-12-25",
    }));
    // Les clés de quota ou d’un autre préfixe ne sont jamais interprétées comme des offres.
    await kv.put("rl:user-1", JSON.stringify({ count: 1 }));

    const offers = await listOrganizationOffers(kv, "user-1", "2026-12-26");
    expect(offers.map((offer) => offer.title)).toEqual(["Chargé de suivi-évaluation", "Data Manager DHIS2"]);
    expect(offers[0]).toMatchObject({ mine: false });
    expect(offers[1]).toMatchObject({ mine: true });
    expect(offers.every((offer) => !("ownerId" in offer))).toBe(true);
    const anonymous = await listOrganizationOffers(kv, undefined, "2026-12-26");
    expect(anonymous.every((offer) => offer.mine === false)).toBe(true);
  });

  it("parcourt plusieurs pages de KV et plafonne le nombre d’offres publiques", async () => {
    const kv = new MemoryKv();
    kv.pageSize = 2;
    for (let index = 0; index < 5; index += 1) {
      await putStoredOffer(kv, storedOffer({
        id: `${String(index).padStart(8, "0")}-1111-4111-8111-111111111111`,
        title: `Poste ${index}`,
        publishedAt: `2026-12-${String(20 + index).padStart(2, "0")}T10:00:00.000Z`,
      }));
    }
    const offers = await listOrganizationOffers(kv, undefined, "2026-12-26");
    expect(offers).toHaveLength(5);
    expect(offers[0].title).toBe("Poste 4");

    const huge = new MemoryKv();
    huge.pageSize = 1000;
    for (let index = 0; index < 230; index += 1) {
      await putStoredOffer(huge, storedOffer({
        id: `${String(index).padStart(8, "0")}-2222-4222-8222-222222222222`,
        publishedAt: "2026-12-20T10:00:00.000Z",
      }));
    }
    expect(await listOrganizationOffers(huge, undefined, "2026-12-26")).toHaveLength(MAX_PUBLIC_OFFERS);
  });

  it("compte les offres d’un propriétaire", async () => {
    const kv = new MemoryKv();
    await putStoredOffer(kv, storedOffer());
    await putStoredOffer(kv, storedOffer({ id: "22222222-2222-4222-8222-222222222222", ownerId: "user-2" }));
    await kv.put(`${OFFER_PREFIX}corrompue`, "x");
    expect(await countOffersOwnedBy(kv, "user-1")).toBe(1);
    expect(await countOffersOwnedBy(kv, "user-2")).toBe(1);
    expect(await countOffersOwnedBy({ get: async () => null, put: async () => undefined }, "user-1")).toBe(0);
  });

  it("reste vide sans KV ou sans capacité de liste", async () => {
    const minimal: OrganizationKv = { get: async () => null, put: async () => undefined };
    expect(await listOrganizationOffers(undefined, "user-1", "2026-12-26")).toEqual([]);
    expect(await listOrganizationOffers(minimal, "user-1", "2026-12-26")).toEqual([]);
    expect(await countOffersOwnedBy(minimal, "user-1")).toBe(0);
  });

  it("convertit les offres en annonces comparables au profil", async () => {
    const jobs = organizationOffersToFeedJobs([publicOffer()]);
    expect(jobs).toEqual([expect.objectContaining({
      title: "Data Manager DHIS2",
      organization: "ONG Exemple",
      location: "Goma, RDC",
      url: "https://exemple.org/offre",
      source: "Organisations AUBAINE",
      activeListing: true,
    })]);
    expect(jobs[0].summary).toContain("Gestion des données de santé");
    expect(jobs[0].summary).toContain("Santé");
    const mailOnly = organizationOffersToFeedJobs([publicOffer({ applyUrl: "", applyEmail: "rh@exemple.org" })]);
    expect(mailOnly[0].url).toBe("mailto:rh@exemple.org");
  });
});
