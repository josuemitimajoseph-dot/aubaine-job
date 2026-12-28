import { HUMAN_WRITING_RULES, rewriteAiWriting } from "../src/lib/ai-writing";

export interface FieldDescriptor {
  id: string;
  label: string;
  type: string;
  name?: string;
  autocomplete?: string;
  placeholder?: string;
  options?: string[];
  required?: boolean;
  maxLength?: number;
}

export interface ProfilePayload {
  fullName?: string;
  email?: string;
  phone?: string;
  city?: string;
  country?: string;
  headline?: string;
  summary?: string;
  experience?: string;
  education?: string;
  certifications?: string;
  otherQualifications?: string;
  skills?: string;
  languages?: string;
  achievements?: string;
  missingFacts?: string;
}

export interface JobContext {
  title?: string;
  company?: string;
  url?: string;
}

export interface FillRequest {
  profile?: ProfilePayload;
  fields?: unknown;
  job?: JobContext;
}

export interface FillAnswer {
  id: string;
  value: string;
}

const FILLABLE_TYPES = new Set(["text", "email", "tel", "url", "number", "date", "textarea", "select"]);
const MAX_FIELDS = 80;
const SENSITIVE_FIELD =
  /password|passcode|mot de passe|code secret|one.?time|\botp\b|\b2fa\b|code de (?:v[eé]rification|confirmation|s[eé]curit[eé])|verification code|security code|\bpin\b|\bcvv\b|\bcvc\b|card.?number|num[eé]ro de carte|\biban\b|\bcaptcha\b|consentement|politique de confidentialit[eé]|privacy policy|j['’]accepte|i agree|terms and conditions|conditions g[eé]n[eé]rales/i;

function cleanText(value: unknown, maxLength: number): string {
  return String(value ?? "").replace(/\s+/g, " ").trim().slice(0, maxLength);
}

export function sanitizeFields(input: unknown): FieldDescriptor[] {
  if (!Array.isArray(input)) return [];
  const seen = new Set<string>();
  const fields: FieldDescriptor[] = [];
  for (const raw of input) {
    if (!raw || typeof raw !== "object") continue;
    const item = raw as Record<string, unknown>;
    const id = cleanText(item.id, 40);
    if (!/^f[0-9]{1,3}$/.test(id) || seen.has(id)) continue;
    const type = cleanText(item.type, 20).toLowerCase() || "text";
    if (!FILLABLE_TYPES.has(type)) continue;
    const identity = [item.label, item.name, item.placeholder, item.autocomplete]
      .map((value) => cleanText(value, 300))
      .join(" ");
    if (SENSITIVE_FIELD.test(identity)) continue;
    seen.add(id);
    const options = Array.isArray(item.options)
      ? item.options.map((option) => cleanText(option, 120)).filter(Boolean).slice(0, 60)
      : undefined;
    const maxLength = Number(item.maxLength);
    fields.push({
      id,
      label: cleanText(item.label, 300) || id,
      type,
      name: cleanText(item.name, 100) || undefined,
      autocomplete: cleanText(item.autocomplete, 60) || undefined,
      placeholder: cleanText(item.placeholder, 160) || undefined,
      options,
      required: Boolean(item.required),
      maxLength: Number.isFinite(maxLength) && maxLength > 0 ? Math.min(Math.round(maxLength), 5000) : undefined,
    });
    if (fields.length >= MAX_FIELDS) break;
  }
  return fields;
}

const PROFILE_LABELS: Record<keyof ProfilePayload, string> = {
  fullName: "nom complet",
  email: "adresse e-mail",
  phone: "téléphone",
  city: "ville",
  country: "pays",
  headline: "titre professionnel",
  summary: "résumé professionnel",
  experience: "expérience",
  education: "formation",
  certifications: "certifications vérifiées",
  otherQualifications: "autres qualifications vérifiées",
  skills: "compétences",
  languages: "langues",
  achievements: "réalisations",
  missingFacts: "informations manquantes",
};

function compactProfile(profile: ProfilePayload | undefined) {
  const compact: Record<string, string> = {};
  if (!profile) return compact;
  for (const [key, label] of Object.entries(PROFILE_LABELS)) {
    const value = cleanText(profile[key as keyof ProfilePayload], 6000);
    if (value) compact[label] = value;
  }
  return compact;
}

export function buildMessages(input: { profile?: ProfilePayload; fields: FieldDescriptor[]; job?: JobContext }) {
  return [
    {
      role: "system",
      content:
        "Tu es l'assistant de candidature d'AUBAINE JOB. Tu remplis uniquement les champs fournis à partir du profil du candidat.\n" +
        "Règles strictes :\n" +
        "- N'invente jamais une information absente du profil (expérience, diplôme, salaire, date, adresse, identité).\n" +
        "- Si une information manque, n'inclus pas le champ dans ta réponse.\n" +
        "- Respecte la longueur maximale (maxLength) de chaque champ.\n" +
        "- Pour un champ select, choisis exactement l'une des options fournies.\n" +
        "- Pour une zone de motivation ou une lettre, rédige un texte professionnel court (900 caractères maximum) fondé sur le profil et l'offre.\n" +
        "- Rédige dans la langue du formulaire : français si les libellés sont en français, anglais s'ils sont en anglais.\n" +
        "- Reprends exactement le nom du candidat, son e-mail et son téléphone tels qu'ils figurent dans le profil.\n" +
        "- N'inclus jamais de HTML, de balises ni de guillemets typographiques inutiles.\n" +
        "- Ne remplis pas les champs sensibles (mot de passe, consentement, pièce jointe).\n" +
        "- Réponds UNIQUEMENT avec un objet JSON valide, sans texte avant ni après : {\"answers\":[{\"id\":\"f1\",\"value\":\"...\"}]}.\n" +
        "- Les identifiants des réponses doivent être exactement ceux fournis (f1, f2, …). N'invente jamais un autre identifiant.\n" +
        "- Remplis au minimum les champs d'identité évidents (nom, e-mail, téléphone, ville, pays) dès qu'ils figurent dans la liste.\n" +
        "- Pour un champ d'expérience (employeur, intitulé du poste, dates), réutilise uniquement un fait explicitement écrit dans la section « expérience » du profil (ex. un employeur nommé, une période indiquée). Si le fait n'y figure pas clairement, omets le champ : ne déduis jamais un employeur ou une date.\n" +
        HUMAN_WRITING_RULES,
    },
    {
      role: "user",
      content: JSON.stringify({
        offre: {
          titre: cleanText(input.job?.title, 300),
          entreprise: cleanText(input.job?.company, 200),
          url: cleanText(input.job?.url, 500),
        },
        profil: compactProfile(input.profile),
        champs: input.fields,
      }),
    },
  ];
}

export function parseModelJson(raw: string): unknown {
  const text = String(raw ?? "").trim();
  if (!text) return null;
  const withoutFences = text.replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
  const candidates = [withoutFences];
  const firstObject = withoutFences.indexOf("{");
  const lastObject = withoutFences.lastIndexOf("}");
  if (firstObject >= 0 && lastObject > firstObject) candidates.push(withoutFences.slice(firstObject, lastObject + 1));
  const firstArray = withoutFences.indexOf("[");
  const lastArray = withoutFences.lastIndexOf("]");
  if (firstArray >= 0 && lastArray > firstArray) candidates.push(withoutFences.slice(firstArray, lastArray + 1));
  for (const candidate of candidates) {
    try {
      return JSON.parse(candidate);
    } catch {
      // essaie le candidat suivant
    }
  }
  return null;
}

/** Convertit une date lisible (JJ/MM/AAAA, MM/AAAA) au format ISO attendu par les champs date. */
function normalizeDate(value: string): string {
  const trimmed = value.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const full = trimmed.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (full) {
    const [, day, month, year] = full;
    return `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
  }
  const monthYear = trimmed.match(/^(\d{1,2})[/-](\d{4})$/);
  if (monthYear) {
    const [, month, year] = monthYear;
    return `${year}-${month.padStart(2, "0")}-01`;
  }
  return trimmed;
}

/**
 * Remplit sans IA tous les champs dont la valeur est une donnée vérifiée du profil.
 * Aucune déduction ni invention : chaque valeur provient directement du profil maître.
 */
export function deterministicAnswers(profile: ProfilePayload | undefined, fields: FieldDescriptor[]): FillAnswer[] {
  if (!profile) return [];
  const value = (key: keyof ProfilePayload) => String(profile[key] ?? "").trim();
  const fullName = value("fullName");
  const nameParts = fullName.split(/\s+/).filter(Boolean);
  const firstName = nameParts.slice(0, -1).join(" ");
  const lastName = nameParts.at(-1) ?? "";

  // Motifs ordonnés : le plus spécifique d'abord pour éviter les collisions.
  const mapping: { pattern: RegExp; value: string }[] = [
    { pattern: /^(name|full[-_ ]?name)$|full[-_ ]?name|nom complet|full name/i, value: fullName },
    { pattern: /\b(first[-_ ]?name|given[-_ ]?name|pr[eé]nom)\b/i, value: firstName },
    { pattern: /\b(last[-_ ]?name|family[-_ ]?name|surname|nom de famille)\b/i, value: lastName },
    { pattern: /e-?mail|adresse e-?mail/i, value: value("email") },
    { pattern: /\b(phone|t[eé]l[eé]phone|mobile|t[eé]l\b)/i, value: value("phone") },
    { pattern: /address-level2|\b(city|ville)\b/i, value: value("city") },
    { pattern: /country-name|\b(country|pays|nationalit[eé])\b/i, value: value("country") },
    { pattern: /headline|titre professionnel|intitul[eé] du poste|current position|poste actuel/i, value: value("headline") },
    { pattern: /r[eé]sum[eé]|summary|profil professionnel|about me|biographie/i, value: value("summary") },
    { pattern: /comp[eé]tences|skills|expertise|qualifications techniques/i, value: value("skills") },
    { pattern: /langues|languages|langues parl[eé]es/i, value: value("languages") },
    { pattern: /certifications|certificats|dipl[oô]mes? compl[eé]mentaires/i, value: value("certifications") },
    { pattern: /formations?|education|dipl[oô]mes?|academic background/i, value: value("education") },
    { pattern: /exp[eé]riences?|experience|parcours professionnel|work history/i, value: value("experience") },
    { pattern: /r[eé]alisations|achievements|accomplishments/i, value: value("achievements") },
    { pattern: /autres qualifications|other qualifications|qualifications compl[eé]mentaires/i, value: value("otherQualifications") },
  ];

  const candidates: FillAnswer[] = [];
  for (const field of fields) {
    const identity = [field.autocomplete, field.name, field.id, field.label].filter(Boolean).join(" ");
    const match = mapping.find((entry) => entry.pattern.test(identity));
    if (match?.value) candidates.push({ id: field.id, value: match.value });
  }
  return sanitizeAnswers(candidates, fields);
}

const IDENTITY_FIELD = /nom|name|e-?mail|t[eé]l[eé]phone|phone|mobile|ville|city|pays|country|date|employeur|employer/i;

export function sanitizeAnswers(raw: unknown, fields: FieldDescriptor[], humanize = false): FillAnswer[] {
  const fieldMap = new Map(fields.map((field) => [field.id, field]));
  const list = Array.isArray(raw)
    ? raw
    : raw && typeof raw === "object" && Array.isArray((raw as { answers?: unknown }).answers)
      ? ((raw as { answers: unknown[] }).answers)
      : [];
  const answers: FillAnswer[] = [];
  const seen = new Set<string>();

  for (const entry of list) {
    if (!entry || typeof entry !== "object") continue;
    const item = entry as Record<string, unknown>;
    let id = String(item.id ?? "").trim();
    // Certains modèles renvoient "field_4", "champ_04", "f04" au lieu de "f4".
    const normalizedId = id.match(/(?:^|[^\d])0*(\d{1,3})$/);
    if (normalizedId && !/^f\d{1,3}$/.test(id)) id = `f${Number(normalizedId[1])}`;
    const field = fieldMap.get(id);
    if (!field || seen.has(id)) continue;
    let value = String(item.value ?? "").replace(/\u0000/g, "").trim();
    if (!value) continue;
    const limit = Math.min(field.maxLength ?? 2000, 5000);
    value = value.slice(0, limit).trim();
    if (!value) continue;
    if (field.type === "select") {
      const options = field.options ?? [];
      const match = options.find((option) => option === value)
        ?? options.find((option) => option.toLowerCase() === value.toLowerCase())
        ?? options.find((option) => option.toLowerCase().includes(value.toLowerCase()) || value.toLowerCase().includes(option.toLowerCase()));
      if (!match) continue;
      value = match;
    }
    if (field.type === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) continue;
    if (field.type === "number" && !Number.isFinite(Number(value.replace(",", ".")))) continue;
    if (field.type === "date") {
      const normalized = normalizeDate(value);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(normalized)) continue;
      value = normalized;
    }
    if (humanize && (field.type === "textarea" || value.length > 60)) {
      const identity = [field.label, field.name, field.autocomplete, field.placeholder].filter(Boolean).join(" ");
      if (!IDENTITY_FIELD.test(identity)) {
        value = rewriteAiWriting(value).text.slice(0, limit).trim();
      }
    }
    seen.add(id);
    answers.push({ id, value });
  }
  return answers;
}
