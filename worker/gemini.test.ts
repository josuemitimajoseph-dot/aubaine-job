import { describe, expect, it } from "vitest";
import {
  buildGeminiPayload,
  classifyGeminiFailure,
  extractGeminiText,
  isDailyQuotaExceeded,
} from "./gemini";

describe("buildGeminiPayload", () => {
  it("place le message système dans systemInstruction", () => {
    const payload = buildGeminiPayload([
      { role: "system", content: "Règles strictes" },
      { role: "user", content: "{\"champs\":[]}" },
    ]);
    expect(payload.systemInstruction?.parts[0].text).toBe("Règles strictes");
    expect(payload.contents).toEqual([{ role: "user", parts: [{ text: "{\"champs\":[]}" }] }]);
    expect(payload.generationConfig.responseMimeType).toBe("application/json");
  });

  it("traduit le rôle assistant en model", () => {
    const payload = buildGeminiPayload([
      { role: "user", content: "Bonjour" },
      { role: "assistant", content: "Bonjour !" },
    ]);
    expect(payload.contents.map((item) => item.role)).toEqual(["user", "model"]);
    expect(payload.systemInstruction).toBeUndefined();
  });

  it("fournit toujours un contenu utilisateur", () => {
    const payload = buildGeminiPayload([]);
    expect(payload.contents).toHaveLength(1);
    expect(payload.contents[0].role).toBe("user");
  });
});

describe("extractGeminiText", () => {
  it("concatène les parties de la première réponse", () => {
    const payload = {
      candidates: [{ content: { parts: [{ text: "{\"answers\":" }, { text: "[]}" }] } }],
    };
    expect(extractGeminiText(payload)).toBe("{\"answers\":[]}");
  });

  it("retourne une chaîne vide si la réponse est bloquée", () => {
    expect(extractGeminiText({ promptFeedback: { blockReason: "SAFETY" } })).toBe("");
    expect(extractGeminiText(null)).toBe("");
    expect(extractGeminiText({ candidates: [] })).toBe("");
  });
});

describe("classifyGeminiFailure", () => {
  it("classe les surcharges comme temporaires", () => {
    expect(classifyGeminiFailure(429)).toBe("unavailable");
    expect(classifyGeminiFailure(503)).toBe("unavailable");
    expect(classifyGeminiFailure(500)).toBe("unavailable");
  });

  it("classe les erreurs de clé ou de modèle comme définitives", () => {
    expect(classifyGeminiFailure(400)).toBe("fatal");
    expect(classifyGeminiFailure(403)).toBe("fatal");
    expect(classifyGeminiFailure(404)).toBe("fatal");
  });
});

describe("isDailyQuotaExceeded", () => {
  it("détecte le quota gratuit à zéro", () => {
    expect(
      isDailyQuotaExceeded(429, "Quota exceeded ... limit: 0, model: gemini-3.1-pro ... Free Tier"),
    ).toBe(true);
    expect(isDailyQuotaExceeded(503, "high demand")).toBe(false);
    expect(isDailyQuotaExceeded(429, "requests per minute exceeded")).toBe(false);
  });
});
