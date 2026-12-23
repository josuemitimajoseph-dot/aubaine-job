import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import { createEmailDraftZip } from "./email-draft";
import { EMPTY_PROFILE, type ApplicationRecord, type CvDocument } from "../types";

const profile = {
  ...EMPTY_PROFILE,
  fullName: "MITIMA JOSUE", email: "candidat@example.com", phone: "+243 000 000 000",
  city: "Bukavu", country: "RDC", headline: "Data Manager",
  experience: "8 ans de gestion de données.", education: "Informatique de gestion",
  skills: "SQL, Power BI, DHIS2", languages: "Français",
};

const cv: CvDocument = { id: "cv1", name: "CV", sourceText: "Parcours complet.", isPrimary: true, createdAt: "", updatedAt: "" };

const application = {
  id: "a1", company: "ONG", role: "Data Manager", location: "RDC", source: "ReliefWeb",
  url: "https://example.com/job", publishedAt: "2026-11-22", contractType: "", workMode: "", salary: "",
  matchScore: null, matchFactors: null, disqualifierReason: "", status: "prepared", appliedAt: "",
  jobDescription: "Gestion de données de santé.", cvVersion: "", coverLetter: "Madame, Monsieur, je postule.",
  recruiterMessage: "", recruiterContact: "rh@example.com", followUpAt: "", notes: "", isDemo: false,
  createdAt: "", updatedAt: "",
} as ApplicationRecord;

describe("brouillons d’e-mails", () => {
  it("génère un .eml par dossier et laisse le destinataire vide s’il est inconnu", async () => {
    const result = await createEmailDraftZip(
      [
        { application, cv, adaptation: null },
        { application: { ...application, id: "a2", recruiterContact: "" }, cv, adaptation: null },
      ],
      profile,
    );
    expect(result.count).toBe(2);
    expect(result.skipped).toBe(0);
    const zip = await JSZip.loadAsync(await result.blob.arrayBuffer());
    const files = Object.keys(zip.files).filter((name) => name.endsWith(".eml"));
    expect(files).toHaveLength(2);
    const drafts = await Promise.all(files.map((name) => zip.file(name)!.async("string")));
    expect(drafts.some((eml) => eml.includes("To: rh@example.com"))).toBe(true);
    expect(drafts.some((eml) => !eml.includes("To:"))).toBe(true);
    expect(drafts[0]).toContain("Content-Disposition: attachment");
    expect(drafts[0]).toContain("dossier-");
  });
});
