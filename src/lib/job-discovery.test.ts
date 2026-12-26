import { afterEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_PREFERENCES, EMPTY_PROFILE } from "../types";
import {
  discoverJobs,
  discoveredJobToApplication,
  isJobInRegion,
  jobMatchesProfile,
  type DiscoveredJob,
  type DiscoveryResult,
} from "./job-discovery";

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

const job = (location: string, title = "Assistant informatique"): DiscoveredJob => ({
  title,
  url: "https://exemple.cd/offre/1",
  organization: "ONG",
  location,
  publishedAt: "2026-12-12",
  closingAt: "",
  summary: "",
  relevance: 50,
  matchingTerms: [],
  source: "ReliefWeb",
});

const profile = {
  ...EMPTY_PROFILE,
  headline: "Data Manager",
  summary: "Gestion de données de santé et tableaux de bord.",
  skills: "DHIS2, Power BI, SQL",
};

describe("isJobInRegion", () => {
  it("accepte une ville demandée dans le titre ou le lieu", () => {
    expect(isJobInRegion(job("Bukavu"), "Bukavu")).toBe(true);
    expect(isJobInRegion(job("Goma", "Assistant informatique à Bukavu"), "Bukavu")).toBe(true);
  });

  it("considère une ville congolaise comme couverte par une offre en RD Congo", () => {
    expect(isJobInRegion(job("RD Congo"), "Bukavu")).toBe(true);
    expect(isJobInRegion(job("Democratic Republic of the Congo"), "Goma, RDC")).toBe(true);
  });

  it("n’invente pas de lien avec une autre ville ou un autre pays", () => {
    expect(isJobInRegion(job("Kenya"), "Bukavu")).toBe(false);
    expect(isJobInRegion(job("RD Congo"), "Londres")).toBe(false);
  });

  it("gère les localisations vides ou trop courtes", () => {
    expect(isJobInRegion(job(""), "")).toBe(false);
    expect(isJobInRegion(job("Kinshasa"), "Kinshasa, RDC")).toBe(true);
  });
});

describe("jobMatchesProfile", () => {
  const preferences = { targetTitles: "Data Manager", sectors: "Santé" };

  it("retient une offre liée au profil et écarte une offre hors profil", () => {
    expect(jobMatchesProfile({
      title: "Data Manager DHIS2", organization: "ONG", location: "Goma", summary: "Tableaux de bord Power BI",
    }, profile, preferences)).toBe(true);
    expect(jobMatchesProfile({
      title: "Chauffeur poids lourd", organization: "Transport SARL", location: "Goma", summary: "Conduite et livraison",
    }, profile, preferences)).toBe(false);
  });

  it("écarte toute offre sans signal exploitable dans le profil", () => {
    expect(jobMatchesProfile({ title: "Data Manager" }, EMPTY_PROFILE, { targetTitles: "", sectors: "" })).toBe(false);
    expect(jobMatchesProfile({ title: "Assistant logistique" }, { ...EMPTY_PROFILE, skills: "Excel" })).toBe(false);
  });
});

describe("discoveredJobToApplication", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("crée une fiche à vérifier sans coordonnées ni envoi", () => {
    vi.stubGlobal("crypto", { randomUUID: () => "uuid-test" });
    const application = discoveredJobToApplication({
      ...job("Bukavu, RDC", "Data Manager"),
      organization: "",
      closingAt: "2026-12-31",
      summary: "Description de l’offre",
    });
    expect(application).toMatchObject({
      id: "uuid-test",
      company: "Organisation à vérifier",
      role: "Data Manager",
      location: "Bukavu, RDC",
      status: "discovered",
      matchScore: null,
      isDemo: false,
      jobDescription: "Description de l’offre",
    });
    expect(application.createdAt).toBe(application.updatedAt);
    expect(application.notes).toContain("Échéance annoncée : 2026-12-31");
    expect(application.recruiterContact).toBe("");
  });

  it("indique de vérifier l’échéance sur le site source si elle est absente", () => {
    vi.stubGlobal("crypto", { randomUUID: () => "uuid-test" });
    const application = discoveredJobToApplication(job("Goma"));
    expect(application.notes).toContain("à vérifier sur le site source");
  });
});

