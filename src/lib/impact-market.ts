/**
 * AUBAINE IMPACT — Étude de marché locale, ciblage des priorités bailleurs,
 * propositions d'idées de projets et recherche de financement rapide.
 *
 * Ce module est déterministe et 100 % local : il n'invente aucune statistique,
 * aucun appel à projets ni aucun montant. Il croise des repères qualitatifs de
 * contexte local avec le référentiel public des priorités et des portails
 * officiels déjà présents dans impact.ts. Chaque piste doit être vérifiée sur
 * le terrain et sur le site officiel du bailleur avant toute soumission.
 */

import {
  IMPACT_FUNDERS,
  IMPACT_FUNDING_PRIORITIES,
  IMPACT_SECTORS,
  type ImpactFunder,
} from "./impact";

export interface LocalMarketInput {
  province: string;
  country: string;
  sector: string;
  beneficiaries: string;
}

export interface LocalMarketProfile {
  province: string;
  context: string;
  needs: string[];
  stakeholders: string[];
  verification: string[];
}

export interface LocalMarketStudy {
  province: string;
  country: string;
  context: string;
  needs: string[];
  stakeholders: string[];
  verification: string[];
  isGeneric: boolean;
}

/** Repères qualitatifs par province (RDC) : à confirmer par une enquête de terrain. */
export const LOCAL_MARKET_PROFILES: Record<string, Omit<LocalMarketProfile, "province">> = {
  Kinshasa: {
    context: "Grand centre urbain et administratif : forte densité de population, économie informelle, accès aux services concentré dans certains quartiers et pression sur l'emploi des jeunes.",
    needs: [
      "Insertion socio-économique et formation professionnelle des jeunes",
      "Accès à l'eau potable, à l'assainissement et à l'hygiène dans les quartiers périurbains",
      "Santé maternelle et infantile, prévention des épidémies en milieu dense",
      "Protection des enfants et des personnes vulnérables en zone urbaine",
      "Développement de l'entrepreneuriat et des moyens d'existence durables",
    ],
    stakeholders: ["Autorités provinciales et communales", "Structures sanitaires publiques", "Associations de quartier", "Organisations de jeunes et de femmes", "Services techniques de l'eau et de l'assainissement"],
    verification: ["Cartographier les quartiers les moins desservis avec les autorités locales", "Confirmer les besoins par entretiens avec les comités de quartier", "Vérifier l'existence d'initiatives déjà financées pour éviter les doublons"],
  },
  "Nord-Kivu": {
    context: "Province affectée par les mouvements de population et les crises prolongées : besoins humanitaires, de protection, de sécurité alimentaire et de relèvement économique.",
    needs: [
      "Assistance humanitaire et protection des personnes déplacées",
      "Sécurité alimentaire et agriculture résiliente",
      "Accès à l'eau potable et assainissement dans les sites d'accueil",
      "Santé primaire, nutrition infantile et prévention des épidémies",
      "Éducation en situation d'urgence et soutien psychosocial",
      "Protection contre les violences basées sur le genre",
    ],
    stakeholders: ["OCHA et clusters humanitaires actifs", "Autorités provinciales", "Organisations humanitaires locales et internationales", "Comités de protection communautaire", "Structures de santé et écoles locales"],
    verification: ["Consulter le plan de réponse humanitaire en vigueur", "Vérifier les zones d'accès et les contraintes de sécurité", "Identifier les lacunes de couverture avec les clusters concernés"],
  },
  "Sud-Kivu": {
    context: "Province à la fois humanitaire et agricole : déplacements de population, pression sur les terres, besoins en sécurité alimentaire, eau, santé et cohésion communautaire.",
    needs: [
      "Sécurité alimentaire, agriculture résiliente et moyens d'existence",
      "Accès à l'eau potable et assainissement",
      "Santé maternelle et infantile, nutrition",
      "Cohésion sociale et consolidation de la paix au niveau local",
      "Protection des personnes vulnérables et des déplacés",
      "Éducation et formation professionnelle des jeunes",
    ],
    stakeholders: ["Autorités provinciales et locales", "Clusters humanitaires", "Organisations paysannes et coopératives", "Structures sanitaires et scolaires", "Acteurs de médiation communautaire"],
    verification: ["Croiser les données du plan de réponse avec les capacités locales", "Rencontrer les organisations paysannes et les leaders communautaires", "Confirmer la faisabilité d'accès et les partenaires locaux"],
  },
  Ituri: {
    context: "Contexte de crise prolongée avec déplacements importants : priorité à la protection, à l'assistance d'urgence, à la sécurité alimentaire et au rétablissement des services de base.",
    needs: [
      "Assistance humanitaire d'urgence et abris",
      "Protection des personnes déplacées et des mineurs",
      "Sécurité alimentaire et nutrition infantile",
      "Eau, hygiène et assainissement",
      "Santé primaire et prévention des épidémies",
      "Éducation en situation d'urgence",
    ],
    stakeholders: ["OCHA et partenaires humanitaires", "Autorités locales", "Comités de protection communautaire", "Structures de santé mobiles", "Organisations locales d'intervention"],
    verification: ["Vérifier les zones accessibles et les autorisations nécessaires", "Consulter les évaluations de besoins publiques récentes", "Coordonner avec les acteurs déjà présents sur le site"],
  },
  Tanganyika: {
    context: "Province rurale marquée par les déplacements et la fragilité des services sociaux : besoins en sécurité alimentaire, eau, santé, éducation et protection.",
    needs: [
      "Sécurité alimentaire et relèvement des moyens d'existence",
      "Accès à l'eau potable et hygiène",
      "Santé maternelle et infantile, nutrition",
      "Protection des personnes déplacées et vulnérables",
      "Éducation de base et formation des jeunes",
    ],
    stakeholders: ["Autorités provinciales", "Organisations humanitaires et de développement", "Coopératives agricoles", "Comités de santé communautaires", "Associations locales"],
    verification: ["Évaluer l'état des infrastructures d'eau et de santé avec les services provinciaux", "Confirmer les besoins prioritaires avec les communautés d'accueil", "Vérifier les programmes en cours pour éviter les recouvrements"],
  },
  "Haut-Katanga": {
    context: "Pôle économique et minier du sud : opportunités de développement économique local, d'emploi, de formation technique et de services urbains, avec des besoins sociaux persistants.",
    needs: [
      "Formation professionnelle et insertion des jeunes",
      "Entrepreneuriat, PME et création d'emplois locaux",
      "Santé publique et prévention des risques professionnels",
      "Eau, assainissement et infrastructures communautaires",
      "Éducation et inclusion des groupes vulnérables",
    ],
    stakeholders: ["Autorités provinciales", "Chambre de commerce et acteurs économiques locaux", "Établissements de formation technique", "Organisations de la société civile", "Services de santé publique"],
    verification: ["Identifier les filières d'emploi réellement porteuses sur place", "Confirmer les besoins de formation avec les employeurs locaux", "Vérifier les dispositifs de financement existants pour les PME"],
  },
  "Kasaï": {
    context: "Province rurale à fort potentiel agricole : accès aux services de base, sécurité alimentaire, autonomisation des femmes et développement des moyens d'existence sont les leviers principaux.",
    needs: [
      "Agriculture durable et sécurité alimentaire",
      "Autonomisation économique des femmes et groupements villageois",
      "Accès à l'eau potable et assainissement",
      "Santé maternelle et infantile",
      "Éducation de base et alphabétisation",
    ],
    stakeholders: ["Autorités provinciales et territoriales", "Organisations paysannes", "Groupements de femmes", "Structures sanitaires locales", "Coopératives"],
    verification: ["Vérifier les filières agricoles locales et les débouchés", "Consulter les groupements de producteurs existants", "Évaluer l'état des points d'eau et des centres de santé"],
  },
  "Kasaï-Oriental": {
    context: "Territoire majoritairement rural : besoins liés à la sécurité alimentaire, à l'accès aux soins, à l'eau, à l'éducation et au renforcement des capacités locales.",
    needs: [
      "Sécurité alimentaire et agriculture résiliente",
      "Santé primaire et nutrition",
      "Eau, hygiène et assainissement",
      "Éducation et formation des jeunes",
      "Développement communautaire et moyens d'existence",
    ],
    stakeholders: ["Autorités territoriales", "Organisations paysannes", "Comités de santé de zone", "Associations de jeunes et de femmes", "Structures scolaires locales"],
    verification: ["Confirmer les besoins par territoire auprès des autorités", "Identifier les initiatives déjà financées", "Vérifier les capacités de mise en œuvre des partenaires locaux"],
  },
  Kwilu: {
    context: "Province rurale à vocation agricole avec des besoins marqués en eau, santé, éducation et revenus pour les ménages.",
    needs: [
      "Agriculture familiale et sécurité alimentaire",
      "Accès à l'eau potable et assainissement",
      "Santé maternelle et infantile",
      "Formation professionnelle et entrepreneuriat local",
      "Protection de l'enfance",
    ],
    stakeholders: ["Autorités provinciales", "Coopératives agricoles", "Comités villageois de l'eau", "Structures de santé", "Organisations de jeunes"],
    verification: ["Recenser les besoins en eau par zone", "Confirmer les filières agricoles viables", "Vérifier l'existence de partenaires locaux capables de porter le projet"],
  },
  "Mai-Ndombe": {
    context: "Vaste province rurale et forestière : accès limité aux services sociaux de base, besoins en eau, santé, éducation, moyens d'existence et gestion durable des ressources.",
    needs: [
      "Accès à l'eau potable et assainissement",
      "Santé primaire et nutrition",
      "Éducation de base et alphabétisation",
      "Moyens d'existence durables et agriculture durable",
      "Protection de l'environnement et gestion des ressources naturelles",
    ],
    stakeholders: ["Autorités provinciales et locales", "Organisations communautaires", "Structures sanitaires et scolaires", "Acteurs de la gestion forestière locale"],
    verification: ["Évaluer la faisabilité logistique et l'accessibilité des sites", "Confirmer les priorités avec les communautés locales", "Vérifier les contraintes environnementales et foncières"],
  },
  Équateur: {
    context: "Province fluviale et rurale : les besoins portent sur l'eau, la santé, l'éducation, la sécurité alimentaire et la résilience face aux crues et aux changements climatiques.",
    needs: [
      "Eau, hygiène et assainissement",
      "Santé primaire et prévention des épidémies",
      "Sécurité alimentaire et pêche durable",
      "Adaptation au changement climatique et résilience",
      "Éducation et inclusion communautaire",
    ],
    stakeholders: ["Autorités provinciales", "Comités de santé communautaires", "Organisations de pêcheurs et d'agriculteurs", "Acteurs de la protection civile"],
    verification: ["Vérifier les zones exposées aux inondations", "Confirmer les besoins en eau et en santé avec les autorités", "Identifier les partenaires locaux de mise en œuvre"],
  },
  "Kongo-Central": {
    context: "Province périurbaine et agricole proche de Kinshasa : pression sur l'emploi des jeunes, besoins en formation, eau, santé et agriculture périurbaine.",
    needs: [
      "Formation professionnelle et insertion des jeunes",
      "Agriculture périurbaine et sécurité alimentaire",
      "Accès à l'eau potable et assainissement",
      "Santé maternelle et infantile",
      "Entrepreneuriat et création d'emplois",
    ],
    stakeholders: ["Autorités provinciales", "Centres de formation technique", "Organisations paysannes", "Associations de jeunes", "Structures sanitaires"],
    verification: ["Vérifier les besoins de compétences auprès des employeurs locaux", "Cartographier les zones rurales moins desservies", "Confirmer les dispositifs de financement jeunesse existants"],
  },
  Tshopo: {
    context: "Province à dominante forestière et universitaire : besoins en services de base, formation, moyens d'existence durables et préservation de l'environnement.",
    needs: [
      "Éducation et formation professionnelle",
      "Santé primaire et nutrition",
      "Eau et assainissement",
      "Agriculture durable et moyens d'existence",
      "Environnement et gestion durable des forêts",
    ],
    stakeholders: ["Autorités provinciales", "Institutions académiques et de recherche", "Organisations communautaires", "Coopératives agricoles"],
    verification: ["Confirmer les besoins avec les communautés et les institutions locales", "Vérifier les contraintes logistiques fluviales", "Identifier les initiatives environnementales en cours"],
  },
  Maniema: {
    context: "Province rurale et isolée : accès limité aux services sociaux, besoins en eau, santé, éducation et renforcement des moyens d'existence.",
    needs: [
      "Accès à l'eau potable et assainissement",
      "Santé primaire et maternelle",
      "Éducation de base",
      "Sécurité alimentaire et agriculture familiale",
      "Développement communautaire",
    ],
    stakeholders: ["Autorités provinciales", "Structures sanitaires locales", "Organisations communautaires", "Groupements agricoles"],
    verification: ["Évaluer l'accessibilité des sites et les coûts logistiques", "Confirmer les besoins prioritaires avec les autorités locales", "Recenser les programmes déjà actifs"],
  },
};

