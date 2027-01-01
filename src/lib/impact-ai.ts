import { HUMAN_WRITING_RULES, rewriteAiWriting } from "./ai-writing";
import {
  IMPACT_SECTORS,
  type ImpactActivity,
  type ImpactBudgetLine,
  type ImpactRisk,
} from "./impact";

/** Formulaire d'entrée du générateur de projets (partagé client / Worker). */
export interface ImpactGenerateInput {
  idea: string;
  title: string;
  sector: string;
  country: string;
  province: string;
  beneficiaries: string;
  beneficiariesDirect: number;
  beneficiariesIndirect: number;
  budget: number;
  currency: string;
  targetFunder: string;
  deadline: string;
}

export interface ImpactGeneratedContent {
  title: string;
  summary: string;
  context: string;
  problem: string;
  generalObjective: string;
  specificObjectives: string[];
  results: string[];
  activities: ImpactActivity[];
  indicators: string[];
  risks: ImpactRisk[];
  budgetLines: ImpactBudgetLine[];
  fundingPlan: string;
  timeline: string;
  sustainability: string;
  safeguarding: string;
  exitStrategy: string;
}

function text(value: unknown, maxLength: number): string {
  return String(value ?? "")
    .replace(/\u0000/g, "")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, maxLength);
}

function humanText(value: unknown, maxLength: number): string {
  return text(rewriteAiWriting(text(value, maxLength)).text, maxLength);
}

function numberIn(value: unknown, min: number, max: number, fallback = 0): number {
  const parsed = typeof value === "number" ? value : Number(String(value ?? "").replace(",", "."));
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, parsed));
}

export function normalizeImpactInput(raw: unknown): ImpactGenerateInput {
  const source = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const currency = text(source.currency, 8).toUpperCase();
  return {
    idea: text(source.idea, 3000),
    title: text(source.title, 220),
    sector: text(source.sector, 160),
    country: text(source.country, 120) || "République démocratique du Congo",
    province: text(source.province, 120),
    beneficiaries: text(source.beneficiaries, 300),
    beneficiariesDirect: Math.round(numberIn(source.beneficiariesDirect, 0, 1_000_000_000)),
    beneficiariesIndirect: Math.round(numberIn(source.beneficiariesIndirect, 0, 1_000_000_000)),
    budget: numberIn(source.budget, 0, 1_000_000_000_000),
    currency: ["USD", "CDF", "EUR"].includes(currency) ? currency : "USD",
    targetFunder: text(source.targetFunder, 200),
    deadline: text(source.deadline, 20),
  };
}

export function buildImpactGenerateMessages(input: ImpactGenerateInput): { role: string; content: string }[] {
  const system =
    "Tu es Aubaine AI, assistant de conception de projets d'AUBAINE IMPACT & Financement. " +
    "Tu accompagnes des porteurs de projets, ONG, associations, coopératives et institutions en République démocratique du Congo et dans le monde.\n" +
    "Règles strictes :\n" +
    "- N'invente jamais de statistiques, de chiffres, de dates, de bénéficiaires, de noms d'organisations ni d'appels à projets.\n" +
    "- Utilise uniquement les informations fournies par l'utilisateur. Pour toute donnée manquante, écris \"[À compléter]\" sans la deviner.\n" +
    "- Ne garantis jamais qu'un projet obtiendra un financement.\n" +
    "- Les projets concernant des mineurs doivent être encadrés par une organisation responsable ou un représentant légal : mentionne-le dans safeguarding.\n" +
    "- Rédige en français, de façon concrète et professionnelle.\n" +
    "- Réponds uniquement avec un JSON valide de la forme : " +
    "{\"title\":\"\",\"summary\":\"\",\"context\":\"\",\"problem\":\"\",\"generalObjective\":\"\",\"specificObjectives\":[\"\"],\"results\":[\"\"],\"activities\":[{\"activity\":\"\",\"timeline\":\"\",\"indicator\":\"\"}],\"indicators\":[\"\"],\"risks\":[{\"risk\":\"\",\"mitigation\":\"\"}],\"budgetLines\":[{\"category\":\"\",\"label\":\"\",\"quantity\":1,\"unitCost\":0}],\"fundingPlan\":\"\",\"timeline\":\"\",\"sustainability\":\"\",\"safeguarding\":\"\",\"exitStrategy\":\"\"}.\n" +
    "- budgetLines doit respecter la devise et le montant indiqués sans ajouter de montant non demandé ; si le budget est absent, laisse unitCost à 0.\n" +
    HUMAN_WRITING_RULES;
  const payload = {
    secteur: input.sector || "[À compléter]",
    secteur_connu: IMPACT_SECTORS.includes(input.sector),
    titre_souhaite: input.title,
    pays: input.country,
    province: input.province,
    groupe_beneficiaire: input.beneficiaries,
    beneficiaires_directs: input.beneficiariesDirect,
    beneficiaires_indirects: input.beneficiariesIndirect,
    budget_disponible: input.budget,
    devise: input.currency,
    bailleur_cible: input.targetFunder,
    date_limite: input.deadline,
    idee: input.idea,
  };
  return [
    { role: "system", content: system },
    { role: "user", content: JSON.stringify(payload) },
  ];
}

