/**
 * Copilote carrière AUBAINE JOB.
 *
 * Moteur local, déterministe et testable :
 * - briefing quotidien priorisé à partir des dossiers réels ;
 * - radar d'opportunités (indice indicatif 0–100, jamais une probabilité de réponse) ;
 * - simulateur d'entretien (questions adaptées à l'offre, retour structuré STAR).
 *
 * Aucune donnée n'est envoyée à un service externe par ce module et aucune
 * compétence, expérience ou résultat n'est inventé.
 */
import type {
  AppSection,
  ApplicationRecord,
  ApplicationStatus,
  CvAdaptation,
  CvDocument,
  MasterProfile,
} from "../types";
import { detectAiWriting } from "./ai-writing";
import { keywords, normalizeText, splitPhrases } from "./job-match";
import { offerExpiryInfo } from "./offer-expiry";
import { APPLIED_STATUSES } from "./offer-duplicate";
import { isFollowUpDue } from "./report";

export type CopilotLocale = "fr" | "en";
export type CopilotTarget = AppSection | "simulator";

/* -------------------------------------------------------------------------- */
/*  Profil                                                                     */
/* -------------------------------------------------------------------------- */

export type ProfileFieldKey = "fullName" | "headline" | "skills" | "experience" | "education" | "contact";

/** Champs clés du profil maître utiles pour évaluer et préparer une candidature. */
export function missingProfileFields(profile: MasterProfile): ProfileFieldKey[] {
  const missing: ProfileFieldKey[] = [];
  if (!profile.fullName.trim()) missing.push("fullName");
  if (!profile.headline.trim()) missing.push("headline");
  if (!profile.skills.trim()) missing.push("skills");
  if (!profile.experience.trim()) missing.push("experience");
  if (!profile.education.trim()) missing.push("education");
  if (!profile.email.trim() && !profile.phone.trim()) missing.push("contact");
  return missing;
}

/* -------------------------------------------------------------------------- */
/*  Radar d'opportunités                                                       */
/* -------------------------------------------------------------------------- */

export type OpportunityBand = "priority" | "complete" | "watch" | "low" | "archive";
export type OpportunityAction =
  | "apply"
  | "complete_dossier"
  | "follow_up"
  | "schedule_follow_up"
  | "prepare_interview"
  | "verify"
  | "review_offer"
  | "archive";

export type OpportunityFactorKey = "fit" | "timing" | "dossier" | "channel" | "status";

export interface OpportunityFactor {
  key: OpportunityFactorKey;
  points: number;
  max: number;
  /** Code lisible par l'interface, accompagné d'une valeur éventuelle. */
  detailCode: string;
  detailValue?: string | number;
}

export interface OpportunityAssessment {
  applicationId: string;
  role: string;
  company: string;
  status: ApplicationStatus;
  /** Indice indicatif de priorité, de 0 à 100. Ce n'est pas une probabilité de réponse. */
  index: number;
  band: OpportunityBand;
  action: OpportunityAction;
  factors: OpportunityFactor[];
}

export interface CopilotContext {
  cvDocuments: CvDocument[];
  cvAdaptations: CvAdaptation[];
  now?: number;
  today?: string;
}

const DAY_MS = 86_400_000;

function todayFrom(nowMs: number, today?: string): string {
  return today ?? new Date(nowMs).toLocaleDateString("sv-SE");
}

function clampRound(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.round(value)));
}

/**
 * Calcule l'indice d'opportunité d'un dossier à partir de données observables :
 * adéquation (30), délai (20), complétude du dossier (25), canal de contact (15),
 * étape du suivi (10). Le total est plafonné à 100.
 */
