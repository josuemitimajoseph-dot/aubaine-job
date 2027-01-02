/**
 * AUBAINE IMPACT & Financement : référentiel, modèle de données et calculs purs.
 * Aucune fonction de ce fichier n'invente de donnée : tout contenu projet vient de
 * l'utilisateur ou d'une génération IA explicitement relue avant utilisation.
 */

import { DONOR_DIRECTORY, DONOR_DIRECTORY_CATEGORIES } from "./impact-donor-directory";

export type ImpactProjectStatus =
  | "idea"
  | "design"
  | "submitted"
  | "funded"
  | "running"
  | "closed";

export const IMPACT_STATUS_ORDER: ImpactProjectStatus[] = [
  "idea",
  "design",
  "submitted",
  "funded",
  "running",
  "closed",
];

export const IMPACT_STATUS_LABELS: Record<ImpactProjectStatus, string> = {
  idea: "Idée",
  design: "Élaboration",
  submitted: "Dossier soumis",
  funded: "Financement obtenu",
  running: "Exécution",
  closed: "Clôturé / audité",
};

export interface ImpactBudgetLine {
  id: string;
  category: string;
  label: string;
  quantity: number;
  unitCost: number;
}

export interface ImpactRisk {
  risk: string;
  mitigation: string;
}

export interface ImpactActivity {
  activity: string;
  timeline: string;
  indicator: string;
}

export interface ImpactDisbursement {
  id: string;
  date: string;
  amount: number;
  note: string;
}

/** Étapes simples, en langage humain, avant la soumission manuelle sur le portail du bailleur. */
export const IMPACT_SUBMISSION_STAGES = [
  "À reformuler",
  "Texte reformulé",
  "Éligibilité vérifiée",
  "Dossier prêt",
  "Soumis sur le portail",
] as const;

/** Points de contrôle reformulés en questions claires, avant de déposer un dossier. */
export const HUMAN_PRE_SUBMISSION_CHECKS: string[] = [
  "Le besoin local est-il expliqué simplement et vérifié sur le terrain ?",
  "Les bénéficiaires et la zone d’action sont-ils précisés ?",
  "Le budget est-il chiffré et cohérent avec les activités ?",
  "Les conditions d’éligibilité du bailleur ont-elles été lues sur son site officiel ?",
  "Les pièces demandées sont-elles réunies et à jour ?",
  "Le lien officiel de dépôt et la date limite sont-ils notés ?",
];

export type ImpactSubmissionStage = (typeof IMPACT_SUBMISSION_STAGES)[number];

