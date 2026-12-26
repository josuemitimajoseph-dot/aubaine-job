import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  loadOrganizationOffers,
  publishOrganizationOffer,
  removeOrganizationOffer,
} from "./organizations";
import type { OrganizationOfferInput } from "./org-offers";

const mockState = vi.hoisted(() => ({
  client: null as null | {
    auth: {
      getSession: () => Promise<{ data: { session: { access_token: string } | null } }>;
    };
  },
}));

vi.mock("./supabase", () => ({
  get supabase() {
    return mockState.client;
  },
}));

class MemoryStorage {
  private values = new Map<string, string>();
  getItem(key: string) {
    return this.values.get(key) ?? null;
  }
  setItem(key: string, value: string) {
    this.values.set(key, value);
  }
  removeItem(key: string) {
    this.values.delete(key);
  }
}

const input: OrganizationOfferInput = {
  title: "Data Manager DHIS2",
  organization: "ONG Exemple",
  organizationKind: "ngo",
  location: "Goma, RDC",
  sector: "Santé",
  contractType: "CDI",
  workMode: "Présentiel",
  description: "Gestion des données de santé, tableaux de bord et appui aux programmes.",
  applyUrl: "https://exemple-ong.org/offre-data",
  applyEmail: "",
  closingAt: "",
};

const remoteOffer = {
  id: "offre-distante",
  ...input,
  title: "Data Manager (serveur)",
  publishedAt: "2026-12-20T10:00:00.000Z",
  mine: false,
  localOnly: false,
};