export function assessOpportunity(app: ApplicationRecord, context: CopilotContext): OpportunityAssessment {
  const nowMs = context.now ?? Date.now();
  const today = todayFrom(nowMs, context.today);
  const expiry = offerExpiryInfo(app, nowMs);
  const disqualified = app.matchFactors?.disqualified === true;

  // 1. Adéquation (30)
  let fitPoints = 12;
  let fitCode = "fit_unrated";
  if (disqualified) {
    fitPoints = 0;
    fitCode = "fit_disqualified";
  } else if (app.matchScore !== null && Number.isFinite(app.matchScore)) {
    fitPoints = clampRound(app.matchScore * 0.3, 0, 30);
    fitCode = "fit_scored";
  }
  const fit: OpportunityFactor = {
    key: "fit",
    points: fitPoints,
    max: 30,
    detailCode: fitCode,
    detailValue: app.matchScore ?? undefined,
  };

  // 2. Délai / fraîcheur (20)
  let timingPoints = 10;
  let timing: OpportunityFactor;
  if (expiry.expired) {
    timing = { key: "timing", points: 0, max: 20, detailCode: "deadline_expired" };
  } else if (expiry.daysLeft !== null) {
    const daysLeft = Math.max(0, expiry.daysLeft);
    timingPoints = daysLeft <= 2 ? 20 : daysLeft <= 7 ? 16 : daysLeft <= 14 ? 12 : 8;
    timing = { key: "timing", points: timingPoints, max: 20, detailCode: "deadline_days", detailValue: daysLeft };
  } else {
    const published = Date.parse(app.publishedAt);
    if (Number.isFinite(published)) {
      const ageDays = Math.max(0, Math.floor((nowMs - published) / DAY_MS));
      timingPoints = ageDays <= 7 ? 18 : ageDays <= 30 ? 12 : 7;
      timing = { key: "timing", points: timingPoints, max: 20, detailCode: "published_age", detailValue: ageDays };
    } else {
      timing = { key: "timing", points: timingPoints, max: 20, detailCode: "timing_unknown" };
    }
  }

  // 3. Complétude du dossier (25) : 5 vérifications de 5 points.
  const hasCv = context.cvDocuments.length > 0;
  const adaptation = context.cvAdaptations.find((item) => item.applicationId === app.id) ?? null;
  const hasAdaptation = Boolean(adaptation && (adaptation.summary.trim() || adaptation.coverLetter.trim() || adaptation.headline.trim()));
  const hasLetter = Boolean(app.coverLetter.trim() || adaptation?.coverLetter.trim());
  const hasContact = Boolean(app.recruiterContact.trim()) || /^https?:\/\//i.test(app.url.trim());
  const hasDetail = app.jobDescription.trim().length >= 100;
  const checks = [hasCv, hasAdaptation, hasLetter, hasContact, hasDetail].filter(Boolean).length;
  const dossier: OpportunityFactor = {
    key: "dossier",
    points: checks * 5,
    max: 25,
    detailCode: checks >= 5 ? "dossier_complete" : "dossier_partial",
    detailValue: checks,
  };

  // 4. Canal de contact (15)
  const contact = app.recruiterContact.trim();
  let channelPoints = 3;
  let channelCode = "channel_none";
  if (/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.test(contact)) {
    channelPoints = 15;
    channelCode = "channel_email";
  } else if (contact) {
    channelPoints = 12;
    channelCode = "channel_contact";
  } else if (/^https?:\/\//i.test(app.url.trim())) {
    channelPoints = 9;
    channelCode = "channel_url";
  }
  const channel: OpportunityFactor = {
    key: "channel",
    points: channelPoints,
    max: 15,
    detailCode: channelCode,
  };

  // 5. Étape du suivi (10)
  const statusPoints: Record<ApplicationStatus, number> = {
    discovered: 4,
    analyzed: 6,
    prepared: 9,
    awaiting_approval: 9,
    submitted: 8,
    confirmation_unverified: 8,
    follow_up: 8,
    interview: 10,
    rejected: 0,
    offer_received: 10,
    closed: 0,
  };
  const statusFactor: OpportunityFactor = {
    key: "status",
    points: statusPoints[app.status] ?? 0,
    max: 10,
    detailCode: "status_current",
    detailValue: app.status,
  };

  const factors = [fit, timing, dossier, channel, statusFactor];
  const index = Math.max(0, Math.min(100, factors.reduce((sum, factor) => sum + factor.points, 0)));

  const archived = disqualified || expiry.expired || app.status === "rejected" || app.status === "closed";
  let band: OpportunityBand;
  if (app.status === "offer_received") band = "priority";
  else if (archived) band = "archive";
  else if (index >= 75) band = "priority";
  else if (index >= 50) band = "complete";
  else if (index >= 30) band = "watch";
  else band = "low";

  let action: OpportunityAction;
  if (app.status === "offer_received") {
    action = "review_offer";
  } else if (archived) {
    action = "archive";
  } else if (app.status === "interview") {
    action = "prepare_interview";
  } else if (APPLIED_STATUSES.has(app.status)) {
    if (isFollowUpDue(app, today)) action = "follow_up";
    else if (!app.followUpAt.trim()) action = "schedule_follow_up";
    else action = "verify";
  } else if (checks < 3) {
    action = "complete_dossier";
  } else {
    action = "apply";
  }

  return {
    applicationId: app.id,
    role: app.role,
    company: app.company,
    status: app.status,
    index,
    band,
    action,
    factors,
  };
}

