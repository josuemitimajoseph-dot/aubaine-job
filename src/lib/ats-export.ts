import type { ApplicationRecord, CvAdaptation, MasterProfile } from "../types";
import { cleanProse, rewriteFields } from "./ai-writing";

export interface AtsDossier {
  fileName: string;
  cvText: string;
  letterText: string;
}

const STOPWORDS = new Set("le la les de des du un une et en au aux pour sur avec dans par que qui plus votre notre cette these this your from with and the for are have job poste offre emploi entreprise organisation date firstname lastname".split(" "));

function normalize(value: string): string {
  return value.toLocaleLowerCase("fr").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

function lines(value: string): string {
  return (value ?? "").replace(/\r/g, "").split("\n").map((item) => item.trim()).filter(Boolean).join("\n");
}

const PROFILE_PROSE = [
  "headline", "summary", "skills", "experience", "education",
  "certifications", "otherQualifications", "languages", "achievements",
] as const;
const ADAPTATION_PROSE = ["headline", "summary", "skills", "experience", "education", "coverLetter"] as const;

function cleanPair(adaptation: CvAdaptation, profile: MasterProfile) {
  return {
    profile: rewriteFields(profile, PROFILE_PROSE).value,
    adaptation: rewriteFields(adaptation, ADAPTATION_PROSE).value,
  };
}

/** Mots-clés de l'annonce déjà présents dans les faits vérifiés : aucune compétence n'est ajoutée. */
export function atsKeywords(application: ApplicationRecord, adaptation: CvAdaptation, profile: MasterProfile): string[] {
  const clean = cleanPair(adaptation, profile);
  const source = cleanProse(`${application.role} ${application.jobDescription}`);
  const verified = normalize([
    clean.profile.headline, clean.profile.summary, clean.profile.skills, clean.profile.experience, clean.profile.education,
    clean.profile.certifications, clean.profile.otherQualifications, clean.profile.languages, clean.profile.achievements,
    clean.adaptation.headline, clean.adaptation.summary, clean.adaptation.skills, clean.adaptation.experience, clean.adaptation.education,
  ].filter(Boolean).join("\n"));
  const candidates = [...new Set(source.match(/[\p{L}\p{N}][\p{L}\p{N}+#.-]{2,}/gu)?.map((word) => normalize(word)) ?? [])];
  return candidates
    .filter((word) => word.length > 2 && !STOPWORDS.has(word) && verified.includes(word))
    .slice(0, 25);
}

export function buildAtsDossier(application: ApplicationRecord, sourceAdaptation: CvAdaptation, sourceProfile: MasterProfile): AtsDossier {
  const { profile, adaptation } = cleanPair(sourceAdaptation, sourceProfile);
  const keywords = atsKeywords(application, adaptation, profile);
  const skills = [adaptation.skills || profile.skills, keywords.length ? `Mots-clés de l’offre : ${keywords.join(", ")}` : ""]
    .filter(Boolean).join("\n");
  const contact = [profile.email, profile.phone, [profile.city, profile.country].filter(Boolean).join(", ")]
    .filter(Boolean).join(" | ");
  const section = (title: string, value: string) => value ? `${title}\n${lines(value)}` : "";
  const cvText = [
    profile.fullName || "Candidat",
    adaptation.headline || profile.headline || "",
    contact,
    section("PROFIL", adaptation.summary || profile.summary),
    section("COMPETENCES", skills),
    section("EXPERIENCE", adaptation.experience || profile.experience),
    section("FORMATION", adaptation.education || profile.education),
    section("CERTIFICATIONS", profile.certifications),
    section("LANGUES", profile.languages),
    section("REALISATIONS", profile.achievements),
  ].filter(Boolean).join("\n\n");
  const letterText = [
    profile.fullName || "Candidat",
    contact,
    new Date().toLocaleDateString("fr-FR"),
    `${application.company || "Organisation"} — ${application.role || "Poste"}`,
    "",
    lines(cleanProse(adaptation.coverLetter || application.coverLetter || "")),
  ].filter(Boolean).join("\n");
  const base = `${profile.fullName || "candidat"}-${application.role || "poste"}-${application.company || "organisation"}`
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 90);
  return { fileName: base || "dossier-ats", cvText, letterText };
}

async function createPlainDocx(title: string, text: string): Promise<Blob> {
  const { Document, HeadingLevel, Packer, Paragraph, TextRun } = await import("docx");
  const children = text.split("\n").map((line) => {
    const value = line.trim();
    if (!value) return new Paragraph("");
    const trimmed = value.replace(/\s+/g, " ").trim();
    const isHeading = /^(PROFIL|COMPETENCES|EXPERIENCE|FORMATION|CERTIFICATIONS|LANGUES|REALISATIONS)$/.test(trimmed);
    return isHeading
      ? new Paragraph({ heading: HeadingLevel.HEADING_2, children: [new TextRun(trimmed)] })
      : new Paragraph({ children: [new TextRun(trimmed)] });
  });
  const document = new Document({
    creator: "AUBAINE JOB",
    title,
    description: "Document ATS : texte simple, une seule colonne, sans tableau ni image.",
    sections: [{ children }],
  });
  return Packer.toBlob(document);
}

export async function createAtsPack(
  application: ApplicationRecord,
  adaptation: CvAdaptation,
  profile: MasterProfile,
): Promise<{ zip: Blob; fileName: string }> {
  const dossier = buildAtsDossier(application, adaptation, profile);
  const { default: JSZip } = await import("jszip");
  const zip = new JSZip();
  const cvDocx = await createPlainDocx(`CV ATS — ${application.role}`, dossier.cvText);
  const letterDocx = await createPlainDocx(`Lettre ATS — ${application.role}`, dossier.letterText);
  zip.file(`${dossier.fileName}-CV-ATS.txt`, dossier.cvText);
  zip.file(`${dossier.fileName}-CV-ATS.docx`, cvDocx);
  zip.file(`${dossier.fileName}-Lettre-ATS.txt`, dossier.letterText);
  zip.file(`${dossier.fileName}-Lettre-ATS.docx`, letterDocx);
  zip.file(`${dossier.fileName}-LISEZ-MOI.txt`,
    "Dossier ATS : CV et lettre en texte simple et DOCX une colonne, sans tableau, image, en-tête ni pied de page.\n" +
    "Les mots-clés ajoutés proviennent uniquement de l’annonce et de faits déjà vérifiés dans votre profil.\n" +
    "Relisez chaque document avant envoi. AUBAINE JOB n’envoie aucune candidature automatiquement.\n");
  return { zip: await zip.generateAsync({ type: "blob" }), fileName: `${dossier.fileName}-ATS.zip` };
}

export async function createAtsZip(
  entries: Array<{ application: ApplicationRecord; adaptation: CvAdaptation }>,
  profile: MasterProfile,
): Promise<{ blob: Blob; fileName: string; count: number }> {
  const { default: JSZip } = await import("jszip");
  const zip = new JSZip();
  for (const { application, adaptation } of entries) {
    const dossier = buildAtsDossier(application, adaptation, profile);
    zip.file(`${dossier.fileName}/CV-ATS.txt`, dossier.cvText);
    zip.file(`${dossier.fileName}/CV-ATS.docx`, await createPlainDocx(`CV ATS — ${application.role}`, dossier.cvText));
    zip.file(`${dossier.fileName}/Lettre-ATS.txt`, dossier.letterText);
    zip.file(`${dossier.fileName}/Lettre-ATS.docx`, await createPlainDocx(`Lettre ATS — ${application.role}`, dossier.letterText));
  }
  zip.file("LISEZ-MOI.txt", "Dossiers ATS : texte simple et DOCX une colonne. Mots-clés issus de faits vérifiés. Relisez avant tout envoi. Aucune candidature n’est envoyée automatiquement.");
  const stamp = new Date().toISOString().slice(0, 10);
  return { blob: await zip.generateAsync({ type: "blob" }), fileName: `aubaine-job-dossiers-ats-${stamp}.zip`, count: entries.length };
}
