import type { ApplicationRecord, CvAdaptation, CvDocument, MasterProfile } from "../types";
import { rewriteFields } from "./ai-writing";

export interface ApplicationDossier {
  company: string;
  role: string;
  location: string;
  fullName: string;
  email: string;
  phone: string;
  city: string;
  country: string;
  headline: string;
  summary: string;
  experience: string;
  education: string;
  certifications: string;
  otherQualifications: string;
  skills: string;
  languages: string;
  achievements: string;
  cvName: string;
  coverLetter: string;
  recruiterMessage: string;
  adapted: boolean;
  missing: string[];
}

/**
 * Réutilise uniquement les informations du profil/brouillon : pas de génération et aucune
 * donnée de suivi interne (score, notes, statut) dans le document destiné à l'employeur.
 */
export function buildApplicationDossier(
  application: ApplicationRecord,
  profile: MasterProfile,
  cv: CvDocument | null,
  adaptation: CvAdaptation | null,
): ApplicationDossier {
  const clean = (value: string | undefined | null) => (value ?? "").trim();
  const useAdaptation = Boolean(adaptation && adaptation.applicationId === application.id);
  const pick = (key: "headline" | "summary" | "experience" | "education" | "skills") =>
    clean(useAdaptation ? adaptation?.[key] : "") || clean(profile[key]);
  const dossier: ApplicationDossier = {
    company: clean(application.company),
    role: clean(application.role),
    location: clean(application.location),
    fullName: clean(profile.fullName),
    email: clean(profile.email),
    phone: clean(profile.phone),
    city: clean(profile.city),
    country: clean(profile.country),
    headline: pick("headline"),
    summary: pick("summary"),
    experience: pick("experience") || clean(cv?.sourceText),
    education: pick("education"),
    certifications: clean(profile.certifications),
    otherQualifications: clean(profile.otherQualifications),
    skills: pick("skills"),
    languages: clean(profile.languages),
    achievements: clean(profile.achievements),
    cvName: clean(cv?.name),
    coverLetter: clean(application.coverLetter) || clean(useAdaptation ? adaptation?.coverLetter : ""),
    recruiterMessage: clean(application.recruiterMessage),
    adapted: useAdaptation,
    missing: [],
  };
  // Contrôle anti-tics IA avant tout export : les champs d'identité restent intacts.
  Object.assign(
    dossier,
    rewriteFields(dossier, [
      "headline", "summary", "experience", "education", "certifications",
      "otherQualifications", "skills", "languages", "achievements",
      "coverLetter", "recruiterMessage",
    ]).value,
  );
  const requirements: [string, boolean][] = [
    ["Entreprise", Boolean(dossier.company)],
    ["Poste visé", Boolean(dossier.role)],
    ["Nom complet", Boolean(dossier.fullName)],
    ["Adresse e-mail", Boolean(dossier.email)],
    ["Téléphone", Boolean(dossier.phone)],
    ["CV importé", Boolean(cv?.sourceText?.trim())],
    ["Parcours ou formation", Boolean(dossier.experience || dossier.education)],
    ["Compétences", Boolean(dossier.skills)],
    ["Lettre de motivation", Boolean(dossier.coverLetter)],
  ];
  dossier.missing = requirements.filter(([, complete]) => !complete).map(([label]) => label);
  return dossier;
}