const GENERIC_CONTEXT =
  "Contexte local à documenter par enquête de terrain : identifier les besoins prioritaires de la population, les services existants, les acteurs institutionnels et communautaires, ainsi que les lacunes réellement observées avant de concevoir un projet.";

const GENERIC_NEEDS = [
  "Accès à l'eau potable, à l'hygiène et à l'assainissement",
  "Santé primaire, maternelle et infantile",
  "Sécurité alimentaire et moyens d'existence durables",
  "Éducation, alphabétisation et formation professionnelle",
  "Protection des personnes vulnérables",
];

const GENERIC_STAKEHOLDERS = [
  "Autorités locales et services techniques",
  "Structures sanitaires et scolaires",
  "Organisations de la société civile locale",
  "Associations de jeunes, de femmes et groupements communautaires",
];

const GENERIC_VERIFICATION = [
  "Réaliser une collecte de données primaires auprès des communautés concernées",
  "Vérifier les politiques publiques et les programmes déjà financés dans la zone",
  "Confirmer les partenaires locaux et leur capacité de mise en œuvre",
  "Consulter les appels officiels ouverts avant d'adapter le dossier",
];

export function getLocalMarketStudy(input: Pick<LocalMarketInput, "province" | "country">): LocalMarketStudy {
  const province = input.province.trim();
  const profile = LOCAL_MARKET_PROFILES[province];
  if (profile) {
    return {
      province,
      country: input.country.trim() || "République démocratique du Congo",
      ...profile,
      isGeneric: false,
    };
  }
  return {
    province: province || "Zone non précisée",
    country: input.country.trim() || "République démocratique du Congo",
    context: GENERIC_CONTEXT,
    needs: GENERIC_NEEDS,
    stakeholders: GENERIC_STAKEHOLDERS,
    verification: GENERIC_VERIFICATION,
    isGeneric: true,
  };
}

