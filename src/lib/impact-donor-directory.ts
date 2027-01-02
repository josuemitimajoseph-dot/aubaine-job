/**
 * Répertoire des portails officiels de bailleurs de fonds pour Aubaine Service Pro.
 * Sources publiques à surveiller pour détecter les appels à projets en RDC, en
 * Afrique et dans le monde. Les liens sont des portails institutionnels officiels
 * (sans paramètres de suivi) : tous les appels ne sont pas nécessairement ouverts
 * et chaque bailleur a ses propres conditions d'éligibilité. Aucune candidature
 * n'est envoyée automatiquement par AUBAINE JOB.
 */

export type DonorDirectoryCategory =
  | "Nations Unies & institutions"
  | "Gouvernements & coopération"
  | "Entrepreneuriat, jeunesse & innovation"
  | "Santé, éducation & protection"
  | "Environnement, agriculture & climat"
  | "Droits humains, femmes & gouvernance";

export const DONOR_DIRECTORY_CATEGORIES: ("Toutes" | DonorDirectoryCategory)[] = [
  "Toutes",
  "Nations Unies & institutions",
  "Gouvernements & coopération",
  "Entrepreneuriat, jeunesse & innovation",
  "Santé, éducation & protection",
  "Environnement, agriculture & climat",
  "Droits humains, femmes & gouvernance",
];

export interface DonorPortal {
  name: string;
  category: DonorDirectoryCategory;
  domains: string;
  url: string;
  note?: string;
  /** Rang dans la surveillance prioritaire RDC (1 = plus prioritaire), si applicable. */
  rdcPriority?: number;
}

