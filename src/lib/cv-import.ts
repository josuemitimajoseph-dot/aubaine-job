import { supabase } from "./supabase";

export interface CvImportApiResult {
  profile: {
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
    missingFacts: string;
  };
  cvText: string;
  provider?: string;
  model?: string;
}

export interface CvAdaptationApiResult {
  headline: string;
  summary: string;
  skills: string;
  experience: string;
  education: string;
  coverLetter: string;
  interviewQuestions: string[];
  provider?: string;
  model?: string;
  warning?: string;
}

export type CvFilePayload =
  | { kind: "pdf"; base64: string; fileName: string }
  | { kind: "text"; text: string; fileName: string };

const MAX_PDF_BYTES = 6 * 1024 * 1024;
const MAX_TEXT_BYTES = 512 * 1024;

function decodeXml(value: string): string {
  return value
    .replace(/<w:tab\s*\/>/g, "\t")
    .replace(/<w:br\s*\/>/g, "\n")
    .replace(/<\/w:p>/g, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

async function inflateRaw(data: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream === "undefined") {
    throw new Error("Ce navigateur ne peut pas lire les fichiers Word. Copiez le texte de votre CV.");
  }
  const stream = new Blob([data as BlobPart]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** Lecture minimale d'un .docx : récupère word/document.xml sans dépendance externe. */
export async function extractDocxText(file: File): Promise<string> {
  const buffer = new Uint8Array(await file.arrayBuffer());
  const view = new DataView(buffer.buffer, buffer.byteOffset, buffer.byteLength);
  const eocdMin = Math.max(0, buffer.length - 65_557);
  let eocd = -1;
  for (let offset = buffer.length - 22; offset >= eocdMin; offset -= 1) {
    if (view.getUint32(offset, true) === 0x06054b50) {
      eocd = offset;
      break;
    }
  }
  if (eocd < 0) throw new Error("Fichier Word illisible. Enregistrez-le au format .docx ou copiez son texte.");

  const entries = view.getUint16(eocd + 10, true);
  let cursor = view.getUint32(eocd + 16, true);
  for (let index = 0; index < entries; index += 1) {
    if (cursor + 46 > buffer.length || view.getUint32(cursor, true) !== 0x02014b50) break;
    const method = view.getUint16(cursor + 10, true);
    const compressedSize = view.getUint32(cursor + 20, true);
    const nameLength = view.getUint16(cursor + 28, true);
    const extraLength = view.getUint16(cursor + 30, true);
    const commentLength = view.getUint16(cursor + 32, true);
    const localOffset = view.getUint32(cursor + 42, true);
    const name = new TextDecoder().decode(buffer.slice(cursor + 46, cursor + 46 + nameLength));
    cursor += 46 + nameLength + extraLength + commentLength;

    if (name !== "word/document.xml") continue;
    if (localOffset + 30 > buffer.length) break;
    const localNameLength = view.getUint16(localOffset + 26, true);
    const localExtraLength = view.getUint16(localOffset + 28, true);
    const start = localOffset + 30 + localNameLength + localExtraLength;
    const compressed = buffer.slice(start, start + compressedSize);
    const xmlBytes = method === 0 ? compressed : await inflateRaw(compressed);
    const text = decodeXml(new TextDecoder().decode(xmlBytes));
    if (!text) throw new Error("Aucun texte lisible dans ce document Word.");
    return text.slice(0, 60_000);
  }
  throw new Error("Ce fichier Word ne contient pas de texte lisible. Copiez le contenu de votre CV.");
}

function toBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  const chunk = 0x8000;
  for (let index = 0; index < bytes.length; index += chunk) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunk));
  }
  return btoa(binary);
}

export async function readCvFile(file: File): Promise<CvFilePayload> {
  const name = file.name || "cv";
  const lower = name.toLowerCase();
  if (lower.endsWith(".pdf")) {
    if (file.size > MAX_PDF_BYTES) throw new Error("Le PDF dépasse 6 Mo. Utilisez un fichier plus léger.");
    return { kind: "pdf", base64: toBase64(await file.arrayBuffer()), fileName: name };
  }
  if (lower.endsWith(".docx")) {
    return { kind: "text", text: await extractDocxText(file), fileName: name };
  }
  if (lower.endsWith(".doc")) {
    throw new Error("L’ancien format .doc n’est pas pris en charge. Enregistrez votre CV en .docx ou .pdf.");
  }
  if (lower.endsWith(".txt") || lower.endsWith(".md") || file.type.startsWith("text/")) {
    if (file.size > MAX_TEXT_BYTES) throw new Error("Ce fichier texte est trop volumineux.");
    const text = (await file.text()).trim();
    if (text.length < 20) throw new Error("Ce fichier ne contient pas assez de texte.");
    return { kind: "text", text: text.slice(0, 60_000), fileName: name };
  }
  throw new Error("Format non pris en charge. Importez un PDF, un DOCX ou un TXT.");
}

