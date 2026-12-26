import { keywords, normalizeText, splitPhrases, type ProfileForMatching } from "./job-match";

/** Plan de recherche approfondie dérivé du profil et des préférences du candidat. */
export interface SearchPlan {
  titles: string[];
  keywords: string[];
  locationTerms: string[];
  country: { slug: string; label: string; isDrc: boolean } | null;
  domains: string[];
  reliefQueries: string[];
  emploiCdKeywords: string[];
  /** Libellés lisibles des requêtes et sources interrogées. */
  queries: string[];
}

const DRC_CITIES = [
  "kinshasa", "lubumbashi", "goma", "bukavu", "bunia", "butembo", "kolwezi", "mbuji mayi",
  "kananga", "kisangani", "matadi", "uvira", "beni", "kikwit", "tshikapa", "boma", "kindu",
  "isiro", "gemena", "kalemie", "mbandaka", "kiwanja", "rutshuru", "walikale", "shabunda",
];

interface CountryHint {
  slug: string;
  label: string;
  aliases: string[];
  drc?: boolean;
}

/** Pays disposant d’une page dédiée sur Humanitaires Jobs (slugs vérifiés). */
const COUNTRIES: CountryHint[] = [
  { slug: "rd-congo", label: "RD Congo", drc: true, aliases: [
    "rdc", "congo rdc", "rd congo", "drc", "dr congo", "republique democratique du congo", "democratic republic of the congo",
    "congo kinshasa", "zaire", ...DRC_CITIES,
  ] },
  { slug: "congo", label: "Congo", aliases: ["congo brazzaville", "republique du congo", "republic of the congo", "congo"] },
  { slug: "rwanda", label: "Rwanda", aliases: ["rwanda", "kigali"] },
  { slug: "burundi", label: "Burundi", aliases: ["burundi", "bujumbura", "gitega"] },
  { slug: "ouganda", label: "Ouganda", aliases: ["ouganda", "uganda", "kampala"] },
  { slug: "kenya", label: "Kenya", aliases: ["kenya", "nairobi"] },
  { slug: "tanzanie", label: "Tanzanie", aliases: ["tanzanie", "tanzania", "dar es salaam"] },
  { slug: "soudan", label: "Soudan", aliases: ["soudan", "sudan", "khartoum"] },
  { slug: "tchad", label: "Tchad", aliases: ["tchad", "chad", "ndjamena"] },
  { slug: "republique-centrafricaine", label: "République centrafricaine", aliases: ["republique centrafricaine", "centrafrique", "central african republic", "rca", "bangui"] },
  { slug: "cameroun", label: "Cameroun", aliases: ["cameroun", "cameroon", "yaounde", "douala"] },
  { slug: "senegal", label: "Sénégal", aliases: ["senegal", "dakar"] },
  { slug: "mali", label: "Mali", aliases: ["mali", "bamako"] },
  { slug: "niger", label: "Niger", aliases: ["niger", "niamey"] },
  { slug: "burkina-faso", label: "Burkina Faso", aliases: ["burkina faso", "burkina", "ouagadougou"] },
  { slug: "benin", label: "Bénin", aliases: ["benin", "cotonou"] },
  { slug: "togo", label: "Togo", aliases: ["togo", "lome"] },
  { slug: "ghana", label: "Ghana", aliases: ["ghana", "accra"] },
  { slug: "nigeria", label: "Nigeria", aliases: ["nigeria", "abuja", "lagos"] },
  { slug: "cote-d-ivoire", label: "Côte d’Ivoire", aliases: ["cote d ivoire", "cote divoire", "ivory coast", "abidjan"] },
  { slug: "guinee", label: "Guinée", aliases: ["guinee", "guinea", "conakry"] },
  { slug: "gabon", label: "Gabon", aliases: ["gabon", "libreville"] },
  { slug: "madagascar", label: "Madagascar", aliases: ["madagascar", "antananarivo"] },
  { slug: "afrique-du-sud", label: "Afrique du Sud", aliases: ["afrique du sud", "south africa", "johannesburg", "pretoria"] },
  { slug: "zambie", label: "Zambie", aliases: ["zambie", "zambia", "lusaka"] },
  { slug: "zimbabwe", label: "Zimbabwe", aliases: ["zimbabwe", "harare"] },
  { slug: "malawi", label: "Malawi", aliases: ["malawi", "lilongwe"] },
  { slug: "mozambique", label: "Mozambique", aliases: ["mozambique", "maputo"] },
  { slug: "angola", label: "Angola", aliases: ["angola", "luanda"] },
  { slug: "haiti", label: "Haïti", aliases: ["haiti", "port au prince"] },
  { slug: "france", label: "France", aliases: ["france", "paris"] },
  { slug: "belgique", label: "Belgique", aliases: ["belgique", "belgium", "bruxelles", "brussels"] },
  { slug: "suisse", label: "Suisse", aliases: ["suisse", "switzerland", "geneve", "geneva"] },
  { slug: "canada", label: "Canada", aliases: ["canada", "montreal", "ottawa"] },
  { slug: "etats-unis", label: "États-Unis", aliases: ["etats unis", "usa", "united states", "washington"] },
  { slug: "royaume-uni", label: "Royaume-Uni", aliases: ["royaume uni", "uk", "united kingdom", "londres", "london"] },
  { slug: "allemagne", label: "Allemagne", aliases: ["allemagne", "germany", "berlin"] },
  { slug: "liban", label: "Liban", aliases: ["liban", "lebanon", "beyrouth", "beirut"] },
  { slug: "jordanie", label: "Jordanie", aliases: ["jordanie", "jordan", "amman"] },
  { slug: "palestine", label: "Palestine", aliases: ["palestine", "gaza", "cisjordanie"] },
  { slug: "syrie", label: "Syrie", aliases: ["syrie", "syria", "damas"] },
  { slug: "afghanistan", label: "Afghanistan", aliases: ["afghanistan", "kaboul", "kabul"] },
  { slug: "bangladesh", label: "Bangladesh", aliases: ["bangladesh", "dhaka"] },
  { slug: "inde", label: "Inde", aliases: ["inde", "india", "delhi"] },
  { slug: "pakistan", label: "Pakistan", aliases: ["pakistan", "islamabad"] },
];