export interface ImpactSubmissionTrack {
  id: string;
  title: string;
  funder: string;
  sector: string;
  province: string;
  deadline: string;
  portalUrl: string;
  stage: ImpactSubmissionStage;
  /** Lien facultatif vers une fiche projet Impact existante. */
  projectId: string;
  /** Points de contrôle validés (libellés issus de la checklist de veille). */
  checklist: string[];
  submittedAt: string;
  reference: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export function isImpactSubmissionStage(value: unknown): value is ImpactSubmissionStage {
  return typeof value === "string" && (IMPACT_SUBMISSION_STAGES as readonly string[]).includes(value);
}

export interface ImpactProject {
  id: string;
  title: string;
  sector: string;
  country: string;
  province: string;
  beneficiaries: string;
  beneficiariesDirect: number;
  beneficiariesIndirect: number;
  problem: string;
  idea: string;
  summary: string;
  context: string;
  generalObjective: string;
  specificObjectives: string[];
  results: string[];
  activities: ImpactActivity[];
  indicators: string[];
  risks: ImpactRisk[];
  budgetLines: ImpactBudgetLine[];
  currency: string;
  fundingPlan: string;
  timeline: string;
  sustainability: string;
  safeguarding: string;
  exitStrategy: string;
  status: ImpactProjectStatus;
  targetFunder: string;
  deadline: string;
  notes: string;
  disbursements: ImpactDisbursement[];
  aiGenerated: boolean;
  createdAt: string;
  updatedAt: string;
}

/** Référentiel des 25 domaines d'intervention (extensible par l'utilisateur sans modifier le code). */
export const IMPACT_SECTORS: string[] = [
  "Éducation et formation professionnelle",
  "Santé publique",
  "Entrepreneuriat et création d'emplois",
  "Agriculture et sécurité alimentaire",
  "Nutrition",
  "Environnement et changement climatique",
  "Eau, hygiène et assainissement (WASH)",
  "Protection de l'enfance",
  "Autonomisation des femmes",
  "Protection des personnes vulnérables",
  "Assistance humanitaire d'urgence",
  "Paix et cohésion sociale",
  "Droits humains et gouvernance",
  "Inclusion des personnes handicapées",
  "Transformation numérique",
  "Innovation technologique",
  "Énergies renouvelables",
  "Développement communautaire",
  "Culture, arts et sport",
  "Migration et réintégration",
  "Logement et abris d'urgence",
  "Santé mentale et soutien psychosocial",
  "Infrastructures communautaires",
  "Recherche scientifique",
  "Développement économique local",
];

/** Priorités de financement humanitaire couramment recherchées par les bailleurs. */
export const IMPACT_FUNDING_PRIORITIES: { label: string; keywords: string[] }[] = [
  { label: "Assistance aux populations affectées par les crises", keywords: ["crise", "urgence", "humanitaire", "déplacé", "catastrophe", "conflit"] },
  { label: "Lutte contre l'insécurité alimentaire", keywords: ["sécurité alimentaire", "insécurité alimentaire", "faim", "alimentaire", "agricole"] },
  { label: "Nutrition infantile", keywords: ["nutrition", "infantile", "malnutrition", "enfant"] },
  { label: "Santé maternelle et infantile", keywords: ["santé maternelle", "maternelle", "infantile", "grossesse", "santé"] },
  { label: "Prévention des épidémies", keywords: ["épidémie", "choléra", "rougeole", "vaccination", "prévention", "santé publique"] },
  { label: "Accès à l'eau potable", keywords: ["eau potable", "eau", "wash", "hygiène", "assainissement", "forage"] },
  { label: "Éducation en situation d'urgence", keywords: ["éducation", "école", "scolarisation", "formation", "alphabétisation"] },
  { label: "Protection contre les violences basées sur le genre", keywords: ["genre", "violence", "vbg", "femme", "fille"] },
  { label: "Réinsertion socio-économique des jeunes", keywords: ["jeune", "insertion", "réinsertion", "emploi", "entrepreneuriat", "formation professionnelle"] },
  { label: "Autonomisation des femmes", keywords: ["autonomisation", "femme", "entrepreneuriat féminin", "genre"] },
  { label: "Relèvement économique", keywords: ["relèvement", "économie", "revenu", "moyen d'existence", "développement économique", "coopérative"] },
  { label: "Agriculture résiliente", keywords: ["agriculture", "résilien", "semence", "culture", "élevage", "pêche"] },
  { label: "Adaptation climatique", keywords: ["climat", "adaptation", "environnement", "énergie", "renouvelable", "déforestation"] },
  { label: "Protection des personnes déplacées", keywords: ["déplacé", "réfugié", "retour", "migration", "abri", "logement"] },
  { label: "Consolidation de la paix", keywords: ["paix", "cohésion", "dialogue", "médiation", "gouvernance"] },
];

/** Portails officiels de bailleurs et d'opportunités de financement (liens externes à vérifier). */
export interface ImpactFunder {
  name: string;
  category: string;
  scope: string;
  url: string;
  note: string;
}

export const IMPACT_FUNDER_CATEGORIES: string[] = [
  "Toutes",
  "Nations unies",
  "Institutions financières",
  "Fonds & fondations",
  "Coopération",
  "RDC",
  ...DONOR_DIRECTORY_CATEGORIES.filter((item) => item !== "Toutes"),
];

export const IMPACT_FUNDERS: ImpactFunder[] = [
  { name: "UNICEF", category: "Nations unies", scope: "International", url: "https://www.unicef.org/fr/partenariats", note: "Partenariats, appels d'offres et coopération avec les organisations partenaires." },
  { name: "PNUD", category: "Nations unies", scope: "International", url: "https://www.undp.org/fr", note: "Programmes pays, appels à propositions et partenariats." },
  { name: "OMS", category: "Nations unies", scope: "International", url: "https://www.who.int/fr", note: "Santé publique, subventions et partenariats techniques." },
  { name: "PAM (WFP)", category: "Nations unies", scope: "International", url: "https://fr.wfp.org", note: "Sécurité alimentaire, nutrition et partenariats opérationnels." },
  { name: "FAO", category: "Nations unies", scope: "International", url: "https://www.fao.org/home/fr", note: "Agriculture, sécurité alimentaire et appels à propositions." },
  { name: "HCR (UNHCR)", category: "Nations unies", scope: "International", url: "https://www.unhcr.org/fr", note: "Protection des personnes déplacées et réfugiées, appels partenaires." },
  { name: "OCHA", category: "Nations unies", scope: "International", url: "https://www.unocha.org", note: "Coordination humanitaire, plans de réponse et fonds humanitaires." },
  { name: "UN Partner Portal", category: "Nations unies", scope: "International", url: "https://www.unpartnerportal.org", note: "Portail commun des agences ONU pour les appels à partenariat." },
  { name: "Banque mondiale", category: "Institutions financières", scope: "International", url: "https://www.worldbank.org/en/projects-operations/procurement", note: "Marchés, projets et financements de développement." },
  { name: "Banque africaine de développement", category: "Institutions financières", scope: "Afrique", url: "https://www.afdb.org/fr", note: "Financement de projets et appels d'offres en Afrique." },
  { name: "Union européenne", category: "Coopération", scope: "International", url: "https://international-partnerships.ec.europa.eu/funding-and-grants_en", note: "Appels à propositions et subventions de l'UE." },
  { name: "Union africaine", category: "Coopération", scope: "Afrique", url: "https://au.int/fr", note: "Programmes continentaux et partenariats." },
  { name: "Fonds mondial", category: "Fonds & fondations", scope: "International", url: "https://www.theglobalfund.org/en/", note: "Santé : VIH, tuberculose, paludisme et renforcement des systèmes." },
  { name: "Fonds vert pour le climat (GCF)", category: "Fonds & fondations", scope: "International", url: "https://www.greenclimate.fund", note: "Adaptation et atténuation climatiques, accès via entités accréditées." },
  { name: "Global Environment Facility (GEF)", category: "Fonds & fondations", scope: "International", url: "https://www.thegef.org", note: "Environnement, biodiversité et climat." },
  { name: "Global Innovation Fund", category: "Fonds & fondations", scope: "International", url: "https://www.globalinnovation.fund", note: "Financement d'innovations à impact social." },
  { name: "Grand Challenges Canada", category: "Fonds & fondations", scope: "International", url: "https://www.grandchallenges.ca", note: "Innovations en santé mondiale et développement." },
  { name: "Tony Elumelu Foundation", category: "Fonds & fondations", scope: "Afrique", url: "https://www.tefconnect.net", note: "Programme d'entrepreneuriat pour les jeunes Africains." },
  { name: "Mastercard Foundation", category: "Fonds & fondations", scope: "Afrique", url: "https://mastercardfdn.org", note: "Éducation, emploi des jeunes et inclusion financière." },
  { name: "Fondation de France", category: "Fonds & fondations", scope: "International", url: "https://www.fondationdefrance.org/fr", note: "Fondations abritées et appels à projets." },
  { name: "GlobalGiving", category: "Fonds & fondations", scope: "International", url: "https://www.globalgiving.org", note: "Collecte de fonds pour les organisations à but non lucratif." },
  { name: "Enabel (coopération belge)", category: "Coopération", scope: "International", url: "https://www.enabel.be/fr", note: "Appels à propositions et partenariats de développement." },
  { name: "AFD (France)", category: "Coopération", scope: "International", url: "https://www.afd.fr", note: "Financement du développement et appels à projets." },
  { name: "Ministère du Plan (RDC)", category: "RDC", scope: "République démocratique du Congo", url: "https://www.plan.gouv.cd", note: "Programmation et politiques de développement nationales." },
  { name: "Fonds de Promotion de l'Industrie (FPI)", category: "RDC", scope: "République démocratique du Congo", url: "https://fpi.cd", note: "Financement des projets industriels et des PME en RDC." },
  { name: "ANAPI (RDC)", category: "RDC", scope: "République démocratique du Congo", url: "https://anapi.cd", note: "Agence nationale pour la promotion des investissements." },
  ...DONOR_DIRECTORY.map((portal) => ({
    name: portal.name,
    category: portal.category,
    scope: "International",
    url: portal.url,
    note: `${portal.domains}.${portal.note ? ` ${portal.note}` : ""}`,
  })),
];

/** Les 15 étapes du cycle de financement accompagnées par AUBAINE IMPACT. */
export const IMPACT_LIFECYCLE: string[] = [
  "Détection des besoins communautaires",
  "Recherche d'idées de projets pertinentes",
  "Élaboration des projets",
  "Analyse de faisabilité",
  "Validation technique et financière",
  "Recherche de bailleurs de fonds",
  "Adaptation des dossiers aux exigences des bailleurs",
  "Soumission des candidatures",
  "Suivi des dossiers",
  "Gestion des conventions de financement",
  "Suivi des décaissements",
  "Exécution des projets financés",
  "Suivi et évaluation",
  "Production des rapports",
  "Clôture et audit des projets",
];

export const IMPACT_PROVINCES_RDC: string[] = [
  "Kinshasa",
  "Kongo-Central",
  "Kwango",
  "Kwilu",
  "Mai-Ndombe",
  "Kasaï",
  "Kasaï-Central",
  "Kasaï-Oriental",
  "Lomami",
  "Sankuru",
  "Maniema",
  "Sud-Kivu",
  "Nord-Kivu",
  "Ituri",
  "Tshopo",
  "Bas-Uele",
  "Haut-Uele",
  "Tshuapa",
  "Haut-Katanga",
  "Haut-Lomami",
  "Lualaba",
  "Tanganyika",
  "Mongala",
  "Nord-Ubangi",
  "Sud-Ubangi",
  "Équateur",
];

export function isImpactStatus(value: unknown): value is ImpactProjectStatus {
  return typeof value === "string" && (IMPACT_STATUS_ORDER as string[]).includes(value);
}

export function impactBudgetTotal(lines: ImpactBudgetLine[]): number {
  return lines.reduce((total, line) => {
    const quantity = Number.isFinite(line.quantity) ? line.quantity : 0;
    const unitCost = Number.isFinite(line.unitCost) ? line.unitCost : 0;
    return total + Math.max(0, quantity) * Math.max(0, unitCost);
  }, 0);
}

export function impactDisbursedTotal(disbursements: ImpactDisbursement[]): number {
  return disbursements.reduce(
    (total, item) => total + (Number.isFinite(item.amount) ? Math.max(0, item.amount) : 0),
    0,
  );
}

export function impactBudgetByCategory(lines: ImpactBudgetLine[]): { category: string; amount: number }[] {
  const totals = new Map<string, number>();
  for (const line of lines) {
    const category = line.category.trim() || "Non classé";
    const amount = Math.max(0, Number.isFinite(line.quantity) ? line.quantity : 0)
      * Math.max(0, Number.isFinite(line.unitCost) ? line.unitCost : 0);
    totals.set(category, (totals.get(category) ?? 0) + amount);
  }
  return [...totals.entries()].map(([category, amount]) => ({ category, amount }));
}

export function formatImpactAmount(amount: number, currency: string): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const code = (currency || "USD").trim().toUpperCase();
  try {
    return new Intl.NumberFormat("fr-FR", {
      style: "currency",
      currency: code,
      maximumFractionDigits: code === "CDF" ? 0 : 2,
    }).format(safe);
  } catch {
    return `${safe.toFixed(2)} ${code}`;
  }
}

