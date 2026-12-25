import { buildApplicationDossier, createApplicationDossierDocx, type ApplicationDossier } from "./application-dossier";
import type { ApplicationRecord, CvAdaptation, CvDocument, MasterProfile } from "../types";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function toBase64(bytes: Uint8Array): string {
  let raw = "";
  for (const byte of bytes) raw += String.fromCharCode(byte);
  return btoa(raw);
}

function safeName(value: string): string {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80) || "candidature";
}

/** Construit des brouillons .eml avec le dossier Word en pièce jointe. Aucun e-mail n'est envoyé. */
export async function createEmailDraftZip(
  entries: Array<{ application: ApplicationRecord; cv: CvDocument | null; adaptation: CvAdaptation | null }>,
  profile: MasterProfile,
): Promise<{ blob: Blob; fileName: string; count: number; skipped: number }> {
  const { default: JSZip } = await import("jszip");
  const zip = new JSZip();
  let count = 0;
  let skipped = 0;
  for (const { application, cv, adaptation } of entries) {
    const address = application.recruiterContact.trim();
    // Une adresse absente reste exploitable : le brouillon s'ouvre avec un
    // destinataire vide, à compléter par le candidat. Seule une adresse
    // manifestement invalide est écartée.
    if (address && !EMAIL_PATTERN.test(address)) {
      skipped += 1;
      continue;
    }
    const dossier = buildApplicationDossier(application, profile, cv, adaptation);
    if (dossier.missing.length > 0) {
      skipped += 1;
      continue;
    }
    const subject = `Candidature — ${dossier.role || "Poste"} — ${dossier.fullName || ""}`.trim();
    const body = [
      "Bonjour,",
      "",
      dossier.coverLetter || dossier.recruiterMessage || "Je vous adresse ma candidature pour ce poste.",
      "",
      "Cordialement,",
      dossier.fullName,
      [dossier.phone, dossier.email].filter(Boolean).join(" · "),
    ].join("\n");
    const docx = await createApplicationDossierDocx(dossier);
    const attachmentName = `dossier-${safeName(`${dossier.company}-${dossier.role}`)}.docx`;
    const boundary = `aubaine-${crypto.randomUUID()}`;
    const eml = [
      ...(address ? [`To: ${address}`] : []),
      `Subject: ${subject}`,
      "MIME-Version: 1.0",
      `Content-Type: multipart/mixed; boundary="${boundary}"`,
      "",
      `--${boundary}`,
      "Content-Type: text/plain; charset=UTF-8",
      "Content-Transfer-Encoding: 8bit",
      "",
      body,
      "",
      `--${boundary}`,
      `Content-Type: application/vnd.openxmlformats-officedocument.wordprocessingml.document; name="${attachmentName}"`,
      "Content-Transfer-Encoding: base64",
      `Content-Disposition: attachment; filename="${attachmentName}"`,
      "",
      toBase64(new Uint8Array(await docx.arrayBuffer())).replace(/(.{76})/g, "$1\r\n"),
      "",
      `--${boundary}--`,
      "",
    ].join("\r\n");
    const baseName = safeName(`${application.company}-${application.role}`);
    let fileName = `${baseName}.eml`;
    for (let suffix = 2; zip.file(fileName); suffix += 1) fileName = `${baseName}-${suffix}.eml`;
    zip.file(fileName, eml);
    count += 1;
  }
  zip.file("LISEZ-MOI.txt",
    "Brouillons d’e-mail (.eml) avec le dossier Word en pièce jointe.\n" +
    "Ouvrez chaque fichier dans votre messagerie, complétez le destinataire si l’adresse du recruteur n’était pas connue, relisez-le, puis cliquez sur Envoyer vous-même.\n" +
    "AUBAINE JOB n’envoie aucun e-mail automatiquement.\n");
  const stamp = new Date().toISOString().slice(0, 10);
  return { blob: await zip.generateAsync({ type: "blob" }), fileName: `aubaine-job-e-mails-candidature-${stamp}.zip`, count, skipped };
}

export type { ApplicationDossier };