/** Lit un fichier PDF d'offre et renvoie son contenu en base64 (6 Mo max). */
export async function readOfferPdf(file: File): Promise<string> {
  const name = (file.name || "").toLowerCase();
  if (!name.endsWith(".pdf") && file.type !== "application/pdf") {
    throw new Error("Seul un fichier PDF est pris en charge pour l’offre.");
  }
  if (file.size > MAX_PDF_BYTES) throw new Error("Le PDF dépasse 6 Mo. Utilisez un fichier plus léger.");
  const base64 = toBase64(await file.arrayBuffer());
  if (!base64.startsWith("JVBERi")) throw new Error("Ce fichier n’est pas un PDF lisible.");
  return base64;
}

async function callCvApi<T>(body: Record<string, unknown>): Promise<T> {
  return callJobApi<T>("/api/ai/cv", body, true);
}

/** Appel générique à l'API du Worker ; `auth` ajoute le jeton Supabase. */
export async function callJobApi<T>(path: string, body: Record<string, unknown>, auth: boolean): Promise<T> {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (auth) {
    if (!supabase) throw new Error("L’analyse IA nécessite un compte connecté à Supabase.");
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (!token) throw new Error("Votre session a expiré. Reconnectez-vous pour utiliser l’IA.");
    headers.authorization = `Bearer ${token}`;
  }
  const response = await fetch(path, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });
  const payload = await response.json().catch(() => null) as (T & { error?: string; warning?: string }) | null;
  if (!response.ok || !payload) {
    throw new Error(payload?.error ?? `Le service IA a répondu ${response.status}. Réessayez.`);
  }
  return payload;
}

export interface ImportedOfferResult {
  url: string;
  title: string;
  company: string;
  location?: string;
  description: string;
  /** Adresse e-mail de candidature détectée dans l'annonce (facultative). */
  contactEmail?: string;
  thin?: boolean;
  warning?: string;
}

/** Lit une offre depuis un lien externe (lecture directe puis secours JS). */
export function importOfferFromUrl(url: string): Promise<ImportedOfferResult> {
  return callJobApi<ImportedOfferResult>("/api/offers/import-url", { url }, false);
}

/** Extrait le texte d'une offre PDF grâce à l'IA. */
export function extractOfferFromPdf(pdfBase64: string): Promise<ImportedOfferResult> {
  return callJobApi<ImportedOfferResult>("/api/offers/extract-pdf", { pdfBase64 }, true);
}

export interface OfferTextResult extends ImportedOfferResult {
  contractType: string;
  workMode: string;
  salary: string;
  source: string;
  provider?: string;
  model?: string;
}

/** Structure une annonce collée en texte avec le même moteur IA (Gemini puis secours). */
export function parseOfferFromText(text: string): Promise<OfferTextResult> {
  return callJobApi<OfferTextResult>("/api/offers/parse-text", { text }, true);
}

export function importCvWithAi(file: CvFilePayload): Promise<CvImportApiResult> {
  return callCvApi<CvImportApiResult>(
    file.kind === "pdf"
      ? { mode: "import", pdfBase64: file.base64, fileName: file.fileName }
      : { mode: "import", text: file.text, fileName: file.fileName },
  );
}

export function adaptCvWithAi(input: {
  profile: Record<string, string>;
  cvText: string;
  job: {
    title: string;
    company: string;
    location: string;
    url: string;
    description: string;
    notes: string;
  };
}): Promise<CvAdaptationApiResult> {
  return callCvApi<CvAdaptationApiResult>({ mode: "adapt", ...input });
}

export type PreparationApiResult =
  | { kind: "humanize"; summary: string; coverLetter: string; provider?: string; model?: string }
  | { kind: "interview"; pitch: string; qa: { question: string; answer: string }[]; questionsToAsk: string[]; provider?: string; model?: string }
  | { kind: "hiring_test"; tests: { name: string; description: string; examples: string[] }[]; tips: string[]; provider?: string; model?: string };

/** Humanise les documents préparés, prépare l'entretien ou les tests d'embauche. */
export function prepareWithAi(input: {
  kind: "humanize" | "interview" | "hiring_test";
  profile: Record<string, string>;
  cvText: string;
  job: {
    title: string;
    company: string;
    location: string;
    url: string;
    description: string;
    notes: string;
  };
  current?: { summary: string; coverLetter: string };
}): Promise<PreparationApiResult> {
  return callCvApi<PreparationApiResult>({ mode: "prepare", ...input });
}