/** Demande indicative des bailleurs par priorité (repère éditorial, pas un appel en cours). */
const PRIORITY_DEMAND: Record<string, { score: number; funders: string[] }> = {
  "Assistance aux populations affectées par les crises": { score: 5, funders: ["OCHA", "UNICEF", "PAM (WFP)", "HCR (UNHCR)"] },
  "Lutte contre l'insécurité alimentaire": { score: 5, funders: ["PAM (WFP)", "FAO", "Union européenne"] },
  "Nutrition infantile": { score: 5, funders: ["UNICEF", "PAM (WFP)", "Fonds mondial"] },
  "Santé maternelle et infantile": { score: 5, funders: ["UNICEF", "OMS", "Fonds mondial", "UNFPA"] },
  "Prévention des épidémies": { score: 4, funders: ["OMS", "UNICEF", "Fonds mondial"] },
  "Accès à l'eau potable": { score: 5, funders: ["UNICEF", "OCHA", "AFD (France)", "Enabel (coopération belge)"] },
  "Éducation en situation d'urgence": { score: 4, funders: ["UNICEF", "OCHA", "HCR (UNHCR)", "Mastercard Foundation"] },
  "Protection contre les violences basées sur le genre": { score: 4, funders: ["UNFPA", "UNICEF", "HCR (UNHCR)", "Fondation de France"] },
  "Réinsertion socio-économique des jeunes": { score: 5, funders: ["Mastercard Foundation", "Tony Elumelu Foundation", "PNUD", "Enabel (coopération belge)"] },
  "Autonomisation des femmes": { score: 5, funders: ["ONU Femmes", "PNUD", "Mastercard Foundation", "Fondation de France"] },
  "Relèvement économique": { score: 4, funders: ["PNUD", "Banque africaine de développement", "Fonds de Promotion de l'Industrie (FPI)", "AFD (France)"] },
  "Agriculture résiliente": { score: 5, funders: ["FAO", "PAM (WFP)", "Fonds vert pour le climat (GCF)", "Banque africaine de développement"] },
  "Adaptation climatique": { score: 4, funders: ["Fonds vert pour le climat (GCF)", "Global Environment Facility (GEF)", "PNUD", "AFD (France)"] },
  "Protection des personnes déplacées": { score: 5, funders: ["HCR (UNHCR)", "OCHA", "UNICEF"] },
  "Consolidation de la paix": { score: 3, funders: ["PNUD", "Union africaine", "Enabel (coopération belge)"] },
};

