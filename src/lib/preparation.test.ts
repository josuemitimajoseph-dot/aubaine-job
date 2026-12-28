import { describe, expect, it } from "vitest";
import type { PreparationKit } from "../types";
import { joinInterviewColumn, parsePreparationKit, serializePreparation, splitInterviewColumn } from "./preparation";

const kit: PreparationKit = {
  humanized: { summary: "Résumé naturel", coverLetter: "Lettre naturelle" },
  interview: {
    pitch: "Je suis analyste.",
    qa: [{ question: "Présentez-vous", answer: "Je suis…" }],
    questionsToAsk: ["Quelle est l’équipe ?"],
  },
  hiringTest: {
    tests: [{ name: "Logique", description: "Séquences", examples: ["1,2,4 → ?"] }],
    tips: ["30 min par jour"],
  },
  updatedAt: "2026-12-02T10:00:00.000Z",
};

describe("serializePreparation / parsePreparationKit", () => {
  it("fait un aller-retour complet du kit", () => {
    const stored = serializePreparation(kit);
    expect(stored).toHaveLength(1);
    const marker = stored[0] as Record<string, unknown>;
    expect(marker.__preparation).toBeTruthy();
    const restored = parsePreparationKit(marker.__preparation);
    expect(restored?.humanized?.summary).toBe("Résumé naturel");
    expect(restored?.interview?.qa[0].question).toBe("Présentez-vous");
    expect(restored?.hiringTest?.tests[0].name).toBe("Logique");
    expect(restored?.updatedAt).toBe("2026-12-02T10:00:00.000Z");
  });

  it("nettoie les tics d'écriture IA d'un kit déjà stocké", () => {
    const restored = parsePreparationKit({
      updatedAt: "2026-12-02T10:00:00.000Z",
      humanized: { summary: "Il convient de noter que ce profil crucial est fiable.", coverLetter: "" },
    });
    expect(restored?.humanized?.summary).toBe("Ce profil important est fiable.");
  });

  it("renvoie un tableau vide sans kit", () => {
    expect(serializePreparation(undefined)).toEqual([]);
    expect(serializePreparation({ updatedAt: "" })).toEqual([]);
  });

  it("refuse un kit vide ou invalide", () => {
    expect(parsePreparationKit({ updatedAt: "x" })).toBeUndefined();
    expect(parsePreparationKit(null)).toBeUndefined();
    expect(parsePreparationKit("texte")).toBeUndefined();
  });
});

describe("splitInterviewColumn / joinInterviewColumn", () => {
  it("sépare les questions en chaînes du kit en objet", () => {
    const column = ["Question A", "Question B", ...serializePreparation(kit)];
    const { questions, preparation } = splitInterviewColumn(column);
    expect(questions).toEqual(["Question A", "Question B"]);
    expect(preparation?.interview?.pitch).toBe("Je suis analyste.");
  });

  it("gère un ancien tableau uniquement en chaînes", () => {
    const { questions, preparation } = splitInterviewColumn(["Seule question"]);
    expect(questions).toEqual(["Seule question"]);
    expect(preparation).toBeUndefined();
  });

  it("reconstruit un tableau compatible", () => {
    const joined = joinInterviewColumn(["Q1", "Q2"], kit);
    expect(joined[0]).toBe("Q1");
    expect(joined[1]).toBe("Q2");
    expect(joined).toHaveLength(3);
    const roundTrip = splitInterviewColumn(joined);
    expect(roundTrip.questions).toEqual(["Q1", "Q2"]);
    expect(roundTrip.preparation?.hiringTest?.tips).toEqual(["30 min par jour"]);
  });

  it("tolère un contenu corrompu", () => {
    expect(splitInterviewColumn(null).questions).toEqual([]);
    expect(splitInterviewColumn([42, null, "  "]).questions).toEqual([]);
  });
});
