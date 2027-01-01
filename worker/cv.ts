import type { ChatMessage } from "./gemini";
import { HUMAN_WRITING_RULES, rewriteAiWriting } from "../src/lib/ai-writing";

export interface CvProfile {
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
}

export interface CvImportResult {
  profile: CvProfile;
  cvText: string;
}

export interface CvJobContext {
  title?: string;
  company?: string;
  location?: string;
  url?: string;
  description?: string;
  notes?: string;
}

export interface CvAdaptationResult {
  headline: string;
  summary: string;
  skills: string;
  experience: string;
  education: string;
  coverLetter: string;
  interviewQuestions: string[];
}

const PROFILE_KEYS: (keyof CvProfile)[] = [
  "fullName",
  "email",
  "phone",
  "city",
  "country",
  "headline",
  "summary",
  "experience",
  "education",
  "certifications",
  "otherQualifications",
  "skills",
  "languages",
  "achievements",
  "missingFacts",
];

function text(value: unknown, maxLength: number): string {
  return String(value ?? "")
    .replace(/\u0000/g, "")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, maxLength);
}

/** Texte nettoyé des tics d'écriture IA avant stockage/renvoi au client. */
function humanText(value: unknown, maxLength: number): string {
  return text(rewriteAiWriting(text(value, maxLength)).text, maxLength);
}

const IDENTITY_KEYS = new Set<keyof CvProfile>(["fullName", "email", "phone", "city", "country"]);

export function sanitizeCvText(value: unknown): string {
  return text(value, 30_000);
}

export function sanitizeImportResult(raw: unknown): CvImportResult | null {
  if (!raw || typeof raw !== "object") return null;
  const source = raw as Record<string, unknown>;
  const profileSource = source.profile;
  if (!profileSource || typeof profileSource !== "object") return null;
  const row = profileSource as Record<string, unknown>;
  const profile = {} as CvProfile;
  for (const key of PROFILE_KEYS) {
    const limit = key === "experience" || key === "education" ? 8000
      : key === "certifications" || key === "otherQualifications" ? 3000
      : key === "summary" || key === "achievements" ? 3000
      : key === "skills" || key === "languages" ? 2000
      : 300;
    profile[key] = IDENTITY_KEYS.has(key) ? text(row[key], limit) : humanText(row[key], limit);
  }
  if (!profile.fullName && !profile.experience && !profile.education) return null;
  const rawCvText = sanitizeCvText(source.cvText) || profile.experience;
  const cvText = rawCvText ? humanText(rawCvText, 30_000) : "";
  if (!cvText) return null;
  return { profile, cvText };
}

export function sanitizeAdaptationResult(raw: unknown): CvAdaptationResult | null {
  if (!raw || typeof raw !== "object") return null;
  const source = raw as Record<string, unknown>;
  const result: CvAdaptationResult = {
    headline: humanText(source.headline, 220),
    summary: humanText(source.summary, 1800),
    skills: humanText(source.skills, 1600),
    experience: humanText(source.experience, 7000),
    education: humanText(source.education, 2500),
    coverLetter: humanText(source.coverLetter, 4500),
    interviewQuestions: Array.isArray(source.interviewQuestions)
      ? source.interviewQuestions
        .map((item) => humanText(item, 400))
        .filter(Boolean)
        .slice(0, 10)
      : [],
  };
  if (!result.headline && !result.summary && !result.experience && !result.coverLetter) return null;
  return result;
}

export function buildCvImportMessages(input: { text?: string; hasPdf: boolean }): ChatMessage[] {
  const system =
    "Tu es l'assistant CV d'AUBAINE JOB. Tu analyses un CV fourni par le candidat.\n" +
    "Règles strictes :\n" +
    "- N'invente aucune information : reprends uniquement ce qui figure dans le CV.\n" +
    "- Ne devine jamais un diplôme, une date, un employeur, un résultat ou un niveau de langue.\n" +
    "- Si une information est absente, laisse le champ vide et signale-la dans missingFacts.\n" +
    "- Corrige uniquement l'orthographe évidente et la mise en forme, sans changer les faits.\n" +
    "- Conserve les intitulés de poste, employeurs et dates tels quels.\n" +
    "- Rédige dans la langue du CV.\n" +
    "- Réponds uniquement avec un JSON valide de la forme " +
    "{\"profile\":{\"fullName\":\"\",\"email\":\"\",\"phone\":\"\",\"city\":\"\",\"country\":\"\",\"headline\":\"\",\"summary\":\"\",\"experience\":\"\",\"education\":\"\",\"certifications\":\"\",\"otherQualifications\":\"\",\"skills\":\"\",\"languages\":\"\",\"achievements\":\"\",\"missingFacts\":\"\"},\"cvText\":\"\"}.\n" +
    "- cvText doit contenir le texte utile du CV, structuré par titres, sans commentaire.\n" +
    HUMAN_WRITING_RULES;
  const instruction = input.hasPdf
    ? "Analyse le CV PDF joint et renvoie le JSON demandé. Extrais tout le texte lisible."
    : "Analyse le CV ci-dessous et renvoie le JSON demandé.";
  return [
    { role: "system", content: system },
    { role: "user", content: `${instruction}\n\nCV :\n${input.text ?? ""}` },
  ];
}