export interface RankedPriority {
  label: string;
  score: number;
  demand: "Très forte" | "Forte" | "Modérée";
  funders: ImpactFunder[];
  matchedLocalNeed: string;
  reasons: string[];
}

function demandLabel(score: number): "Très forte" | "Forte" | "Modérée" {
  if (score >= 5) return "Très forte";
  if (score >= 4) return "Forte";
  return "Modérée";
}

function normalize(value: string): string {
  return value
    .toLocaleLowerCase("fr")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

function localNeedForPriority(label: string, needs: string[]): string {
  const priority = IMPACT_FUNDING_PRIORITIES.find((item) => item.label === label);
  const keywords = priority?.keywords ?? [];
  return needs.find((need) => {
    const haystack = normalize(need);
    return keywords.some((keyword) => haystack.includes(normalize(keyword)));
  }) ?? "";
}

/** Classe les priorités bailleurs selon les besoins locaux et le secteur choisi. */
export function rankFundingPriorities(
  study: LocalMarketStudy,
  sector = "",
): RankedPriority[] {
  const normalizedSector = normalize(sector);
  return IMPACT_FUNDING_PRIORITIES
    .map((priority) => {
      const demand = PRIORITY_DEMAND[priority.label] ?? { score: 3, funders: [] };
      const matchedLocalNeed = localNeedForPriority(priority.label, study.needs);
      const reasons: string[] = [];
      let score = demand.score * 2;
      if (demand.score >= 5) reasons.push("Priorité fortement financée par les bailleurs");
      else if (demand.score >= 4) reasons.push("Priorité régulièrement financée");
      if (matchedLocalNeed) {
        score += 4;
        reasons.push(`Répond à un besoin local identifié : ${matchedLocalNeed}`);
      }
      if (normalizedSector && normalizedSector !== "tous") {
        const priorityHaystack = normalize(`${priority.label} ${priority.keywords.join(" ")}`);
        if (priorityHaystack.includes(normalizedSector) || normalizedSector.includes(priorityHaystack.split(" ")[0] ?? "")) {
          score += 3;
          reasons.push("Aligné avec le secteur sélectionné");
        }
      }
      const funders = demand.funders
        .map((name) => IMPACT_FUNDERS.find((funder) => funder.name === name))
        .filter((funder): funder is ImpactFunder => Boolean(funder));
      return { label: priority.label, score, demand: demandLabel(demand.score), funders, matchedLocalNeed, reasons };
    })
    .sort((a, b) => b.score - a.score || a.label.localeCompare(b.label, "fr"));
}

export interface ProjectIdea {
  id: string;
  title: string;
  priorityLabel: string;
  sector: string;
  beneficiaries: string;
  concept: string;
  activities: string[];
  results: string[];
  funders: string[];
  ideaPrompt: string;
}

/** Catalogue d'idées de projets alignées sur les priorités bailleurs, sans chiffres inventés. */
export const IMPACT_PROJECT_IDEAS: ProjectIdea[] = [
  {
    id: "eau-potable",
    title: "Accès durable à l'eau potable et à l'assainissement dans les zones sous-desservies",
    priorityLabel: "Accès à l'eau potable",
    sector: "Eau, hygiène et assainissement (WASH)",
    beneficiaries: "Ménages, écoles et centres de santé locaux",
    concept: "Réhabiliter ou créer des points d'eau fonctionnels, former des comités locaux de gestion et promouvoir l'hygiène et l'assainissement avec les communautés.",
    activities: ["Étude technique et cartographie des points d'eau", "Travaux de réhabilitation ou de forage", "Formation des comités de gestion et des agents d'hygiène", "Campagnes de sensibilisation à l'hygiène"],
    results: ["Points d'eau remis en service et gérés localement", "Comités de gestion opérationnels", "Pratiques d'hygiène améliorées dans les ménages ciblés"],
    funders: ["UNICEF", "OCHA", "AFD (France)", "Enabel (coopération belge)"],
    ideaPrompt: "Concevoir un projet d'accès durable à l'eau potable et à l'assainissement adapté au contexte local, avec comités de gestion communautaires et sensibilisation à l'hygiène.",
  },
  {
    id: "sante-maternelle",
    title: "Renforcement de la santé maternelle et infantile au niveau communautaire",
    priorityLabel: "Santé maternelle et infantile",
    sector: "Santé publique",
    beneficiaries: "Femmes enceintes, mères et jeunes enfants",
    concept: "Appuyer les structures de santé primaire et les agents communautaires pour améliorer le suivi prénatal, l'accouchement assisté et la prise en charge nutritionnelle précoce.",
    activities: ["Formation des agents de santé communautaires", "Renforcement du suivi prénatal et postnatal", "Sensibilisation à la nutrition du jeune enfant", "Appui au référencement vers les structures de santé"],
    results: ["Capacités locales renforcées", "Meilleure couverture du suivi maternel et infantile", "Relais communautaires actifs"],
    funders: ["UNICEF", "OMS", "Fonds mondial", "UNFPA"],
    ideaPrompt: "Concevoir un projet communautaire de renforcement de la santé maternelle et infantile avec formation des relais locaux et appui aux structures de santé primaire.",
  },
  {
    id: "nutrition-infantile",
    title: "Prévention de la malnutrition infantile par l'appui aux familles et aux centres de santé",
    priorityLabel: "Nutrition infantile",
    sector: "Nutrition",
    beneficiaries: "Jeunes enfants, mères et familles vulnérables",
    concept: "Combiner dépistage communautaire, conseils nutritionnels et appui aux pratiques alimentaires adaptées aux ressources locales.",
    activities: ["Formation au dépistage et au suivi nutritionnel", "Séances de conseil aux mères", "Appui aux jardins familiaux et aux pratiques alimentaires locales", "Référencement des cas vers les structures de prise en charge"],
    results: ["Dépistage régulier assuré par les relais locaux", "Pratiques nutritionnelles améliorées", "Référencement effectif des cas complexes"],
    funders: ["UNICEF", "PAM (WFP)", "Fonds mondial"],
    ideaPrompt: "Concevoir un projet de prévention de la malnutrition infantile fondé sur le dépistage communautaire, les conseils aux familles et les ressources alimentaires locales.",
  },
  {
    id: "securite-alimentaire",
    title: "Agriculture résiliente et sécurité alimentaire des ménages",
    priorityLabel: "Lutte contre l'insécurité alimentaire",
    sector: "Agriculture et sécurité alimentaire",
    beneficiaries: "Petits producteurs, coopératives et ménages vulnérables",
    concept: "Renforcer les capacités de production locale, l'accès aux semences adaptées et les chaînes de valeur courtes pour stabiliser les revenus et l'alimentation des familles.",
    activities: ["Formation agronomique et démonstrations paysannes", "Appui aux groupements de producteurs", "Mise en place de jardins communautaires", "Appui à la commercialisation locale"],
    results: ["Capacités de production renforcées", "Groupements paysannes structurés", "Diversification des sources de revenus et d'alimentation"],
    funders: ["PAM (WFP)", "FAO", "Union européenne", "Banque africaine de développement"],
    ideaPrompt: "Concevoir un projet d'agriculture résiliente et de sécurité alimentaire pour les petits producteurs, avec formation paysanne, groupements locaux et débouchés régionaux.",
  },
  {
    id: "insertion-jeunes",
    title: "Insertion socio-économique et formation professionnelle des jeunes",
    priorityLabel: "Réinsertion socio-économique des jeunes",
    sector: "Entrepreneuriat et création d'emplois",
    beneficiaries: "Jeunes demandeurs d'emploi et jeunes entrepreneurs",
    concept: "Aligner les formations courtes sur les besoins réels des employeurs locaux et accompagner l'amorçage de micro-activités viables.",
    activities: ["Étude des besoins de compétences auprès des employeurs", "Formations techniques et entrepreneuriales", "Accompagnement à la création de micro-entreprises", "Mise en relation avec les acteurs économiques locaux"],
    results: ["Jeunes formés sur des métiers demandés", "Micro-activités lancées et accompagnées", "Partenariats avec des employeurs locaux"],
    funders: ["Mastercard Foundation", "Tony Elumelu Foundation", "PNUD", "Enabel (coopération belge)"],
    ideaPrompt: "Concevoir un projet d'insertion socio-économique des jeunes combinant formation aux métiers demandés localement et accompagnement à l'entrepreneuriat.",
  },
  {
    id: "autonomisation-femmes",
    title: "Autonomisation économique des femmes et groupements locaux",
    priorityLabel: "Autonomisation des femmes",
    sector: "Autonomisation des femmes",
    beneficiaries: "Femmes, associations féminines et groupements villageois",
    concept: "Renforcer l'accès des femmes à la formation, aux groupements, aux revenus et aux espaces de décision locaux.",
    activities: ["Formation en gestion et entrepreneuriat", "Appui aux groupements féminins", "Accompagnement à l'accès aux marchés locaux", "Sensibilisation communautaire à l'égalité"],
    results: ["Groupements féminins renforcés", "Revenus diversifiés pour les participantes", "Participation accrue aux instances locales"],
    funders: ["ONU Femmes", "PNUD", "Mastercard Foundation", "Fondation de France"],
    ideaPrompt: "Concevoir un projet d'autonomisation économique des femmes par le renforcement des groupements, la formation en gestion et l'accès aux marchés locaux.",
  },
  {
    id: "protection-deplaces",
    title: "Protection et appui aux personnes déplacées et aux communautés d'accueil",
    priorityLabel: "Protection des personnes déplacées",
    sector: "Protection des personnes vulnérables",
    beneficiaries: "Personnes déplacées, réfugiés et familles d'accueil",
    concept: "Identifier les personnes les plus à risque, renforcer les mécanismes de protection communautaire et appuyer la cohésion avec les communautés d'accueil.",
    activities: ["Cartographie des besoins de protection", "Mise en place de comités de protection locaux", "Orientation vers les services disponibles", "Activités de cohésion entre déplacés et hôtes"],
    results: ["Mécanismes communautaires de protection opérationnels", "Cas vulnérables orientés vers les services compétents", "Tensions réduites entre communautés"],
    funders: ["HCR (UNHCR)", "OCHA", "UNICEF"],
    ideaPrompt: "Concevoir un projet de protection des personnes déplacées associant comités de protection communautaires, orientation vers les services et cohésion avec les communautés d'accueil.",
  },
  {
    id: "urgence-humanitaire",
    title: "Réponse rapide et assistance aux populations affectées par les crises",
    priorityLabel: "Assistance aux populations affectées par les crises",
    sector: "Assistance humanitaire d'urgence",
    beneficiaries: "Populations affectées par une crise ou une catastrophe",
    concept: "Préparer et déployer une réponse locale coordonnée avec les acteurs humanitaires : évaluation rapide, distribution de kits essentiels et rétablissement des services de base.",
    activities: ["Évaluation rapide des besoins avec les acteurs locaux", "Coordination avec les clusters et autorités", "Distribution d'articles de première nécessité", "Appui au rétablissement des services essentiels"],
    results: ["Besoins urgents documentés et priorisés", "Assistance délivrée aux ménages ciblés", "Réponse coordonnée avec les mechanisms locaux"],
    funders: ["OCHA", "UNICEF", "PAM (WFP)", "HCR (UNHCR)"],
    ideaPrompt: "Concevoir un projet de réponse humanitaire locale coordonnée avec les acteurs présents, incluant évaluation rapide, assistance essentielle et rétablissement des services de base.",
  },
  {
    id: "education-urgence",
    title: "Poursuite de l'éducation pour les enfants en situation de crise",
    priorityLabel: "Éducation en situation d'urgence",
    sector: "Éducation et formation professionnelle",
    beneficiaries: "Enfants et adolescents déplacés ou en zone de crise",
    concept: "Maintenir un accès sécurisé à l'apprentissage par des espaces adaptés, la formation des enseignants et un soutien psychosocial.",
    activities: ["Aménagement d'espaces d'apprentissage temporaires", "Formation des enseignants et animateurs", "Fourniture de kits scolaires essentiels", "Activités de soutien psychosocial"],
    results: ["Enfants accueillis dans des espaces sécurisés", "Enseignants appuyés", "Poursuite de la scolarisation documentée"],
    funders: ["UNICEF", "OCHA", "HCR (UNHCR)", "Mastercard Foundation"],
    ideaPrompt: "Concevoir un projet d'éducation en situation d'urgence prévoyant des espaces d'apprentissage adaptés, la formation des enseignants et le soutien psychosocial.",
  },
  {
    id: "vbg",
    title: "Prévention et prise en charge des violences basées sur le genre",
    priorityLabel: "Protection contre les violences basées sur le genre",
    sector: "Protection des personnes vulnérables",
    beneficiaries: "Femmes, filles et communautés locales",
    concept: "Renforcer la prévention communautaire, les référencements sécurisés et l'accompagnement des survivantes en lien avec les services existants.",
    activities: ["Sensibilisation communautaire et formation des relais", "Mise en place de mécanismes de signalement confidentiels", "Orientation vers les services médicaux, juridiques et psychosociaux", "Appui aux espaces sûrs"],
    results: ["Relais communautaires formés", "Parcours d'orientation documentés", "Accès amélioré aux services de prise en charge"],
    funders: ["UNFPA", "UNICEF", "HCR (UNHCR)", "Fondation de France"],
    ideaPrompt: "Concevoir un projet de prévention et de réponse aux violences basées sur le genre avec sensibilisation communautaire, référencement sécurisé et accompagnement des survivantes.",
  },
  {
    id: "climat",
    title: "Adaptation climatique et résilience des communautés locales",
    priorityLabel: "Adaptation climatique",
    sector: "Environnement et changement climatique",
    beneficiaries: "Communautés rurales, producteurs et ménages exposés",
    concept: "Renforcer la résilience locale face aux aléas climatiques par des pratiques agricoles adaptées, la restauration des écosystèmes et la préparation aux risques.",
    activities: ["Évaluation participative des risques climatiques", "Formation aux pratiques résilientes", "Restauration de sites dégradés", "Mise en place de plans locaux de préparation aux risques"],
    results: ["Plans communautaires d'adoption", "Pratiques résilientes appliquées", "Capacités locales de préparation renforcées"],
    funders: ["Fonds vert pour le climat (GCF)", "Global Environment Facility (GEF)", "PNUD", "AFD (France)"],
    ideaPrompt: "Concevoir un projet d'adaptation au changement climatique pour une communauté locale, avec évaluation participative des risques, pratiques résilientes et préparation aux aléas.",
  },
  {
    id: "relevvement-economique",
    title: "Relèvement économique local par les coopératives et les PME",
    priorityLabel: "Relèvement économique",
    sector: "Développement économique local",
    beneficiaries: "Coopératives, PME et ménages à faible revenu",
    concept: "Structurer les acteurs économiques locaux et améliorer leur accès aux marchés, à la formation de gestion et aux dispositifs de financement existants.",
    activities: ["Diagnostic des filières locales", "Renforcement des capacités de gestion des coopératives", "Appui à l'accès aux marchés", "Information sur les dispositifs de financement"],
    results: ["Coopératives structurées", "Capacités de gestion améliorées", "Accès accru aux débouchés locaux"],
    funders: ["PNUD", "Banque africaine de développement", "Fonds de Promotion de l'Industrie (FPI)", "AFD (France)"],
    ideaPrompt: "Concevoir un projet de relèvement économique local appuyant les coopératives et PME par le renforcement de gestion, l'accès aux marchés et l'information sur les financements.",
  },
  {
    id: "sante-epidemies",
    title: "Prévention des épidémies et renforcement de la surveillance communautaire",
    priorityLabel: "Prévention des épidémies",
    sector: "Santé publique",
    beneficiaries: "Communautés, écoles et structures de santé locales",
    concept: "Appuyer la sensibilisation, la détection précoce des signes d'alerte et la coordination avec les services de santé publique.",
    activities: ["Formation des relais communautaires à la détection précoce", "Campagnes de sensibilisation aux gestes de prévention", "Renforcement de la coordination avec les structures sanitaires", "Appui à l'hygiène dans les lieux collectifs"],
    results: ["Relais formés et actifs", "Signaux d'alerte remontés aux autorités sanitaires", "Pratiques de prévention adoptées"],
    funders: ["OMS", "UNICEF", "Fonds mondial"],
    ideaPrompt: "Concevoir un projet de prévention des épidémies fondé sur la surveillance communautaire, la sensibilisation et la coordination avec les services de santé publique.",
  },
  {
    id: "paix-coesion",
    title: "Cohésion sociale et prévention des conflits au niveau local",
    priorityLabel: "Consolidation de la paix",
    sector: "Paix et cohésion sociale",
    beneficiaries: "Communautés, jeunes et autorités locales",
    concept: "Créer des espaces de dialogue entre groupes communautaires et appuyer les mécanismes locaux de prévention et de résolution pacifique des différends.",
    activities: ["Cartographie des acteurs et des tensions locales", "Organisation de cadres de dialogue intercommunautaires", "Formation de médiateurs locaux", "Projets communs à bénéfice partagé"],
    results: ["Espaces de dialogue mis en place", "Médiateurs locaux formés", "Initiatives conjointes réalisées"],
    funders: ["PNUD", "Union africaine", "Enabel (coopération belge)"],
    ideaPrompt: "Concevoir un projet local de cohésion sociale et de prévention des conflits par le dialogue intercommunautaire, la médiation locale et des activités à bénéfice partagé.",
  },
];

export interface RankedProjectIdea extends Omit<ProjectIdea, "funders"> {
  score: number;
  demand: "Très forte" | "Forte" | "Modérée";
  reasons: string[];
  funders: ImpactFunder[];
}

/** Propose les idées de projets les plus recherchées par les bailleurs pour un contexte local donné. */
export function rankProjectIdeas(
  input: LocalMarketInput,
  limit = 6,
): RankedProjectIdea[] {
  const study = getLocalMarketStudy(input);
  const priorities = rankFundingPriorities(study, input.sector);
  const priorityByLabel = new Map(priorities.map((item) => [item.label, item]));
  const normalizedSector = normalize(input.sector);
  const normalizedBeneficiaries = normalize(input.beneficiaries);
  const localNeedHaystack = normalize(study.needs.join(" "));

  return IMPACT_PROJECT_IDEAS
    .map((idea) => {
      const ranked = priorityByLabel.get(idea.priorityLabel);
      const reasons = [...(ranked?.reasons ?? [])];
      let score = (ranked?.score ?? 0) * 2 + (PRIORITY_DEMAND[idea.priorityLabel]?.score ?? 3);
      if (normalizedSector && normalizedSector !== "tous") {
        if (normalize(idea.sector).includes(normalizedSector) || normalizedSector.includes(normalize(idea.sector))) {
          score += 4;
          reasons.push("Correspond au secteur sélectionné");
        }
      }
      if (normalizedBeneficiaries && normalize(`${idea.beneficiaries} ${idea.title} ${idea.concept}`).includes(normalizedBeneficiaries)) {
        score += 3;
        reasons.push("Pertinent pour le groupe bénéficiaire indiqué");
      }
      if (ranked?.matchedLocalNeed) {
        const ideaHaystack = normalize(`${idea.title} ${idea.concept} ${idea.sector}`);
        const needWords = normalize(ranked.matchedLocalNeed).split(" ").filter((word) => word.length > 4);
        if (needWords.some((word) => ideaHaystack.includes(word) || localNeedHaystack.includes(word))) {
          score += 2;
        }
      }
      const funders = idea.funders
        .map((name) => IMPACT_FUNDERS.find((funder) => funder.name === name))
        .filter((funder): funder is ImpactFunder => Boolean(funder));
      return {
        ...idea,
        score,
        demand: demandLabel(PRIORITY_DEMAND[idea.priorityLabel]?.score ?? 3),
        reasons,
        funders,
      };
    })
    .sort((a, b) => b.score - a.score || a.title.localeCompare(b.title, "fr"))
    .slice(0, Math.max(1, Math.min(limit, IMPACT_PROJECT_IDEAS.length)));
}

export interface QuickFundingLead {
  funder: ImpactFunder;
  score: number;
  matchedPriorities: string[];
  reason: string;
}

/** Recherche rapide de financement : classe les portails officiels par pertinence locale. */
export function quickFundingSearch(input: Partial<LocalMarketInput> & { priority?: string }): QuickFundingLead[] {
  const study = getLocalMarketStudy({ province: input.province ?? "", country: input.country ?? "" });
  const ranked = rankFundingPriorities(study, input.sector ?? "");
  const selectedPriorities = input.priority
    ? ranked.filter((item) => item.label === input.priority)
    : ranked.slice(0, 5);
  const query = normalize(input.beneficiaries ?? "");

  return IMPACT_FUNDERS
    .map((funder) => {
      const haystack = normalize(`${funder.name} ${funder.category} ${funder.scope} ${funder.note}`);
      const matched = selectedPriorities.filter((priority) =>
        (PRIORITY_DEMAND[priority.label]?.funders ?? []).includes(funder.name)
        || (IMPACT_FUNDING_PRIORITIES.find((item) => item.label === priority.label)?.keywords ?? [])
          .some((keyword) => haystack.includes(normalize(keyword)))
        || haystack.includes(normalize(priority.label)),
      );
      let score = matched.length * 10 + (matched[0]?.score ?? 0);
      const reasons: string[] = [];
      if (matched.length) reasons.push(`Aligné avec ${matched.length} priorité${matched.length > 1 ? "s" : ""} : ${matched.map((m) => m.label).join(", ")}`);
      if (query && haystack.includes(query)) {
        score += 3;
        reasons.push("Correspond au groupe bénéficiaire indiqué");
      }
      if (normalize(study.country).includes("cong") && funder.category === "RDC") {
        score += 4;
        reasons.push("Dispositif national en RDC");
      }
      return { funder, score, matchedPriorities: matched.map((m) => m.label), reason: reasons.join(" · ") };
    })
    .filter((lead) => lead.score > 0)
    .sort((a, b) => b.score - a.score || a.funder.name.localeCompare(b.funder.name, "fr"))
    .slice(0, 10);
}

/** Prépare les champs du générateur Aubaine AI à partir d'une idée retenue et du diagnostic local. */
export function ideaToGeneratorPrompt(
  idea: Pick<ProjectIdea, "ideaPrompt" | "title" | "beneficiaries" | "activities" | "results">,
  input: LocalMarketInput,
): string {
  const study = getLocalMarketStudy(input);
  const parts = [
    idea.ideaPrompt,
    `Zone concernée : ${input.province || study.province}, ${study.country}.`,
    `Contexte local à vérifier : ${study.context}`,
    `Besoins locaux à confirmer : ${study.needs.join(" ; ")}.`,
    `Bénéficiaires pressentis : ${input.beneficiaries || idea.beneficiaries}.`,
    `Activités envisagées : ${idea.activities.join(" ; ")}.`,
    `Résultats attendus : ${idea.results.join(" ; ")}.`,
    "Ne pas inventer de statistiques ni de montants : marquer les données manquantes [À compléter].",
  ];
  return parts.join("\n");
}

export const MARKET_SECTOR_OPTIONS = ["Tous les secteurs", ...IMPACT_SECTORS];
