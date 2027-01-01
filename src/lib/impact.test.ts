import { describe, expect, it } from "vitest";
import {
  IMPACT_FUNDERS,
  IMPACT_FUNDING_PRIORITIES,
  IMPACT_LIFECYCLE,
  IMPACT_SECTORS,
  IMPACT_STATUS_ORDER,
  createEmptyImpactProject,
  filterImpactFunders,
  formatImpactAmount,
  impactBudgetByCategory,
  impactBudgetCsv,
  impactBudgetTotal,
  impactDisbursedTotal,
  impactPriorityMatches,
  impactProjectToHtml,
  impactReadiness,
} from "./impact";
import {
  buildImpactDraftFallback,
  buildImpactGenerateMessages,
  normalizeImpactInput,
  sanitizeGeneratedProject,
} from "./impact-ai";

describe("AUBAINE IMPACT — référentiels", () => {
  it("couvre les 25 domaines, 15 étapes et 26 bailleurs officiels", () => {
    expect(IMPACT_SECTORS).toHaveLength(25);
    expect(new Set(IMPACT_SECTORS).size).toBe(25);
    expect(IMPACT_FUNDING_PRIORITIES).toHaveLength(15);
    expect(IMPACT_LIFECYCLE).toHaveLength(15);
    expect(IMPACT_FUNDERS.length).toBeGreaterThanOrEqual(26);
    expect(IMPACT_FUNDERS.every((funder) => funder.url.startsWith("https://"))).toBe(true);
    expect(IMPACT_STATUS_ORDER).toEqual(["idea", "design", "submitted", "funded", "running", "closed"]);
  });

  it("filtre les bailleurs par recherche et catégorie", () => {
    expect(filterImpactFunders("unicef", "Toutes").map((item) => item.name)).toContain("UNICEF");
    const rdc = filterImpactFunders("", "RDC");
    expect(rdc.length).toBeGreaterThan(0);
    expect(rdc.every((item) => item.category === "RDC")).toBe(true);
    expect(filterImpactFunders("inexistant-xyz", "Toutes")).toHaveLength(0);
  });
});

describe("AUBAINE IMPACT — calculs de projet", () => {
  it("calcule le budget, les décaissements et les catégories", () => {
    const lines = [
      { id: "1", category: "Équipement", label: "Forages", quantity: 2, unitCost: 5000 },
      { id: "2", category: "Équipement", label: "Pompes", quantity: 3, unitCost: 250 },
      { id: "3", category: "Formation", label: "Ateliers", quantity: 4, unitCost: 100 },
    ];
    expect(impactBudgetTotal(lines)).toBe(11150);
    expect(impactBudgetByCategory(lines)).toEqual([
      { category: "Équipement", amount: 10750 },
      { category: "Formation", amount: 400 },
    ]);
    expect(impactDisbursedTotal([
      { id: "a", date: "2027-01-01", amount: 2000, note: "Tranche 1" },
      { id: "b", date: "2027-02-01", amount: 500, note: "Tranche 2" },
    ])).toBe(2500);
  });

  it("formate les montants même avec une devise inconnue", () => {
    expect(formatImpactAmount(1500, "USD")).toContain("1");
    expect(formatImpactAmount(120, "ZZZ")).toMatch(/120,00\s+ZZZ/);
  });

  it("repère les priorités de financement par mots-clés sans IA", () => {
    const matches = impactPriorityMatches({
      sector: "Eau, hygiène et assainissement (WASH)",
      title: "Eau potable au Nord-Kivu",
      summary: "Forages et hygiène pour les ménages déplacés",
      problem: "Accès insuffisant à l'eau potable",
      context: "",
      idea: "",
    });
    expect(matches).toContain("Accès à l'eau potable");
    expect(matches).toContain("Protection des personnes déplacées");
  });

  it("évalue la préparation d'un dossier", () => {
    const empty = createEmptyImpactProject();
    expect(impactReadiness(empty).score).toBe(0);
    const ready = createEmptyImpactProject({
      title: "Projet eau",
      sector: "Santé publique",
      problem: "Problème documenté avec suffisamment de caractères pour être valide.",
      generalObjective: "Améliorer l'accès à l'eau potable",
      specificObjectives: ["Objectif 1", "Objectif 2"],
      results: ["Résultat 1"],
      activities: [{ activity: "Forer", timeline: "Mois 1-3", indicator: "3 forages" }],
      indicators: ["Nb de forages"],
      budgetLines: [{ id: "l1", category: "Travaux", label: "Forages", quantity: 3, unitCost: 1000 }],
      risks: [{ risk: "Retard", mitigation: "Planning renforcé" }],
      timeline: "12 mois",
      safeguarding: "Mesures de sauvegarde de l'enfance",
      targetFunder: "UNICEF",
    });
    expect(impactReadiness(ready).score).toBe(100);
  });

  it("génère un HTML imprimable et un CSV de budget", () => {
    const project = createEmptyImpactProject({
      title: "Projet test",
      currency: "USD",
      summary: "Résumé",
      budgetLines: [{ id: "l1", category: "Travaux", label: "Forages", quantity: 2, unitCost: 1500 }],
    });
    const html = impactProjectToHtml(project);
    expect(html).toContain("Projet test");
    expect(html).toContain("Aucune candidature");
    const csv = impactBudgetCsv(project);
    expect(csv).toContain("Catégorie");
    expect(csv).toContain("3000");
  });
});

