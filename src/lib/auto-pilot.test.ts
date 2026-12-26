import { afterEach, describe, expect, it, vi } from "vitest";
import {
  DEFAULT_AUTO_PILOT,
  acquireAutoPilotLock,
  isAutoPilotDue,
  loadAutoPilot,
  pickAutoJobs,
  releaseAutoPilotLock,
  saveAutoPilot,
} from "./auto-pilot";
import type { DiscoveredJob } from "./job-discovery";
import { isJobInRegion } from "./job-discovery";
import type { ApplicationRecord } from "../types";

class MemoryStorage {
  private values = new Map<string, string>();
  failWrites = false;

  getItem(key: string) {
    return this.values.get(key) ?? null;
  }

  setItem(key: string, value: string) {
    if (this.failWrites) throw new Error("stockage indisponible");
    this.values.set(key, value);
  }

  removeItem(key: string) {
    if (this.failWrites) throw new Error("stockage indisponible");
    this.values.delete(key);
  }
}

const job = (overrides: Partial<DiscoveredJob>): DiscoveredJob => ({
  title: "Chargé de projet", url: "https://reliefweb.int/job/1", organization: "ONG", location: "RDC",
  publishedAt: "2026-11-22", closingAt: "2026-12-22", summary: "Description", relevance: 60,
  matchingTerms: ["projet"], source: "ReliefWeb", profileMatched: true, ...overrides,
});

describe("pilotage automatique sans envoi", () => {
  it("ne sélectionne que les offres pertinentes et non déjà suivies", () => {    const existing = [{ role: "Déjà suivi", company: "ONG", url: "https://reliefweb.int/job/2" }] as ApplicationRecord[];
    const jobs = [
      job({}),
      job({ url: "https://reliefweb.int/job/2", title: "Déjà suivi" }),
      job({ url: "https://reliefweb.int/job/3", title: "Peu pertinent", relevance: 2 }),
    ];
    expect(pickAutoJobs(jobs, existing, DEFAULT_AUTO_PILOT).map((item) => item.url)).toEqual(["https://reliefweb.int/job/1"]);
  });

  it("respecte la limite quotidienne et le nombre maximal d’offres", () => {
    expect(isAutoPilotDue({ ...DEFAULT_AUTO_PILOT, lastRunAt: "" })).toBe(true);
    expect(isAutoPilotDue({ ...DEFAULT_AUTO_PILOT, lastRunAt: new Date().toISOString() })).toBe(false);
    expect(isAutoPilotDue({ ...DEFAULT_AUTO_PILOT, enabled: false, lastRunAt: "" })).toBe(false);
    const many = Array.from({ length: 6 }, (_, index) => job({ url: `https://reliefweb.int/job/${index + 10}` }));
    expect(pickAutoJobs(many, [], DEFAULT_AUTO_PILOT)).toHaveLength(3);
  });

  it("reconnaît les offres de la RDC sans inventer de ville absente de l’annonce", () => {
    const drc = job({ location: "Democratic Republic of the Congo" });
    expect(isJobInRegion(drc, "Bukavu, RDC")).toBe(true);
    expect(isJobInRegion(job({ location: "Nigeria" }), "Bukavu, RDC")).toBe(false);
  });

  it("détecte les doublons par entreprise et poste sans tenir compte de la casse", () => {
    const existing = [{ role: "Chargé de projet", company: "ONG", url: "" }] as ApplicationRecord[];
    const jobs = [
      job({ title: "CHARGÉ DE PROJET", organization: "ong", url: "https://exemple.cd/nouveau" }),
      job({ title: "Autre poste", organization: "ONG", url: "" }),
    ];
    expect(pickAutoJobs(jobs, existing, DEFAULT_AUTO_PILOT).map((item) => item.title)).toEqual(["Autre poste"]);
  });

  it("ne considère pas deux offres sans lien comme des doublons par URL", () => {
    const existing = [{ role: "Autre", company: "Autre", url: "" }] as ApplicationRecord[];
    const jobs = [job({ title: "Poste", organization: "ONG", url: "" })];
    expect(pickAutoJobs(jobs, existing, DEFAULT_AUTO_PILOT)).toHaveLength(1);
  });

  it("respecte le seuil de pertinence et le nombre maximal personnalisés", () => {
    const settings = { ...DEFAULT_AUTO_PILOT, minRelevance: 50, maxOffers: 1 };
    const jobs = [
      job({ url: "https://exemple.cd/1", relevance: 49 }),
      job({ url: "https://exemple.cd/2", relevance: 50 }),
      job({ url: "https://exemple.cd/3", relevance: 80 }),
    ];
    expect(pickAutoJobs(jobs, [], settings).map((item) => item.url)).toEqual(["https://exemple.cd/2"]);
  });

  it("n’ajoute jamais une offre hors profil ni sous le seuil minimal de 45", () => {
    const settings = { ...DEFAULT_AUTO_PILOT, minRelevance: 10, maxOffers: 5 };
    const jobs = [
      job({ url: "https://exemple.cd/hors-profil", relevance: 95, profileMatched: false }),
      job({ url: "https://exemple.cd/44", relevance: 44 }),
      job({ url: "https://exemple.cd/45", relevance: 45 }),
    ];
    expect(pickAutoJobs(jobs, [], settings).map((item) => item.url)).toEqual(["https://exemple.cd/45"]);
  });

  it("expose un seuil par défaut aligné sur la correspondance profil", () => {
    expect(DEFAULT_AUTO_PILOT.minRelevance).toBeGreaterThanOrEqual(45);
  });

  it("considère le pilotage dû si la dernière exécution est absente ou invalide", () => {
    expect(isAutoPilotDue({ ...DEFAULT_AUTO_PILOT, lastRunAt: "date-invalide" })).toBe(true);
    const now = Date.parse("2026-12-26T12:00:00.000Z");
    expect(isAutoPilotDue({ ...DEFAULT_AUTO_PILOT, lastRunAt: "2026-12-25T12:00:00.000Z" }, now)).toBe(true);
    expect(isAutoPilotDue({ ...DEFAULT_AUTO_PILOT, lastRunAt: "2026-12-25T12:00:00.001Z" }, now)).toBe(false);
  });
});

