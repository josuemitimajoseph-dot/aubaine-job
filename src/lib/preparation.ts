import { cleanProse } from "./ai-writing";
import type {
  HiringTest,
  HiringTestPreparation,
  HumanizedDocuments,
  InterviewPreparation,
  InterviewQa,
  PreparationKit,
} from "../types";

/**
 * Le kit de préparation est stocké dans la colonne jsonb `interview_questions`
 * de `cv_adaptations` sous forme d'objet marqueur, afin de n'avoir aucun besoin
 * de migration Supabase : les questions restent des chaînes, le kit est un
 * objet unique repéré par `__preparation`.
 */

const MARKER = "__preparation";

function str(value: unknown, max: number): string {
  return cleanProse(String(value ?? "")).replace(/\u0000/g, "").trim().slice(0, max);
}

function strList(value: unknown, max: number, itemMax: number): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is string => typeof item === "string")
    .map((item) => str(item, itemMax))
    .filter(Boolean)
    .slice(0, max);
}

function parseHumanized(raw: unknown): HumanizedDocuments | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const source = raw as Record<string, unknown>;
  const summary = str(source.summary, 4000);
  const coverLetter = str(source.coverLetter, 6000);
  if (!summary && !coverLetter) return undefined;
  return { summary, coverLetter };
}

function parseInterview(raw: unknown): InterviewPreparation | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const source = raw as Record<string, unknown>;
  const qa: InterviewQa[] = (Array.isArray(source.qa) ? source.qa : [])
    .map((item) => {
      const entry = item && typeof item === "object" && !Array.isArray(item) ? item as Record<string, unknown> : {};
      return { question: str(entry.question, 500), answer: str(entry.answer, 1500) };
    })
    .filter((item) => item.question && item.answer)
    .slice(0, 10);
  const pitch = str(source.pitch, 3000);
  const questionsToAsk = strList(source.questionsToAsk, 8, 400);
  if (!pitch && !qa.length && !questionsToAsk.length) return undefined;
  return { pitch, qa, questionsToAsk };
}

function parseHiringTest(raw: unknown): HiringTestPreparation | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const source = raw as Record<string, unknown>;
  const tests: HiringTest[] = (Array.isArray(source.tests) ? source.tests : [])
    .map((item) => {
      const entry = item && typeof item === "object" && !Array.isArray(item) ? item as Record<string, unknown> : {};
      return {
        name: str(entry.name, 200),
        description: str(entry.description, 2000),
        examples: strList(entry.examples, 5, 1200),
      };
    })
    .filter((item) => item.name && item.description)
    .slice(0, 6);
  const tips = strList(source.tips, 10, 600);
  if (!tests.length && !tips.length) return undefined;
  return { tests, tips };
}

/** Reconstruit un kit de préparation depuis une valeur stockée (jsonb). */
export function parsePreparationKit(raw: unknown): PreparationKit | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const source = raw as Record<string, unknown>;
  const kit: PreparationKit = { updatedAt: str(source.updatedAt, 40) || new Date().toISOString() };
  kit.humanized = parseHumanized(source.humanized);
  kit.interview = parseInterview(source.interview);
  kit.hiringTest = parseHiringTest(source.hiringTest);
  if (!kit.humanized && !kit.interview && !kit.hiringTest) return undefined;
  return kit;
}

/** Sérialise le kit pour le stockage jsonb ; renvoie un tableau vide si absent. */
export function serializePreparation(kit: PreparationKit | undefined): unknown[] {
  if (!kit) return [];
  const entry: Record<string, unknown> = { updatedAt: str(kit.updatedAt, 40) || new Date().toISOString() };
  if (kit.humanized) entry.humanized = kit.humanized;
  if (kit.interview) entry.interview = kit.interview;
  if (kit.hiringTest) entry.hiringTest = kit.hiringTest;
  if (!kit.humanized && !kit.interview && !kit.hiringTest) return [];
  return [{ [MARKER]: entry }];
}

/**
 * Sépare le contenu d'un tableau jsonb `interview_questions` mixte :
 * les chaînes sont les questions d'entretien, l'objet marqueur est le kit.
 */
export function splitInterviewColumn(raw: unknown): { questions: string[]; preparation?: PreparationKit } {
  const questions: string[] = [];
  let preparation: PreparationKit | undefined;
  if (!Array.isArray(raw)) return { questions };
  for (const item of raw) {
    if (typeof item === "string") {
      if (questions.length < 12 && item.trim()) questions.push(item.trim());
      continue;
    }
    if (item && typeof item === "object" && !Array.isArray(item)) {
      const marker = (item as Record<string, unknown>)[MARKER];
      if (marker && !preparation) preparation = parsePreparationKit(marker);
    }
  }
  return { questions, preparation };
}

/** Reconstruit le tableau jsonb complet (questions + kit) pour l'enregistrement. */
export function joinInterviewColumn(questions: string[], kit: PreparationKit | undefined): unknown[] {
  const base = questions.filter((item) => typeof item === "string" && item.trim()).slice(0, 12);
  return [...base, ...serializePreparation(kit)];
}