describe("offres des organisations côté client", () => {
  let storage: MemoryStorage;

  beforeEach(() => {
    storage = new MemoryStorage();
    vi.stubGlobal("localStorage", storage);
    vi.stubGlobal("crypto", { randomUUID: () => "uuid-local" });
    mockState.client = null;
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    mockState.client = null;
  });

  it("part d’une liste vide sans serveur ni stockage local", async () => {
    expect(await loadOrganizationOffers()).toEqual({ offers: [], storage: "local" });

    storage.setItem("aubaine-job-org-offers-v1", "{pas du json");
    expect((await loadOrganizationOffers()).offers).toEqual([]);

    storage.setItem("aubaine-job-org-offers-v1", JSON.stringify([{ id: "incomplet" }, null, "x"]));
    expect((await loadOrganizationOffers()).offers).toEqual([]);
  });

  it("publie et supprime une offre locale sans session", async () => {
    const published = await publishOrganizationOffer(input);
    expect(published).toMatchObject({ id: "uuid-local", title: "Data Manager DHIS2", mine: true, localOnly: true });

    const listed = await loadOrganizationOffers();
    expect(listed.storage).toBe("local");
    expect(listed.offers).toHaveLength(1);
    expect(listed.offers[0].id).toBe("uuid-local");

    await removeOrganizationOffer("uuid-local");
    expect((await loadOrganizationOffers()).offers).toEqual([]);
    // Suppression d’un identifiant inconnu sans session : message explicite.
    await expect(removeOrganizationOffer("inconnu")).rejects.toThrow("Connectez-vous pour gérer vos offres");
  });

  it("refuse une offre locale invalide avant toute écriture", async () => {
    await expect(publishOrganizationOffer({ ...input, title: "ab" })).rejects.toThrow("intitulé");
    expect(storage.getItem("aubaine-job-org-offers-v1")).toBeNull();
  });

  it("tolère un stockage local en échec", async () => {
    vi.stubGlobal("localStorage", {
      getItem: () => { throw new Error("bloqué"); },
      setItem: () => { throw new Error("bloqué"); },
    });
    expect((await loadOrganizationOffers()).offers).toEqual([]);
    const published = await publishOrganizationOffer(input);
    expect(published.localOnly).toBe(true);
  });

  it("charge et fusionne les offres du serveur quand la session existe", async () => {
    // Offre publiée hors session (stockage local), puis lecture avec session : locale + distantes fusionnées.
    await publishOrganizationOffer(input);
    mockState.client = { auth: { getSession: async () => ({ data: { session: { access_token: "jeton" } } }) } };
    const fetchMock = vi.fn(async () => ({
      ok: true,
      json: async () => ({ offers: [remoteOffer, { id: 3 }] }),
    }) as unknown as Response);
    vi.stubGlobal("fetch", fetchMock);

    const result = await loadOrganizationOffers();
    expect(result.storage).toBe("cloud");
    expect(result.offers.map((entry) => entry.id)).toEqual(["uuid-local", "offre-distante"]);
    expect(result.offers[0]).toMatchObject({ localOnly: true, mine: true });
    expect(result.offers[1]).toMatchObject({ localOnly: false, mine: false });
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(init.headers).toEqual({ authorization: "Bearer jeton" });
  });

  it("retombe sur le stockage local si l’API est indisponible ou invalide", async () => {
    await publishOrganizationOffer(input);
    mockState.client = { auth: { getSession: async () => ({ data: { session: { access_token: "jeton" } } }) } };
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: false }) as Response));
    expect((await loadOrganizationOffers()).storage).toBe("local");
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, json: async () => ({ offers: "non" }) }) as Response));
    expect((await loadOrganizationOffers()).storage).toBe("local");
  });

  it("publie en ligne avec session et gère les erreurs du serveur", async () => {
    mockState.client = { auth: { getSession: async () => ({ data: { session: { access_token: "jeton" } } }) } };
    const fetchMock = vi.fn(async () => ({
      ok: true,
      json: async () => ({ offer: { ...remoteOffer, title: "Data Manager DHIS2", mine: true } }),
    }) as Response);
    vi.stubGlobal("fetch", fetchMock);
    const published = await publishOrganizationOffer(input);
    expect(published).toMatchObject({ id: "offre-distante", mine: true, localOnly: false });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("/api/org/offers");
    expect(init.method).toBe("POST");
    expect(init.headers).toEqual({ "content-type": "application/json", authorization: "Bearer jeton" });

    vi.stubGlobal("fetch", vi.fn(async () => ({
      ok: false,
      json: async () => ({ error: "Limite atteinte" }),
    }) as Response));
    await expect(publishOrganizationOffer(input)).rejects.toThrow("Limite atteinte");

    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: false, json: async () => { throw new Error("pas du json"); } }) as unknown as Response));
    await expect(publishOrganizationOffer(input)).rejects.toThrow("La publication a échoué");
  });

  it("supprime une offre distante seulement avec session et remonte l’erreur serveur", async () => {
    mockState.client = { auth: { getSession: async () => ({ data: { session: { access_token: "jeton" } } }) } };
    const fetchMock = vi.fn(async () => ({ ok: true, json: async () => ({ deleted: true }) }) as Response);
    vi.stubGlobal("fetch", fetchMock);
    await removeOrganizationOffer("offre-distante");
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("/api/org/offers/offre-distante");
    expect(init.method).toBe("DELETE");

    vi.stubGlobal("fetch", vi.fn(async () => ({
      ok: false,
      json: async () => ({ error: "Vous ne pouvez supprimer que vos propres offres." }),
    }) as Response));
    await expect(removeOrganizationOffer("offre-distante")).rejects.toThrow("vos propres offres");

    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: false, json: async () => { throw new Error("illisible"); } }) as unknown as Response));
    await expect(removeOrganizationOffer("offre-distante")).rejects.toThrow("Suppression impossible");
  });

  it("tolère une lecture de session en échec", async () => {
    mockState.client = { auth: { getSession: async () => { throw new Error("stockage bloqué"); } } };
    const published = await publishOrganizationOffer(input);
    expect(published.localOnly).toBe(true);
    expect((await loadOrganizationOffers()).storage).toBe("local");
  });
});
