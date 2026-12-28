import { describe, expect, it, vi } from "vitest";
import { atsKeywords, buildAtsDossier, createAtsPack, createAtsZip } from "./ats-export";

// JSZip sous Node ne lit pas les Blob : le générateur DOCX est simulé par des octets.
vi.mock("docx", () => {
  class FakeDocument {
    constructor(public options: unknown) {}
  }
  class FakeParagraph {
    constructor(public options: unknown) {}
  }
  class FakeTextRun {
    constructor(public options: unknown) {}
  }
  return {
    Document: FakeDocument,
    Paragraph: FakeParagraph,
    TextRun: FakeTextRun,
    HeadingLevel: { HEADING_2: "Heading2" },
    Packer: { toBlob: async () => new Uint8Array([80, 75, 3, 4]) },
  };
});
import { EMPTY_PROFILE } from "../types";
import type { ApplicationRecord, CvAdaptation } from "../types";

const application = {
  ...EMPTY_PROFILE,
  id: "a1", role: "Data Manager", company: "ONG", jobDescription: "Gestion de bases de données DHIS2 et Power BI pour la santé publique en RDC. Maîtrise de KoboToolbox requise. Tableau attendu mais non attesté ici.",
} as unknown as ApplicationRecord;

const adaptation = {
  id: "ad1", applicationId: "a1", headline: "Data Manager", summary: "Gestion de données de santé.",
  skills: "SQL, Power BI, DHIS2", experience: "8 ans de gestion de bases de données.",
  education: "Informatique de gestion", coverLetter: "Madame, Monsieur, je vous adresse ma candidature.",
  interviewQuestions: [], createdAt: "", updatedAt: "",
} as CvAdaptation;

const profile = {
  ...EMPTY_PROFILE,
  fullName: "MITIMA JOSUE", email: "test@example.com", phone: "+243 000 000 000",
  city: "Bukavu", country: "RDC", headline: "Data Manager",
  skills: "SQL, Power BI, DHIS2, KoboToolbox", experience: "Gestion de bases de données.",
} as typeof EMPTY_PROFILE;

describe("export ATS", () => {
  it("ne retient que des mots-clés de l’annonce déjà attestés par le profil", () => {
    const keywords = atsKeywords(application, adaptation, profile);
    expect(keywords).toContain("dhis2");
    expect(keywords).toContain("kobotoolbox");
    expect(keywords).not.toContain("tableau");
  });

  it("produit un CV et une lettre en texte simple avec des rubriques standards", () => {
    const dossier = buildAtsDossier(application, adaptation, profile);
    expect(dossier.cvText).toContain("COMPETENCES");
    expect(dossier.cvText).toContain("Mots-clés de l’offre");
    expect(dossier.cvText).not.toContain("Tableau attendu");
    expect(dossier.letterText).toContain("MITIMA JOSUE");
    expect(dossier.letterText).toContain("ONG");
  });

  it("nettoie les tics d'écriture IA des textes CV et lettre sans altérer les mots-clés vérifiés", () => {
    const dossier = buildAtsDossier(
      application,
      {
        ...adaptation,
        summary: "Il convient de noter que ce profil crucial utilise DHIS2.",
        coverLetter: "Je me permets de vous adresser ma candidature avec une synergie.",
      },
      profile,
    );
    expect(dossier.cvText).toContain("Ce profil important utilise DHIS2");
    expect(dossier.cvText).not.toContain("Il convient de noter");
    expect(dossier.cvText).toContain("dhis2");
    expect(dossier.letterText).toContain("Je vous adresse ma candidature avec une collaboration");
  });

  it("normalise le nom de fichier et gère les champs absents", () => {
    const dossier = buildAtsDossier(
      { ...application, role: "Chargé d’études", company: "ONG Étoile", coverLetter: "" },
      { ...adaptation, coverLetter: "" },
      { ...profile, fullName: "Josué Mitima" },
    );
    expect(dossier.fileName).toBe("josue-mitima-charge-d-etudes-ong-etoile");

    const minimal = buildAtsDossier(
      { ...application, role: "", company: "", jobDescription: "", coverLetter: "" },
      { ...adaptation, headline: "", summary: "", skills: "", experience: "", education: "", coverLetter: "" },
      { ...profile, fullName: "", email: "", phone: "", city: "", country: "", headline: "", summary: "", skills: "", experience: "", education: "", certifications: "", otherQualifications: "", languages: "", achievements: "" },
    );
    expect(minimal.fileName).toBe("candidat-poste-organisation");
    expect(minimal.cvText.startsWith("Candidat")).toBe(true);
    expect(minimal.letterText).toContain("Organisation — Poste");
    expect(minimal.cvText).not.toContain("Mots-clés de l’offre");
  });

  it("génère un dossier ATS ZIP avec CV, lettre et notice", async () => {
    const { zip, fileName } = await createAtsPack(application, adaptation, profile);
    expect(fileName).toBe("mitima-josue-data-manager-ong-ATS.zip");
    expect(zip.type).toBe("application/zip");
    expect(zip.size).toBeGreaterThan(1000);
  });

  it("génère un ZIP groupé pour plusieurs dossiers ATS", async () => {
    const second = { ...application, id: "a2", role: "Analyste", company: "Bureau" };
    const result = await createAtsZip([
      { application, adaptation },
      { application: second, adaptation: { ...adaptation, applicationId: "a2" } },
    ], profile);
    expect(result.count).toBe(2);
    expect(result.fileName).toMatch(/^aubaine-job-dossiers-ats-\d{4}-\d{2}-\d{2}\.zip$/);
    expect(result.blob.type).toBe("application/zip");
    expect(result.blob.size).toBeGreaterThan(1000);
  });
});