/** Priorités de financement que le texte du projet recoupe (par mots-clés, sans IA). */
export function impactPriorityMatches(project: Pick<ImpactProject, "sector" | "title" | "summary" | "problem" | "context" | "idea">): string[] {
  const haystack = [project.sector, project.title, project.summary, project.problem, project.context, project.idea]
    .join(" ")
    .toLocaleLowerCase("fr");
  if (!haystack.trim()) return [];
  return IMPACT_FUNDING_PRIORITIES
    .filter((priority) => priority.keywords.some((keyword) => haystack.includes(keyword)))
    .map((priority) => priority.label);
}

export interface ImpactReadiness {
  score: number;
  checks: { label: string; ok: boolean }[];
}

/** Score de préparation du dossier (0 à 100) : aide à repérer les pièces manquantes. */
export function impactReadiness(project: ImpactProject): ImpactReadiness {
  const checks = [
    { label: "Titre et secteur renseignés", ok: Boolean(project.title.trim() && project.sector.trim()) },
    { label: "Problème documenté (40 caractères minimum)", ok: project.problem.trim().length >= 40 },
    { label: "Objectif général défini", ok: project.generalObjective.trim().length >= 15 },
    { label: "Objectifs spécifiques (2 minimum)", ok: project.specificObjectives.filter((item) => item.trim()).length >= 2 },
    { label: "Résultats attendus", ok: project.results.filter((item) => item.trim()).length >= 1 },
    { label: "Activités planifiées", ok: project.activities.some((item) => item.activity.trim()) },
    { label: "Indicateurs de performance", ok: project.indicators.filter((item) => item.trim()).length >= 1 },
    { label: "Budget détaillé chiffré", ok: impactBudgetTotal(project.budgetLines) > 0 },
    { label: "Risques et mesures d'atténuation", ok: project.risks.some((item) => item.risk.trim() && item.mitigation.trim()) },
    { label: "Chronogramme renseigné", ok: project.timeline.trim().length >= 5 },
    { label: "Mesures de sauvegarde", ok: project.safeguarding.trim().length >= 10 },
    { label: "Bailleur ciblé ou plan de financement", ok: Boolean(project.targetFunder.trim() || project.fundingPlan.trim()) },
  ];
  const done = checks.filter((check) => check.ok).length;
  return { score: Math.round((done / checks.length) * 100), checks };
}

