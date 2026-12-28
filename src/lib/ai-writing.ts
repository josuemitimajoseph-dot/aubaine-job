/**
 * Contrôle anti-tics d'écriture IA pour AUBAINE JOB.
 *
 * Inspiré de la page Wikipédia « Wikipedia:Signs of AI writing » (WP:AISIGNS) :
 * vocabulaire IA, emphase artificielle sur l'importance, parallélismes négatifs,
 * règle de trois, tirets cadratins, formules de dérobade, attributions vagues,
 * conclusions toutes faites, placeholders et restes de mise en forme Markdown.
 *
 * Module pur, sans DOM ni dépendance : partagé entre le navigateur (audit,
 * exports Word/dossier/ATS), le Worker (nettoyage des réponses IA et consignes
 * de rédaction) et les scripts locaux de contrôle des documents.
 */

export const AI_WRITING_CATEGORIES = [
  "vocabulary",
  "significance",
  "parallelism",
  "rule-of-three",
  "em-dash",
  "hedging",
  "weasel",
  "conclusion",
  "placeholder",
  "formatting",
] as const;

export type AiWritingCategory = (typeof AI_WRITING_CATEGORIES)[number];
export type AiWritingSeverity = "high" | "medium" | "low";
export type AiWritingLevel = "clean" | "light" | "moderate" | "strong";

export interface AiWritingFinding {
  rule: string;
  category: AiWritingCategory;
  severity: AiWritingSeverity;
  match: string;
  index: number;
  message: string;
  suggestion?: string;
}

export interface AiWritingReport {
  /** Risque de tics d'écriture IA, de 0 (aucun) à 100. */
  score: number;
  level: AiWritingLevel;
  findings: AiWritingFinding[];
  words: number;
  counts: Record<AiWritingCategory, number>;
}

export interface AiWritingRewriteResult {
  text: string;
  changed: boolean;
  replacements: number;
  /** Audit du texte nettoyé. */
  report: AiWritingReport;
}

/**
 * Consignes de style humain, ajoutées aux prompts du Worker pour que les
 * générations (CV, lettres, entretiens, remplissage de formulaires) évitent
 * les tics d'écriture IA dès la source.
 */
export const HUMAN_WRITING_RULES =
  "Règles de style (écriture humaine, éviter les tics d'écriture IA — Wikipédia:Signs of AI writing) :\n" +
  "- Phrases simples et directes, de longueur variée. Pas de formule d'accroche creuse : « dans un monde en constante évolution », « à l'ère du numérique », « il convient de noter », « il est important de souligner », « en conclusion », « in today's fast-paced world », « it is worth noting ».\n" +
  "- Bannis le lexique marketing et les superlatifs vagues : crucial, pivotal, incontournable, véritable atout, pierre angulaire, force motrice, synergie, holistique, paradigme, transformationnel, sans couture, méticuleux, inébranlable, paysage, écosystème (EN : delve, tapestry, testament, pivotal, crucial, intricate, vibrant, seamless, robust, leverage, foster, navigate, landscape, realm, embark, showcase, underscore, boasts, holistic, synergy, paradigm, game-changer, cutting-edge, ever-evolving, transformative, unparalleled, meticulous, unwavering).\n" +
  "- Aucun parallélisme négatif : « non seulement… mais aussi », « ce n'est pas seulement… c'est », « loin d'être… », « pas… mais », « not only… but also », « it's not just… it's ».\n" +
  "- Pas de règle de trois décorative (trois adjectifs ou trois propositions alignés) ni de conclusion toute faite (« malgré ces défis », « à l'avenir », « en somme », « despite these challenges », « future outlook »).\n" +
  "- Tirets cadratins (—) : un au maximum dans un paragraphe, jamais pour remplacer une virgule ou des parenthèses.\n" +
  "- Aucune dérobade ni attribution vague (« selon plusieurs experts », « il est largement admis », « d'après les informations disponibles », « experts argue », « studies show ») : appuie chaque affirmation sur un fait précis du profil, du CV ou de l'offre.\n" +
  "- Pas de chapeau en gras ni de Markdown (« **Mot :** ») dans les paragraphes, pas de placeholders (« [à compléter] », « XX/XX »), pas de formules de chatbot (« n'hésitez pas à », « j'espère que cela vous aidera », « voici une », « certainly », « let me know »).\n" +
  "- N'invente jamais un fait, un chiffre ou une compétence pour enrichir le style.";

const SEVERITY_WEIGHT: Record<AiWritingSeverity, number> = { high: 25, medium: 12, low: 4 };
const SEVERITY_RANK: Record<AiWritingSeverity, number> = { high: 3, medium: 2, low: 1 };

interface DetectionRule {
  id: string;
  category: AiWritingCategory;
  severity: AiWritingSeverity;
  pattern: RegExp;
  message: string;
  suggestion?: string;
  filter?: (match: RegExpExecArray) => boolean;
}

