// Préparation complète d'une candidature : humanisation des documents déjà
// préparés, préparation à l'entretien et préparation aux tests d'embauche.
// Aucun contenu n'est inventé : tout doit rester fondé sur le profil, le CV
// et l'offre fournis par le candidat.

import type { ChatMessage } from "./gemini";
import type { CvJobContext, CvProfile } from "./cv";
import { HUMAN_WRITING_RULES, rewriteAiWriting } from "../src/lib/ai-writing";

export type PreparationKind = "humanize" | "interview" | "hiring_test";

export interface HumanizedDocuments {
  summary: string;
  coverLetter: string;
}

export interface InterviewQuestion {
  question: string;
  answer: string;
}

export interface InterviewPreparation {
  pitch: string;
  qa: InterviewQuestion[];
  questionsToAsk: string[];
}

export interface HiringTest {
  name: string;
  description: string;
  examples: string[];
}

export interface HiringTestPreparation {
  tests: HiringTest[];
  tips: string[];
}

const KINDS: PreparationKind[] = ["humanize", "interview", "hiring_test"];

/** Normalise le type demandé ; toute valeur inconnue dégrade vers "humanize". */
export function normalizePreparationKind(value: unknown): PreparationKind {
  return KINDS.includes(value as PreparationKind) ? (value as PreparationKind) : "humanize";
}

function text(value: unknown, max: number): string {
  return String(value ?? "")
    .replace(/\u0000/g, "")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, max);
}

/** Texte nettoyé des tics d'écriture IA avant renvoi au client. */
function humanText(value: unknown, max: number): string {
  return text(rewriteAiWriting(text(value, max)).text, max);
}

function stringList(value: unknown, max: number, itemMax: number, human = false): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is string => typeof item === "string")
    .map((item) => (human ? humanText(item, itemMax) : text(item, itemMax)))
    .filter(Boolean)
    .slice(0, max);
}

/** Valide la réponse d'humanisation des documents. */
export function sanitizeHumanizedDocuments(raw: unknown): HumanizedDocuments | null {
  if (!raw || typeof raw !== "object") return null;
  const source = raw as Record<string, unknown>;
  const result: HumanizedDocuments = {
    summary: humanText(source.summary, 4000),
    coverLetter: humanText(source.coverLetter, 6000),
  };
  if (!result.summary && !result.coverLetter) return null;
  return result;
}

/** Valide la réponse de préparation à l'entretien. */
export function sanitizeInterviewPreparation(raw: unknown): InterviewPreparation | null {
  if (!raw || typeof raw !== "object") return null;
  const source = raw as Record<string, unknown>;
  const rawQa = Array.isArray(source.qa) ? source.qa : [];
  const qa: InterviewQuestion[] = rawQa
    .map((item) => {
      const entry = item && typeof item === "object" ? item as Record<string, unknown> : {};
      return { question: humanText(entry.question, 500), answer: humanText(entry.answer, 1500) };
    })
    .filter((item) => item.question && item.answer)
    .slice(0, 10);
  const result: InterviewPreparation = {
    pitch: humanText(source.pitch, 3000),
    qa,
    questionsToAsk: stringList(source.questionsToAsk, 8, 400, true),
  };
  if (!result.pitch && !result.qa.length) return null;
  return result;
}

/** Valide la réponse de préparation aux tests d'embauche. */
export function sanitizeHiringTestPreparation(raw: unknown): HiringTestPreparation | null {
  if (!raw || typeof raw !== "object") return null;
  const source = raw as Record<string, unknown>;
  const rawTests = Array.isArray(source.tests) ? source.tests : [];
  const tests: HiringTest[] = rawTests
    .map((item) => {
      const entry = item && typeof item === "object" ? item as Record<string, unknown> : {};
      return {
        name: text(entry.name, 200),
        description: humanText(entry.description, 2000),
        examples: stringList(entry.examples, 5, 1200, true),
      };
    })
    .filter((item) => item.name && item.description)
    .slice(0, 6);
  const result: HiringTestPreparation = {
    tests,
    tips: stringList(source.tips, 10, 600, true),
  };
  if (!result.tests.length) return null;
  return result;
}

/**
 * Construit les messages IA pour une préparation.
 * `current` (documents déjà préparés) n'est requis que pour "humanize".
 */
