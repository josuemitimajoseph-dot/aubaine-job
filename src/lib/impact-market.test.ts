import { describe, expect, it } from "vitest";
import {
  IMPACT_PROJECT_IDEAS,
  getLocalMarketStudy,
  ideaToGeneratorPrompt,
  quickFundingSearch,
  rankFundingPriorities,
  rankProjectIdeas,
} from "./impact-market";
import { IMPACT_FUNDING_PRIORITIES } from "./impact";
import { DONOR_DIRECTORY, getRdcPriorityPortals } from "./impact-donor-directory";

describe("impact-market : étude de marché locale et ciblage bailleurs", () => {
  it("charge un profil provincial connu et un profil générique sinon", () => {
    const kinshasa = getLocalMarketStudy({ province: "Kinshasa", country: "République démocratique du Congo" });
    expect(kinshasa.isGeneric).toBe(false);
    expect(kinshasa.needs.length).toBeGreaterThan(0);
    expect(kinshasa.stakeholders.length).toBeGreaterThan(0);
    expect(kinshasa.verification.length).toBeGreaterThan(0);
    const autre = getLocalMarketStudy({ province: "Zone inconnue", country: "Autre pays" });
    expect(autre.isGeneric).toBe(true);
    expect(autre.country).toBe("Autre pays");
  });

  it("classe toutes les priorités bailleurs avec un niveau de demande", () => {
    const study = getLocalMarketStudy({ province: "Nord-Kivu", country: "République démocratique du Congo" });
    const ranked = rankFundingPriorities(study, "Santé publique");
    expect(ranked).toHaveLength(IMPACT_FUNDING_PRIORITIES.length);
    expect(["Très forte", "Forte", "Modérée"]).toContain(ranked[0].demand);
    expect(ranked[0].score).toBeGreaterThanOrEqual(ranked[ranked.length - 1].score);
  });

  it("propose des idées de projets classées sans inventer de chiffres", () => {
    const input = {
      province: "Sud-Kivu",
      country: "République démocratique du Congo",
      sector: "Agriculture et sécurité alimentaire",
      beneficiaries: "producteurs",
    };
    const ideas = rankProjectIdeas(input, 5);
    expect(ideas).toHaveLength(5);
    expect(ideas.every((idea) => idea.funders.length > 0 && idea.activities.length > 0)).toBe(true);
    expect(ideas.every((idea) => idea.reasons.length > 0)).toBe(true);
    expect(IMPACT_PROJECT_IDEAS.length).toBeGreaterThanOrEqual(14);
    const prompt = ideaToGeneratorPrompt(ideas[0], input);
    expect(prompt).toContain("Sud-Kivu");
    expect(prompt).toContain("[À compléter]");
  });

  it("retourne des pistes de financement rapide classées et filtrables", () => {
    const leads = quickFundingSearch({
      province: "Kinshasa",
      country: "République démocratique du Congo",
      sector: "Éducation et formation professionnelle",
      priority: "Réinsertion socio-économique des jeunes",
    });
    expect(leads.length).toBeGreaterThan(0);
    expect(leads.length).toBeLessThanOrEqual(10);
    expect(leads.every((lead) => lead.funder.url.startsWith("https://"))).toBe(true);
    expect(leads[0].matchedPriorities).toContain("Réinsertion socio-économique des jeunes");
  });
});

describe("impact-donor-directory : répertoire officiel des bailleurs", () => {
  it("contient les sources prioritaires RDC numérotées de 1 à 10", () => {
    const priority = getRdcPriorityPortals();
    expect(priority).toHaveLength(10);
    expect(priority.map((item) => item.rdcPriority)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(priority[0].name).toBe("UN Partner Portal");
  });

  it("tous les liens sont officiels et sans utm_source", () => {
    expect(DONOR_DIRECTORY.length).toBeGreaterThan(50);
    expect(DONOR_DIRECTORY.every((item) => item.url.startsWith("https://"))).toBe(true);
    expect(DONOR_DIRECTORY.every((item) => !item.url.includes("utm_source"))).toBe(true);
  });
});
