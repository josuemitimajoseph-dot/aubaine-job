import { describe, expect, it } from "vitest";
import {
  buildPreparationMessages,
  normalizePreparationKind,
  sanitizeHumanizedDocuments,
  sanitizeHiringTestPreparation,
  sanitizeInterviewPreparation,
} from "./preparation";

describe("normalizePreparationKind", () => {
  it("accepte les trois types valides", () => {
    expect(normalizePreparationKind("humanize")).toBe("humanize");
    expect(normalizePreparationKind("interview")).toBe("interview");
    expect(normalizePreparationKind("hiring_test")).toBe("hiring_test");
  });

  it("dégrade toute valeur inconnue vers humanize", () => {
    expect(normalizePreparationKind("evil")).toBe("humanize");
    expect(normalizePreparationKind(undefined)).toBe("humanize");
    expect(normalizePreparationKind(42)).toBe("humanize");
  });
});

describe("sanitizeHumanizedDocuments", () => {
  it("nettoie les champs", () => {
    const result = sanitizeHumanizedDocuments({
      summary: "  Résumé   naturel  ",
      coverLetter: "Lettre\n\n\nfluide",
    });
    expect(result?.summary).toBe("Résumé naturel");
    expect(result?.coverLetter).toBe("Lettre\n\nfluide");
  });

  it("nettoie les tics d'écriture IA des documents humanisés", () => {
    const result = sanitizeHumanizedDocuments({
      summary: "Il convient de noter que cette expérience est cruciale.",
      coverLetter: "Je me permets de vous adresser ma candidature — une synergie avec vos besoins.",
    });
    expect(result?.summary).toBe("Cette expérience est importante.");
    expect(result?.coverLetter).toContain("Je vous adresse ma candidature");
    expect(result?.coverLetter).not.toContain("synergie");
  });

  it("refuse une réponse vide ou invalide", () => {
    expect(sanitizeHumanizedDocuments({})).toBeNull();
    expect(sanitizeHumanizedDocuments("texte")).toBeNull();
    expect(sanitizeHumanizedDocuments(null)).toBeNull();
  });
});

describe("sanitizeInterviewPreparation", () => {
  it("conserve le pitch, les questions réponses et les questions à poser", () => {
    const result = sanitizeInterviewPreparation({
      pitch: "Bonjour, je suis data analyst.",
      qa: [
        { question: "Présentez-vous", answer: "Je suis…" },
        { question: "", answer: "invalide" },
        "hors format",
      ],
      questionsToAsk: ["Quelle est l'équipe ?", 12, ""],
    });
    expect(result?.pitch).toContain("data analyst");
    expect(result?.qa).toHaveLength(1);
    expect(result?.qa[0].question).toBe("Présentez-vous");
    expect(result?.questionsToAsk).toEqual(["Quelle est l'équipe ?"]);
  });

  it("refuse une réponse sans pitch ni questions", () => {
    expect(sanitizeInterviewPreparation({ qa: [] })).toBeNull();
    expect(sanitizeInterviewPreparation({})).toBeNull();
  });
});

describe("sanitizeHiringTestPreparation", () => {
  it("conserve les tests valides et les conseils", () => {
    const result = sanitizeHiringTestPreparation({
      tests: [
        { name: "Test logique", description: "Séquences de nombres", examples: ["1,2,4,8 → ?"] },
        { name: "", description: "invalide" },
      ],
      tips: ["Entraînez-vous 30 min par jour.", false],
    });
    expect(result?.tests).toHaveLength(1);
    expect(result?.tests[0].name).toBe("Test logique");
    expect(result?.tests[0].examples).toEqual(["1,2,4,8 → ?"]);
    expect(result?.tips).toEqual(["Entraînez-vous 30 min par jour."]);
  });

  it("refuse une réponse sans test valide", () => {
    expect(sanitizeHiringTestPreparation({ tests: [] })).toBeNull();
    expect(sanitizeHiringTestPreparation(undefined)).toBeNull();
  });
});

describe("buildPreparationMessages", () => {
  const base = {
    profile: { fullName: "Jean", experience: "Analyste 3 ans" },
    cvText: "CV de Jean",
    job: { title: "Data Analyst", company: "OMS", description: "Analyse de données" },
  };

  it("inclut les documents actuels uniquement pour l'humanisation", () => {
    const humanize = buildPreparationMessages({
      ...base,
      kind: "humanize",
      current: { summary: "Ancien résumé", coverLetter: "Ancienne lettre" },
    });
    expect(humanize[0].role).toBe("system");
    expect(humanize[0].content).toContain("JSON");
    expect(humanize[1].content).toContain("documentsActuels");
    expect(humanize[1].content).toContain("Ancienne lettre");

    const interview = buildPreparationMessages({ ...base, kind: "interview" });
    expect(interview[1].content).not.toContain("documentsActuels");
    expect(interview[0].content).toContain("pitch");
  });

  it("injecte les règles de style humain dans les trois prompts", () => {
    for (const kind of ["humanize", "interview", "hiring_test"] as const) {
      expect(buildPreparationMessages({ ...base, kind })[0].content).toContain("Wikipédia:Signs of AI writing");
    }
  });

  it("propose un prompt spécifique aux tests d'embauche", () => {
    const messages = buildPreparationMessages({ ...base, kind: "hiring_test" });
    expect(messages[0].content).toContain("tests d'embauche");
    expect(messages[1].content).toContain("Data Analyst");
  });
});