const DOMAIN_HINTS: Array<{ slug: string; label: string; terms: string[] }> = [
  { slug: "suivi-evaluation", label: "suivi-évaluation & données", terms: [
    "suivi", "evaluation", "monitoring", "data", "donnees", "database", "sql", "dhis2", "bi", "dashboard", "dashboards",
    "statistique", "statistiques", "sig", "gis", "cartographie", "cartography", "mapping", "meal", "mel", "analytics", "recherche", "research",
  ] },
  { slug: "sante-nutrition", label: "santé & nutrition", terms: [
    "sante", "health", "medical", "medecin", "infirmier", "infirmiere", "nurse", "nutrition", "nutritionniste", "epidemiologie",
    "epidemiologist", "clinique", "wash", "hygiene", "assainissement", "eau", "water", "vaccination", "pharmacie", "pharma",
  ] },
  { slug: "finances-rh-administration", label: "finances, RH & administration", terms: [
    "finance", "finances", "financier", "comptable", "comptabilite", "accounting", "accountant", "budget", "budgets", "rh", "hr",
    "ressources", "human", "recrutement", "recruitment", "paie", "payroll", "administration", "administratif", "admin", "secretariat",
    "secretaire", "audit", "tresorerie",
  ] },
  { slug: "logistique", label: "logistique & achats", terms: [
    "logistique", "logistics", "supply", "chaine", "approvisionnement", "achat", "achats", "procurement", "transport", "flotte", "fleet",
    "stock", "stocks", "entrepot", "warehouse", "magasin", "magasinier", "chauffeur", "driver",
  ] },
  { slug: "gestion-de-programmes", label: "gestion de programmes", terms: [
    "projet", "projets", "project", "projects", "programme", "programmes", "program", "programs", "coordination", "coordinateur",
    "coordonnateur", "manager", "management", "gestion", "grants", "subventions", "partenariat", "partenariats",
  ] },
  { slug: "communication", label: "communication & plaidoyer", terms: [
    "communication", "communications", "media", "medias", "plaidoyer", "advocacy", "marketing", "presse", "social", "communaute", "community",
  ] },
  { slug: "protection", label: "protection", terms: [
    "protection", "enfant", "enfants", "child", "children", "refugie", "refugies", "refugee", "migration", "migrant", "vbg", "gbv", "violence",
  ] },
  { slug: "genre-vbg", label: "genre & VBG", terms: ["genre", "gender", "vbg", "gbv", "femme", "femmes", "women", "feminin"] },
  { slug: "securite", label: "sécurité", terms: ["securite", "security", "safety", "surete", "gardiennage", "garde"] },
];

const QUERY_NOISE = new Set([
  "assistant", "assistante", "charge", "chargee", "agent", "responsable", "manager", "officer", "chef", "coordinateur", "coordinatrice",
  "coordonnateur", "technicien", "specialiste", "consultant", "stagiaire", "stage", "intern", "projet", "projets", "programme", "programmes",
  "project", "program", "gestion", "management", "service", "services", "equipe", "travail", "mission", "missions", "poste", "offre",
]);

