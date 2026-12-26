import { describe, expect, it } from "vitest";
import { blankApplication, hasDraftContent } from "./application-record";
import type { ApplicationRecord } from "../types";

describe("blankApplication", () => {
  it("crée un dossier vide avec un horodatage unique et déterministe", () => {
    const record = blankApplication();
    expect(record.company).toBe("");
    expect(record.role).toBe("");
    expect(record.status).toBe("discovered");
    expect(record.isDemo).toBe(false);
    expect(record.createdAt).toBe(record.updatedAt);
    expect(record.id).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("génère deux identifiants distincts", () => {
    expect(blankApplication().id).not.toBe(blankApplication().id);
  });
});

describe("hasDraftContent", () => {
  const base = (): ApplicationRecord => ({ ...blankApplication(), createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z" });

  it("détecte les statuts de brouillon", () => {
    expect(hasDraftContent({ ...base(), status: "prepared" })).toBe(true);
    expect(hasDraftContent({ ...base(), status: "awaiting_approval" })).toBe(true);
  });

  it("détecte un contenu de brouillon même sans statut dédié", () => {
    expect(hasDraftContent({ ...base(), status: "analyzed", coverLetter: "Bonjour" })).toBe(true);
    expect(hasDraftContent({ ...base(), status: "analyzed", recruiterMessage: "Message" })).toBe(true);
  });

  it("ignore un dossier sans contenu ni statut de brouillon", () => {
    expect(hasDraftContent({ ...base(), status: "discovered" })).toBe(false);
    expect(hasDraftContent({ ...base(), status: "submitted", coverLetter: "  " })).toBe(false);
  });
});
