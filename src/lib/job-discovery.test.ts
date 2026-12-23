import { describe, expect, it } from "vitest";
import { isJobInRegion, type DiscoveredJob } from "./job-discovery";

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
});