export function buildCvAdaptationMessages(input: {
  profile: Partial<CvProfile>;
  cvText: string;
  job: CvJobContext;
}): ChatMessage[] {
  const system =
    "Tu es le copilote de candidature d'AUBAINE JOB. Tu adaptes un CV et une lettre à une offre précise.\n" +
    "Règles strictes :\n" +
    "- N'invente jamais un fait, un diplôme, une date, un employeur, un chiffre ou une compétence absente du CV ou du profil.\n" +
    "- Tu peux reformuler, réordonner et mettre en avant les éléments réellement présents.\n" +
    "- Reprends les mots-clés de l'offre seulement lorsqu'ils correspondent à une expérience ou compétence réelle.\n" +
    "- Conserve les intitulés de poste, employeurs et dates exacts.\n" +
    "- La lettre doit être personnalisée, professionnelle et tenir en 350 mots maximum.\n" +
    "- Propose 6 à 10 questions d'entretien probables et, pour chacune, une réponse courte fondée sur le CV (au format \"Question — piste de réponse\").\n" +
    "- Rédige dans la langue de l'offre (français par défaut).\n" +
    "- Réponds uniquement avec un JSON valide : " +
    "{\"headline\":\"\",\"summary\":\"\",\"skills\":\"\",\"experience\":\"\",\"education\":\"\",\"coverLetter\":\"\",\"interviewQuestions\":[\"\"]}.\n" +
    HUMAN_WRITING_RULES;
  const payload = {
    profil: Object.fromEntries(
      PROFILE_KEYS.map((key) => [key, text(input.profile[key], 6000)]).filter(([, value]) => value),
    ),
    cv: sanitizeCvText(input.cvText),
    offre: {
      titre: text(input.job.title, 300),
      entreprise: text(input.job.company, 200),
      lieu: text(input.job.location, 200),
      url: text(input.job.url, 500),
      description: text(input.job.description, 12_000),
      notes: text(input.job.notes, 2000),
    },
  };
  return [
    { role: "system", content: system },
    { role: "user", content: JSON.stringify(payload) },
  ];
}

/**
 * Invite de secours, plus compacte : utilisée quand la première réponse est vide,
 * tronquée ou illisible. Le JSON doit rester valide même avec peu de jetons de sortie.
 */
export function buildCompactCvAdaptationMessages(input: {
  profile: Partial<CvProfile>;
  cvText: string;
  job: CvJobContext;
}): ChatMessage[] {
  const system =
    "Tu adaptes un CV à une offre d'emploi. N'invente aucun fait, diplôme, date, employeur ou compétence.\n" +
    "Réponds uniquement avec un JSON valide, sans texte autour, de la forme : " +
    "{\"headline\":\"\",\"summary\":\"\",\"skills\":\"\",\"experience\":\"\",\"education\":\"\",\"coverLetter\":\"\",\"interviewQuestions\":[\"\"]}.\n" +
    "Sois concis : headline 12 mots maximum, summary 500 caractères maximum, skills et education 400 caractères maximum, " +
    "experience 1500 caractères maximum, coverLetter 180 mots maximum, 4 questions d'entretien maximum (\"Question — piste de réponse\").\n" +
    "Conserve les intitulés de poste, employeurs et dates exacts. Rédige dans la langue de l'offre.\n" +
    HUMAN_WRITING_RULES;
  const payload = {
    profil: Object.fromEntries(
      PROFILE_KEYS.map((key) => [key, text(input.profile[key], 2500)]).filter(([, value]) => value),
    ),
    cv: text(input.cvText, 9000),
    offre: {
      titre: text(input.job.title, 200),
      entreprise: text(input.job.company, 150),
      lieu: text(input.job.location, 150),
      description: text(input.job.description, 5000),
      notes: text(input.job.notes, 1000),
    },
  };
  return [
    { role: "system", content: system },
    { role: "user", content: JSON.stringify(payload) },
  ];
}