function normalizePlace(value: string): string {
  return normalizeText(value).replace(/[^a-z0-9]+/g, " ").trim();
}

function includesWord(haystack: string, needle: string): boolean {
  if (!needle) return false;
  const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|[^a-z0-9])${escaped}($|[^a-z0-9])`).test(haystack);
}

/** Identifie le pays demandé, avec repli explicite si le lieu n’est pas reconnu. */
export function findCountry(locations: string): { slug: string; label: string; isDrc: boolean } | null {
  const place = normalizePlace(locations);
  if (!place) return null;
  for (const country of COUNTRIES) {
    for (const alias of country.aliases) {
      if (includesWord(place, normalizePlace(alias))) {
        return { slug: country.slug, label: country.label, isDrc: Boolean(country.drc) };
      }
    }
  }
  return null;
}

/** Domaines Humanitaires Jobs à interroger en complément de la page pays. */
export function inferDomains(profile: ProfileForMatching): string[] {
  const tokens = new Set(keywords([
    profile.targetTitles, profile.headline, profile.skills, profile.certifications, profile.summary, profile.experience, profile.sectors,
  ].filter(Boolean).join(" "), 160));
  return DOMAIN_HINTS
    .map((domain, order) => ({ slug: domain.slug, score: domain.terms.filter((term) => tokens.has(term)).length, order }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || a.order - b.order)
    .slice(0, 2)
    .map((entry) => entry.slug);
}

function locationSuffix(place: string, country: { label: string; isDrc: boolean } | null): string {
  if (place) return place.split(/[,;\n]/)[0]?.trim().slice(0, 40) ?? "";
  return country?.label ?? "";
}

/**
 * Construit un plan de requêtes propre au candidat : intitulés ciblés, compétences
 * principales, secteur, ville/pays et domaines associés. Plafonné pour rester rapide.
 */
export function buildSearchPlan(profile: ProfileForMatching, locations = ""): SearchPlan {
  const locationTerms = [...new Set(locations.split(/[,;\n]/).map((value) => value.trim()).filter(Boolean))].slice(0, 4);
  const country = findCountry(locations);
  const place = locationSuffix(locations, country);
  const titles = splitPhrases(profile.targetTitles ?? "", 6).filter((entry) => entry.length >= 2);
  const headline = (profile.headline ?? "").replace(/\s+/g, " ").trim();
  if (headline.length >= 2 && titles.length < 3 && !titles.some((title) => normalizeText(title) === normalizeText(headline))) {
    titles.push(headline);
  }
  const targetTitles = titles.slice(0, 3);
  const skillPhrases = splitPhrases(`${profile.skills ?? ""},${profile.certifications ?? ""}`, 8)
    .filter((entry) => entry.length <= 60);
  const reliefQueries: string[] = [];
  const addQuery = (query: string) => {
    const clean = query.replace(/\s+/g, " ").trim().slice(0, 110);
    if (clean.length < 2 || reliefQueries.some((existing) => normalizeText(existing) === normalizeText(clean))) return;
    if (reliefQueries.length < 4) reliefQueries.push(clean);
  };
  for (const title of targetTitles) addQuery(place ? `${title} ${place}` : title);
  for (const skill of skillPhrases) {
    if (reliefQueries.length >= 4) break;
    addQuery(place ? `${skill} ${place}` : skill);
  }
  if (!reliefQueries.length) {
    const fallback = [place, country?.label, profile.sectors ?? ""].filter(Boolean).join(" ");
    if (fallback.trim()) addQuery(fallback);
  }

  const queryKeywords = [...new Set([
    ...keywords(targetTitles.join(" "), 12),
    ...keywords(skillPhrases.join(" "), 10),
  ])].filter((term) => !QUERY_NOISE.has(term));
  const fallbackKeywords = keywords(`${targetTitles.join(" ")} ${skillPhrases.join(" ")}`, 6);
  const emploiCdKeywords = (queryKeywords.length ? queryKeywords : fallbackKeywords).slice(0, 2);
  const domains = inferDomains({ ...profile, targetTitles: targetTitles.join(", ") });
  const queries = [
    ...reliefQueries,
    ...emploiCdKeywords.map((term) => `emploi.cd « ${term} »`),
    country ? `humanitairejobs ${country.label}` : "humanitairejobs international",
    ...domains.map((domain) => `humanitairejobs ${DOMAIN_HINTS.find((entry) => entry.slug === domain)?.label ?? domain}`),
  ];
  return {
    titles: targetTitles,
    keywords: [...new Set([...queryKeywords, ...fallbackKeywords])].slice(0, 14),
    locationTerms,
    country,
    domains,
    reliefQueries,
    emploiCdKeywords,
    queries: [...new Set(queries)],
  };
}