describe("stockage du pilotage automatique", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("retourne les valeurs par défaut sans stockage disponible", () => {
    expect(loadAutoPilot()).toEqual(DEFAULT_AUTO_PILOT);
    expect(acquireAutoPilotLock()).toBe(true);
    expect(() => releaseAutoPilotLock()).not.toThrow();
    expect(() => saveAutoPilot(DEFAULT_AUTO_PILOT)).not.toThrow();
  });

  it("charge les réglages valides et borne les valeurs hors limites", () => {
    const storage = new MemoryStorage();
    vi.stubGlobal("localStorage", storage);
    expect(loadAutoPilot()).toEqual(DEFAULT_AUTO_PILOT);

    storage.setItem("aubaine-job-auto-pilot-v1", JSON.stringify({
      enabled: false,
      lastRunAt: "2026-12-25T08:00:00.000Z",
      maxOffers: 99,
      minRelevance: -5,
    }));
    expect(loadAutoPilot()).toEqual({
      enabled: false,
      lastRunAt: "2026-12-25T08:00:00.000Z",
      maxOffers: 10,
      minRelevance: 45,
    });

    storage.setItem("aubaine-job-auto-pilot-v1", JSON.stringify({ maxOffers: 0, minRelevance: 200 }));
    expect(loadAutoPilot()).toMatchObject({ maxOffers: 1, minRelevance: 80 });
  });

  it("ignore les champs de mauvais type et le JSON illisible", () => {
    const storage = new MemoryStorage();
    vi.stubGlobal("localStorage", storage);
    storage.setItem("aubaine-job-auto-pilot-v1", JSON.stringify({
      enabled: "oui",
      lastRunAt: 42,
      maxOffers: 2.5,
      minRelevance: "20",
    }));
    expect(loadAutoPilot()).toEqual(DEFAULT_AUTO_PILOT);

    storage.setItem("aubaine-job-auto-pilot-v1", "{pas du json");
    expect(loadAutoPilot()).toEqual(DEFAULT_AUTO_PILOT);
  });

  it("enregistre les réglages et tolère un stockage en échec", () => {
    const storage = new MemoryStorage();
    vi.stubGlobal("localStorage", storage);
    const settings = { ...DEFAULT_AUTO_PILOT, enabled: false, maxOffers: 5, minRelevance: 25 };
    saveAutoPilot(settings);
    expect(JSON.parse(storage.getItem("aubaine-job-auto-pilot-v1")!)).toEqual(settings);

    storage.failWrites = true;
    expect(() => saveAutoPilot(settings)).not.toThrow();
  });

  it("pose un verrou de dix minutes pour éviter deux cycles simultanés", () => {
    const storage = new MemoryStorage();
    vi.stubGlobal("localStorage", storage);
    expect(acquireAutoPilotLock()).toBe(true);
    expect(storage.getItem("aubaine-job-auto-pilot-lock")).not.toBeNull();
    expect(acquireAutoPilotLock()).toBe(false);

    storage.setItem("aubaine-job-auto-pilot-lock", new Date(Date.now() - 11 * 60 * 1000).toISOString());
    expect(acquireAutoPilotLock()).toBe(true);

    releaseAutoPilotLock();
    expect(storage.getItem("aubaine-job-auto-pilot-lock")).toBeNull();

    storage.failWrites = true;
    expect(acquireAutoPilotLock()).toBe(true);
    expect(() => releaseAutoPilotLock()).not.toThrow();
  });
});
