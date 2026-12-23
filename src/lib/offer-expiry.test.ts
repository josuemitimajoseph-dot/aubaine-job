import { describe, expect, it } from "vitest";
import type { ApplicationRecord } from "../types";
import {
  expiredApplications,
  extractDeadlineFromNotes,
  offerDeadlineIso,
  offerExpiryInfo,
  parseOfferDeadline,
  writeDeadlineToNotes,
} from "./offer-expiry";

function record(notes: string): ApplicationRecord {
  return {
    id: "a1",
    company: "Entreprise",
    role: "Analyste",
    location: "Kinshasa",
    source: "Site",
    url: "",
    publishedAt: "2026-11-01",
    contractType: "",
    workMode: "",
    salary: "",
    matchScore: null,
    matchFactors: null,
    disqualifierReason: "",
    status: "discovered",
    appliedAt: "",
    jobDescription: "",
    cvVersion: "",
    coverLetter: "",
    recruiterMessage: "",
    recruiterContact: "",
    followUpAt: "",
    notes,
    isDemo: false,
    createdAt: "2026-11-01T00:00:00.000Z",
    updatedAt: "2026-11-01T00:00:00.000Z",
  };
}

describe("offer-expiry", () => {
  it("lit les dates ISO, françaises et anglaises", () => {
    expect(parseOfferDeadline("2026-12-31")).toBe(new Date(2026, 11, 31, 23, 59, 59, 999).getTime());
    expect(parseOfferDeadline("31/12/2026")).toBe(new Date(2026, 11, 31, 23, 59, 59, 999).getTime());
    expect(parseOfferDeadline("31 décembre 2026")).toBe(new Date(2026, 11, 31, 23, 59, 59, 999).getTime());
    expect(parseOfferDeadline("December 31, 2026")).toBe(new Date(2026, 11, 31, 23, 59, 59, 999).getTime());
    expect(parseOfferDeadline("à vérifier sur le site source")).toBeNull();
  });

  it("retrouve l’échéance annoncée par la recherche d’offres", () => {
    const notes = "Échéance annoncée : 2026-12-22. Vérifier la description complète.";
    expect(extractDeadlineFromNotes(notes)).toBe(new Date(2026, 11, 22, 23, 59, 59, 999).getTime());
  });

  it("considère une offre active jusqu’à la fin de sa date limite", () => {
    const item = record("Échéance : 2026-12-06");
    const endOfDay = new Date(2026, 11, 6, 18, 0, 0).getTime();
    expect(offerExpiryInfo(item, endOfDay)).toEqual({ expired: false, deadline: expect.any(Number), daysLeft: 0 });
    expect(offerExpiryInfo(item, new Date(2026, 11, 7, 8, 0, 0).getTime()).expired).toBe(true);
  });

  it("n’expire jamais une offre sans date limite connue", () => {
    const item = record("À vérifier sur le site source.");
    expect(offerExpiryInfo(item, Date.now())).toEqual({ expired: false, deadline: null, daysLeft: null });
  });

  it("filtre uniquement les offres réellement dépassées", () => {
    const expired = record("Échéance : 2026-12-01");
    const active = record("Échéance : 2026-12-31");
    const unknown = record("Sans échéance");
    const now = new Date(2026, 11, 6, 12, 0, 0).getTime();
    expect(expiredApplications([expired, active, unknown], now).map((item) => item.id)).toEqual(["a1"]);
  });

  it("remplace l’ancienne échéance sans perdre les autres notes", () => {
    const notes = "Échéance annoncée : 2026-12-22\nAppeler le recruteur.\nÉchéance : 2026-12-24";
    expect(writeDeadlineToNotes(notes, "2027-01-15")).toBe("Échéance : 2027-01-15\nAppeler le recruteur.");
    expect(writeDeadlineToNotes(notes, "")).toBe("Appeler le recruteur.");
  });

  it("expose la date limite dans un format de champ date", () => {
    expect(offerDeadlineIso(record("Échéance : 2026-12-22"))).toBe("2026-12-22");
    expect(offerDeadlineIso(record("Sans échéance"))).toBe("");
  });
});