export function buildPreparationMessages(input: {
  kind: PreparationKind;
  profile: Partial<CvProfile>;
  cvText: string;
  job: CvJobContext;
  current?: { summary?: string; coverLetter?: string };
}): ChatMessage[] {
  const payload = {
    profil: Object.fromEntries(
      (Object.keys(input.profile) as (keyof CvProfile)[])
        .map((key) => [key, text(input.profile[key], 6000)])
        .filter(([, value]) => value),
    ),
    cv: text(input.cvText, 20_000),
    offre: {
      titre: text(input.job.title, 300),
      entreprise: text(input.job.company, 200),
      lieu: text(input.job.location, 200),
      description: text(input.job.description, 12_000),
      notes: text(input.job.notes, 2000),
    },
    documentsActuels: input.kind === "humanize"
      ? {
          summary: text(input.current?.summary, 4000),
          coverLetter: text(input.current?.coverLetter, 6000),
        }
      : undefined,
  };

  const system = input.kind === "humanize"
    ? "Tu es le rédacteur d'AUBAINE JOB. Tu humanises des documents de candidature déjà préparés : un résumé de profil et une lettre de motivation.\n" +
      "Règles strictes :\n" +
      "- N'invente aucun fait : tu ne changes aucun contenu factuel (dates, postes, employeurs, compétences, chiffres, noms).\n" +
      "- Tu écris un style naturel, humain et simple : phrases variées, ton sincère, vocabulaire courant.\n" +
      "- Tu supprimes les formules toutes faites, le jargon marketing et les clichés d'IA (« passionné », « rigoureux » répétés, « je me permets de vous adresser »…).\n" +
      "- Tu enleves les répétitions et les lourdeurs ; la lecture doit être fluide et personnelle.\n" +
      "- La lettre reste en 350 mots maximum, à la première personne, et garde sa structure actuelle.\n" +
      "- Tu conserves la langue du document d'origine (français par défaut).\n" +
      "- Si un document actuel est vide, laisse le champ vide.\n" +
      "- Réponds uniquement avec un JSON valide : {\"summary\":\"\",\"coverLetter\":\"\"}.\n" +
      HUMAN_WRITING_RULES
    : input.kind === "interview"
      ? "Tu es le coach d'entretien d'AUBAINE JOB. Tu prépares un candidat à l'entretien pour une offre précise.\n" +
        "Règles strictes :\n" +
        "- Tout doit être fondé sur le profil, le CV et l'offre fournis : n'invente aucune expérience ni aucun fait.\n" +
        "- pitch : présentation orale de 30 à 45 secondes (4 à 6 phrases), naturelle, prête à être dite à l'oral.\n" +
        "- qa : 6 à 8 questions probables (techniques, comportementales, de motivation) avec pour chacune une réponse courte et concrète de 2 à 4 phrases fondée sur le CV.\n" +
        "- questionsToAsk : 4 à 6 questions utiles que le candidat peut poser au recruteur en fin d'entretien.\n" +
        "- Réponds dans la langue de l'offre (français par défaut).\n" +
        "- Réponds uniquement avec un JSON valide : {\"pitch\":\"\",\"qa\":[{\"question\":\"\",\"answer\":\"\"}],\"questionsToAsk\":[\"\"]}.\n" +
        HUMAN_WRITING_RULES
      : "Tu es le coach recrutement d'AUBAINE JOB. Tu prépares un candidat aux tests d'embauche probables pour une offre précise.\n" +
        "Règles strictes :\n" +
        "- Identifie 3 à 5 types de tests adaptés au poste et au secteur (logique, raisonnement, langue, culture générale, cas pratique, questionnaire de personnalité…).\n" +
        "- Pour chacun : name (nom du test), description (ce qui est évalué, format ou durée si l'offre le suggère), examples (2 à 3 exemples d'exercices types avec la méthode ou la correction).\n" +
        "- tips : 4 à 6 conseils concrets de préparation sur une à deux semaines.\n" +
        "- Base-toi uniquement sur l'offre et le profil ; si un processus n'est pas précisé, indique-le plutôt que de l'inventer.\n" +
        "- Réponds dans la langue de l'offre (français par défaut).\n" +
        "- Réponds uniquement avec un JSON valide : {\"tests\":[{\"name\":\"\",\"description\":\"\",\"examples\":[\"\"]}],\"tips\":[\"\"]}.\n" +
        HUMAN_WRITING_RULES;

  return [
    { role: "system", content: system },
    { role: "user", content: JSON.stringify(payload) },
  ];
}
