import { describe, expect, it } from "vitest";
import { buildSearchPlan, findCountry, inferDomains } from "./search-plan";

describe("pays et localisation", () => {
  it("reconnaît la RDC par son nom ou ses villes", () => {
    expect(findCountry("Kinshasa, RDC")).toEqual({ slug: "rd-congo", label: "RD Congo", isDrc: true });
    expect(findCountry("Goma")).toEqual({ slug: "rd-congo", label: "RD Congo", isDrc: true });
    expect(findCountry("République démocratique du Congo")).toEqual({ slug: "rd-congo", label: "RD Congo", isDrc: true });
  });

  it("distingue les pays proches et reconnaît d’autres communautés", () => {
    expect(findCountry("Congo-Brazzaville")?.slug).toBe("congo");
    expect(findCountry("Nigeria")?.slug).toBe("nigeria");
    expect(findCountry("Niger")?.slug).toBe("niger");
    expect(findCountry("Côte d’Ivoire")?.slug).toBe("cote-d-ivoire");
    expect(findCountry("Londres")?.slug).toBe("royaume-uni");
    expect(findCountry("Lyon, France")?.slug).toBe("france");
  });

  it("retourne null pour un lieu vide ou inconnu", () => {
    expect(findCountry("")).toBeNull();
    expect(findCountry("Ville imaginaire")).toBeNull();
  });
});

describe("plan de recherche approfondie", () => {
  const profile = {
    targetTitles: "Data Manager, Chargé de données, Analyste données",
    headline: "Spécialiste suivi-évaluation",
    skills: "DHIS2, Power BI, SQL",
    sectors: "Santé",
    experience: "Tableaux de bord et bases de données de santé.",
  };

  it("dérive des requêtes ciblées du profil et du pays", () => {
    const plan = buildSearchPlan(profile, "Bukavu, RDC");
    expect(plan.titles).toEqual(["Data Manager", "Chargé de données", "Analyste données"]);
    expect(plan.country).toEqual({ slug: "rd-congo", label: "RD Congo", isDrc: true });
    expect(plan.locationTerms).toEqual(["Bukavu", "RDC"]);
    expect(plan.reliefQueries.slice(0, 2)).toEqual(["Data Manager Bukavu", "Chargé de données Bukavu"]);
    expect(plan.reliefQueries.length).toBeLessThanOrEqual(4);
    expect(plan.keywords).toEqual(expect.arrayContaining(["data", "donnees", "dhis2", "power", "sql"]));
    expect(plan.emploiCdKeywords.length).toBeLessThanOrEqual(2);
    expect(plan.emploiCdKeywords).not.toContain("manager");
    expect(plan.domains).toEqual(["suivi-evaluation", "sante-nutrition"]);
    expect(plan.queries).toEqual(expect.arrayContaining([
      "Data Manager Bukavu",
      "humanitairejobs RD Congo",
      "humanitairejobs suivi-évaluation & données",
    ]));
  });

  it("ajoute le titre professionnel quand peu de postes sont saisis", () => {
    const plan = buildSearchPlan({ ...profile, targetTitles: "Data Manager", headline: "Spécialiste suivi-évaluation" }, "Goma, RDC");
    expect(plan.titles).toEqual(["Data Manager", "Spécialiste suivi-évaluation"]);
    expect(plan.reliefQueries).toEqual(expect.arrayContaining(["Data Manager Goma", "Spécialiste suivi-évaluation Goma"]));
  });

  it("s’appuie sur les compétences si aucun poste n’est précisé", () => {
    const plan = buildSearchPlan({ skills: "Comptabilité, Excel, Paie", sectors: "Finance" }, "Kinshasa, RDC");
    expect(plan.titles).toEqual([]);
    expect(plan.reliefQueries).toEqual(["Comptabilité Kinshasa", "Excel Kinshasa", "Paie Kinshasa"]);
    expect(plan.emploiCdKeywords).toEqual(["comptabilite", "excel"]);
    expect(plan.domains).toEqual(["finances-rh-administration"]);
  });

  it("propose un repli mondial quand aucun pays n’est reconnu", () => {
    const plan = buildSearchPlan({ targetTitles: "Chauffeur" }, "Ville imaginaire");
    expect(plan.country).toBeNull();
    expect(plan.queries).toContain("humanitairejobs international");
    expect(plan.reliefQueries).toEqual(["Chauffeur Ville imaginaire"]);
  });

  it("utilise le pays comme repli quand le profil ne contient qu’un lieu", () => {
    const plan = buildSearchPlan({}, "Dakar, Sénégal");
    expect(plan.country?.slug).toBe("senegal");
    expect(plan.reliefQueries).toEqual(["Dakar Sénégal"]);
    expect(plan.emploiCdKeywords).toEqual([]);
    expect(plan.domains).toEqual([]);
  });

  it("ne dépasse jamais deux domaines et les classe par pertinence", () => {
    expect(inferDomains({ skills: "Logistique, achats, transport, comptabilité, budget" })).toEqual([
      "logistique", "finances-rh-administration",
    ]);
    expect(inferDomains({ skills: "Word" })).toEqual([]);
  });
});
