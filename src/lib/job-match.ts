/**
 * Correspondance stricte entre le profil maître d’un candidat et une offre.
 * Module partagé par le navigateur (veille locale, import groupé, offres des
 * organisations) et par le Worker (recherche approfondie /api/jobs/discover).
 * Aucune dépendance navigateur : la logique reste déterministe et testable.
 */

export interface ProfileForMatching {
  targetTitles?: string;
  sectors?: string;
  headline?: string;
  summary?: string;
  skills?: string;
  experience?: string;
  education?: string;
  certifications?: string;
  languages?: string;
  achievements?: string;
}

export interface MatchableJob {
  title: string;
  organization?: string;
  location?: string;
  summary?: string;
}

export interface ProfileSignals {
  /** Expressions cibles découpées en mots significatifs (postes recherchés + titre professionnel). */
  titlePhrases: string[][];
  titleTerms: string[];
  skillTerms: string[];
  experienceTerms: string[];
  sectorTerms: string[];
}

export interface JobMatchResult {
  relevant: boolean;
  score: number;
  titleMatches: string[];
  distinctiveTitleMatches: string[];
  phraseMatches: string[];
  skillMatches: string[];
  experienceMatches: string[];
  sectorMatches: string[];
  reasons: string[];
}

const STOPWORDS = new Set(
  ("de des les le la du et en au aux pour sur avec dans une un the and for from plus que qui par chez votre notre cette these this your " +
    "job jobs emploi emplois offre offres poste postes candidat candidate entreprise company organisation organization rd rdc congo " +
    "democratic republic democratique republicaine republique description responsabilites profil recherche minimum etc " +
    "a ai as au aux avons avez ont est sont ete etre avoir fait faire comme tres bien tout tous toute toutes autre autres meme aussi " +
    "sous vers apres avant entre sans vous nous ils elles leur leurs mon ma mes ton ta tes son sa ses nos vos ce cet cette ces " +
    "ou ne se si pas non oui dont quoi quel quelle quels quelles lorsque quand alors ainsi afin dont " +
    "you we us my no so up on in at to of by or an is be do if he she they our their are was were will has have had not " +
    "with this that from").split(/\s+/),
);

/** Mots de rôle trop génériques : ils ne suffisent jamais, seuls, à retenir une offre. */
const ROLE_NOISE = new Set(
  ("assistant assistante assistance charge chargee agent agente responsable manager officer coordinateur coordinatrice coordonnateur " +
    "technicien technicienne specialiste consultant consultante chef directrice directeur stagiaire stage intern volontaire volontariat " +
    "operateur operatrice aide support service services equipe travail activite activites mission missions projet projets programme " +
    "programmes project projects program programs gestion management administration administratif administrative communication " +
    "developpement development suivi evaluation formation general junior senior national international coordination mise place appui").split(/\s+/),
);

