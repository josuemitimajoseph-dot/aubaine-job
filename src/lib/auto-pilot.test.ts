import { describe, expect, it } from "vitest";
import { DEFAULT_AUTO_PILOT, isAutoPilotDue, pickAutoJobs } from "./auto-pilot";
import type { DiscoveredJob } from "./job-discovery";
import { isJobInRegion } from "./job-discovery";
import type { ApplicationRecord } from "../types";

const job = (overrides: Partial<DiscoveredJob>): DiscoveredJob => ({
  title: "Chargé de projet", url: "https://reliefweb.int/job/1", organization: "ONG", location: "RDC",
  publishedAt: "2026-11-22", closingAt: "2026-12-22", summary: "Description", relevance: 30,
  matchingTerms: ["projet"], source: "ReliefWeb", ...overrides,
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
});