describe("AUBAINE IMPACT — génération IA", () => {
  it("normalise l'entrée du générateur", () => {
    const input = normalizeImpactInput({
      idea: "  Construire des écoles  ",
      budget: "5000,5",
      currency: "eur",
      beneficiariesDirect: -3,
    });
    expect(input.idea).toBe("Construire des écoles");
    expect(input.budget).toBe(5000.5);
    expect(input.currency).toBe("EUR");
    expect(input.beneficiariesDirect).toBe(0);
    expect(input.country).toBe("République démocratique du Congo");
  });

  it("interdit explicitement d'inventer des faits dans l'invite", () => {
    const [system, user] = buildImpactGenerateMessages(normalizeImpactInput({ idea: "Forages d'eau" }));
    expect(system.content).toContain("N'invente jamais de statistiques");
    expect(system.content).toContain("Ne garantis jamais");
    expect(system.content).toContain("Wikipédia:Signs of AI writing");
    expect(user.content).toContain("Forages d'eau");
  });

  it("valide et borne le JSON généré", () => {
    const result = sanitizeGeneratedProject({
      title: "Eau saine",
      summary: "Résumé",
      specificObjectives: ["Objectif A", "Objectif B"],
      activities: [{ activity: "Forer", timeline: "M1", indicator: "3 forages" }],
      risks: [{ risk: "Panne", mitigation: "Maintenance" }],
      budgetLines: [{ category: "Travaux", label: "Forage", quantity: "2", unitCost: "10 000" }],
    });
    expect(result?.title).toBe("Eau saine");
    expect(result?.budgetLines[0].quantity).toBe(2);
    expect(result?.budgetLines[0].unitCost).toBe(0);
    expect(sanitizeGeneratedProject({})).toBeNull();
    expect(sanitizeGeneratedProject("texte")).toBeNull();
  });

  it("produit un brouillon de secours honnête quand l'IA est indisponible", () => {
    const fallback = buildImpactDraftFallback(normalizeImpactInput({
      idea: "Créer une coopérative agricole à Goma",
      sector: "Agriculture et sécurité alimentaire",
      province: "Nord-Kivu",
      budget: 8000,
    }));
    expect(fallback.title).toContain("Créer une coopérative");
    expect(fallback.safeguarding).toContain("mineurs");
    expect(fallback.budgetLines[0].unitCost).toBe(8000);
    expect(fallback.context).toContain("[À compléter]");
  });
});