/** Classe tous les dossiers par indice d'opportunité décroissant. */
export function buildOpportunityRadar(applications: ApplicationRecord[], context: CopilotContext): OpportunityAssessment[] {
  return applications
    .map((app) => assessOpportunity(app, context))
    .sort((a, b) => b.index - a.index || a.company.localeCompare(b.company, "fr") || a.role.localeCompare(b.role, "fr"));
}

/** Nombre maximal d'offres affichées côte à côte dans le comparateur. */
export const MAX_COMPARISON_ITEMS = 3;

/** Ajoute ou retire un dossier de la sélection de comparaison (3 offres maximum). */
export function toggleComparisonSelection(current: string[], applicationId: string, max = MAX_COMPARISON_ITEMS): string[] {
  if (current.includes(applicationId)) return current.filter((id) => id !== applicationId);
  if (current.length >= max) return current;
  return [...current, applicationId];
}

/**
 * Sélectionne dans l'ordre choisi les dossiers à comparer.
 * Les identifiants inconnus, les doublons et les dossiers au-delà de la limite sont ignorés.
 */
export function buildOpportunityComparison(
  applications: ApplicationRecord[],
  context: CopilotContext,
  applicationIds: string[],
  limit = MAX_COMPARISON_ITEMS,
): OpportunityAssessment[] {
  const safeLimit = Math.max(1, Math.min(limit, MAX_COMPARISON_ITEMS));
  const byId = new Map(applications.map((app) => [app.id, app]));
  const seen = new Set<string>();
  const selected: OpportunityAssessment[] = [];
  for (const id of applicationIds) {
    if (selected.length >= safeLimit) break;
    if (seen.has(id)) continue;
    const app = byId.get(id);
    if (!app) continue;
    seen.add(id);
    selected.push(assessOpportunity(app, context));
  }
  return selected;
}

/** Somme des points des cinq facteurs, plafonnée à 100 (identique à l'indice affiché). */
export function sumOpportunityFactors(factors: OpportunityFactor[]): number {
  return Math.max(0, Math.min(100, factors.reduce((sum, factor) => sum + factor.points, 0)));
}

/* -------------------------------------------------------------------------- */
/*  Briefing quotidien                                                         */
/* -------------------------------------------------------------------------- */

export type BriefingKind =
  | "deadline"
  | "interview"
  | "follow_up"
  | "cv"
  | "quick_apply"
  | "finish_draft"
  | "profile"
  | "follow_up_schedule"
  | "first_offer"
  | "expired";

export interface BriefingItem {
  id: string;
  kind: BriefingKind;
  applicationId?: string;
  target: CopilotTarget;
  /** Plus grand = plus prioritaire. */
  priority: number;
  /** Gain indicatif en clarté de recherche (0–40). */
  impact: number;
  params: Record<string, string | number | string[]>;
}

export interface BriefingInput extends CopilotContext {
  applications: ApplicationRecord[];
  profile: MasterProfile;
}

/**
 * Construit la liste des actions utiles du jour, triées par priorité.
 * Aucun envoi n'est effectué : chaque action ouvre la section concernée.
 */