/** Équivalents bilingues utiles pour comparer un profil francophone à des offres en anglais. */
const SYNONYMS: Record<string, string[]> = {
  informatique: ["informatique", "informat", "it", "tic", "digital", "numerique", "logiciel", "logiciels", "software", "data", "donnees", "information", "systeme", "systems"],
  information: ["information", "informatique", "data", "donnees", "it"],
  donnees: ["donnees", "data", "database", "base", "bi", "dashboard", "tableau", "analytics"],
  data: ["data", "donnees", "database", "bi", "dashboard", "analytics"],
  base: ["base", "donnees", "data", "database"],
  reseau: ["reseau", "reseaux", "network", "networking", "infrastructure", "systeme", "systems"],
  systeme: ["systeme", "systemes", "system", "systems"],
  logiciel: ["logiciel", "logiciels", "software", "application", "applications"],
  developpeur: ["developpeur", "developpeuse", "developer", "software", "web", "application", "applications"],
  web: ["web", "developpeur", "developer", "site", "application", "software"],
  // Compétences techniques : équivalents volontairement stricts pour éviter les faux positifs.
  sql: ["sql", "mysql", "postgresql", "postgres", "tsql", "plsql"],
  excel: ["excel", "tableur", "spreadsheet", "vlookup"],
  dhis2: ["dhis2", "dhis"],
  sig: ["sig", "gis", "cartographie", "cartography", "mapping", "geospatial", "geographique"],
  cartographie: ["cartographie", "cartography", "sig", "gis", "mapping", "geospatial"],
  assistant: ["assistant", "assistante", "assister", "support", "technicien", "helpdesk", "officer"],
  assister: ["assister", "assistant", "support", "helpdesk"],
  support: ["support", "helpdesk", "assistance", "technicien", "informatique", "it"],
  sante: ["sante", "health", "medical", "medical", "medecin", "epidemiolog", "clinique", "soins", "nurse", "infirmier"],
  health: ["health", "sante", "medical"],
  medical: ["medical", "medical", "sante", "health", "medecin", "clinique"],
  infirmier: ["infirmier", "infirmiere", "nurse", "soins", "sante", "health", "medical"],
  nutrition: ["nutrition", "nutritionniste", "nutri", "sante", "health", "alimentation"],
  wash: ["wash", "eau", "water", "hygiene", "assainissement", "sanitation"],
  eau: ["eau", "water", "wash", "hygiene", "assainissement"],
  logistique: ["logistique", "logistics", "supply", "achat", "achats", "procurement", "approvisionnement", "stock", "entrepot", "transport", "flotte"],
  achat: ["achat", "achats", "procurement", "logistique", "logistics", "supply", "approvisionnement"],
  finance: ["finance", "financier", "financiere", "comptable", "accounting", "budget", "tresorerie"],
  comptable: ["comptable", "comptabilite", "accountant", "accounting", "finance", "bookkeeping", "caisse"],
  comptabilite: ["comptabilite", "comptable", "accounting", "accountant", "finance"],
  budget: ["budget", "budgétaire", "budgetaire", "finance", "financier", "comptable"],
  paie: ["paie", "payroll", "salaire", "remuneration", "rh", "ressources"],
  ressources: ["ressources", "human", "rh", "hr", "people", "personnel"],
  rh: ["rh", "hr", "ressources", "human", "people", "personnel", "recrutement", "paie"],
  hr: ["hr", "rh", "ressources", "human", "people", "personnel", "recrutement"],
  recrutement: ["recrutement", "recruitment", "rh", "hr", "talent", "ressources"],
  projet: ["projet", "project", "programme", "program", "coordination", "program"],
  programme: ["programme", "program", "projet", "project", "coordination"],
  suivi: ["suivi", "monitoring", "evaluation", "me", "mel", "meal", "indicateurs"],
  evaluation: ["evaluation", "monitoring", "suivi", "me", "mel", "meal"],
  communication: ["communication", "media", "social", "plaidoyer", "advocacy", "marketing", "presse"],
  marketing: ["marketing", "communication", "vente", "commercial", "sales", "digital"],
  vente: ["vente", "ventes", "commercial", "sales", "marketing"],
  securite: ["securite", "security", "safety", "surete", "garde"],
  protection: ["protection", "child", "enfance", "enfant", "refugie", "migration", "vbg", "gbv"],
  genre: ["genre", "gender", "vbg", "gbv", "femme", "femmes"],
  vbg: ["vbg", "gbv", "genre", "gender", "protection"],
  education: ["education", "enseignant", "enseignement", "teacher", "scolaire", "ecole", "formation"],
  enseignant: ["enseignant", "enseignante", "teacher", "education", "enseignement", "professeur"],
  juridique: ["juridique", "legal", "droit", "law", "avocat", "justice"],
  chauffeur: ["chauffeur", "driver", "conduite", "transport", "vehicule"],
  secretaire: ["secretaire", "secretariat", "secretary", "assistant", "administration"],
  caissier: ["caissier", "caissiere", "caisse", "cashier", "vente"],
  administration: ["administration", "administratif", "admin", "gestion", "secretariat"],
  gestion: ["gestion", "management", "manager", "administration", "gestionnaire"],
  developpement: ["developpement", "development", "developpeur", "developer", "programme"],
  ong: ["ong", "ngo", "humanitaire", "humanitarian", "association"],
  humanitaire: ["humanitaire", "humanitarian", "ong", "ngo", "urgence", "urgence"],
};

