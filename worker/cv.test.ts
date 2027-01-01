import { describe, expect, it } from "vitest";
import { detectAiWriting } from "../src/lib/ai-writing";
import {
  buildCompactCvAdaptationMessages,
  buildCvAdaptationMessages,
  buildCvImportMessages,
  buildFallbackAdaptation,
  salvageAdaptationResult,
  sanitizeAdaptationResult,
  sanitizeCvText,
  sanitizeImportResult,
} from "./cv";

describe("sanitizeCvText", () => {
  it("nettoie et borne le texte du CV", () => {
    const result = sanitizeCvText("  Expérience\u0000\n\n\n\nDéveloppeur   web  ");
    expect(result).toBe("Expérience\n\nDéveloppeur web");
    expect(sanitizeCvText("a".repeat(40_000))).toHaveLength(30_000);
  });
});

describe("sanitizeImportResult", () => {
  it("accepte un profil structuré et limite chaque champ", () => {
    const result = sanitizeImportResult({
      profile: {
        fullName: "  Grâce  Mukendi ",
        experience: "x".repeat(10_000),
        education: "Licence informatique",
        certifications: "Certificat de gestion de projet — 2025",
        otherQualifications: "Permis B",
        skills: "Excel, SQL",
        languages: "Français, Swahili",
      },
      cvText: "CV complet",
    });
    expect(result?.profile.fullName).toBe("Grâce Mukendi");
    expect(result?.profile.experience).toHaveLength(8000);
    expect(result?.profile.skills).toBe("Excel, SQL");
    expect(result?.profile.certifications).toBe("Certificat de gestion de projet — 2025");
    expect(result?.profile.otherQualifications).toBe("Permis B");
    expect(result?.cvText).toBe("CV complet");
  });

  it("rejette un résultat vide ou sans profil", () => {
    expect(sanitizeImportResult(null)).toBeNull();
    expect(sanitizeImportResult({ profile: {} })).toBeNull();
    expect(sanitizeImportResult({ cvText: "texte" })).toBeNull();
  });

  it("déduit le texte du CV depuis l’expérience quand il manque", () => {
    const result = sanitizeImportResult({
      profile: { fullName: "Candidat", experience: "Expérience détaillée" },
    });
    expect(result?.cvText).toBe("Expérience détaillée");
  });
});

describe("sanitizeAdaptationResult", () => {
  it("limite la lettre et les questions d’entretien", () => {
    const result = sanitizeAdaptationResult({
      headline: "Chargé de projet",
      coverLetter: "y".repeat(6000),
      interviewQuestions: Array.from({ length: 20 }, (_, index) => `Question ${index}`),
    });
    expect(result?.headline).toBe("Chargé de projet");
    expect(result?.coverLetter).toHaveLength(4500);
    expect(result?.interviewQuestions).toHaveLength(10);
  });

  it("rejette une réponse sans contenu utile", () => {
    expect(sanitizeAdaptationResult({})).toBeNull();
    expect(sanitizeAdaptationResult("texte")).toBeNull();
  });

  it("nettoie les tics d'écriture IA sans altérer les faits ni l'identité", () => {
    const result = sanitizeAdaptationResult({
      headline: "Analyste de données — OMS | 2023 — 2025",
      summary: "Il convient de noter que ce profil crucial joue un rôle clé dans la qualité des données.",
      coverLetter: "Je me permets de vous adresser ma candidature. Non seulement j'utilise DHIS2, mais aussi Kobo.",
    });
    expect(result?.headline).toBe("Analyste de données — OMS | 2023 — 2025");
    expect(result?.summary).not.toContain("Il convient de noter");
    expect(result?.summary).toContain("important");
    expect(result?.coverLetter).toContain("Je vous adresse ma candidature");
    // Les parallélismes négatifs sont signalés par l'audit plutôt que réécrits automatiquement.
    expect(detectAiWriting(result?.coverLetter ?? "").counts.parallelism).toBeGreaterThanOrEqual(1);
  });
});

describe("invites CV", () => {
  it("interdit explicitement d'inventer des faits et les tics d'écriture IA", () => {
    const [system, user] = buildCvImportMessages({ text: "CV de test", hasPdf: false });
    expect(system.role).toBe("system");
    expect(system.content).toContain("N'invente aucune information");
    expect(system.content).toContain("Wikipédia:Signs of AI writing");
    expect(system.content).toContain('"certifications"');
    expect(user.content).toContain("CV de test");
  });

  it("transmet le profil, le CV et l'offre pour l'adaptation", () => {
    const [system, user] = buildCvAdaptationMessages({
      profile: { fullName: "Grâce", skills: "Excel" },
      cvText: "Expérience vérifiée",
      job: { title: "Chargé de projet", company: "Entreprise A", description: "Missions" },
    });
    expect(system.content).toContain("Wikipédia:Signs of AI writing");
    const payload = JSON.parse(user.content) as Record<string, Record<string, string>>;
    expect(payload.profil.fullName).toBe("Grâce");
    expect(payload.cv).toBe("Expérience vérifiée");
    expect(payload.offre.titre).toBe("Chargé de projet");
    expect(payload.offre.description).toBe("Missions");
  });

  it("propose une invite compacte de secours", () => {
    const [system, user] = buildCompactCvAdaptationMessages({
      profile: { fullName: "Grâce" },
      cvText: "x".repeat(20_000),
      job: { title: "Data", description: "y".repeat(12_000) },
    });
    expect(system.content).toContain("JSON valide");
    const payload = JSON.parse(user.content) as { cv: string; offre: { description: string } };
    expect(payload.cv.length).toBeLessThanOrEqual(9000);
    expect(payload.offre.description.length).toBeLessThanOrEqual(5000);
  });
});

describe("robustesse de l'adaptation CV", () => {
  const input = {
    profile: { fullName: "Grâce Mukendi", headline: "Analyste de données", skills: "Excel, SQL", education: "Licence informatique" },
    cvText: "Expérience professionnelle : analyste de données depuis 2022. Compétences : Excel, SQL, DHIS2.",
    job: { title: "Chargé de données", company: "ONG Exemple", description: "Suivi-évaluation et tableaux de bord." },
  };

  it("récupère les champs complets d'un JSON tronqué", () => {
    const truncated = '{"headline":"Analyste de données","summary":"Profil vérifié","coverLetter":"Madame, Monsieur, je vous adresse ma candidature pour le poste.","interviewQuestions":["Question 1 — réponse","Question 2';
    const result = salvageAdaptationResult(truncated);
    expect(result?.headline).toBe("Analyste de données");
    expect(result?.coverLetter).toContain("candidature");
    expect(result?.interviewQuestions).toEqual(["Question 1 — réponse"]);
  });

  it("retourne null si rien d'exploitable n'est présent", () => {
    expect(salvageAdaptationResult("")).toBeNull();
    expect(salvageAdaptationResult("texte sans champ")).toBeNull();
  });

  it("construit une adaptation de secours avec les seuls faits du profil et du CV", () => {
    const result = buildFallbackAdaptation(input);
    expect(result.headline).toBe("Analyste de données");
    expect(result.coverLetter).toContain("Chargé de données");
    expect(result.coverLetter).toContain("ONG Exemple");
    expect(result.coverLetter).toContain("Grâce Mukendi");
    expect(result.interviewQuestions.length).toBeGreaterThan(0);
    // Ne doit jamais fabriquer de chiffre d'expérience ni de diplôme absent.
    expect(result.education).toBe("Licence informatique");
  });
});