export function buildDailyBriefing(input: BriefingInput): BriefingItem[] {
  const nowMs = input.now ?? Date.now();
  const today = todayFrom(nowMs, input.today);
  const context: CopilotContext = {
    cvDocuments: input.cvDocuments,
    cvAdaptations: input.cvAdaptations,
    now: nowMs,
    today,
  };
  const items: BriefingItem[] = [];
  const push = (item: Omit<BriefingItem, "id"> & { id?: string }) => {
    items.push({ ...item, id: item.id ?? `${item.kind}:${item.applicationId ?? "global"}` });
  };

  const applications = input.applications;
  if (applications.length === 0) {
    push({
      kind: "first_offer",
      target: "search",
      priority: 68,
      impact: 10,
      params: {},
    });
  }

  if (input.cvDocuments.length === 0) {
    push({ kind: "cv", target: "cvs", priority: 88, impact: 20, params: {} });
  }

  const missingFields = missingProfileFields(input.profile);
  if (missingFields.length > 0) {
    push({
      kind: "profile",
      target: "profile",
      priority: missingFields.length >= 3 ? 76 : 66,
      impact: 20,
      params: { count: missingFields.length, fields: missingFields },
    });
  }

  let expiredCount = 0;
  for (const app of applications) {
    const expiry = offerExpiryInfo(app, nowMs);
    const closed = app.status === "rejected" || app.status === "closed" || app.status === "offer_received";
    const applied = APPLIED_STATUSES.has(app.status);
    const role = app.role || "Poste";
    const company = app.company || "Entreprise";
    const assessment = assessOpportunity(app, context);

    if (expiry.expired) {
      if (!closed) expiredCount += 1;
      continue;
    }
    if (closed) continue;

    // Date limite proche (0 à 3 jours).
    if (expiry.daysLeft !== null && expiry.daysLeft <= 3) {
      const daysLeft = Math.max(0, expiry.daysLeft);
      push({
        kind: "deadline",
        applicationId: app.id,
        target: applied ? "applications" : "preparation",
        priority: 100 - daysLeft * 3,
        impact: 30,
        params: { role, company, daysLeft },
      });
    }

    if (app.status === "interview") {
      push({
        kind: "interview",
        applicationId: app.id,
        target: "simulator",
        priority: 96,
        impact: 35,
        params: { role, company },
      });
      continue;
    }

    if (isFollowUpDue(app, today)) {
      push({
        kind: "follow_up",
        applicationId: app.id,
        target: "applications",
        priority: 92,
        impact: 20,
        params: { role, company },
      });
      continue;
    }

    if (applied) {
      if (!app.followUpAt.trim()) {
        const appliedMs = Date.parse(app.appliedAt || app.createdAt);
        if (Number.isFinite(appliedMs) && nowMs - appliedMs >= 6 * DAY_MS) {
          push({
            kind: "follow_up_schedule",
            applicationId: app.id,
            target: "applications",
            priority: 70,
            impact: 15,
            params: { role, company },
          });
        }
      }
      continue;
    }

    if (app.status === "prepared" || app.status === "awaiting_approval") {
      if (assessment.index >= 45) {
        push({
          kind: "finish_draft",
          applicationId: app.id,
          target: "applications",
          priority: 78,
          impact: 22,
          params: { role, company, index: assessment.index },
        });
      }
      continue;
    }

    if (assessment.index >= 65) {
      push({
        kind: "quick_apply",
        applicationId: app.id,
        target: "preparation",
        priority: 72 + Math.min(8, Math.floor(assessment.index / 10)),
        impact: 25,
        params: { role, company, index: assessment.index },
      });
    }
  }

  if (expiredCount > 0) {
    push({
      kind: "expired",
      target: "applications",
      priority: 35,
      impact: 5,
      params: { count: expiredCount },
    });
  }

  return items
    .sort((a, b) => b.priority - a.priority || b.impact - a.impact || a.id.localeCompare(b.id))
    .slice(0, 8);
}

/* -------------------------------------------------------------------------- */
/*  Simulateur d'entretien                                                     */
/* -------------------------------------------------------------------------- */

export type InterviewCategory = "motivation" | "behavioral" | "technical" | "situational" | "closing";

export interface InterviewQuestion {
  id: string;
  category: InterviewCategory;
  prompt: string;
  hint: string;
  source: "adaptation" | "generated";
}

/** Termes génériques d'annonce qui n'identifient pas une compétence. */
const GENERIC_OFFER_TERMS = new Set([
  "poste", "offre", "offres", "emploi", "emplois", "candidat", "candidats", "candidate", "candidature",
  "candidatures", "entreprise", "organisations", "organisation", "mission", "missions", "profil", "profils",
  "recherche", "recherchons", "competence", "competences", "experience", "experiences", "formation",
  "diplome", "diplomes", "salaire", "contrat", "temps", "plein", "partiel", "lieu", "localisation",
  "date", "limite", "cloture", "equipe", "equipes", "travail", "projet", "projets", "gestion", "suivi",
  "appui", "avec", "pour", "dans", "vous", "nous", "vos", "nos", "qui", "que", "sur", "par", "plus",
  "tous", "toutes", "toute", "tout", "une", "des", "les", "aux", "est", "sont", "avoir", "etre", "sera",
  "seront", "selon", "chez", "entre", "sous", "afin", "ainsi", "aussi", "comme", "cette", "cet", "son",
  "leur", "leurs", "votre", "notre", "minimum", "maximum", "annees", "annee", "mois", "jours", "jour",
  "hebdomadaire", "quotidien", "temps", "plein", "cdd", "cdi", "stage", "stage", "junior", "senior",
  "data", "manager", "management", "responsable", "chef", "assistant", "assistante", "officier", "officiere",
  "coordinateur", "coordinatrice", "specialiste", "technicien", "technicienne", "agent", "agente", "charge",
  "chargee", "directeur", "directrice", "consultant", "consultante", "analyste",
]);

