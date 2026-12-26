import { describe, expect, it } from "vitest";
import {
  buildProfileSignals,
  hasUsableProfileSignals,
  keywords,
  matchJobToProfile,
  matchTerms,
  normalizeText,
  splitPhrases,
  type ProfileForMatching,
} from "./job-match";

const dataProfile: ProfileForMatching = {
  targetTitles: "Data Manager, Chargé de données",
  headline: "Spécialiste suivi-évaluation",
  skills: "DHIS2, Power BI, SQL",
  sectors: "Santé",
  experience: "Mise en place de tableaux de bord et bases de données de santé.",
};

describe("normalisation et mots-clés", () => {
  it("normalise accents et espaces sans perdre les mots courts utiles", () => {
    expect(normalizeText("  Santé   PUBLIQUE ")).toBe("sante publique");
    expect(keywords("RH, IT, BI et ME — santé communautaire")).toEqual(["rh", "it", "bi", "me", "sante", "communautaire"]);
    expect(keywords("de la pour avec")).toEqual([]);
  });

  it("découpe et déduplique les expressions cibles", () => {
    expect(splitPhrases("Data Manager, data manager; Chargé de données / Analyste")).toEqual([
      "Data Manager", "Chargé de données", "Analyste",
    ]);
    expect(splitPhrases(" , ; ")).toEqual([]);
  });
});

describe("signaux du profil", () => {
  it("extrait les postes, compétences, expériences et secteurs", () => {
    const signals = buildProfileSignals(dataProfile);
    expect(signals.titlePhrases).toEqual([
      ["data", "manager"], ["charge", "donnees"], ["specialiste", "suivi", "evaluation"],
    ]);
    expect(signals.skillTerms).toEqual(expect.arrayContaining(["dhis2", "power", "bi", "sql"]));
    expect(signals.experienceTerms).toEqual(expect.arrayContaining(["tableaux", "bord", "bases", "donnees", "sante"]));
    expect(signals.experienceTerms).not.toContain("mise");
    expect(signals.sectorTerms).toEqual(["sante"]);
  });

  it("ignore les mots de rôle génériques dans l’expérience", () => {
    const signals = buildProfileSignals({
      experience: "Gestion de projet, coordination d’équipe et suivi des activités. Comptabilité générale.",
    });
    expect(signals.experienceTerms).toEqual(["comptabilite", "generale"]);
  });

  it("détecte un profil vide ou exploitable", () => {
    expect(hasUsableProfileSignals({})).toBe(false);
    expect(hasUsableProfileSignals({ targetTitles: "Assistant" })).toBe(true);
    expect(hasUsableProfileSignals({ skills: "SQL" })).toBe(true);
    expect(hasUsableProfileSignals(dataProfile)).toBe(true);
  });
});

describe("correspondance profil / offre", () => {
  const signals = buildProfileSignals(dataProfile);

  it("retient un poste ciblé direct et explique pourquoi", () => {
    const result = matchJobToProfile(signals, {
      title: "Data Manager - DHIS2 (RD Congo)",
      organization: "ONG Exemple",
      location: "Goma",
      summary: "Tableaux de bord Power BI et appui au suivi-évaluation.",
    });
    expect(result.relevant).toBe(true);
    expect(result.phraseMatches).toContain("data manager");
    expect(result.score).toBeGreaterThanOrEqual(50);
    expect(result.reasons[0]).toContain("Poste ciblé : data manager");
    expect(matchTerms(result)).toEqual(expect.arrayContaining(["data", "manager", "dhis2", "power", "bi"]));
  });

  it("rapproche une offre anglophone grâce aux synonymes", () => {
    const result = matchJobToProfile(signals, {
      title: "Data Management Officer",
      organization: "Health NGO",
      summary: "Dashboards and health information systems. SQL reporting.",
    });
    expect(result.relevant).toBe(true);
    expect(result.score).toBeGreaterThanOrEqual(45);
  });

  it("refuse une offre qui ne partage que la ville ou un mot de rôle générique", () => {
    const result = matchJobToProfile(signals, {
      title: "Assistant logistique",
      organization: "ONG Exemple",
      location: "Goma",
      summary: "Gestion de la flotte et des entrepôts.",
    });
    expect(result.relevant).toBe(false);
    expect(result.score).toBe(0);
    expect(result.reasons).toEqual([]);
    expect(matchTerms(result)).toEqual([]);
  });

  it("refuse un profil limité à un mot de rôle sans compétence ni expérience", () => {
    const generic = buildProfileSignals({ targetTitles: "Assistant" });
    const result = matchJobToProfile(generic, {
      title: "Assistant logistique",
      organization: "ONG",
      location: "Goma",
      summary: "Support aux opérations.",
    });
    expect(result.relevant).toBe(false);
  });

  it("retient une offre reconnue par une compétence explicite présente dans le titre", () => {
    const accounting = buildProfileSignals({ skills: "Comptabilité, Excel" });
    const result = matchJobToProfile(accounting, {
      title: "Comptable senior",
      organization: "Entreprise locale",
      summary: "Rapprochements bancaires sur Excel.",
    });
    expect(result.relevant).toBe(true);
    expect(result.skillMatches).toEqual(expect.arrayContaining(["comptabilite", "excel"]));
    expect(result.reasons.join(" ")).toContain("Compétence");
  });

  it("retient une offre quand une seule compétence est confirmée par l’expérience ou le secteur", () => {
    const single = buildProfileSignals({ skills: "SQL", experience: "Bases de données et reporting." });
    const result = matchJobToProfile(single, {
      title: "Chargé de reporting",
      organization: "ONG",
      summary: "Requêtes SQL et production de rapports pour les programmes.",
    });
    expect(result.relevant).toBe(true);
    expect(result.skillMatches).toEqual(["sql"]);
  });

  it("retient une offre sans titre ciblé lorsque plusieurs expériences et le secteur concordent", () => {
    const experienced = buildProfileSignals({
      experience: "Nutrition communautaire, dépistage et vaccination.",
      sectors: "Santé",
      skills: "",
    });
    const result = matchJobToProfile(experienced, {
      title: "Agent de santé communautaire",
      organization: "Centre de santé",
      summary: "Dépistage nutritionnel et campagnes de vaccination.",
    });
    expect(result.relevant).toBe(true);
    expect(result.experienceMatches.length + result.sectorMatches.length).toBeGreaterThanOrEqual(2);
  });

  it("ne retient rien sans signal de profil", () => {
    const empty = buildProfileSignals({});
    const result = matchJobToProfile(empty, { title: "Data Manager", summary: "SQL" });
    expect(result).toEqual({
      relevant: false, score: 0, titleMatches: [], distinctiveTitleMatches: [], phraseMatches: [],
      skillMatches: [], experienceMatches: [], sectorMatches: [], reasons: [],
    });
  });

  it("classe une offre sans correspondance sous le seuil sans la déclarer pertinente", () => {
    const single = buildProfileSignals({ skills: "Excel" });
    const result = matchJobToProfile(single, {
      title: "Chauffeur poids lourd",
      organization: "Transport SARL",
      summary: "Conduite et livraison.",
    });
    expect(result.relevant).toBe(false);
    expect(result.score).toBe(0);
  });
});