function cleanStringList(value: unknown, maxItems: number, maxLength: number): string[] {
  const list = Array.isArray(value) ? value : [];
  return list
    .map((item) => humanText(item, maxLength))
    .filter(Boolean)
    .slice(0, maxItems);
}

/** Valide et borne le JSON produit par l'IA. Retourne null si aucun contenu exploitable. */
export function sanitizeGeneratedProject(raw: unknown): ImpactGeneratedContent | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const source = raw as Record<string, unknown>;
  const content: ImpactGeneratedContent = {
    title: humanText(source.title, 220),
    summary: humanText(source.summary, 2500),
    context: humanText(source.context, 4000),
    problem: humanText(source.problem, 3000),
    generalObjective: humanText(source.generalObjective, 1200),
    specificObjectives: cleanStringList(source.specificObjectives, 8, 500),
    results: cleanStringList(source.results, 10, 500),
    activities: (Array.isArray(source.activities) ? source.activities : [])
      .slice(0, 20)
      .map((item) => {
        const row = (item && typeof item === "object" ? item : {}) as Record<string, unknown>;
        return {
          activity: humanText(row.activity, 500),
          timeline: humanText(row.timeline, 160),
          indicator: humanText(row.indicator, 300),
        };
      })
      .filter((item) => item.activity),
    indicators: cleanStringList(source.indicators, 15, 400),
    risks: (Array.isArray(source.risks) ? source.risks : [])
      .slice(0, 15)
      .map((item) => {
        const row = (item && typeof item === "object" ? item : {}) as Record<string, unknown>;
        return {
          risk: humanText(row.risk, 500),
          mitigation: humanText(row.mitigation, 600),
        };
      })
      .filter((item) => item.risk),
    budgetLines: (Array.isArray(source.budgetLines) ? source.budgetLines : [])
      .slice(0, 40)
      .map((item, index) => {
        const row = (item && typeof item === "object" ? item : {}) as Record<string, unknown>;
        return {
          id: `line-${index + 1}`,
          category: humanText(row.category, 120) || "Général",
          label: humanText(row.label, 300),
          quantity: numberIn(row.quantity, 0, 1_000_000_000, 1),
          unitCost: numberIn(row.unitCost, 0, 1_000_000_000_000),
        };
      })
      .filter((line) => line.label),
    fundingPlan: humanText(source.fundingPlan, 2500),
    timeline: humanText(source.timeline, 2500),
    sustainability: humanText(source.sustainability, 2000),
    safeguarding: humanText(source.safeguarding, 2000),
    exitStrategy: humanText(source.exitStrategy, 2000),
  };
  if (!content.title && !content.summary && !content.generalObjective) return null;
  return content;
}

/**
 * Brouillon structuré de secours quand l'IA est indisponible : reprend uniquement
 * la demande de l'utilisateur et signale explicitement ce qui reste à compléter.
 */
export function buildImpactDraftFallback(input: ImpactGenerateInput): ImpactGeneratedContent {
  const words = input.idea.split(/\s+/).filter(Boolean).slice(0, 12).join(" ");
  const title = input.title || (words ? `${words.charAt(0).toUpperCase()}${words.slice(1)}` : "Nouveau projet");
  const budgetLine: ImpactBudgetLine[] = input.budget > 0
    ? [{
        id: "line-1",
        category: "Activité principale",
        label: "Enveloppe indicative à ventiler par activité",
        quantity: 1,
        unitCost: input.budget,
      }]
    : [];
  return {
    title,
    summary: input.idea,
    context: `[À compléter] Contexte et justification du projet à ${input.province || input.country}.`,
    problem: `[À compléter] Problème ou besoin prioritaire visé par ce projet${input.beneficiaries ? ` pour ${input.beneficiaries}` : ""}.`,
    generalObjective: `[À compléter] Objectif général du projet dans le secteur « ${input.sector || "à préciser"} ».`,
    specificObjectives: ["[À compléter] Objectif spécifique 1", "[À compléter] Objectif spécifique 2"],
    results: ["[À compléter] Résultat attendu 1"],
    activities: [{
      activity: "[À compléter] Activité principale",
      timeline: input.deadline ? `Échéance : ${input.deadline}` : "[À compléter]",
      indicator: "[À compléter] Indicateur",
    }],
    indicators: ["[À compléter] Indicateur de performance"],
    risks: [{ risk: "[À compléter] Risque principal", mitigation: "[À compléter] Mesure d'atténuation" }],
    budgetLines: budgetLine,
    fundingPlan: input.targetFunder
      ? `Bailleur ciblé : ${input.targetFunder}. [À compléter] Plan de financement.`
      : "[À compléter] Plan de financement.",
    timeline: "[À compléter] Chronogramme prévisionnel.",
    sustainability: "[À compléter] Stratégie de pérennisation.",
    safeguarding: "[À compléter] Mesures de protection et de sauvegarde (pour tout projet impliquant des mineurs, préciser l'organisation responsable ou le représentant légal).",
    exitStrategy: "[À compléter] Stratégie de sortie.",
  };
}
