import type { ApplicationRecord } from "../types";
import { STATUS_LABELS } from "../types";
import { rewriteFields } from "./ai-writing";

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function filterApplicationsByDate(
  applications: ApplicationRecord[],
  date: string,
): ApplicationRecord[] {
  if (!date) return applications;
  return applications.filter((application) => application.appliedAt === date);
}

/** Une date de relance saisie est une échéance à contrôler, pas une preuve d'envoi. */
export function isFollowUpDue(application: ApplicationRecord, today: string): boolean {
  return Boolean(application.followUpAt && application.followUpAt <= today)
    && !["rejected", "offer_received", "closed"].includes(application.status);
}

export function createHtmlReport(applications: ApplicationRecord[], date: string): string {
  const rows = applications
    .map(
      (application) => `<tr>
        <td>${escapeHtml(application.company)}</td>
        <td>${escapeHtml(application.role)}</td>
        <td>${escapeHtml(application.location)}</td>
        <td>${application.matchScore === null ? "Non évalué" : `${application.matchScore}/100`}</td>
        <td>${escapeHtml(STATUS_LABELS[application.status])}</td>
        <td>${escapeHtml(application.appliedAt || "—")}</td>
        <td>${escapeHtml(application.followUpAt || "—")}</td>
        <td>${escapeHtml(application.source || "—")}</td>
        <td>${escapeHtml(application.url || "—")}</td>
      </tr>`,
    )
    .join("");

  return `<!doctype html>
<html lang="fr">
<head><meta charset="utf-8"><title>Rapport AUBAINE JOB</title>
<style>body{font:16px/1.5 Arial,sans-serif;color:#15283a;margin:40px}h1{color:#12263a}table{border-collapse:collapse;width:100%}th,td{text-align:left;padding:10px;border-bottom:1px solid #d5dee6}th{background:#edf2f6}</style>
</head>
<body><h1>Rapport des candidatures</h1>
<p>Filtre par date de candidature : ${date ? escapeHtml(date) : "Toutes les dates"} · ${applications.length} dossier(s)</p>
 <table><thead><tr><th>Entreprise</th><th>Poste</th><th>Lieu</th><th>Score</th><th>Statut</th><th>Date déclarée de candidature</th><th>Relance prévue</th><th>Source</th><th>Lien de l’offre</th></tr></thead>
 <tbody>${rows || "<tr><td colspan=\"9\">Aucun dossier pour cette période.</td></tr>"}</tbody></table>
 <p>Suivi saisi par l’utilisateur : une date ou un statut ne prouve pas que le site employeur a reçu la candidature. Vérifiez la confirmation à la source. Les dossiers de démonstration sont fictifs.</p></body></html>`;
}

export async function createDocxReport(
  applications: ApplicationRecord[],
  date: string,
): Promise<Blob> {
  // Chargement différé de la bibliothèque Word : le bundle initial reste léger.
  const { Document, HeadingLevel, Packer, Paragraph, Table, TableCell, TableRow, TextRun, WidthType } = await import("docx");
  const header = ["Entreprise", "Poste", "Lieu", "Score", "Statut", "Date déclarée", "Relance prévue", "Source", "Lien de l’offre"];
  const cell = (text: string, bold = false) =>
    new TableCell({
      children: [new Paragraph({ children: [new TextRun({ text, bold })] })],
    });
  const rows = [
    new TableRow({ children: header.map((item) => cell(item, true)) }),
    ...applications.map(
      (application) =>
        new TableRow({
          children: [
            cell(application.company),
            cell(application.role),
            cell(application.location || "—"),
            cell(application.matchScore === null ? "—" : `${application.matchScore}/100`),
            cell(STATUS_LABELS[application.status]),
            cell(application.appliedAt || "—"),
            cell(application.followUpAt || "—"),
            cell(application.source || "—"),
            cell(application.url || "—"),
          ],
        }),
    ),
  ];
  const document = new Document({
    sections: [
      {
        children: [
          new Paragraph({
            text: "Rapport des candidatures",
            heading: HeadingLevel.HEADING_1,
          }),
          new Paragraph(
            `Filtre par date de candidature : ${date || "Toutes les dates"} · ${applications.length} dossier(s)`,
          ),
          new Paragraph(""),
          new Table({
            rows,
            width: { size: 100, type: WidthType.PERCENTAGE },
          }),
          new Paragraph(""),
          new Paragraph("Suivi saisi par l’utilisateur : une date ou un statut ne prouve pas que le site employeur a reçu la candidature. Vérifiez la confirmation à la source. Les dossiers de démonstration sont fictifs."),
        ],
      },
    ],
  });
  return Packer.toBlob(document);
}

export interface CvExportInput {
  fullName: string;
  headline: string;
  email: string;
  phone: string;
  city: string;
  country: string;
  summary: string;
  skills: string;
  experience: string;
  education: string;
  certifications?: string;
  otherQualifications?: string;
  languages: string;
  achievements: string;
}

export async function createDocxCv(source: CvExportInput): Promise<Blob> {
  // Nettoyage anti-tics IA avant toute génération de document : identité et coordonnées intactes.
  const cv = rewriteFields(source, [
    "headline", "summary", "skills", "experience", "education",
    "certifications", "otherQualifications", "languages", "achievements",
  ]).value;
  const { Document, HeadingLevel, Packer, Paragraph, TextRun } = await import("docx");
  const lines = (value: string) => value
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => new Paragraph({ children: [new TextRun({ text: line })] }));
  const section = (title: string, content: string) => [
    new Paragraph({ text: title, heading: HeadingLevel.HEADING_2 }),
    ...lines(content),
  ];
  const contact = [cv.email, cv.phone, [cv.city, cv.country].filter(Boolean).join(", ")]
    .filter(Boolean)
    .join(" · ");
  const children = [
    new Paragraph({ text: cv.fullName || "CV", heading: HeadingLevel.HEADING_1 }),
    ...(cv.headline ? [new Paragraph({ children: [new TextRun({ text: cv.headline, italics: true })] })] : []),
    ...(contact ? [new Paragraph(contact)] : []),
    ...(cv.summary ? section("Profil", cv.summary) : []),
    ...(cv.skills ? section("Compétences", cv.skills) : []),
    ...(cv.experience ? section("Expériences", cv.experience) : []),
    ...(cv.education ? section("Formation", cv.education) : []),
    ...(cv.certifications ? section("Certifications", cv.certifications) : []),
    ...(cv.otherQualifications ? section("Autres qualifications", cv.otherQualifications) : []),
    ...(cv.languages ? section("Langues", cv.languages) : []),
    ...(cv.achievements ? section("Réalisations", cv.achievements) : []),
  ];
  const document = new Document({
    sections: [{ children }],
  });
  return Packer.toBlob(document);
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