/** Extrait les termes métier les plus signifiants d'une offre (rôle d'abord, puis description). */
export function extractOfferTerms(app: ApplicationRecord, limit = 10): string[] {
  const source = `${app.role} ${app.jobDescription} ${app.notes}`;
  const terms = keywords(source, 60).filter((term) => !GENERIC_OFFER_TERMS.has(term));
  const seen = new Set<string>();
  const result: string[] = [];
  for (const term of terms) {
    if (seen.has(term)) continue;
    seen.add(term);
    result.push(term);
    if (result.length >= limit) break;
  }
  return result;
}

function pickText(locale: CopilotLocale, fr: string, en: string): string {
  return locale === "en" ? en : fr;
}

export function buildInterviewQuestions(
  app: ApplicationRecord,
  context: { profile: MasterProfile; adaptation?: CvAdaptation | null; locale?: CopilotLocale; limit?: number },
): InterviewQuestion[] {
  const locale = context.locale ?? "fr";
  const limit = Math.max(4, context.limit ?? 7);
  const role = app.role.trim() || pickText(locale, "ce poste", "this role");
  const company = app.company.trim() || pickText(locale, "cette organisation", "this organisation");
  const offerTerms = extractOfferTerms(app, 8);
  const skillPhrases = splitPhrases(context.profile.skills, 8);
  const focus = offerTerms[0] ?? skillPhrases[0] ?? "";
  const secondFocus = offerTerms[1] ?? skillPhrases[1] ?? focus;

  const questions: InterviewQuestion[] = [];
  const seenPrompts = new Set<string>();
  const add = (question: InterviewQuestion) => {
    const key = normalizeText(question.prompt);
    if (!key || seenPrompts.has(key) || questions.length >= limit) return;
    seenPrompts.add(key);
    questions.push(question);
  };

  add({
    id: "motivation",
    category: "motivation",
    source: "generated",
    prompt: pickText(
      locale,
      `Pourquoi le poste de ${role} chez ${company} vous intéresse-t-il, et quelles preuves concrètes de votre parcours pouvez-vous citer ?`,
      `Why does the ${role} role at ${company} interest you, and what concrete evidence from your experience can you cite?`,
    ),
    hint: pickText(
      locale,
      "Ancrez votre réponse dans deux faits vérifiables de votre parcours. Évitez les formules toutes faites.",
      "Ground your answer in two verifiable facts from your background. Avoid generic statements.",
    ),
  });

  const adaptationQuestions = uniqueStrings(
    (context.adaptation?.interviewQuestions ?? [])
      .map((question) => question.trim())
      .filter((question) => question.length >= 8),
  ).slice(0, 2);
  adaptationQuestions.forEach((prompt, index) => {
    add({
      id: `adaptation-${index + 1}`,
      category: "behavioral",
      source: "adaptation",
      prompt,
      hint: pickText(
        locale,
        "Appuyez-vous sur un exemple précis de votre expérience, sans inventer de faits.",
        "Use a specific example from your experience and do not invent facts.",
      ),
    });
  });

  add({
    id: "technical",
    category: "technical",
    source: "generated",
    prompt: focus
      ? pickText(
          locale,
          `Comment avez-vous déjà utilisé ${focus} concrètement ? Précisez votre rôle, les outils et le résultat obtenu.`,
          `How have you concretely used ${focus}? Describe your role, the tools and the outcome.`,
        )
      : pickText(
          locale,
          `Quelle réalisation professionnelle illustre le mieux votre adéquation au poste de ${role} ?`,
          `Which professional achievement best illustrates your fit for the ${role} role?`,
        ),
    hint: pickText(
      locale,
      "Décrivez votre contribution personnelle et un indicateur vérifiable.",
      "Describe your personal contribution and a verifiable indicator.",
    ),
  });

  add({
    id: "behavioral",
    category: "behavioral",
    source: "generated",
    prompt: secondFocus
      ? pickText(
          locale,
          `Racontez une situation où vous avez utilisé ${secondFocus} pour résoudre un problème concret. Quel a été le résultat ?`,
          `Tell us about a time you used ${secondFocus} to solve a concrete problem. What was the result?`,
        )
      : pickText(
          locale,
          "Racontez une situation où vous avez atteint un objectif difficile dans un délai serré. Quelle était votre part exacte ?",
          "Tell us about a time you achieved a difficult goal under a tight deadline. What was your exact contribution?",
        ),
    hint: pickText(
      locale,
      "Structurez avec la méthode STAR : situation, tâche, action, résultat chiffré si possible.",
      "Use the STAR method: situation, task, action and a quantified result where possible.",
    ),
  });

  add({
    id: "conflict",
    category: "situational",
    source: "generated",
    prompt: pickText(
      locale,
      "Racontez une situation où vous avez dû gérer une priorité contradictoire ou un désaccord. Comment avez-vous décidé, et qu'en est-il résulté ?",
      "Describe a time you had to manage conflicting priorities or a disagreement. How did you decide, and what happened?",
    ),
    hint: pickText(
      locale,
      "Montrez votre raisonnement et la décision prise. Restez factuel sur les personnes.",
      "Show your reasoning and the decision you made. Keep the facts about people neutral.",
    ),
  });

  add({
    id: "closing",
    category: "closing",
    source: "generated",
    prompt: pickText(
      locale,
      "Quelles questions poseriez-vous au recruteur à la fin de l'entretien pour vérifier que le poste correspond à vos objectifs ?",
      "What questions would you ask the recruiter at the end of the interview to check that the role matches your goals?",
    ),
    hint: pickText(
      locale,
      "Préparez deux questions sur les priorités du poste, les critères de réussite ou l'organisation de l'équipe.",
      "Prepare two questions about the role's priorities, success criteria or how the team works.",
    ),
  });

  return questions;
}