describe("discoverJobs", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    mockState.client = null;
  });

  it("refuse sans espace connecté", async () => {
    await expect(discoverJobs(profile, DEFAULT_PREFERENCES)).rejects.toThrow("Connectez votre espace");
  });

  it("refuse une session expirée", async () => {
    mockState.client = { auth: { getSession: async () => ({ data: { session: null } }) } };
    await expect(discoverJobs(profile, DEFAULT_PREFERENCES)).rejects.toThrow("Session expirée");
  });

  it("refuse un profil maître trop incomplet", async () => {
    mockState.client = {
      auth: { getSession: async () => ({ data: { session: { access_token: "jeton" } } }) },
    };
    await expect(discoverJobs(EMPTY_PROFILE, DEFAULT_PREFERENCES)).rejects.toThrow("Complétez votre profil maître");
  });

  it("envoie le profil tronqué et les préférences, puis renvoie les offres", async () => {
    mockState.client = {
      auth: { getSession: async () => ({ data: { session: { access_token: "jeton" } } }) },
    };
    const payload: DiscoveryResult = {
      jobs: [job("Bukavu")],
      source: "ReliefWeb",
      method: "api",
      feedsAvailable: 1,
      feedsRequested: 1,
      searchedAt: "2026-12-26T10:00:00.000Z",
    };
    const fetchMock = vi.fn(async () => ({ ok: true, json: async () => payload }) as Response);
    vi.stubGlobal("fetch", fetchMock);
    const preferences = {
      ...DEFAULT_PREFERENCES,
      targetTitles: "Data Manager",
      sectors: "Santé",
      locations: "Bukavu, RDC",
      recencyDays: 14,
    };

    const result = await discoverJobs({ ...profile, summary: "x".repeat(3000) }, preferences);

    expect(result).toEqual(payload);
    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("/api/jobs/discover");
    expect(init.method).toBe("POST");
    expect(init.headers).toEqual({ "content-type": "application/json", authorization: "Bearer jeton" });
    const body = JSON.parse(String(init.body)) as Record<string, unknown>;
    expect(body.targetTitles).toBe("Data Manager");
    expect(body.sectors).toBe("Santé");
    expect(body.locations).toBe("Bukavu, RDC");
    expect(body.recencyDays).toBe(14);
    const fields = body.profileFields as Record<string, unknown>;
    expect(fields.headline).toBe("Data Manager");
    expect(fields.summary).toBe("x".repeat(700));
    expect(fields.skills).toBe("DHIS2, Power BI, SQL");
    expect(body.profile).toBeUndefined();
    expect(JSON.stringify(body)).not.toContain("email");
    expect(JSON.stringify(body)).not.toContain("@");
  });

  it("remonte le message d’erreur du Worker", async () => {
    mockState.client = {
      auth: { getSession: async () => ({ data: { session: { access_token: "jeton" } } }) },
    };
    vi.stubGlobal("fetch", vi.fn(async () => ({
      ok: false,
      json: async () => ({ error: "Quota atteint" }),
    }) as Response));
    await expect(discoverJobs(profile, DEFAULT_PREFERENCES)).rejects.toThrow("Quota atteint");
  });

  it("gère une réponse illisible ou incomplète", async () => {
    mockState.client = {
      auth: { getSession: async () => ({ data: { session: { access_token: "jeton" } } }) },
    };
    vi.stubGlobal("fetch", vi.fn(async () => ({
      ok: true,
      json: async () => { throw new Error("pas du json"); },
    }) as unknown as Response));
    await expect(discoverJobs(profile, DEFAULT_PREFERENCES)).rejects.toThrow("La recherche n’a pas abouti");

    vi.stubGlobal("fetch", vi.fn(async () => ({
      ok: true,
      json: async () => ({ jobs: "pas un tableau" }),
    }) as Response));
    await expect(discoverJobs(profile, DEFAULT_PREFERENCES)).rejects.toThrow("La recherche n’a pas abouti");
  });
});
