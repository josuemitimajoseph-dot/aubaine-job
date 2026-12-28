import { describe, expect, it } from "vitest";
import JSZip from "jszip";
import { DEMO_APPLICATIONS } from "./demo-data";
import { EMPTY_PROFILE, type CvAdaptation, type CvDocument } from "../types";
import {
  buildApplicationDossier,
  createApplicationDossierDocx,
  createApplicationDossierZip,
} from "./application-dossier";

const application = {
  ...DEMO_APPLICATIONS[0],
  id: "dossier-1",
  company: "Société Test",
  role: "Chargée de projet",
  coverLetter: "Je souhaite rejoindre votre équipe.",
  notes: "NOTE INTERNE NE PAS EXPORTER",
  matchScore: 82,
};
const profile = {
  ...EMPTY_PROFILE,
  fullName: "Grâce Mukendi",
  email: "grace@example.org",
  phone: "+243 851 306 600",
  experience: "Chargée de projet — 2022-2025",
  education: "Licence — Université de Bukavu",
  certifications: "Certificat de gestion de projet — 2025",
  otherQualifications: "Permis B",
  skills: "Planification, coordination",
};
const cv: CvDocument = {
  id: "cv-1",
  name: "mon-cv.pdf",
  sourceText: "CV de Grâce Mukendi avec expériences et formation",
  isPrimary: true,
  createdAt: "",
  updatedAt: "",
};

describe("dossier lié au profil", () => {
  it("assemble les faits vérifiés et exclut les notes internes", () => {
    const adaptation: CvAdaptation = {
      id: "adapt-1",
      applicationId: application.id,
      headline: "Chargée de projet",
      summary: "Expérience de coordination",
      skills: "Planification",
      experience: "Chargée de projet — 2022-2025",
      education: profile.education,
      coverLetter: "Lettre IA vérifiée",
      interviewQuestions: [],
      createdAt: "",
      updatedAt: "",
    };
    const dossier = buildApplicationDossier(application, profile, cv, adaptation);
    expect(dossier.missing).toEqual([]);
    expect(dossier.adapted).toBe(true);
    expect(dossier.coverLetter).toBe(application.coverLetter);
    expect(dossier.certifications).toBe(profile.certifications);
    expect(dossier.otherQualifications).toBe(profile.otherQualifications);
    expect(JSON.stringify(dossier)).not.toContain(application.notes);
  });

  it("nettoie les tics d'écriture IA du dossier et de la lettre sans altérer l'identité", () => {
    const dossier = buildApplicationDossier(
      { ...application, coverLetter: "Je me permets de vous adresser ma candidature, une synergie avec vos besoins." },
      { ...profile, fullName: "Crucial Delve" },
      cv,
      null,
    );
    expect(dossier.fullName).toBe("Crucial Delve");
    expect(dossier.coverLetter).toContain("Je vous adresse ma candidature");
    expect(dossier.coverLetter).not.toContain("synergie");
  });

  it("signale les éléments manquants et refuse l'export incomplet", async () => {
    const dossier = buildApplicationDossier(
      { ...application, coverLetter: "" },
      { ...EMPTY_PROFILE, fullName: "Grâce" },
      null,
      null,
    );
    expect(dossier.missing).toContain("CV importé");
    expect(dossier.missing).toContain("Lettre de motivation");
    await expect(createApplicationDossierDocx(dossier)).rejects.toThrow("Complétez le dossier");
  });

  it("exporte le Word et un ZIP avec un justificatif PDF vérifié", async () => {
    const dossier = buildApplicationDossier(application, profile, cv, null);
    const word = await createApplicationDossierDocx(dossier);
    expect(word.size).toBeGreaterThan(500);
    const evidence = new File(["%PDF-1.7\nContenu test"], "Diplôme Bukavu.pdf", { type: "application/pdf" });
    const archive = await createApplicationDossierZip(dossier, [evidence]);
    const zip = await JSZip.loadAsync(await archive.arrayBuffer());
    expect(zip.file("dossier-candidature.docx")).not.toBeNull();
    expect(Object.keys(zip.files).some((name) => name.includes("Diplôme-Bukavu.pdf"))).toBe(true);
    const readme = await zip.file("LISEZ-MOI.txt")?.async("string");
    expect(readme).toContain("ne sont pas stockés");
  });

  it("rejette les fichiers déguisés et les justificatifs trop volumineux", async () => {
    const dossier = buildApplicationDossier(application, profile, cv, null);
    await expect(createApplicationDossierZip(dossier, [
      new File(["pas un PDF"], "faux.pdf", { type: "application/pdf" }),
    ])).rejects.toThrow("vrai PDF");
    await expect(createApplicationDossierZip(dossier, [
      new File([new Uint8Array(5 * 1024 * 1024 + 1)], "grand.pdf", { type: "application/pdf" }),
    ])).rejects.toThrow("5 Mo");
  });
});