/** Texte normalisé : minuscules, sans accents, espaces simples. */
export function normalizeText(value: string): string {
  return value
    .toLocaleLowerCase("fr")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Mots significatifs d’un texte (2 caractères minimum pour conserver RH, IT, BI, M&E…). */
export function keywords(value: string, limit = 45): string[] {
  const normalized = normalizeText(value);
  const matches = normalized.match(/[\p{L}\p{N}]{2,}/gu) ?? [];
  const unique: string[] = [];
  for (const token of matches) {
    if (STOPWORDS.has(token) || unique.includes(token)) continue;
    unique.push(token);
    if (unique.length >= limit) break;
  }
  return unique;
}

export function splitPhrases(value: string, max = 6): string[] {
  const seen = new Set<string>();
  const phrases: string[] = [];
  for (const entry of value.split(/[,;/\n|•]+/)) {
    const clean = entry.replace(/\s+/g, " ").trim();
    const key = normalizeText(clean);
    if (clean.length < 2 || seen.has(key)) continue;
    seen.add(key);
    phrases.push(clean);
    if (phrases.length >= max) break;
  }
  return phrases;
}

function phraseTokens(phrase: string): string[] {
  return keywords(phrase, 8);
}

/** Construit les signaux du candidat sans jamais déduire une compétence absente du profil. */
export function buildProfileSignals(profile: ProfileForMatching): ProfileSignals {
  const targets = profile.targetTitles ?? "";
  const headline = profile.headline ?? "";
  const titlePhrases: string[][] = [];
  const seenPhrases = new Set<string>();
  for (const phrase of [...splitPhrases(targets, 6), ...splitPhrases(headline, 2)]) {
    const tokens = phraseTokens(phrase);
    const key = tokens.join(" ");
    if (!tokens.length || seenPhrases.has(key)) continue;
    seenPhrases.add(key);
    titlePhrases.push(tokens);
    if (titlePhrases.length >= 8) break;
  }
  const titleTerms = keywords(`${targets} ${headline}`, 30);
  const skillTerms = keywords(`${profile.skills ?? ""} ${profile.certifications ?? ""}`, 40);
  const experienceTerms = keywords(
    `${profile.experience ?? ""} ${profile.summary ?? ""} ${profile.education ?? ""} ${profile.achievements ?? ""} ${profile.languages ?? ""}`,
    45,
  ).filter((term) => !ROLE_NOISE.has(term));
  const sectorTerms = keywords(profile.sectors ?? "", 15).filter((term) => !ROLE_NOISE.has(term));
  return { titlePhrases, titleTerms, skillTerms, experienceTerms, sectorTerms };
}

/** Vrai si le profil contient au moins un signal exploitable pour filtrer les offres. */
export function hasUsableProfileSignals(profile: ProfileForMatching): boolean {
  const signals = buildProfileSignals(profile);
  return signals.titleTerms.length > 0 || signals.skillTerms.length > 0 || signals.experienceTerms.length > 0;
}

/**
 * Compare deux mots entiers : égalité, racine commune (6 lettres) ou dérivation
 * proche. La comparaison se fait sur des mots complets pour qu’un terme court
 * (« sig », « it », « bi ») ne corresponde jamais à une sous-chaîne fortuite.
 */
function tokenMatches(needle: string, candidate: string): boolean {
  if (needle === candidate) return true;
  if (needle.length >= 6 && candidate.length >= 6 && needle.slice(0, 6) === candidate.slice(0, 6)) return true;
  if (needle.length >= 4 && candidate.startsWith(needle)) return true;
  if (candidate.length >= 4 && needle.startsWith(candidate) && needle.length - candidate.length <= 2) return true;
  return false;
}

function termInTokens(term: string, haystackTerms: Set<string>): boolean {
  for (const candidate of haystackTerms) {
    if (tokenMatches(term, candidate)) return true;
  }
  return false;
}

/** Vrai si un terme du profil correspond au texte de l’offre (synonymes et radicaux inclus). */
export function termMatches(term: string, _haystack: string, haystackTerms: Set<string>): boolean {
  if (termInTokens(term, haystackTerms)) return true;
  const variants = SYNONYMS[term] ?? [];
  return variants.some((variant) => variant !== term && termInTokens(variant, haystackTerms));
}

function matchedFrom(terms: string[], text: string, textTerms: Set<string>): string[] {
  return terms.filter((term) => termMatches(term, text, textTerms));
}

function unique(values: string[]): string[] {
  return [...new Set(values)];
}

/**
 * Évalue l’adéquation réelle d’une offre au profil.
 * Une offre n’est `relevant` que si elle partage un poste ciblé distinctif, une
 * compétence explicite ou plusieurs éléments d’expérience ; la localisation et
 * les mots de rôle génériques ne suffisent jamais.
 */
export function matchJobToProfile(signals: ProfileSignals, job: MatchableJob): JobMatchResult {
  const empty: JobMatchResult = {
    relevant: false,
    score: 0,
    titleMatches: [],
    distinctiveTitleMatches: [],
    phraseMatches: [],
    skillMatches: [],
    experienceMatches: [],
    sectorMatches: [],
    reasons: [],
  };
  if (!signals.titleTerms.length && !signals.skillTerms.length && !signals.experienceTerms.length && !signals.sectorTerms.length) {
    return empty;
  }
  const titleText = normalizeText(`${job.title} ${job.organization ?? ""}`);
  const bodyText = normalizeText(`${job.title} ${job.organization ?? ""} ${job.summary ?? ""}`);
  const titleTermSet = new Set(keywords(titleText, 80));
  const bodyTermSet = new Set(keywords(bodyText, 160));

  const titleMatches = unique(matchedFrom(signals.titleTerms, titleText, titleTermSet));
  const distinctiveTitleMatches = titleMatches.filter((term) => !ROLE_NOISE.has(term));
  const phraseMatches = signals.titlePhrases
    .filter((tokens) => tokens.length >= 2 && tokens.every((token) => termMatches(token, titleText, titleTermSet)))
    .map((tokens) => tokens.join(" "));
  const skillMatches = unique(matchedFrom(signals.skillTerms, bodyText, bodyTermSet));
  const skillTitleMatches = skillMatches.filter((term) => termMatches(term, titleText, titleTermSet));
  const experienceMatches = unique(matchedFrom(signals.experienceTerms, bodyText, bodyTermSet));
  const experienceTitleMatches = experienceMatches.filter((term) => termMatches(term, titleText, titleTermSet));
  const sectorMatches = unique(matchedFrom(signals.sectorTerms, bodyText, bodyTermSet));

  const hasDistinctiveTitle = phraseMatches.length > 0 || distinctiveTitleMatches.length > 0;
  const relevant = hasDistinctiveTitle
    || skillTitleMatches.length > 0
    || skillMatches.length >= 2
    || (skillMatches.length >= 1 && experienceMatches.length + sectorMatches.length >= 1)
    || (experienceMatches.length >= 3 && experienceTitleMatches.length >= 1)
    || (experienceMatches.length >= 2 && sectorMatches.length >= 1);

  if (!relevant) {
    return { ...empty, titleMatches, distinctiveTitleMatches, phraseMatches, skillMatches, experienceMatches, sectorMatches };
  }

  const titleScore = phraseMatches.length
    ? 50 + Math.min(10, distinctiveTitleMatches.length * 5)
    : Math.min(55, distinctiveTitleMatches.length ? 45 + (distinctiveTitleMatches.length - 1) * 5 : titleMatches.length * 4);
  const skillScore = Math.min(30, skillTitleMatches.length * 14 + Math.max(0, skillMatches.length - skillTitleMatches.length) * 7);
  const experienceScore = Math.min(15, experienceMatches.length * 4 + experienceTitleMatches.length * 3);
  const sectorScore = Math.min(10, sectorMatches.length * 5);
  const score = Math.max(1, Math.min(100, titleScore + skillScore + experienceScore + sectorScore));

  const reasons = unique([
    ...phraseMatches.slice(0, 1).map((phrase) => `Poste ciblé : ${phrase}`),
    ...distinctiveTitleMatches.slice(0, 2).map((term) => `Poste : ${term}`),
    ...skillMatches.slice(0, 2).map((term) => `Compétence : ${term}`),
    ...experienceMatches.slice(0, 1).map((term) => `Expérience : ${term}`),
    ...sectorMatches.slice(0, 1).map((term) => `Secteur : ${term}`),
  ]).slice(0, 4);

  return {
    relevant,
    score,
    titleMatches,
    distinctiveTitleMatches,
    phraseMatches,
    skillMatches,
    experienceMatches,
    sectorMatches,
    reasons,
  };
}

/** Termes ayant servi au rapprochement, pour l’affichage transparent dans l’interface. */
export function matchTerms(result: JobMatchResult): string[] {
  return unique([
    ...result.phraseMatches.flatMap((phrase) => phrase.split(" ")),
    ...result.titleMatches,
    ...result.skillMatches,
    ...result.experienceMatches,
    ...result.sectorMatches,
  ]).slice(0, 8);
}