export interface InterviewStar {
  situation: boolean;
  task: boolean;
  action: boolean;
  result: boolean;
}

export interface InterviewEvaluation {
  /** Score global indicatif 0–100 (somme de 4 dimensions de 25 points). */
  score: number;
  dimensions: {
    structure: number;
    evidence: number;
    alignment: number;
    clarity: number;
  };
  star: InterviewStar;
  /** Codes de points forts, traduits par l'interface. */
  strengths: string[];
  /** Codes d'axes de progrès, traduits par l'interface. */
  improvements: string[];
  keywordsUsed: string[];
  keywordsMissing: string[];
  quantifiedCount: number;
  wordCount: number;
  aiWritingScore: number;
  /** Code de question de relance. */
  followUp: string;
}

const STAR_PATTERNS: Record<keyof InterviewStar, RegExp> = {
  situation: /\b(contexte|situation|lorsque|quand|à l'époque|a l'epoque|dans le cadre|chez|au sein de|pendant|when|during|at the time|context|while working)\b/i,
  task: /\b(objectif|mission|tâche|tache|responsable|je devais|il fallait|on m'a demandé|on m’a demandé|mon rôle|mon role|but|goal|task|my role|i had to|i was responsible)\b/i,
  action: /\b(j'ai|j’ai|nous avons|mis en place|développé|developpe|développé|organisé|organise|coordonné|coordonne|analysé|analyse|créé|cree|formé|forme|conduit|réalisé|realise|implémenté|implemente|i led|i built|i set up|i implemented|i coordinated|i analyzed|i created|i organised|i organized|we)\b/i,
  result: /\b(résultat|resultat|résultats|resultats|grâce|grace|ce qui a permis|gain|augment|réduit|reduit|baisse|économi|economi|satisfaction|délai|delai|impact|outcome|result|increased|reduced|saved|improved|achieved|delivered|permis de)\b/i,
};

const OWNERSHIP_PATTERN = /\b(j'ai|j’ai|nous avons|i have|i led|i built|i managed|i created|i implemented|i designed|i delivered|i coordinated|i analyzed|i organised|i organized)\b/i;
const FILLER_PATTERN = /\b(en fait|du coup|genre|voilà|voila|bref|euh|hum|basically|actually|like|you know|sort of|kind of)\b/gi;
const QUANTIFIED_PATTERN = /\d+(?:[.,]\d+)?\s*(?:%|pour\s*cent|points?|jours?|semaines?|mois|ans?|heures?|personnes?|bénéficiaires?|beneficiaires?|sites?|villages?|écoles?|ecoles?|projets?|USD|\$|CDF|KPI|tableaux?\s+de\s+bord|dashboards?|km)/gi;

function uniqueStrings(values: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const value of values) {
    const key = normalizeText(value);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    result.push(value);
  }
  return result;
}

/**
 * Analyse une réponse d'entretien avec des critères explicites et vérifiables :
 * structure STAR, preuves, lien avec l'offre et clarté. Ne prédit pas le recrutement.
 */
export function evaluateInterviewAnswer(
  answer: string,
  app: ApplicationRecord,
  profile: MasterProfile,
): InterviewEvaluation {
  const text = String(answer ?? "").trim();
  const wordCount = text ? text.split(/\s+/).filter(Boolean).length : 0;
  const offerTerms = extractOfferTerms(app, 8);
  const skillTerms = keywords(profile.skills, 6).filter((term) => !GENERIC_OFFER_TERMS.has(term));
  const terms = uniqueStrings([...offerTerms, ...skillTerms]).slice(0, 12);

  const answerNorm = normalizeText(text);
  const answerTokens = new Set(answerNorm.match(/[\p{L}\p{N}]+/gu) ?? []);
  const hasTerm = (term: string) => {
    const parts = normalizeText(term).split(" ").filter(Boolean);
    return parts.length > 0 && parts.every((part) => answerTokens.has(part));
  };
  const keywordsUsed = terms.filter(hasTerm);
  const keywordsMissing = terms.filter((term) => !hasTerm(term)).slice(0, 5);

  const star: InterviewStar = {
    situation: STAR_PATTERNS.situation.test(text),
    task: STAR_PATTERNS.task.test(text),
    action: STAR_PATTERNS.action.test(text),
    result: STAR_PATTERNS.result.test(text),
  };
  const starCount = Object.values(star).filter(Boolean).length;

  let structure = starCount * 5 + (starCount === 4 && wordCount >= 50 ? 5 : 0);
  if (wordCount < 25) structure = Math.min(structure, 10);

  const ownership = OWNERSHIP_PATTERN.test(text);
  const quantifiedCount = (text.match(QUANTIFIED_PATTERN) ?? []).length;
  let evidence =
    Math.min(15, quantifiedCount * 5)
    + (ownership ? 5 : 0)
    + (keywordsUsed.length >= 2 ? 5 : keywordsUsed.length === 1 ? 2 : 0);
  evidence = Math.max(0, Math.min(25, evidence));

  let alignment = 10;
  if (terms.length > 0) {
    alignment = Math.round((keywordsUsed.length / terms.length) * 25);
    const roleNorm = normalizeText(app.role);
    if (roleNorm.length >= 4 && answerNorm.includes(roleNorm)) alignment += 2;
  }
  alignment = Math.max(0, Math.min(25, alignment));

  const aiWritingScore = detectAiWriting(text).score;
  const fillerCount = (text.match(FILLER_PATTERN) ?? []).length;
  const sentenceCount = text.split(/[.!?]+/).filter((sentence) => sentence.trim().length > 0).length || 1;
  const averageSentence = wordCount / sentenceCount;
  let clarity = wordCount === 0 ? 0 : 25;
  if (wordCount > 0 && wordCount < 25) clarity -= 12;
  else if (wordCount >= 25 && wordCount < 50) clarity -= 5;
  if (averageSentence > 32) clarity -= 5;
  if (aiWritingScore >= 25) clarity -= 6;
  if (aiWritingScore >= 55) clarity -= 6;
  if (fillerCount >= 3) clarity -= 4;
  if (wordCount > 220) clarity -= 3;
  clarity = Math.max(0, Math.min(25, clarity));

  let score = structure + evidence + alignment + clarity;
  if (wordCount < 25) score = Math.min(score, 35);
  score = Math.max(0, Math.min(100, Math.round(score)));

  const strengths: string[] = [];
  if (starCount >= 3) strengths.push("star_strong");
  if (quantifiedCount > 0 && ownership) strengths.push("quantified");
  if (keywordsUsed.length >= 2) strengths.push("aligned");
  if (ownership) strengths.push("ownership");
  if (wordCount >= 50 && wordCount <= 200 && aiWritingScore < 25) strengths.push("clear");
  if (strengths.length === 0 && wordCount >= 20) strengths.push("started");

  const improvements: string[] = [];
  if (!star.situation) improvements.push("add_situation");
  if (!star.task) improvements.push("add_task");
  if (!star.action) improvements.push("add_action");
  if (!star.result) improvements.push("add_result");
  if (quantifiedCount === 0) improvements.push("add_numbers");
  if (terms.length > 0 && keywordsMissing.length > 0 && wordCount > 0) improvements.push("add_keywords");
  if (wordCount < 20) improvements.push("too_short", "example");
  else if (wordCount < 40) improvements.push("too_short");
  if (wordCount > 220) improvements.push("too_long");
  if (aiWritingScore >= 25) improvements.push("ai_tics");
  if (fillerCount >= 3) improvements.push("filler");
  if (averageSentence > 32 && wordCount > 0) improvements.push("long_sentences");

  let followUp = "next_example";
  if (wordCount < 20) followUp = "example";
  else if (!star.result) followUp = "result";
  else if (quantifiedCount === 0) followUp = "numbers";
  else if (!star.action) followUp = "action";
  else if (keywordsMissing.length > 0) followUp = "keywords";

  return {
    score,
    dimensions: { structure, evidence, alignment, clarity },
    star,
    strengths: uniqueStrings(strengths),
    improvements: uniqueStrings(improvements),
    keywordsUsed,
    keywordsMissing,
    quantifiedCount,
    wordCount,
    aiWritingScore,
    followUp,
  };
}

/* -------------------------------------------------------------------------- */
/*  Persistance locale des tentatives                                          */
/* -------------------------------------------------------------------------- */

export const COPILOT_STORAGE_PREFIX = "aubaine-job.copilot.v1:";

export interface InterviewAttempt {
  id: string;
  applicationId: string;
  questionId: string;
  question: string;
  answer: string;
  evaluation: InterviewEvaluation;
  createdAt: string;
}

export interface CopilotStore {
  attempts: InterviewAttempt[];
}

export function copilotStorageKey(ownerKey: string): string {
  return `${COPILOT_STORAGE_PREFIX}${ownerKey || "local"}`;
}

export function emptyCopilotStore(): CopilotStore {
  return { attempts: [] };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function readAttempt(value: unknown): InterviewAttempt | null {
  if (!isRecord(value)) return null;
  const evaluation = value.evaluation;
  if (!isRecord(evaluation) || !isRecord(evaluation.dimensions) || !isRecord(evaluation.star)) return null;
  if (typeof value.applicationId !== "string" || typeof value.questionId !== "string" || typeof value.answer !== "string") return null;
  return {
    id: typeof value.id === "string" ? value.id : crypto.randomUUID(),
    applicationId: value.applicationId,
    questionId: value.questionId,
    question: typeof value.question === "string" ? value.question : "",
    answer: value.answer,
    evaluation: evaluation as unknown as InterviewEvaluation,
    createdAt: typeof value.createdAt === "string" ? value.createdAt : new Date().toISOString(),
  };
}

export function loadCopilotStore(ownerKey: string): CopilotStore {
  try {
    if (typeof localStorage === "undefined") return emptyCopilotStore();
    const raw = localStorage.getItem(copilotStorageKey(ownerKey));
    if (!raw) return emptyCopilotStore();
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed) || !Array.isArray(parsed.attempts)) return emptyCopilotStore();
    const attempts = parsed.attempts
      .map(readAttempt)
      .filter((attempt): attempt is InterviewAttempt => attempt !== null)
      .slice(0, 80);
    return { attempts };
  } catch {
    return emptyCopilotStore();
  }
}

export function saveCopilotStore(ownerKey: string, store: CopilotStore): void {
  try {
    if (typeof localStorage === "undefined") return;
    localStorage.setItem(copilotStorageKey(ownerKey), JSON.stringify({ attempts: store.attempts.slice(0, 80) }));
  } catch {
    // Stockage indisponible (navigation privée, quota) : l'analyse reste utilisable sans persistance.
  }
}

export function recordInterviewAttempt(store: CopilotStore, attempt: InterviewAttempt, max = 80): CopilotStore {
  const attempts = [attempt, ...store.attempts.filter((item) => item.id !== attempt.id)].slice(0, max);
  return { attempts };
}

/** Dernière analyse enregistrée pour une question donnée d'une offre. */
export function latestAttemptFor(store: CopilotStore, applicationId: string, questionId: string): InterviewAttempt | null {
  return store.attempts.find((item) => item.applicationId === applicationId && item.questionId === questionId) ?? null;
}
