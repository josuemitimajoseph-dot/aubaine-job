import { afterEach, describe, expect, it, vi } from "vitest";
import {
  EMPTY_ORGANIZATION_OFFER,
  orgOfferToApplication,
  orgOfferToDiscoveredJob,
  organizationKindLabel,
  validateOrganizationOffer,
  type OrganizationOffer,
  type OrganizationOfferInput,
} from "./org-offers";

const validInput: OrganizationOfferInput = {
  title: "Expert SIG / Cartographie",
  organization: "ONG Exemple",
  organizationKind: "ngo",
  location: "Goma, RDC",
  sector: "Suivi-évaluation",
  contractType: "CDD",
  workMode: "Hybride",
  description: "Mise en place d’un système d’information géographique pour le suivi des projets.",
  applyUrl: "https://exemple-ong.org/carrieres/sig",
  applyEmail: "",
  closingAt: "2027-01-31",
};

const offer: OrganizationOffer = {
  ...validInput,
  id: "offre-1",
  publishedAt: "2026-12-26T09:00:00.000Z",
  mine: true,
};

describe("validation des offres des organisations", () => {
  it("accepte et nettoie une offre complète", () => {
    const result = validateOrganizationOffer({
      ...validInput,
      title: "  Expert SIG  ",
      description: `  ${validInput.description}\r\nSuite.  `,
    }, "2026-12-26");
    expect(result.valid).toBe(true);
    expect(result.errors).toEqual([]);
    expect(result.value).toMatchObject({
      title: "Expert SIG",
      organization: "ONG Exemple",
      organizationKind: "ngo",
      closingAt: "2027-01-31",
    });
    expect(result.value?.description).not.toContain("\r");
  });

  it("accepte une offre sans date limite ni lien mais avec un e-mail", () => {
    const result = validateOrganizationOffer({
      ...validInput,
      applyUrl: "",
      applyEmail: "recrutement@exemple-ong.org",
      closingAt: "",
      sector: "",
    }, "2026-12-26");
    expect(result.valid).toBe(true);
  });

  it("refuse les champs obligatoires manquants ou trop courts", () => {
    const result = validateOrganizationOffer({ ...EMPTY_ORGANIZATION_OFFER, organizationKind: "inconnu" }, "2026-12-26");
    expect(result.valid).toBe(false);
    expect(result.errors.join(" ")).toContain("intitulé");
    expect(result.errors.join(" ")).toContain("organisation");
    expect(result.errors.join(" ")).toContain("Type d’organisation invalide");
    expect(result.errors.join(" ")).toContain("ville ou le pays");
    expect(result.errors.join(" ")).toContain("description");
    expect(result.errors.join(" ")).toContain("lien ou une adresse e-mail");
    expect(result.value).toBeUndefined();
  });

  it("refuse les liens, e-mails et dates invalides", () => {
    expect(validateOrganizationOffer({ ...validInput, applyUrl: "javascript:alert(1)" }, "2026-12-26").errors.join(" "))
      .toContain("lien de candidature");
    expect(validateOrganizationOffer({ ...validInput, applyUrl: "https://localhost" }, "2026-12-26").valid).toBe(false);
    expect(validateOrganizationOffer({ ...validInput, applyUrl: "", applyEmail: "pas-un-email" }, "2026-12-26").errors.join(" "))
      .toContain("e-mail");
    expect(validateOrganizationOffer({ ...validInput, closingAt: "2026-13-40" }, "2026-12-26").errors.join(" "))
      .toContain("date limite");
    expect(validateOrganizationOffer({ ...validInput, closingAt: "2026-12-25" }, "2026-12-26").errors.join(" "))
      .toContain("déjà passée");
    expect(validateOrganizationOffer({ ...validInput, closingAt: "2027-02-30" }, "2026-12-26").valid).toBe(false);
  });

  it("refuse les valeurs trop longues", () => {
    const result = validateOrganizationOffer({
      ...validInput,
      title: "x".repeat(141),
      organization: "x".repeat(121),
      location: "x".repeat(121),
      sector: "x".repeat(81),
      contractType: "x".repeat(41),
      description: "x".repeat(3001),
      applyUrl: `https://exemple.org/${"x".repeat(500)}`,
      applyEmail: `${"x".repeat(160)}@exemple.org`,
    }, "2026-12-26");
    expect(result.valid).toBe(false);
    expect(result.errors.length).toBeGreaterThanOrEqual(6);
  });

  it("expose un modèle vide et un libellé de repli", () => {
    expect(validateOrganizationOffer(EMPTY_ORGANIZATION_OFFER, "2026-12-26").valid).toBe(false);
    expect(organizationKindLabel("company")).toBe("Entreprise");
    expect(organizationKindLabel("community")).toBe("Communauté / groupe local");
    expect(organizationKindLabel("inconnu")).toBe("Organisation");
  });
});

describe("conversion des offres des organisations", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("produit une offre découvrable sans coordonnées privées", () => {
    const job = orgOfferToDiscoveredJob(offer);
    expect(job).toMatchObject({
      title: "Expert SIG / Cartographie",
      url: "https://exemple-ong.org/carrieres/sig",
      organization: "ONG Exemple",
      location: "Goma, RDC",
      publishedAt: "2026-12-26",
      closingAt: "2027-01-31",
      summary: validInput.description,
      source: "Organisations AUBAINE",
    });
    expect(job).not.toHaveProperty("mine");
    const mailOnly = orgOfferToDiscoveredJob({ ...offer, applyUrl: "", applyEmail: "rh@exemple.org" });
    expect(mailOnly.url).toBe("mailto:rh@exemple.org");
  });

  it("crée une fiche de suivi à relire sans envoi", () => {
    vi.stubGlobal("crypto", { randomUUID: () => "uuid-offre" });
    const application = orgOfferToApplication(offer);
    expect(application).toMatchObject({
      id: "uuid-offre",
      company: "ONG Exemple",
      role: "Expert SIG / Cartographie",
      location: "Goma, RDC",
      url: "https://exemple-ong.org/carrieres/sig",
      status: "discovered",
      contractType: "CDD",
      workMode: "Hybride",
      recruiterContact: "",
      isDemo: false,
    });
    expect(application.source).toBe("Organisations AUBAINE · ONG / organisation internationale");
    expect(application.createdAt).toBe(application.updatedAt);
    expect(application.notes).toContain("Échéance annoncée : 2027-01-31");
    expect(application.notes).toContain("Aucune candidature envoyée");
    const withoutDate = orgOfferToApplication({ ...offer, closingAt: "" });
    expect(withoutDate.notes).toContain("à vérifier auprès de l’organisation");
  });
});