function extractJsonStringField(raw: string, key: string): string {
  const match = raw.match(new RegExp(`"${key}"\\s*:\\s*"((?:[^"\\\\]|\\\\.)*)"`, "s"));
  if (!match) return "";
  try {
    const decoded = JSON.parse(`"${match[1]}"`) as unknown;
    return typeof decoded === "string" ? decoded : "";
  } catch {
    return match[1];
  }
}

/**
 * Récupère les champs déjà complets d'un JSON tronqué (par exemple coupé par la limite
 * de jetons du modèle) : mieux vaut une adaptation partielle relue par l'utilisateur
 * qu'une erreur définitive.
 */
export function salvageAdaptationResult(rawText: string): CvAdaptationResult | null {
  const raw = String(rawText ?? "");
  if (!raw.trim()) return null;
  const arrayMatch = raw.match(/"interviewQuestions"\s*:\s*\[([\s\S]*?)(?:\]|$)/);
  const questions: string[] = [];
  if (arrayMatch) {
    for (const item of arrayMatch[1].matchAll(/"((?:[^"\\]|\\.)*)"/gs)) {
      try {
        const decoded = JSON.parse(`"${item[1]}"`) as unknown;
        if (typeof decoded === "string" && decoded.trim()) questions.push(decoded);
      } catch {
        // élément illisible ignoré
      }
      if (questions.length >= 10) break;
    }
  }
  return sanitizeAdaptationResult({
    headline: extractJsonStringField(raw, "headline"),
    summary: extractJsonStringField(raw, "summary"),
    skills: extractJsonStringField(raw, "skills"),
    experience: extractJsonStringField(raw, "experience"),
    education: extractJsonStringField(raw, "education"),
    coverLetter: extractJsonStringField(raw, "coverLetter"),
    interviewQuestions: questions,
  });
}

/**
 * Adaptation de secours construite uniquement avec les faits du CV et du profil vérifié,
 * quand aucun fournisseur IA ne répond. Aucune information n'est inventée ni complétée.
 */
export function buildFallbackAdaptation(input: {
  profile: Partial<CvProfile>;
  cvText: string;
  job: CvJobContext;
}): CvAdaptationResult {
  const title = text(input.job.title, 200);
  const company = text(input.job.company, 150);
  const name = text(input.profile.fullName, 120);
  const headline = text(input.profile.headline, 220) || title;
  const summary = text(input.profile.summary, 1800) || sanitizeCvText(input.cvText).slice(0, 1500);
  const skills = text(input.profile.skills, 1600);
  const experience = text(input.profile.experience, 7000) || sanitizeCvText(input.cvText).slice(0, 7000);
  const education = text(input.profile.education, 2500);
  const target = title && company ? `au poste de ${title} au sein de ${company}` : title ? `au poste de ${title}` : "au poste proposé";
  const strengths = [headline, skills].filter(Boolean).join(" ; ");
  const coverLetter = [
    "Madame, Monsieur,",
    "",
    `Je vous adresse ma candidature ${target}${name ? `, en tant que ${name}` : ""}.`,
    strengths ? `Mon parcours vérifié met en avant les éléments suivants : ${strengths}.` : "",
    summary ? `Pour situer mon expérience : ${summary.slice(0, 600)}` : "",
    "Je reste à votre disposition pour un entretien et pour tout complément d'information.",
    "",
    "Veuillez agréer, Madame, Monsieur, l'expression de ma considération distinguée.",
    name,
  ].filter((line, index, lines) => line || (index > 0 && lines[index - 1])).join("\n");
  const result: CvAdaptationResult = {
    headline,
    summary,
    skills,
    experience,
    education,
    coverLetter,
    interviewQuestions: title
      ? [
          `Présentez votre parcours en lien avec le poste de ${title} — appuyez-vous sur les expériences de votre CV.`,
          "Quelles compétences de votre CV répondent aux missions décrites ? — citez des exemples réels.",
          "Comment organiseriez-vous vos priorités dans ce poste ? — décrivez votre méthode de travail.",
          "Pourquoi ce poste et cette organisation ? — reliez votre réponse à votre projet professionnel.",
        ]
      : [],
  };
  return sanitizeAdaptationResult(result) ?? result;
}