export const DONOR_DIRECTORY: DonorPortal[] = [
  // 1. Nations Unies et institutions internationales
  { name: "UN Partner Portal", category: "Nations Unies & institutions", domains: "Partenariats ONG, humanitaire, développement", url: "https://www.unpartnerportal.org/landing/opportunities/", note: "Source prioritaire : centralise les opportunités de partenariat de nombreuses agences des Nations Unies et permet de soumettre des propositions.", rdcPriority: 1 },
  { name: "PNUD", category: "Nations Unies & institutions", domains: "Développement, pauvreté, gouvernance", url: "https://www.undp.org/" },
  { name: "PNUD RDC", category: "Nations Unies & institutions", domains: "Programmes de développement en RDC", url: "https://www.undp.org/fr/drcongo", rdcPriority: 4 },
  { name: "UNICEF", category: "Nations Unies & institutions", domains: "Enfance, éducation, nutrition", url: "https://www.unicef.org/" },
  { name: "ONU Femmes", category: "Nations Unies & institutions", domains: "Autonomisation des femmes, égalité", url: "https://www.unwomen.org/" },
  { name: "FAO", category: "Nations Unies & institutions", domains: "Agriculture, sécurité alimentaire", url: "https://www.fao.org/" },
  { name: "PAM / WFP", category: "Nations Unies & institutions", domains: "Alimentation, nutrition", url: "https://www.wfp.org/" },
  { name: "HCR / UNHCR", category: "Nations Unies & institutions", domains: "Réfugiés et déplacés, protection", url: "https://www.unhcr.org/" },
  { name: "UNFPA", category: "Nations Unies & institutions", domains: "Santé reproductive, jeunesse", url: "https://www.unfpa.org/" },
  { name: "OMS", category: "Nations Unies & institutions", domains: "Santé publique", url: "https://www.who.int/" },
  { name: "UNESCO", category: "Nations Unies & institutions", domains: "Éducation, culture, sciences", url: "https://www.unesco.org/" },
  { name: "Banque mondiale", category: "Nations Unies & institutions", domains: "Développement économique et social", url: "https://www.worldbank.org/" },
  { name: "OCHA — Fonds humanitaire RDC", category: "Nations Unies & institutions", domains: "Allocations humanitaires, réponse d'urgence en RDC", url: "https://www.unocha.org/democratic-republic-congo-humanitarian-fund", note: "Particulièrement pertinent pour les ONG nationales et internationales auprès des populations touchées par les crises ; l'accès direct nécessite une procédure d'éligibilité.", rdcPriority: 2 },

  // 2. Gouvernements, ambassades et coopération internationale
  { name: "Union européenne — Funding & Tenders Portal", category: "Gouvernements & coopération", domains: "Développement, innovation, recherche", url: "https://ec.europa.eu/info/funding-tenders/opportunities/portal/screen/home" },
  { name: "Commission européenne — Partenariats internationaux", category: "Gouvernements & coopération", domains: "ONG et développement international", url: "https://international-partnerships.ec.europa.eu/funding-and-technical-assistance/looking-funding_en" },
  { name: "Union européenne en RDC", category: "Gouvernements & coopération", domains: "Santé, paix, gouvernance", url: "https://www.eeas.europa.eu/delegations/dr-congo-kinshasa_fr", rdcPriority: 3 },
  { name: "Gouvernement américain — Grants.gov", category: "Gouvernements & coopération", domains: "Financements fédéraux", url: "https://www.grants.gov/search-grants/" },
  { name: "Fonds canadien d’initiatives locales", category: "Gouvernements & coopération", domains: "Initiatives communautaires", url: "https://www.international.gc.ca/world-monde/funding-financement/cfli-fcil/index.aspx?lang=fra" },
  { name: "Fonds canadien d’initiatives locales — RDC", category: "Gouvernements & coopération", domains: "Initiatives communautaires en RDC", url: "https://www.international.gc.ca/world-monde/funding-financement/cfli-fcil/democratic-democratique-congo.aspx?lang=fra", rdcPriority: 5 },
  { name: "AFD — France", category: "Gouvernements & coopération", domains: "Développement durable", url: "https://www.afd.fr/" },
  { name: "Enabel — Belgique", category: "Gouvernements & coopération", domains: "Emploi, éducation, développement", url: "https://www.enabel.be/" },
  { name: "GIZ — Allemagne", category: "Gouvernements & coopération", domains: "Formation, développement économique", url: "https://www.giz.de/" },
  { name: "JICA — Japon", category: "Gouvernements & coopération", domains: "Agriculture, infrastructures", url: "https://www.jica.go.jp/" },
  { name: "Affaires étrangères — Suisse", category: "Gouvernements & coopération", domains: "Paix, coopération, développement", url: "https://www.eda.admin.ch/" },
  { name: "SIDA — Suède", category: "Gouvernements & coopération", domains: "Droits humains, égalité", url: "https://www.sida.se/" },
  { name: "FCDO — Royaume-Uni", category: "Gouvernements & coopération", domains: "Santé, pauvreté, développement", url: "https://www.gov.uk/international-development-funding" },

  // 3. Entrepreneuriat, jeunesse et innovation
  { name: "Tony Elumelu Foundation", category: "Entrepreneuriat, jeunesse & innovation", domains: "Entrepreneurs africains", url: "https://www.tefconnect.com/", rdcPriority: 9 },
  { name: "Africa Enterprise Challenge Fund (AECF)", category: "Entrepreneuriat, jeunesse & innovation", domains: "PME, agriculture, énergie", url: "https://www.aecfafrica.org/approach/competitions/", note: "Candidatures également accessibles via la plateforme de soumission officielle." },
  { name: "Banque africaine de développement — Appels", category: "Entrepreneuriat, jeunesse & innovation", domains: "Développement économique et résilience", url: "https://afdb.smapply.io/", rdcPriority: 6 },
  { name: "Global Innovation Fund", category: "Entrepreneuriat, jeunesse & innovation", domains: "Innovations à impact social", url: "https://www.globalinnovation.fund/apply-for-funding" },
  { name: "Fonds d’innovation pour le développement (FID)", category: "Entrepreneuriat, jeunesse & innovation", domains: "Innovations contre la pauvreté", url: "https://fundinnovation.dev/", rdcPriority: 7 },
  { name: "Mastercard Foundation", category: "Entrepreneuriat, jeunesse & innovation", domains: "Jeunesse, formation, emploi", url: "https://mastercardfdn.org/" },
  { name: "Orange Social Venture Prize", category: "Entrepreneuriat, jeunesse & innovation", domains: "Entrepreneuriat technologique", url: "https://entrepreneurclub.orange.com/" },
  { name: "Anzisha Prize", category: "Entrepreneuriat, jeunesse & innovation", domains: "Jeunes entrepreneurs africains", url: "https://anzishaprize.org/" },
  { name: "MIT Solve", category: "Entrepreneuriat, jeunesse & innovation", domains: "Innovations technologiques et sociales", url: "https://solve.mit.edu/" },
  { name: "International Growth Centre", category: "Entrepreneuriat, jeunesse & innovation", domains: "Recherche et croissance économique", url: "https://www.theigc.org/funding/call-for-proposals" },

  // 4. Santé, éducation et protection des personnes vulnérables
  { name: "Fonds mondial — Applying for funding", category: "Santé, éducation & protection", domains: "VIH, tuberculose, paludisme, systèmes de santé", url: "https://resources.theglobalfund.org/en/grant-life-cycle/applying-for-funding/" },
  { name: "Gates Foundation", category: "Santé, éducation & protection", domains: "Santé mondiale, développement", url: "https://www.gatesfoundation.org/about/our-funding" },
  { name: "Wellcome Trust", category: "Santé, éducation & protection", domains: "Recherche en santé", url: "https://wellcome.org/" },
  { name: "Grand Challenges", category: "Santé, éducation & protection", domains: "Innovations en santé et développement", url: "https://grandchallenges.org/" },
  { name: "Education Cannot Wait", category: "Santé, éducation & protection", domains: "Éducation en situation de crise", url: "https://www.educationcannotwait.org/" },
  { name: "Global Partnership for Education", category: "Santé, éducation & protection", domains: "Éducation de base", url: "https://www.globalpartnership.org/" },
  { name: "Global Fund for Children", category: "Santé, éducation & protection", domains: "Enfants et jeunes vulnérables", url: "https://globalfundforchildren.org/" },
  { name: "CRDI — Centre de recherches pour le développement international", category: "Santé, éducation & protection", domains: "Recherche pour le développement", url: "https://idrc-crdi.ca/en/funding" },
  { name: "Global Health EDCTP3", category: "Santé, éducation & protection", domains: "Recherche clinique et santé en Afrique", url: "https://www.global-health-edctp3.europa.eu/" },

  // 5. Environnement, agriculture et changement climatique
  { name: "Fonds pour l'environnement mondial (GEF)", category: "Environnement, agriculture & climat", domains: "Environnement, biodiversité, climat", url: "https://www.thegef.org/" },
  { name: "FAO — Programme de petites subventions", category: "Environnement, agriculture & climat", domains: "Subventions communautaires environnementales", url: "https://www.fao.org/small-grants-program/en" },
  { name: "Fonds vert pour le climat", category: "Environnement, agriculture & climat", domains: "Adaptation et atténuation climatiques", url: "https://www.greenclimate.fund/" },
  { name: "Fonds d'adaptation", category: "Environnement, agriculture & climat", domains: "Adaptation au changement climatique", url: "https://www.adaptation-fund.org/" },
  { name: "Fonds français pour l'environnement mondial (FFEM)", category: "Environnement, agriculture & climat", domains: "Environnement et développement durable", url: "https://www.ffem.fr/" },
  { name: "Fonds international de développement agricole (FIDA)", category: "Environnement, agriculture & climat", domains: "Agriculture familiale et sécurité alimentaire", url: "https://www.ifad.org/" },
  { name: "Critical Ecosystem Partnership Fund", category: "Environnement, agriculture & climat", domains: "Biodiversité et conservation", url: "https://www.cepf.net/" },
  { name: "International Climate Initiative", category: "Environnement, agriculture & climat", domains: "Climat et développement", url: "https://www.international-climate-initiative.com/" },
  { name: "Rufford Foundation", category: "Environnement, agriculture & climat", domains: "Conservation et biodiversité", url: "https://www.rufford.org/" },

  // 6. Droits humains, femmes, paix et gouvernance
  { name: "Fonds des Nations Unies pour la démocratie (UNDEF)", category: "Droits humains, femmes & gouvernance", domains: "Démocratie et droits humains", url: "https://www.un.org/democracyfund/en/content/when-apply-and-who-can-apply", rdcPriority: 8 },
  { name: "African Women's Development Fund (AWDF)", category: "Droits humains, femmes & gouvernance", domains: "Autonomisation des femmes", url: "https://awdf.org/what-we-do/resourcing/" },
  { name: "Women's Peace and Humanitarian Fund (WPHF)", category: "Droits humains, femmes & gouvernance", domains: "Femmes, paix et action humanitaire", url: "https://wphfund.org/regular-funding-cycle/", rdcPriority: 10 },
  { name: "National Endowment for Democracy", category: "Droits humains, femmes & gouvernance", domains: "Démocratie et société civile", url: "https://www.ned.org/" },
  { name: "Open Society Foundations", category: "Droits humains, femmes & gouvernance", domains: "Droits humains, gouvernance", url: "https://www.opensocietyfoundations.org/" },
  { name: "Urgent Action Fund Africa", category: "Droits humains, femmes & gouvernance", domains: "Droits des femmes et réponse rapide", url: "https://www.uaf-africa.org/" },
  { name: "Fondation de France", category: "Droits humains, femmes & gouvernance", domains: "Appels à projets et fondations abritées", url: "https://www.fondationdefrance.org/fr" },
];

