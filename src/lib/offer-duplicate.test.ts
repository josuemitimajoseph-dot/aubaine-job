import { describe, expect, it } from "vitest";
import { canonicalOfferUrl, duplicateOfferMessage, findDuplicateOffer, isAlreadyApplied, normalizeOfferText } from "./offer-duplicate";
import type { ApplicationRecord } from "../types";

const base: ApplicationRecord = {
  id: "a1",
  company: "Médecins du Monde",
  role: "Coordinateur administratif (F/H) - RDC",
  location: "Kinshasa",
  source: "veille locale",
  url: "https://reliefweb.int/job/4241937/support-officer-drc-national?utm_source=test",
  publishedAt: "",
  contractType: "",
  workMode: "",
  salary: "",
  matchScore: 100,
  matchFactors: null,
  disqualifierReason: "",
  status: "confirmation_unverified",
  appliedAt: "2026-12-25",
  jobDescription: "",
  cvVersion: "",
  coverLetter: "Lettre",
  recruiterMessage: "",
  recruiterContact: "",
  followUpAt: "",
  notes: "",
  isDemo: false,
  createdAt: "2026-12-20T00:00:00.000Z",
  updatedAt: "2026-12-25T00:00:00.000Z",
};

describe("détection des candidatures déjà envoyées", () => {
  it("reconnaît la même offre malgré les paramètres de suivi", () => {
    expect(canonicalOfferUrl(base.url)).toBe("https://reliefweb.int/job/4241937/support-officer-drc-national");
    const duplicate = findDuplicateOffer([base], {
      url: "https://reliefweb.int/job/4241937/support-officer-drc-national?utm_source=autre#top",
      company: "Médecins du Monde",
      role: "Coordinateur administratif (F/H) - République Démocratique du Congo",
    });
    expect(duplicate?.id).toBe("a1");
    expect(isAlreadyApplied(duplicate)).toBe(true);
  });

  it("autorise plusieurs postes distincts sur une même annonce multi-offres", () => {
    const multi = findDuplicateOffer([base], {
      url: "https://reliefweb.int/job/4241937/support-officer-drc-national",
      company: "ARPS-RDC",
      role: "Superviseur(e) de ciblage",
    });
    expect(multi).toBeNull();
  });

  it("reconnaît le même couple poste/entreprise avec accents ou ponctuation différents", () => {
    expect(normalizeOfferText("Coordinateur administratif (F/H) - RDC")).toBe("coordinateur administratif f h republique democratique du congo");
    const duplicate = findDuplicateOffer([base], {
      url: "",
      company: "medecins du monde",
      role: "Coordinateur Administratif F/H RDC",
    });
    expect(duplicate?.id).toBe("a1");
    expect(duplicateOfferMessage(duplicate!)).toContain("déjà postulé");
  });

  it("ne bloque pas une offre réellement différente", () => {
    expect(findDuplicateOffer([base], {
      url: "https://reliefweb.int/job/999/autre-offre",
      company: "PAM",
      role: "Assistant logistique",
    })).toBeNull();
  });
});