export async function createApplicationDossierDocx(dossier: ApplicationDossier): Promise<Blob> {
  if (dossier.missing.length) {
    throw new Error(`Complétez le dossier avant l'export : ${dossier.missing.join(", ")}.`);
  }
  // Chargé à la demande : la bibliothèque Word (~180 Ko) n’est téléchargée qu’au moment d’un export.
  const { Document, HeadingLevel, Packer, Paragraph, TextRun } = await import("docx");
  const lines = (value: string) => value.split(/\r?\n/).map((line) => line.trim())
    .filter(Boolean)
    .map((line) => new Paragraph({ children: [new TextRun(line)] }));
  const section = (title: string, content: string) => content
    ? [new Paragraph({ text: title, heading: HeadingLevel.HEADING_2 }), ...lines(content)]
    : [];
  const contact = [
    dossier.email,
    dossier.phone,
    [dossier.city, dossier.country].filter(Boolean).join(", "),
  ].filter(Boolean).join(" · ");
  const document = new Document({
    sections: [{
      children: [
        new Paragraph({ text: "Dossier de candidature", heading: HeadingLevel.HEADING_1 }),
        new Paragraph({ text: `${dossier.role} — ${dossier.company}` }),
        ...(dossier.location ? [new Paragraph({ text: dossier.location })] : []),
        new Paragraph({ text: dossier.fullName, heading: HeadingLevel.HEADING_2 }),
        new Paragraph({ text: contact }),
        ...section("Message au recruteur", dossier.recruiterMessage),
        ...section("Lettre de motivation", dossier.coverLetter),
        new Paragraph({ text: "Curriculum vitæ", heading: HeadingLevel.HEADING_1 }),
        ...section("Profil professionnel", [dossier.headline, dossier.summary].filter(Boolean).join("\n")),
        ...section("Compétences", dossier.skills),
        ...section("Expériences", dossier.experience),
        ...section("Formation", dossier.education),
        ...section("Certifications", dossier.certifications),
        ...section("Autres qualifications", dossier.otherQualifications),
        ...section("Langues", dossier.languages),
        ...section("Réalisations", dossier.achievements),
      ],
    }],
  });
  return Packer.toBlob(document);
}

const MAX_EVIDENCE_FILE = 5 * 1024 * 1024;
const MAX_EVIDENCE_TOTAL = 20 * 1024 * 1024;

/** Les justificatifs ne sont lus que pour le ZIP local ; ils ne sont pas téléversés. */
export async function createApplicationDossierZip(
  dossier: ApplicationDossier,
  evidence: File[],
): Promise<Blob> {
  if (dossier.missing.length) {
    throw new Error(`Complétez le dossier avant l'export : ${dossier.missing.join(", ")}.`);
  }
  if (evidence.length > 10 || evidence.reduce((total, file) => total + file.size, 0) > MAX_EVIDENCE_TOTAL) {
    throw new Error("Ajoutez au maximum 10 pièces, pour un total inférieur à 20 Mo.");
  }
  const entries: { name: string; bytes: ArrayBuffer }[] = [];
  for (const [index, file] of evidence.entries()) {
    if (file.size > MAX_EVIDENCE_FILE || file.size === 0) {
      throw new Error(`Le justificatif « ${file.name} » doit faire entre 1 octet et 5 Mo.`);
    }
    const bytes = await file.arrayBuffer();
    const prefix = new Uint8Array(bytes, 0, Math.min(bytes.byteLength, 8));
    const extension = file.name.toLowerCase().split(".").pop();
    const valid = extension === "pdf"
      ? String.fromCharCode(...prefix.slice(0, 4)) === "%PDF"
      : extension === "png"
        ? prefix.slice(0, 8).join(",") === "137,80,78,71,13,10,26,10"
        : extension === "jpg" || extension === "jpeg"
          ? prefix[0] === 255 && prefix[1] === 216 && prefix[2] === 255
          : false;
    if (!valid) {
      throw new Error(`Le justificatif « ${file.name} » doit être un vrai PDF, PNG ou JPG.`);
    }
    const safeName = file.name.replace(/[^\p{L}\p{N}._-]/gu, "-").slice(0, 100);
    entries.push({ name: `${String(index + 1).padStart(2, "0")}-${safeName}`, bytes });
  }
  const { default: JSZip } = await import("jszip");
  const zip = new JSZip();
  const word = await createApplicationDossierDocx(dossier);
  zip.file("dossier-candidature.docx", await word.arrayBuffer());
  for (const entry of entries) zip.file(`justificatifs/${entry.name}`, entry.bytes);
  zip.file(
    "LISEZ-MOI.txt",
    `Dossier pour ${dossier.role} — ${dossier.company}\n` +
    "Contenu préparé à partir du profil AUBAINE JOB. Vérifiez toutes les informations avant l'envoi.\n" +
    "Les justificatifs joints ont été sélectionnés sur cet appareil et ne sont pas stockés par AUBAINE JOB.\n" +
    "Ce ZIP n'a pas été transmis à l'employeur. Déposez les fichiers demandés sur son site vous-même.\n" +
    `Justificatifs : ${entries.length ? entries.map((item) => item.name).join(", ") : "aucun"}.\n`,
  );
  return zip.generateAsync({ type: "blob", compression: "DEFLATE" });
}