const RULES: DetectionRule[] = [
  // --- Vocabulaire IA (français) ---
  {
    id: "fr-crucial",
    category: "vocabulary",
    severity: "medium",
    pattern: /(?<![\p{L}])crucial(?:e|aux|es)?(?![\p{L}])/giu,
    message: "Mot du lexique IA (« crucial ») : préférez « important » ou un fait concret.",
    suggestion: "important",
  },
  {
    id: "fr-incontournable",
    category: "vocabulary",
    severity: "medium",
    pattern: /(?<![\p{L}])incontournable(?:s)?(?![\p{L}])/giu,
    message: "Superlatif vague (« incontournable ») : remplacez par un élément vérifiable.",
  },
  {
    id: "fr-veritable-atout",
    category: "vocabulary",
    severity: "medium",
    pattern: /(?<![\p{L}])véritables? atouts?(?![\p{L}])/giu,
    message: "Formule promotionnelle (« véritable atout »).",
    suggestion: "atout",
  },
  {
    id: "fr-pierre-angulaire",
    category: "vocabulary",
    severity: "medium",
    pattern: /(?<![\p{L}])pierres? angulaires?(?![\p{L}])/giu,
    message: "Métaphore toute faite (« pierre angulaire »).",
    suggestion: "base",
  },
  {
    id: "fr-force-motrice",
    category: "vocabulary",
    severity: "medium",
    pattern: /(?<![\p{L}])forces? motrices?(?![\p{L}])/giu,
    message: "Métaphore toute faite (« force motrice »).",
    suggestion: "moteur",
  },
  {
    id: "fr-synergie",
    category: "vocabulary",
    severity: "medium",
    pattern: /(?<![\p{L}])synergies?(?![\p{L}])/giu,
    message: "Jargon IA (« synergie »).",
    suggestion: "collaboration",
  },
  {
    id: "fr-holistique",
    category: "vocabulary",
    severity: "medium",
    pattern: /(?<![\p{L}])holistiques?(?![\p{L}])/giu,
    message: "Jargon IA (« holistique »).",
    suggestion: "global",
  },
  {
    id: "fr-paradigme",
    category: "vocabulary",
    severity: "medium",
    pattern: /(?<![\p{L}])paradigmes?(?![\p{L}])/giu,
    message: "Jargon IA (« paradigme »).",
    suggestion: "modèle",
  },
  {
    id: "fr-transformationnel",
    category: "vocabulary",
    severity: "medium",
    pattern: /(?<![\p{L}])transformationnel(?:le|s|les)?(?![\p{L}])/giu,
    message: "Adjectif marketing (« transformationnel »).",
  },
  {
    id: "fr-revolutionnaire",
    category: "vocabulary",
    severity: "medium",
    pattern: /(?<![\p{L}])révolutionn\p{L}*(?![\p{L}])/giu,
    message: "Superlatif marketing (« révolutionnaire / révolutionner »).",
  },
  {
    id: "fr-sans-couture",
    category: "vocabulary",
    severity: "medium",
    pattern: /(?<![\p{L}])sans couture(?![\p{L}])/giu,
    message: "Calque de « seamless » (« sans couture »).",
    suggestion: "fluide",
  },
  {
    id: "fr-inegale",
    category: "vocabulary",
    severity: "medium",
    pattern: /(?<![\p{L}])inégalé(?:e|s|es)?(?![\p{L}])/giu,
    message: "Superlatif vague (« inégalé »).",
  },
  {
    id: "fr-meticuleux",
    category: "vocabulary",
    severity: "medium",
    pattern: /(?<![\p{L}])méticuleu(?:x|se|ses)(?![\p{L}])/giu,
    message: "Adjectif fétiche des IA (« méticuleux »).",
    suggestion: "minutieux",
  },
  {
    id: "fr-inebranlable",
    category: "vocabulary",
    severity: "medium",
    pattern: /(?<![\p{L}])inébranlables?(?![\p{L}])/giu,
    message: "Adjectif fétiche des IA (« inébranlable »).",
  },
  {
    id: "fr-tirer-parti",
    category: "vocabulary",
    severity: "medium",
    pattern: /(?<![\p{L}])tir(?:er|e|ez|é|ée|és|ées) parti de(?![\p{L}])/giu,
    message: "Tournure IA (« tirer parti de »).",
    suggestion: "utiliser",
  },
  {
    id: "fr-exploiter-pleinement",
    category: "vocabulary",
    severity: "medium",
    pattern: /(?<![\p{L}])exploit(?:er|e|ez|é|ée|és|ées) pleinement(?![\p{L}])/giu,
    message: "Tournure IA (« exploiter pleinement »).",
    suggestion: "utiliser",
  },
  {
    id: "fr-large-eventail",
    category: "vocabulary",
    severity: "low",
    pattern: /(?<![\p{L}])(?:un large éventail|une vaste gamme|un large panel) de(?![\p{L}])/giu,
    message: "Formule générique (« large éventail / vaste gamme ») : citez des éléments précis.",
  },
  {
    id: "fr-dote-experience",
    category: "vocabulary",
    severity: "medium",
    pattern: /(?<![\p{L}])doté(?:e|s|es)? d['’](?:une|un)? ?(?:solide|vaste|riche|grande|belle) (?:expérience|expertise|maîtrise)(?![\p{L}])/giu,
    message: "Cliché de CV (« doté d'une solide expérience ») : dites ce que la personne a fait.",
  },
  {
    id: "fr-professionnel-chevronne",
    category: "vocabulary",
    severity: "medium",
    pattern: /(?<![\p{L}])(?:un professionnel chevronné|une professionnelle chevronnée)(?![\p{L}])/giu,
    message: "Cliché de CV (« professionnel chevronné »).",
  },
  {
    id: "fr-mots-cv",
    category: "vocabulary",
    severity: "low",
    pattern: /(?<![\p{L}])(?:dynamique|passionné(?:e|s|es)?|polyvalent(?:e|s|es)?|rigoureux|rigoureuse|rigoureuses?)(?![\p{L}])/giu,
    message: "Mot-clé de CV surexploité par les IA : gardez-le seulement s'il est indispensable.",
  },

  // --- Vocabulaire IA (anglais) ---
  {
    id: "en-delve",
    category: "vocabulary",
    severity: "medium",
    pattern: /\b(?:delve(?:s|d)?|delving)\b/giu,
    message: "AI vocabulary word (« delve »).",
    suggestion: "examine / explore",
  },
  {
    id: "en-tapestry",
    category: "vocabulary",
    severity: "high",
    pattern: /\b(?:rich )?tapestry\b/giu,
    message: "AI vocabulary word (« tapestry »).",
    suggestion: "mix",
  },
  {
    id: "en-testament",
    category: "vocabulary",
    severity: "high",
    pattern: /\b(?:a |is a |stands as a )?testament to\b/giu,
    message: "AI cliché (« a testament to »).",
    suggestion: "a sign of",
  },
  {
    id: "en-pivotal",
    category: "vocabulary",
    severity: "medium",
    pattern: /\bpivotal\b/giu,
    message: "AI vocabulary word (« pivotal »).",
    suggestion: "central",
  },
  {
    id: "en-crucial",
    category: "vocabulary",
    severity: "medium",
    pattern: /\bcrucial\b/giu,
    message: "AI vocabulary word (« crucial »).",
    suggestion: "important",
  },
  {
    id: "en-intricate",
    category: "vocabulary",
    severity: "medium",
    pattern: /\b(?:intricate|intricacies)\b/giu,
    message: "AI vocabulary word (« intricate »).",
    suggestion: "complex / details",
  },
  {
    id: "en-vibrant",
    category: "vocabulary",
    severity: "medium",
    pattern: /\bvibrant\b/giu,
    message: "AI vocabulary word (« vibrant »).",
    suggestion: "lively",
  },
  {
    id: "en-seamless",
    category: "vocabulary",
    severity: "medium",
    pattern: /\bseamless(?:ly)?\b/giu,
    message: "AI vocabulary word (« seamless »).",
    suggestion: "smooth / smooth",
  },
  {
    id: "en-robust",
    category: "vocabulary",
    severity: "medium",
    pattern: /\brobust\b/giu,
    message: "AI vocabulary word (« robust »).",
    suggestion: "solid",
  },
  {
    id: "en-leverage",
    category: "vocabulary",
    severity: "medium",
    pattern: /\bleverag(?:e|es|ed|ing)\b/giu,
    message: "AI vocabulary word (« leverage »).",
    suggestion: "use",
  },
  {
    id: "en-foster",
    category: "vocabulary",
    severity: "medium",
    pattern: /\bfoster(?:s|ed|ing)?\b/giu,
    message: "AI vocabulary word (« foster »).",
    suggestion: "support",
  },
  {
    id: "en-navigate",
    category: "vocabulary",
    severity: "medium",
    pattern: /\bnavigat(?:e|es|ed|ing)\b/giu,
    message: "AI vocabulary word (« navigate »).",
  },
  {
    id: "en-landscape",
    category: "vocabulary",
    severity: "medium",
    pattern: /\b(?:evolving|changing|current|modern|professional)? ?landscape\b/giu,
    message: "AI vocabulary word (« landscape »).",
  },
  {
    id: "en-realm",
    category: "vocabulary",
    severity: "medium",
    pattern: /\brealm\b/giu,
    message: "AI vocabulary word (« realm »).",
    suggestion: "field",
  },
  {
    id: "en-embark",
    category: "vocabulary",
    severity: "medium",
    pattern: /\bembark(?:s|ed|ing)?\b/giu,
    message: "AI vocabulary word (« embark »).",
    suggestion: "start",
  },
  {
    id: "en-showcase",
    category: "vocabulary",
    severity: "medium",
    pattern: /\bshowcas(?:e|es|ed|ing)\b/giu,
    message: "AI vocabulary word (« showcase »).",
    suggestion: "present",
  },
  {
    id: "en-underscore",
    category: "vocabulary",
    severity: "medium",
    pattern: /\bunderscor(?:e|es|ed|ing)\b/giu,
    message: "AI vocabulary word (« underscore »).",
    suggestion: "highlight",
  },
  {
    id: "en-boasts",
    category: "vocabulary",
    severity: "medium",
    pattern: /\bboasts?\b/giu,
    message: "AI vocabulary word (« boasts »).",
    suggestion: "has",
  },
  {
    id: "en-bolstered",
    category: "vocabulary",
    severity: "medium",
    pattern: /\bbolster(?:s|ed|ing)?\b/giu,
    message: "AI vocabulary word (« bolster »).",
    suggestion: "strengthen",
  },
  {
    id: "en-garner",
    category: "vocabulary",
    severity: "medium",
    pattern: /\bgarner(?:s|ed|ing)?\b/giu,
    message: "AI vocabulary word (« garner »).",
    suggestion: "gain / receive",
  },
  {
    id: "en-interplay",
    category: "vocabulary",
    severity: "medium",
    pattern: /\binterplay\b/giu,
    message: "AI vocabulary word (« interplay »).",
    suggestion: "interaction",
  },
  {
    id: "en-multifaceted",
    category: "vocabulary",
    severity: "medium",
    pattern: /\bmultifaceted\b/giu,
    message: "AI vocabulary word (« multifaceted »).",
    suggestion: "varied",
  },
  {
    id: "en-holistic",
    category: "vocabulary",
    severity: "medium",
    pattern: /\bholistic\b/giu,
    message: "AI vocabulary word (« holistic »).",
    suggestion: "overall",
  },
  {
    id: "en-synergy",
    category: "vocabulary",
    severity: "medium",
    pattern: /\bsynerg(?:y|ies)\b/giu,
    message: "AI vocabulary word (« synergy »).",
    suggestion: "collaboration",
  },
  {
    id: "en-paradigm",
    category: "vocabulary",
    severity: "medium",
    pattern: /\bparadigm\b/giu,
    message: "AI vocabulary word (« paradigm »).",
    suggestion: "model",
  },
  {
    id: "en-hype-compounds",
    category: "vocabulary",
    severity: "medium",
    pattern: /\b(?:game[- ]changer|cutting[- ]edge|ever[- ]evolving|transformative|unparalleled|meticulous(?:ly)?|unwavering|empower(?:s|ed|ing)?|streamlin(?:e|es|ed|ing)|harness(?:es|ed|ing)?|unlock(?:s|ed|ing)?|elevat(?:e|es|ed|ing)|spearhead(?:s|ed|ing)?|revolutioniz(?:e|es|ed|ing)|reimagin(?:e|es|ed|ing))\b/giu,
    message: "AI marketing vocabulary : préférez un verbe simple et un fait vérifiable.",
  },
  {
    id: "en-valuable-insights",
    category: "vocabulary",
    severity: "medium",
    pattern: /\bvaluable insights\b/giu,
    message: "AI cliché (« valuable insights »).",
    suggestion: "useful findings",
  },
  {
    id: "en-transitions",
    category: "vocabulary",
    severity: "low",
    pattern: /\b(?:additionally|moreover|furthermore)\b/giu,
    message: "Transition mécanique (« additionally / moreover / furthermore ») : souvent en tête de phrase chez les IA.",
  },

  // --- Emphase artificielle sur l'importance, l'héritage, les tendances ---
  {
    id: "fr-role-important",
    category: "significance",
    severity: "high",
    pattern: /(?<![\p{L}])jou(?:e|ent) un rôle (?:crucial|clé|essentiel|majeur|déterminant|central|important|primordial)(?![\p{L}])/giu,
    message: "Emphase artificielle sur l'importance (« joue un rôle crucial »).",
  },
  {
    id: "fr-role",
    category: "significance",
    severity: "medium",
    pattern: /(?<![\p{L}])jou(?:e|ent) un rôle(?![\p{L}])/giu,
    message: "Tournure « joue un rôle » : préférez un verbe d'action concret.",
  },
  {
    id: "fr-temoigne",
    category: "significance",
    severity: "high",
    pattern: /(?<![\p{L}])témoign(?:e|ent) de(?![\p{L}])/giu,
    message: "Emphase artificielle (« témoigne de »).",
  },
  {
    id: "fr-met-en-lumiere",
    category: "significance",
    severity: "high",
    pattern: /(?<![\p{L}])(?:met|mettent|mis|mise|mettre) en (?:lumière|évidence)(?![\p{L}])/giu,
    message: "Tournure IA (« met en lumière »).",
    suggestion: "montre",
  },
  {
    id: "fr-souligne-importance",
    category: "significance",
    severity: "medium",
    pattern: /(?<![\p{L}])soulign(?:e|ent) (?:l['’]importance|l['’]engagement|la nécessité|l['’]intérêt)(?![\p{L}])/giu,
    message: "Emphase artificielle (« souligne l'importance »).",
  },
  {
    id: "fr-inscrit-dans",
    category: "significance",
    severity: "medium",
    pattern: /(?<![\p{L}])s['’]inscri(?:t|vent|re) dans(?![\p{L}])/giu,
    message: "Formule de cadrage IA (« s'inscrit dans »).",
  },
  {
    id: "fr-se-positionne",
    category: "significance",
    severity: "medium",
    pattern: /(?<![\p{L}])(?:se positionne|s['’]impose|fait figure de|font figure de)(?![\p{L}])/giu,
    message: "Mise en avant artificielle (« se positionne comme », « fait figure de »).",
  },
  {
    id: "fr-ouvre-la-voie",
    category: "significance",
    severity: "medium",
    pattern: /(?<![\p{L}])(?:ouvr(?:e|ent) la voie|pos(?:e|ent) les bases)(?![\p{L}])/giu,
    message: "Formule IA (« ouvre la voie », « pose les bases »).",
  },
  {
    id: "fr-tournant",
    category: "significance",
    severity: "high",
    pattern: /(?<![\p{L}])(?:marqu(?:e|ent) un tournant|laisse(?:nt)? une empreinte)(?![\p{L}])/giu,
    message: "Emphase artificielle sur l'héritage (« marque un tournant », « laisse une empreinte »).",
  },
  {
    id: "fr-ere-numerique",
    category: "significance",
    severity: "high",
    pattern: /(?<![\p{L}])(?:dans un monde (?:en constante|en perpétuelle) évolution|à l['’](?:ère|heure) du numérique|en constante évolution)(?![\p{L}])/giu,
    message: "Accroche IA (« dans un monde en constante évolution », « à l'ère du numérique »).",
  },
  {
    id: "fr-paysage",
    category: "significance",
    severity: "high",
    pattern: /(?<![\p{L}])dans le paysage(?![\p{L}])/giu,
    message: "Calque de « in the landscape of » (« dans le paysage »).",
  },
  {
    id: "fr-plus-que-jamais",
    category: "significance",
    severity: "medium",
    pattern: /(?<![\p{L}])plus que jamais(?![\p{L}])/giu,
    message: "Emphase artificielle (« plus que jamais »).",
  },
  {
    id: "fr-cle-de-voute",
    category: "significance",
    severity: "medium",
    pattern: /(?<![\p{L}])clé de voûte(?![\p{L}])/giu,
    message: "Métaphore IA (« clé de voûte »).",
  },
  {
    id: "fr-atout-majeur",
    category: "significance",
    severity: "medium",
    pattern: /(?<![\p{L}])atout(?:s)? (?:majeur|considérable|indéniable)(?![\p{L}])/giu,
    message: "Superlatif vague (« atout majeur »).",
  },
  {
    id: "en-significance",
    category: "significance",
    severity: "high",
    pattern: /\b(?:stands? as a testament|serves? as a testament|is a testament to|plays? a (?:crucial|pivotal|vital|key|significant|central) role|underscor(?:e|es|ed|ing) (?:its|the) importance|highlights? its significance|marks? a turning point|key turning point|evolving landscape|indelible mark|maintains? an? (?:active|strong) (?:digital|social media|online) presence)\b/giu,
    message: "Undue emphasis on significance, legacy or online presence (WP:AISIGNS).",
  },
  {
    id: "en-broader",
    category: "significance",
    severity: "medium",
    pattern: /\b(?:reflects? broader|symboliz(?:es|ing|ed)|setting the stage for|shaped (?:conversations|discussions|debate)|contributing to the)\b/giu,
    message: "Superficial broader-impact claim (WP:AISIGNS).",
  },
  {
    id: "en-fast-paced",
    category: "significance",
    severity: "high",
    pattern: /\bin (?:today['’]s (?:fast-paced world|digital age)|an ever[- ]evolving)\b/giu,
    message: "AI opening cliché (« in today's fast-paced world »).",
  },
  {
    id: "en-deeply-rooted",
    category: "significance",
    severity: "low",
    pattern: /\bdeeply rooted\b/giu,
    message: "AI-flavoured phrase (« deeply rooted »).",
  },

  // --- Parallélismes négatifs ---
  {
    id: "fr-non-seulement",
    category: "parallelism",
    severity: "high",
    pattern: /(?<![\p{L}])non seulement [^.!?\n]{0,90} mais (?:aussi|également|encore)(?![\p{L}])/giu,
    message: "Parallélisme négatif (« non seulement… mais aussi »).",
  },
  {
    id: "fr-ce-nest-pas-seulement",
    category: "parallelism",
    severity: "high",
    pattern: /(?<![\p{L}])ce n['’]est pas (?:seulement|juste|simplement|qu['’]un) [^.!?\n]{0,90}(?:[,;:] ?(?:c['’]est|mais|il|elle)|mais)(?![\p{L}])/giu,
    message: "Parallélisme négatif (« ce n'est pas seulement… c'est / mais »).",
  },
  {
    id: "fr-il-ne-sagit-pas",
    category: "parallelism",
    severity: "high",
    pattern: /(?<![\p{L}])il ne s['’]agit pas (?:seulement|simplement|uniquement) [^.!?\n]{0,90} mais(?![\p{L}])/giu,
    message: "Parallélisme négatif (« il ne s'agit pas seulement… mais »).",
  },
  {
    id: "fr-loin-detre",
    category: "parallelism",
    severity: "high",
    pattern: /(?<![\p{L}])loin d['’]être [^.!?\n]{0,70}(?:[,;:] ?(?:il|elle|c['’]est|est)|mais)(?![\p{L}])/giu,
    message: "Parallélisme négatif (« loin d'être… »).",
  },
  {
    id: "fr-ne-se-limite-pas",
    category: "parallelism",
    severity: "medium",
    pattern: /(?<![\p{L}])ne (?:se limite pas à|se contente pas de) [^.!?\n]{0,90}/giu,
    message: "Parallélisme négatif (« ne se limite pas à », « ne se contente pas de »).",
  },
  {
    id: "fr-plus-quun",
    category: "parallelism",
    severity: "high",
    pattern: /(?<![\p{L}])plus qu['’]un(?:e)? [^.!?\n]{0,60}, c['’]est(?![\p{L}])/giu,
    message: "Parallélisme négatif (« plus qu'un…, c'est »).",
  },
  {
    id: "fr-pas-mais",
    category: "parallelism",
    severity: "high",
    pattern: /(?<![\p{L}])pas (?:seulement|juste|simplement) [^.!?\n]{0,70} mais(?![\p{L}])/giu,
    message: "Parallélisme négatif (« pas seulement… mais »).",
  },
  {
    id: "en-not-only",
    category: "parallelism",
    severity: "high",
    pattern: /\bnot (?:only|just|merely) [^.!?\n]{0,90} but (?:also )?/giu,
    message: "Negative parallelism (« not only… but also »).",
  },
  {
    id: "en-its-not-just",
    category: "parallelism",
    severity: "high",
    pattern: /\b(?:it['’]s|it is|isn['’]t) (?:not just|not only|not merely|not about|more than) [^.!?\n]{0,90}[,;:] ?(?:it['’]s|it is)\b/giu,
    message: "Negative parallelism (« it's not just X, it's Y »).",
  },
  {
    id: "en-less-about",
    category: "parallelism",
    severity: "medium",
    pattern: /\bless about [^.!?\n]{0,70} more about\b/giu,
    message: "Negative parallelism (« less about… more about »).",
  },

  // --- Règle de trois ---
  {
    id: "fr-rule-of-three",
    category: "rule-of-three",
    severity: "low",
    pattern: /(?<![\p{L}])(\p{L}{4,}),\s+(\p{L}{4,})\s+et\s+(\p{L}{4,})(?![\p{L}])/giu,
    message: "Règle de trois (« A, B et C ») : vérifiez que l'énumération est utile et pas décorative.",
    filter: (match) => !match.slice(1, 4).every((word) => THREE_STOPWORDS.has(word.toLowerCase())),
  },
  {
    id: "en-rule-of-three",
    category: "rule-of-three",
    severity: "low",
    pattern: /(?<![\p{L}])(\p{L}{4,}),\s+(\p{L}{4,}),?\s+and\s+(\p{L}{4,})(?![\p{L}])/giu,
    message: "Rule of three (« A, B, and C »): check that the triad is genuinely useful.",
    filter: (match) => !match.slice(1, 4).every((word) => THREE_STOPWORDS.has(word.toLowerCase())),
  },

  // --- Dérobades et formules toutes faites ---
  {
    id: "fr-il-convient",
    category: "hedging",
    severity: "medium",
    pattern: /(?<![\p{L}])(?:il convient de noter|il est important de (?:noter|souligner)|il est essentiel de (?:noter|souligner|comprendre)|il est à noter|il faut garder à l['’]esprit|force est de constater|il est indéniable que|il va sans dire)(?![\p{L}])/giu,
    message: "Dérobade ou formule de transition IA (« il convient de noter », « il est important de souligner »).",
  },
  {
    id: "fr-informations-disponibles",
    category: "hedging",
    severity: "medium",
    pattern: /(?<![\p{L}])(?:selon|d['’]après) les (?:informations|éléments) disponibles(?![\p{L}])/giu,
    message: "Dérobade IA (« selon les informations disponibles »).",
  },
  {
    id: "fr-dans-la-mesure",
    category: "hedging",
    severity: "low",
    pattern: /(?<![\p{L}])dans la mesure du possible(?![\p{L}])/giu,
    message: "Formule de dérobade (« dans la mesure du possible »).",
  },
  {
    id: "fr-je-me-permets",
    category: "hedging",
    severity: "medium",
    pattern: /(?<![\p{L}])je me permets de(?![\p{L}])/giu,
    message: "Formule de lettre cliché (« je me permets de »).",
  },
  {
    id: "en-hedging",
    category: "hedging",
    severity: "medium",
    pattern: /\b(?:it['’]s worth noting|it is worth noting|it is important to note|it['’]s important to note|it should be noted|based on available information|while specific details are limited|in the provided (?:sources|text)|should be treated as)\b/giu,
    message: "Hedging disclaimer or filler phrase (WP:AISIGNS).",
  },

  // --- Attributions vagues ---
  {
    id: "fr-weasel",
    category: "weasel",
    severity: "medium",
    pattern: /(?<![\p{L}])(?:selon plusieurs (?:experts|sources|observateurs)|de nombreux experts|certains critiques|les experts (?:affirment|estiment|notent|soulignent)|il est largement admis|tout le monde sait|on dit souvent)(?![\p{L}])/giu,
    message: "Attribution vague (« selon plusieurs experts », « il est largement admis ») : citez un fait précis.",
  },
  {
    id: "en-weasel",
    category: "weasel",
    severity: "medium",
    pattern: /\b(?:experts (?:argue|say|note|believe)|observers have (?:cited|noted)|some critics argue|several sources|industry reports|many believe|it is widely (?:believed|accepted|regarded))\b/giu,
    message: "Vague attribution / weasel wording (WP:AISIGNS): cite a specific, verifiable fact.",
  },

  // --- Conclusions et formules de chatbot ---
  {
    id: "fr-conclusion",
    category: "conclusion",
    severity: "medium",
    pattern: /(?<![\p{L}])(?:en conclusion|en somme|pour conclure|en définitive)(?![\p{L}])/giu,
    message: "Conclusion toute faite (« en conclusion », « en somme »).",
  },
  {
    id: "fr-conclusion-basse",
    category: "conclusion",
    severity: "low",
    pattern: /(?<![\p{L}])(?:en résumé|globalement|dans l['’]ensemble)(?![\p{L}])/giu,
    message: "Formule de synthèse générique : vérifiez qu'elle apporte une information.",
  },
  {
    id: "fr-defis",
    category: "conclusion",
    severity: "high",
    pattern: /(?<![\p{L}])malgré (?:ces|ses|les) (?:défis|obstacles|contraintes|difficultés)(?![\p{L}])/giu,
    message: "Conclusion IA (« malgré ces défis… »).",
  },
  {
    id: "fr-perspectives",
    category: "conclusion",
    severity: "medium",
    pattern: /(?<![\p{L}])(?:perspectives d['’]avenir|dans un avenir proche)(?![\p{L}])/giu,
    message: "Conclusion IA (« perspectives d'avenir »).",
  },
  {
    id: "fr-formules-lettre",
    category: "conclusion",
    severity: "low",
    pattern: /(?<![\p{L}])(?:je reste à votre entière disposition|je vous prie d['’]agréer|je vous adresse mes (?:meilleures|plus sincères) salutations)(?![\p{L}])/giu,
    message: "Formule de lettre très usée : une clôture simple est plus naturelle.",
  },
  {
    id: "fr-chatbot",
    category: "conclusion",
    severity: "medium",
    pattern: /(?<![\p{L}])(?:n['’]hésitez pas à|j['’]espère que (?:cela|ceci|vous)|voici (?:une|un) (?:version|exemple|liste)|bien sûr[,!]|absolument[,!])(?![\p{L}])/giu,
    message: "Formule de chatbot ou de correspondance IA (« n'hésitez pas à », « voici une… »).",
  },
  {
    id: "en-conclusion",
    category: "conclusion",
    severity: "medium",
    pattern: /\b(?:in conclusion|to sum up|in summary|despite (?:these|its|the) challenges|future outlook|looking ahead)\b/giu,
    message: "Outline-like conclusion or formulaic transition (WP:AISIGNS).",
  },
  {
    id: "en-chatbot",
    category: "conclusion",
    severity: "high",
    pattern: /\b(?:i hope this helps|let me know if you|would you like me to|here is a|here['’]s a|you['’]re absolutely right|certainly!|of course!)\b/giu,
    message: "Chatbot correspondence leaked into the document (WP:AISIGNS).",
  },

  // --- Placeholders ---
  {
    id: "placeholder-fr",
    category: "placeholder",
    severity: "high",
    pattern: /\[(?:à compléter|a completer|à insérer|a inserer|à ajouter|à préciser|à confirmer|nom de l['’]entreprise|nom du poste|votre nom|xxx|montant)\]/giu,
    message: "Texte à trous non remplacé : complétez ou supprimez-le avant l'envoi.",
  },
  {
    id: "placeholder-en",
    category: "placeholder",
    severity: "high",
    pattern: /\b(?:INSERT|PLACEHOLDER|TODO|LOREM IPSUM|TBD)\b|\bXX[-/](?:XX|\d{2,4})\b/gu,
    message: "Unfilled placeholder or editorial note: fill it in or remove it before sending.",
  },
  {
    id: "placeholder-date",
    category: "placeholder",
    severity: "high",
    pattern: /\b20\d{2}-(?:XX|xx)-(?:XX|xx)\b|\b(?:XX|xx)[/-](?:XX|xx)[/-]20\d{2}\b/gu,
    message: "Date à trous (XX/XX) laissée par un modèle : corrigez-la.",
  },

  // --- Mise en forme Markdown (signes de style Wikipédia) ---
  {
    id: "formatting-bold-lead",
    category: "formatting",
    severity: "medium",
    pattern: /^\s*[-*•]\s*\*\*[^*\n]+\*\*\s*[:：]/gmu,
    message: "Liste à chapeau en gras (« **Mot :** … ») : style caractéristique des IA, préférez une phrase.",
  },
  {
    id: "formatting-bold",
    category: "formatting",
    severity: "low",
    pattern: /\*\*[^*\n]{2,80}\*\*/gu,
    message: "Gras Markdown dans un texte destiné à être lu : à éviter hors document Markdown.",
  },
];

const THREE_STOPWORDS = new Set([
  "avec", "dans", "pour", "sans", "sous", "sur", "entre", "vers", "chez", "mais", "donc", "car",
  "cette", "votre", "notre", "leur", "leurs", "nous", "vous", "elle", "elles", "ils", "pour",
  "that", "this", "with", "from", "your", "their", "have", "were", "been", "will", "would",
]);

function emptyCounts(): Record<AiWritingCategory, number> {
  return Object.fromEntries(AI_WRITING_CATEGORIES.map((category) => [category, 0])) as Record<AiWritingCategory, number>;
}

function ignoredRanges(text: string): Array<[number, number]> {
  const ranges: Array<[number, number]> = [];
  for (const pattern of [/https?:\/\/[^\s)<>"']+/gu, /www\.[^\s)<>"']+/gu, /[\w.+-]+@[\w-]+\.[\w.-]+/gu]) {
    for (const match of text.matchAll(pattern)) {
      const start = match.index ?? 0;
      ranges.push([start, start + match[0].length]);
    }
  }
  return ranges;
}

function inRanges(index: number, end: number, ranges: Array<[number, number]>): boolean {
  return ranges.some(([start, stop]) => index < stop && end > start);
}

function countWords(text: string): number {
  return text.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu)?.length ?? 0;
}

function riskLevel(score: number): AiWritingLevel {
  if (score <= 0) return "clean";
  if (score < 25) return "light";
  if (score < 55) return "moderate";
  return "strong";
}

export interface AiWritingOptions {
  /** Document déjà au format Markdown : la mise en forme Markdown est attendue. */
  markdown?: boolean;
}

/** Analyse un texte et renvoie les tics d'écriture IA détectés, avec un score de risque. */
export function detectAiWriting(input: string, options: AiWritingOptions = {}): AiWritingReport {
  const text = String(input ?? "");
  const ranges = ignoredRanges(text);
  const raw: Array<AiWritingFinding & { end: number }> = [];

  for (const rule of RULES) {
    if (options.markdown && rule.category === "formatting") continue;
    const flags = rule.pattern.flags.includes("g") ? rule.pattern.flags : `${rule.pattern.flags}g`;
    const pattern = new RegExp(rule.pattern.source, flags);
    for (const match of text.matchAll(pattern)) {
      const value = match[0];
      if (!value) continue;
      const index = match.index ?? 0;
      const end = index + value.length;
      if (inRanges(index, end, ranges)) continue;
      if (rule.filter && !rule.filter(match)) continue;
      // Les listes factuelles (puces de CV, titres séparés par « | ») ne sont pas une règle de trois rhétorique.
      if (rule.category === "rule-of-three") {
        const lineStart = text.lastIndexOf("\n", Math.max(0, index - 1)) + 1;
        const line = text.slice(lineStart, end);
        const before = text.slice(lineStart, index);
        if (/^\s*(?:[-*•]|\d+[.)])\s/.test(line) || line.includes(" | ")) continue;
        // Évite de confondre un nom propre précédé d'un acronyme (ex. « ODK Collect ») avec une énumération.
        if (/(?:^|\s)[\p{Lu}]{2,}\s$/u.test(before)) continue;
      }
      raw.push({
        rule: rule.id,
        category: rule.category,
        severity: rule.severity,
        match: value.trim(),
        index,
        end,
        message: rule.message,
        suggestion: rule.suggestion,
      });
    }
  }

  // Tirets cadratins (—) ou doubles tirets utilisés comme ponctuation de prose.
  const dashPattern = /(?<=[\p{Ll}])[ \t]+(?:[—–]|--)[ \t]+(?=[\p{Ll}])/gu;
  const dashMatches = [...text.matchAll(dashPattern)].filter((match) => {
    const start = match.index ?? 0;
    return !inRanges(start, start + match[0].length, ranges);
  });
  if (dashMatches.length) {
    const severity: AiWritingSeverity = dashMatches.length >= 3 ? "high" : dashMatches.length === 2 ? "medium" : "low";
    for (const match of dashMatches) {
      const offset = match[0].search(/[—–]|--/);
      const index = (match.index ?? 0) + Math.max(0, offset);
      const token = match[0].slice(offset).match(/^(?:[—–]|--)/)?.[0] ?? "—";
      raw.push({
        rule: "em-dash",
        category: "em-dash",
        severity,
        match: token,
        index,
        end: index + token.length,
        message: "Tiret cadratin dans une phrase : préférez une virgule, deux-points ou des parenthèses.",
        suggestion: ",",
      });
    }
  }

  // Déduplique les chevauchements en gardant la règle la plus sévère.
  raw.sort((a, b) => a.index - b.index || SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity]);
  const findings: AiWritingFinding[] = [];
  let lastEnd = -1;
  for (const item of raw) {
    if (item.index < lastEnd) continue;
    const { end: _end, ...finding } = item;
    findings.push(finding);
    lastEnd = item.end;
  }

  const counts = emptyCounts();
  let points = 0;
  for (const finding of findings) {
    counts[finding.category] += 1;
    points += SEVERITY_WEIGHT[finding.severity];
  }
  const score = Math.min(100, points);
  return {
    score,
    level: riskLevel(score),
    findings,
    words: countWords(text),
    counts,
  };
}

// --- Nettoyage déterministe -------------------------------------------------

interface ReplacementRule {
  pattern: RegExp;
  replacement: string;
}

const REWRITE_RULES: ReplacementRule[] = [
  // Remplissage / dérobades (français et anglais)
  {
    pattern: /\b(?:il convient de noter|il est important de noter|il est important de souligner|il est essentiel de noter|il est essentiel de souligner|il est à noter|force est de constater|il va sans dire)\s+que\s+/giu,
    replacement: "",
  },
  {
    pattern: /(?<![\p{L}])(?:dans un monde (?:en constante|en perpétuelle) évolution|à l['’](?:ère|heure) du numérique),?\s*/giu,
    replacement: "",
  },
  { pattern: /\b(?:it['’]s worth noting that|it is worth noting that|it is important to note that|it['’]s important to note that|it should be noted that)\s+/giu, replacement: "" },
  { pattern: /\bin (?:today['’]s fast-paced world|today['’]s digital age),?\s*/giu, replacement: "" },
  { pattern: /(?<![\p{L}])(?:en conclusion|en somme|pour conclure|en définitive|en résumé),?\s+/giu, replacement: "" },
  { pattern: /\b(?:in conclusion|to sum up|in summary|overall|ultimately),?\s+/giu, replacement: "" },

  // Formules de lettre / chatbot
  { pattern: /(?<![\p{L}])je me permets de vous adresser/giu, replacement: "je vous adresse" },
  { pattern: /(?<![\p{L}])je me permets de vous écrire/giu, replacement: "je vous écris" },
  { pattern: /(?<![\p{L}])je me permets de vous contacter/giu, replacement: "je vous contacte" },
  { pattern: /(?<![\p{L}])n['’]hésitez pas à me contacter/giu, replacement: "vous pouvez me contacter" },
  { pattern: /(?<![\p{L}])n['’]hésitez pas à nous contacter/giu, replacement: "vous pouvez nous contacter" },
  { pattern: /(?<![\p{L}])n['’]hésitez pas à/giu, replacement: "vous pouvez" },

  // Vocabulaire français
  { pattern: /(?<![\p{L}])cruciales(?![\p{L}])/giu, replacement: "importantes" },
  { pattern: /(?<![\p{L}])cruciaux(?![\p{L}])/giu, replacement: "importants" },
  { pattern: /(?<![\p{L}])cruciale(?![\p{L}])/giu, replacement: "importante" },
  { pattern: /(?<![\p{L}])crucial(?![\p{L}])/giu, replacement: "important" },
  { pattern: /(?<![\p{L}])tirer parti de(?![\p{L}])/giu, replacement: "utiliser" },
  { pattern: /(?<![\p{L}])tire parti de(?![\p{L}])/giu, replacement: "utilise" },
  { pattern: /(?<![\p{L}])tirez parti de(?![\p{L}])/giu, replacement: "utilisez" },
  { pattern: /(?<![\p{L}])tiré parti de(?![\p{L}])/giu, replacement: "utilisé" },
  { pattern: /(?<![\p{L}])tirée parti de(?![\p{L}])/giu, replacement: "utilisée" },
  { pattern: /(?<![\p{L}])exploiter pleinement(?![\p{L}])/giu, replacement: "utiliser" },
  { pattern: /(?<![\p{L}])exploite pleinement(?![\p{L}])/giu, replacement: "utilise" },
  { pattern: /(?<![\p{L}])exploitez pleinement(?![\p{L}])/giu, replacement: "utilisez" },
  { pattern: /(?<![\p{L}])mettre en lumière(?![\p{L}])/giu, replacement: "montrer" },
  { pattern: /(?<![\p{L}])met en lumière(?![\p{L}])/giu, replacement: "montre" },
  { pattern: /(?<![\p{L}])mettent en lumière(?![\p{L}])/giu, replacement: "montrent" },
  { pattern: /(?<![\p{L}])mis en lumière(?![\p{L}])/giu, replacement: "montré" },
  { pattern: /(?<![\p{L}])mise en lumière(?![\p{L}])/giu, replacement: "montrée" },
  { pattern: /(?<![\p{L}])méticuleux(?![\p{L}])/giu, replacement: "minutieux" },
  { pattern: /(?<![\p{L}])méticuleuse(?![\p{L}])/giu, replacement: "minutieuse" },
  { pattern: /(?<![\p{L}])méticuleuses(?![\p{L}])/giu, replacement: "minutieuses" },
  { pattern: /(?<![\p{L}])méticuleusement(?![\p{L}])/giu, replacement: "minutieusement" },
  { pattern: /(?<![\p{L}])holistique(?![\p{L}])/giu, replacement: "globale" },
  { pattern: /(?<![\p{L}])holistiques(?![\p{L}])/giu, replacement: "globales" },
  { pattern: /(?<![\p{L}])synergies(?![\p{L}])/giu, replacement: "collaborations" },
  { pattern: /(?<![\p{L}])synergie(?![\p{L}])/giu, replacement: "collaboration" },
  { pattern: /(?<![\p{L}])paradigmes(?![\p{L}])/giu, replacement: "modèles" },
  { pattern: /(?<![\p{L}])paradigme(?![\p{L}])/giu, replacement: "modèle" },
  { pattern: /(?<![\p{L}])véritables atouts(?![\p{L}])/giu, replacement: "atouts" },
  { pattern: /(?<![\p{L}])véritable atout(?![\p{L}])/giu, replacement: "atout" },
  { pattern: /(?<![\p{L}])pierre angulaire(?![\p{L}])/giu, replacement: "base" },
  { pattern: /(?<![\p{L}])force motrice(?![\p{L}])/giu, replacement: "moteur" },
  { pattern: /(?<![\p{L}])sans couture(?![\p{L}])/giu, replacement: "fluide" },
  { pattern: /(?<![\p{L}])transformationnelle(?![\p{L}])/giu, replacement: "majeure" },
  { pattern: /(?<![\p{L}])transformationnel(?![\p{L}])/giu, replacement: "majeur" },
  { pattern: /(?<![\p{L}])transformationnelles(?![\p{L}])/giu, replacement: "majeures" },
  { pattern: /(?<![\p{L}])transformationnels(?![\p{L}])/giu, replacement: "majeurs" },
  { pattern: /(?<![\p{L}])malgré ces défis,?\s*/giu, replacement: "malgré cela, " },

  // Vocabulaire anglais
  { pattern: /\bdelves into\b/giu, replacement: "examines" },
  { pattern: /\bdelved into\b/giu, replacement: "examined" },
  { pattern: /\bdelving into\b/giu, replacement: "examining" },
  { pattern: /\bdelve into\b/giu, replacement: "examine" },
  { pattern: /\bdelves\b/giu, replacement: "explores" },
  { pattern: /\bdelving\b/giu, replacement: "exploring" },
  { pattern: /\bdelved\b/giu, replacement: "explored" },
  { pattern: /\bdelve\b/giu, replacement: "explore" },
  { pattern: /\bleverages\b/giu, replacement: "uses" },
  { pattern: /\bleveraged\b/giu, replacement: "used" },
  { pattern: /\bleveraging\b/giu, replacement: "using" },
  { pattern: /\bleverage\b/giu, replacement: "use" },
  { pattern: /\butilizes\b/giu, replacement: "uses" },
  { pattern: /\butilized\b/giu, replacement: "used" },
  { pattern: /\butilize\b/giu, replacement: "use" },
  { pattern: /\bseamlessly\b/giu, replacement: "smoothly" },
  { pattern: /\bseamless\b/giu, replacement: "smooth" },
  { pattern: /\brobust\b/giu, replacement: "solid" },
  { pattern: /\bpivotal\b/giu, replacement: "central" },
  { pattern: /\bcrucial\b/giu, replacement: "important" },
  { pattern: /\bfosters\b/giu, replacement: "supports" },
  { pattern: /\bfostering\b/giu, replacement: "supporting" },
  { pattern: /\bfostered\b/giu, replacement: "supported" },
  { pattern: /\bfoster\b/giu, replacement: "support" },
  { pattern: /\bshowcases\b/giu, replacement: "presents" },
  { pattern: /\bshowcasing\b/giu, replacement: "presenting" },
  { pattern: /\bshowcased\b/giu, replacement: "presented" },
  { pattern: /\bshowcase\b/giu, replacement: "present" },
  { pattern: /\bunderscores\b/giu, replacement: "highlights" },
  { pattern: /\bunderscoring\b/giu, replacement: "highlighting" },
  { pattern: /\bunderscored\b/giu, replacement: "highlighted" },
  { pattern: /\bunderscore\b/giu, replacement: "highlight" },
  { pattern: /\b(?:a |is a |stands as a )?testament to\b/giu, replacement: "a sign of" },
  { pattern: /\brich tapestry\b/giu, replacement: "mix" },
  { pattern: /\btapestry\b/giu, replacement: "mix" },
  { pattern: /\bgame[- ]changers\b/giu, replacement: "major steps" },
  { pattern: /\bgame[- ]changer\b/giu, replacement: "major step" },
  { pattern: /\bcutting[- ]edge\b/giu, replacement: "modern" },
  { pattern: /\bever[- ]evolving\b/giu, replacement: "changing" },
  { pattern: /\btransformative\b/giu, replacement: "far-reaching" },
  { pattern: /\bunparalleled\b/giu, replacement: "exceptional" },
  { pattern: /\bmeticulous(?:ly)?\b/giu, replacement: "careful" },
  { pattern: /\bunwavering\b/giu, replacement: "steady" },
  { pattern: /\bholistic\b/giu, replacement: "overall" },
  { pattern: /\bsynerg(?:y|ies)\b/giu, replacement: "collaboration" },
  { pattern: /\bparadigm\b/giu, replacement: "model" },
  { pattern: /\bvibrant\b/giu, replacement: "lively" },
  { pattern: /\bintricate\b/giu, replacement: "complex" },
  { pattern: /\bintricacies\b/giu, replacement: "details" },
  { pattern: /\brealm\b/giu, replacement: "field" },
  { pattern: /\bembark(?:s|ed|ing)?\b/giu, replacement: "start" },
  { pattern: /\bboasts\b/giu, replacement: "has" },
  { pattern: /\bgarnered\b/giu, replacement: "received" },
  { pattern: /\bgarner\b/giu, replacement: "gain" },
  { pattern: /\bbolstered\b/giu, replacement: "strengthened" },
  { pattern: /\binterplay\b/giu, replacement: "interaction" },
  { pattern: /\bmultifaceted\b/giu, replacement: "varied" },
  { pattern: /\bvaluable insights\b/giu, replacement: "useful findings" },
  { pattern: /\b(?:can|could|may|might) help (?:to )?empower\b/giu, replacement: "can help" },
  { pattern: /\bempowers\b/giu, replacement: "helps" },
  { pattern: /\bempower\b/giu, replacement: "help" },
  { pattern: /\bstreamlines\b/giu, replacement: "simplifies" },
  { pattern: /\bstreamline\b/giu, replacement: "simplify" },
  { pattern: /\bharness(?:es|ed|ing)?\b/giu, replacement: "use" },
  { pattern: /\bunlock(?:s|ed|ing)?\b/giu, replacement: "open up" },
  { pattern: /\bspearheads\b/giu, replacement: "leads" },
  { pattern: /\bspearhead\b/giu, replacement: "lead" },
  { pattern: /\brevolutionizes\b/giu, replacement: "transforms" },
  { pattern: /\brevolutionize\b/giu, replacement: "transform" },
];

function capitalizeSentences(text: string): string {
  return text.replace(/(^|[.!?]\s+)(\p{Ll})/gu, (_all, prefix: string, letter: string) => prefix + letter.toLocaleUpperCase("fr"));
}

function tidyPunctuation(text: string): string {
  return text
    .replace(/[ \t]+([,.;:!?])/g, "$1")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/ +\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n");
}

/**
 * Nettoie les tics d'écriture IA les plus sûrs à corriger sans toucher aux faits :
 * tirets cadratins de prose, formules de remplissage, vocabulaire marketing.
 */
export function rewriteAiWriting(input: string): AiWritingRewriteResult {
  const original = String(input ?? "");
  let text = original;
  let replacements = 0;
  if (text.trim()) {
    const dashPattern = /(?<=[\p{Ll}])[ \t]+(?:[—–]|--)[ \t]+(?=[\p{Ll}])/gu;
    text = text.replace(dashPattern, () => {
      replacements += 1;
      return ", ";
    });
    for (const rule of REWRITE_RULES) {
      text = text.replace(rule.pattern, () => {
        replacements += 1;
        return rule.replacement;
      });
    }
    if (replacements > 0) {
      text = capitalizeSentences(tidyPunctuation(text));
    }
  }
  if (!text.trim()) text = original;
  return {
    text,
    changed: text !== original,
    replacements,
    report: detectAiWriting(text),
  };
}

/** Nettoie un champ de prose destiné à un document exporté, sans altérer les faits. */
export function cleanProse(value: string | undefined | null): string {
  return value ? rewriteAiWriting(value).text : "";
}

/**
 * Applique le nettoyage aux champs texte d'un objet (profil, adaptation, dossier…).
 * Les champs absents, non textuels ou hors de `keys` restent inchangés.
 */
export function rewriteFields<T extends object>(
  source: T,
  keys: readonly (keyof T)[],
): { value: T; changed: boolean; replacements: number } {
  const value = { ...source } as T;
  let replacements = 0;
  let changed = false;
  for (const key of keys) {
    const current = source[key];
    if (typeof current !== "string" || !current.trim()) continue;
    const rewritten = rewriteAiWriting(current);
    if (rewritten.changed) {
      (value as Record<keyof T, unknown>)[key] = rewritten.text;
      replacements += rewritten.replacements;
      changed = true;
    }
  }
  return { value, changed, replacements };
}