/** Les 10 sources prioritaires à surveiller en premier pour la RDC. */
export function getRdcPriorityPortals(): DonorPortal[] {
  return DONOR_DIRECTORY
    .filter((portal): portal is DonorPortal & { rdcPriority: number } => typeof portal.rdcPriority === "number")
    .sort((a, b) => a.rdcPriority - b.rdcPriority);
}

export function filterDonorDirectory(query: string, category: string): DonorPortal[] {
  const q = query.trim().toLocaleLowerCase("fr");
  return DONOR_DIRECTORY.filter((portal) =>
    (category === "Toutes" || portal.category === category)
    && (!q || `${portal.name} ${portal.domains} ${portal.note}`.toLocaleLowerCase("fr").includes(q)),
  );
}

/** Champs à contrôler avant de recommander une opportunité dans un moteur de veille. */
export const FUNDING_WATCH_CHECKLIST: string[] = [
  "Nom du bailleur et programme de financement",
  "Intitulé de l'appel à projets",
  "Pays et provinces éligibles",
  "Secteurs d'intervention",
  "Montant minimum et maximum",
  "Date limite de candidature",
  "Conditions d'éligibilité",
  "Documents exigés",
  "Lien officiel de soumission",
  "Score de compatibilité avec le projet",
  "Statut et date de dernière vérification",
];
