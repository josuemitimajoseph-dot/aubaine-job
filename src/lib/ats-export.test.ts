import { describe, expect, it } from "vitest";
import { atsKeywords, buildAtsDossier } from "./ats-export";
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
});