export function filterImpactFunders(query: string, category: string): ImpactFunder[] {
  const q = query.trim().toLocaleLowerCase("fr");
  return IMPACT_FUNDERS.filter((funder) => {
    if (category && category !== "Toutes" && funder.category !== category) return false;
    if (!q) return true;
    return `${funder.name} ${funder.scope} ${funder.note} ${funder.category}`.toLocaleLowerCase("fr").includes(q);
  });
}

export function createEmptyImpactProject(
  overrides: Partial<ImpactProject> = {},
): ImpactProject {
  const now = new Date().toISOString();
  return {
    id: typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `impact-${Date.now()}`,
    title: "",
    sector: "",
    country: "République démocratique du Congo",
    province: "",
    beneficiaries: "",
    beneficiariesDirect: 0,
    beneficiariesIndirect: 0,
    problem: "",
    idea: "",
    summary: "",
    context: "",
    generalObjective: "",
    specificObjectives: [],
    results: [],
    activities: [],
    indicators: [],
    risks: [],
    budgetLines: [],
    currency: "USD",
    fundingPlan: "",
    timeline: "",
    sustainability: "",
    safeguarding: "",
    exitStrategy: "",
    status: "idea",
    targetFunder: "",
    deadline: "",
    notes: "",
    disbursements: [],
    aiGenerated: false,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

export function impactProjectToHtml(project: ImpactProject): string {
  const esc = (value: unknown) =>
    String(value ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#39;");
  const list = (items: string[]) => (items.length
    ? `<ul>${items.filter(Boolean).map((item) => `<li>${esc(item)}</li>`).join("")}</ul>`
    : "<p>—</p>");
  const budgetRows = project.budgetLines
    .map((line) => `<tr><td>${esc(line.category)}</td><td>${esc(line.label)}</td><td>${esc(line.quantity)}</td><td>${esc(formatImpactAmount(line.unitCost, project.currency))}</td><td>${esc(formatImpactAmount(line.quantity * line.unitCost, project.currency))}</td></tr>`)
    .join("");
  const activities = project.activities
    .filter((item) => item.activity.trim())
    .map((item) => `<tr><td>${esc(item.activity)}</td><td>${esc(item.timeline)}</td><td>${esc(item.indicator)}</td></tr>`)
    .join("");
  const risks = project.risks
    .filter((item) => item.risk.trim())
    .map((item) => `<tr><td>${esc(item.risk)}</td><td>${esc(item.mitigation)}</td></tr>`)
    .join("");
  const total = impactBudgetTotal(project.budgetLines);
  return `<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><title>${esc(project.title || "Projet")} — AUBAINE IMPACT</title>
<style>
body{font:15px/1.55 Arial,sans-serif;color:#15283a;margin:36px}
h1{color:#12263a;margin:0 0 6px}h2{margin:22px 0 8px;color:#1f3d55;font-size:17px;border-bottom:1px solid #d5dee6;padding-bottom:4px}
table{border-collapse:collapse;width:100%;margin:8px 0}th,td{text-align:left;padding:7px 8px;border-bottom:1px solid #d5dee6;vertical-align:top}th{background:#edf2f6}
.meta{color:#526676;font-size:13px}@media print{body{margin:18mm}}
</style></head><body>
<h1>${esc(project.title || "Projet sans titre")}</h1>
<p class="meta">${esc([project.sector, [project.province, project.country].filter(Boolean).join(", "), IMPACT_STATUS_LABELS[project.status]].filter(Boolean).join(" · "))}</p>
<p class="meta">Devise : ${esc(project.currency)} · Budget total : ${esc(formatImpactAmount(total, project.currency))} · Bailleur ciblé : ${esc(project.targetFunder || "—")} · Échéance : ${esc(project.deadline || "—")}</p>
<h2>Résumé exécutif</h2><p>${esc(project.summary || "—").replaceAll("\n", "<br>")}</p>
<h2>Contexte et justification</h2><p>${esc(project.context || "—").replaceAll("\n", "<br>")}</p>
<h2>Problématique</h2><p>${esc(project.problem || "—").replaceAll("\n", "<br>")}</p>
<h2>Objectif général</h2><p>${esc(project.generalObjective || "—")}</p>
<h2>Objectifs spécifiques</h2>${list(project.specificObjectives)}
<h2>Résultats attendus</h2>${list(project.results)}
<h2>Activités et chronogramme</h2>
${activities ? `<table><thead><tr><th>Activité</th><th>Période</th><th>Indicateur</th></tr></thead><tbody>${activities}</tbody></table>` : "<p>—</p>"}
<h2>Indicateurs de performance</h2>${list(project.indicators)}
<h2>Bénéficiaires</h2><p>${esc(project.beneficiaries || "—")} · Directs : ${esc(project.beneficiariesDirect)} · Indirects : ${esc(project.beneficiariesIndirect)}</p>
<h2>Budget détaillé</h2>
${budgetRows ? `<table><thead><tr><th>Catégorie</th><th>Libellé</th><th>Quantité</th><th>Coût unitaire</th><th>Montant</th></tr></thead><tbody>${budgetRows}</tbody><tr><th colspan="4">Total</th><th>${esc(formatImpactAmount(total, project.currency))}</th></tr></table>` : "<p>—</p>"}
<h2>Plan de financement</h2><p>${esc(project.fundingPlan || "—").replaceAll("\n", "<br>")}</p>
<h2>Risques et mesures d'atténuation</h2>
${risks ? `<table><thead><tr><th>Risque</th><th>Mesure d'atténuation</th></tr></thead><tbody>${risks}</tbody></table>` : "<p>—</p>"}
<h2>Pérennisation, sauvegarde et stratégie de sortie</h2>
<p><strong>Pérennisation :</strong> ${esc(project.sustainability || "—")}</p>
<p><strong>Sauvegarde :</strong> ${esc(project.safeguarding || "—")}</p>
<p><strong>Sortie :</strong> ${esc(project.exitStrategy || "—")}</p>
<p class="meta">Document préparé avec AUBAINE IMPACT &amp; Financement. Vérifiez les montants et les pièces avant tout dépôt. Aucune candidature n'est envoyée automatiquement et aucun financement n'est garanti.</p>
</body></html>`;
}

export function impactBudgetCsv(project: ImpactProject): string {
  const quote = (value: unknown) => `"${String(value ?? "").replaceAll('"', '""')}"`;
  const rows = [
    ["Catégorie", "Libellé", "Quantité", "Coût unitaire", "Montant", "Devise"],
    ...project.budgetLines.map((line) => [
      line.category,
      line.label,
      line.quantity,
      line.unitCost,
      line.quantity * line.unitCost,
      project.currency,
    ]),
    ["Total", "", "", "", impactBudgetTotal(project.budgetLines), project.currency],
  ];
  return `\uFEFF${rows.map((row) => row.map(quote).join(";")).join("\r\n")}\r\n`;
}
