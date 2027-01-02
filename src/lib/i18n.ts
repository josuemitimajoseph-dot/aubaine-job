import { useCallback, useSyncExternalStore } from "react";

/**
 * Socle d'internationalisation d'AUBAINE JOB.
 * Le français reste la langue source et par défaut. L'anglais couvre le squelette
 * de l'application (navigation, en-tête, messages système), les titres de section
 * et la page Vue d'ensemble ; le contenu détaillé des autres pages est traduit progressivement.
 */
export const SUPPORTED_LOCALES = ["fr", "en"] as const;
export type Locale = (typeof SUPPORTED_LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "fr";
export const LOCALE_STORAGE_KEY = "aubaine-job.locale";

const INTL_TAGS: Record<Locale, string> = {
  fr: "fr-FR",
  en: "en-GB",
};

type MessageVars = Record<string, string | number>;
type Message = string | ((vars: MessageVars) => string);

const fr = {
  // Squelette de l'application
  "shell.skip": "Aller au contenu principal",
  "shell.mySpace": "MON ESPACE",
  "shell.mainNavAria": "Navigation principale",
  "shell.talentNavAria": "Espace talents",
  "shell.talentSpace": "AUBAINE TALENT",
  "shell.formationNavAria": "Espace AUBAINE Formation gratuit",
  "shell.formationSpace": "AUBAINE FORMATION GRATUIT",
  "shell.freeBadge": "GRATUIT",
  "shell.impactSpace": "AUBAINE IMPACT & FINANCEMENT",
  "shell.impactNavAria": "Espace AUBAINE Impact & Financement",
  "shell.impactBadge": "FINANCEMENT",
  "shell.localMode": "Mode local",
  "shell.localDetail": "Enregistré sur cet appareil",
  "shell.secureSpace": "Espace sécurisé",
  "shell.secureDetail": "Données privées",
  "shell.signOut": "Se déconnecter",
  "shell.signIn": "Se connecter / créer un compte",
  "shell.guestMode": "Accès invité",
  "shell.guestDetail": "Découverte sans compte",
  "shell.footnote": "AUBAINE JOB · Toutes les fonctions actives",
  "shell.openMenu": "Ouvrir le menu",
  "shell.closeMenu": "Fermer le menu",
  "shell.profileAria": "Voir mon profil",
  "shell.loadingWorkspace": "Préparation de votre espace…",
  "shell.loadingPage": "Chargement de l’espace…",
  "shell.demoTitle": "Mode de démonstration.",
  "shell.demoText": "Les dossiers « Exemple » sont fictifs et restent dans ce navigateur.",
  "shell.removeExamples": "Retirer les exemples",
  "shell.examplesRemoved": "Les exemples ont été retirés.",
  "shell.offlineTitle": "Hors ligne.",
  "shell.offlineText": "Les pages déjà consultées restent disponibles ; la recherche et la synchronisation reprendront dès le retour du réseau.",

  // Navigation
  "nav.overview": "Vue d’ensemble",
  "nav.copilot": "Copilote carrière",
  "nav.cvs": "Mes CVs",
  "nav.applications": "Mes candidatures",
  "nav.profile": "Profil maître",
  "nav.search": "Recherche",
  "nav.organizations": "Organisations & communautés",
  "nav.preparation": "Préparation",
  "nav.reports": "Rapports",
  "nav.settings": "Paramètres",
  "nav.formation": "Formation gratuite",
  "nav.compass": "Boussole carrière",
  "nav.talent": "Aubaine Talent",
  "nav.impact": "Impact & financements",
  "impact.title": "AUBAINE IMPACT & Financement",
  "impact.description": "Concevez, structurez et suivez vos projets de financement : génération assistée par Aubaine AI, cadre logique, budget, bailleurs et décaissements. Rien n'est envoyé automatiquement.",

  // Vue d'ensemble
  "overview.greeting": ({ name }) => `Bonjour${name}.`,
  "overview.description": "Gardez le fil de vos démarches et choisissez la prochaine action utile.",
  "overview.newApplication": "Nouvelle candidature",
  "overview.kicker": "VOTRE PROCHAINE ÉTAPE",
  "overview.nextProfile": "Complétez votre Profil Maître",
  "overview.nextFollowups": "Vérifiez vos relances prévues",
  "overview.nextOpportunity": "Ajoutez votre prochaine opportunité",
  "overview.nextProfileText": ({ count }) =>
    `${count} informations clés manquent. Un profil complet aide à évaluer les offres sans inventer votre parcours.`,
  "overview.nextFollowupsText": ({ count }) =>
    `${count} relance${Number(count) > 1 ? "s" : ""} à examiner. Aucun message ne sera envoyé automatiquement.`,
  "overview.nextOpportunityText": "Enregistrez une offre pour préparer un dossier et suivre chaque étape.",
  "overview.ctaProfile": "Compléter mon profil",
  "overview.ctaFollowups": "Voir mes relances",
  "overview.ctaSearch": "Configurer ma recherche",
  "overview.statsAria": "Résumé de votre recherche",
  "overview.statActive": "Dossiers actifs",
  "overview.statActiveDetail": "Offres et candidatures en cours",
  "overview.statSubmitted": "Candidatures suivies",
  "overview.statSubmittedDetail": "Envoyées ou en attente de réponse",
  "overview.statInterviews": "Entretiens",
  "overview.statInterviewsDetail": "À préparer ou à venir",
  "overview.talentAria": "Nouveautés et espaces AUBAINE",
  "overview.tileCopilotKicker": "Nouveau · plus que meilleur job",
  "overview.tileCopilotTitle": "Copilote carrière",
  "overview.tileCopilotText": "Briefing priorisé, radar d’opportunités et simulateur d’entretien STAR, 100 % local.",
  "overview.tileCompassKicker": "Nouveau · innovation",
  "overview.tileCompassTitle": "Boussole de carrière",
  "overview.tileCompassText": "Score de préparation, compétences à renforcer, salaire et plan 90 jours.",
  "overview.tileTalentKicker": "Aubaine Talent",
  "overview.tileTalentTitle": "SIRH & marketplace talents",
  "overview.tileTalentText": "Présences, paie, recrutement vérifié et tarifs pour les organisations.",
  "overview.tileFormationKicker": "Espace gratuit",
  "overview.tileFormationTitle": "AUBAINE FORMATION GRATUIT",
  "overview.tileFormationText": "Plateformes officielles ONU, humanitaire et développement pour se former gratuitement.",
  "overview.pricingAria": "Tarifs AUBAINE JOB",
  "overview.pricingKicker": "TARIFS RDC · COMMUNAUTÉ",
  "overview.pricingTitle": "Gratuit pour les talents. Dès 4,90 $ pour les recruteurs.",
  "overview.pricingText": "JOB reste 100 % gratuit : profil, CV, candidatures et Boussole. Les organisations paient en CDF ou en USD, et les associations locales accèdent au tarif communauté.",
  "overview.pricingCta": "Voir les tarifs",
  "overview.recentTitle": "Activité récente",
  "overview.recentDesc": "Les dossiers modifiés en dernier",
  "overview.seeAll": "Tout voir",
  "overview.emptyTitle": "Aucun dossier pour le moment",
  "overview.emptyDesc": "Ajoutez une offre pour commencer votre suivi.",
  "overview.addOffer": "Ajouter une offre",
  "overview.sideTitle": "À votre rythme, avec contrôle",
  "overview.sideText": "Les recherches externes, prises de contact et candidatures ne sont jamais simulées. Vous gardez la main sur chaque envoi.",
  "overview.sideCta": "Voir les canaux disponibles",

  // Titres et descriptions des sections
  "cvs.title": "Mes CVs",
  "cvs.description": "Importez votre CV une seule fois. L’IA en extrait votre parcours, complète votre profil et prépare des versions adaptées à chaque offre.",
  "applications.title": "Candidatures",
  "applications.description": ({ count, expired }) => {
    const total = Number(count);
    const expiredCount = Number(expired);
    return `${total} dossier${total === 1 ? "" : "s"}${expiredCount ? ` · ${expiredCount} offre${expiredCount === 1 ? "" : "s"} expirée${expiredCount === 1 ? "" : "s"} à nettoyer` : ""} · Chaque étape reste modifiable.`;
  },
  "applications.evaluate": "Évaluer toutes les offres",
  "applications.evaluating": "Évaluation en cours…",
  "applications.prepareEmails": "Préparer tous les e-mails (ZIP)",
  "applications.preparingEmails": "Génération…",
  "applications.addOffer": "Ajouter une offre",
  "profile.title": "Profil Maître",
  "profile.description": "Votre référence vérifiée. Seules les informations saisies ici servent à vos dossiers.",
  "search.title": "Recherche",
  "search.description": "Recherche approfondie sur ReliefWeb, Humanitaires Jobs, Emploi.cd et les offres des organisations : seules les annonces en rapport avec votre profil sont retenues. Aucun envoi automatique.",
  "preparation.title": "Préparation",
  "preparation.description": "Adaptez votre CV et votre lettre à chaque offre, puis relisez et exportez avant de postuler vous-même.",
  "reports.title": "Rapports",
  "reports.description": "Exportez un état lisible de vos candidatures, filtré par date d’envoi.",
  "settings.title": "Paramètres",
  "settings.description": "Gérez votre espace et consultez les informations du service.",
  "formation.title": "Espace AUBAINE Formation gratuit",
  "formation.description": ({ count }) =>
    `${count} plateformes officielles de formation gratuite · liens externes à vérifier avant inscription.`,
  "compass.kicker": "INNOVATION AUBAINE JOB",
  "compass.title": "Boussole de carrière",
  "compass.description": "Ne cherchez plus au hasard : mesurez votre préparation réelle, voyez les compétences qui manquent, situez votre salaire et obtenez un plan de 90 jours relié à vos candidatures.",
  "compass.export": "Exporter le plan",

  // Langue (Paramètres)
  "settings.languageTitle": "Langue de l’interface",
  "settings.languageDescription": "Choisissez la langue des menus, titres et messages système. La traduction du contenu détaillé des autres pages est progressive.",
  "settings.languageLabel": "Langue",
  "settings.languageFr": "Français",
  "settings.languageEn": "English",

  // Contrôle anti-tics d'écriture IA
  "aiWriting.title": "Contrôle anti-tics IA",
  "aiWriting.clean": "Aucun tic détecté",
  "aiWriting.score": ({ score, count }) => `Score ${score}/100 · ${count} tic${Number(count) > 1 ? "s" : ""} relevé${Number(count) > 1 ? "s" : ""}`,
  "aiWriting.note": "Contrôle fondé sur Wikipédia:Signs of AI writing. Les documents exportés sont nettoyés automatiquement avant génération.",
  "aiWriting.example": "Exemple relevé : « {match} »",
} as const satisfies Record<string, Message>;

type MessageKey = keyof typeof fr;

const en: Record<MessageKey, Message> = {
  "shell.skip": "Skip to main content",
  "shell.mySpace": "MY SPACE",
  "shell.mainNavAria": "Main navigation",
  "shell.talentNavAria": "Talent space",
  "shell.talentSpace": "AUBAINE TALENT",
  "shell.formationNavAria": "AUBAINE Free Training space",
  "shell.formationSpace": "AUBAINE FREE TRAINING",
  "shell.freeBadge": "FREE",
  "shell.impactSpace": "AUBAINE IMPACT & FUNDING",
  "shell.impactNavAria": "AUBAINE Impact & Funding space",
  "shell.impactBadge": "FUNDING",
  "shell.localMode": "Local mode",
  "shell.localDetail": "Saved on this device",
  "shell.secureSpace": "Secure workspace",
  "shell.secureDetail": "Private data",
  "shell.signOut": "Sign out",
  "shell.signIn": "Sign in / create an account",
  "shell.guestMode": "Guest access",
  "shell.guestDetail": "Browse without an account",
  "shell.footnote": "AUBAINE JOB · All features enabled",
  "shell.openMenu": "Open menu",
  "shell.closeMenu": "Close menu",
  "shell.profileAria": "View my profile",
  "shell.loadingWorkspace": "Preparing your workspace…",
  "shell.loadingPage": "Loading…",
  "shell.demoTitle": "Demo mode.",
  "shell.demoText": "“Example” records are fictitious and stay in this browser.",
  "shell.removeExamples": "Remove examples",
  "shell.examplesRemoved": "Examples removed.",
  "shell.offlineTitle": "Offline.",
  "shell.offlineText": "Pages you already visited remain available; search and sync will resume when the connection returns.",

  "nav.overview": "Overview",
  "nav.copilot": "Career copilot",
  "nav.cvs": "My CVs",
  "nav.applications": "My applications",
  "nav.profile": "Master profile",
  "nav.search": "Job search",
  "nav.organizations": "Organisations & communities",
  "nav.preparation": "Preparation",
  "nav.reports": "Reports",
  "nav.settings": "Settings",
  "nav.formation": "Free training",
  "nav.compass": "Career compass",
  "nav.talent": "Aubaine Talent",
  "nav.impact": "Impact & funding",
  "impact.title": "AUBAINE IMPACT & Funding",
  "impact.description": "Design, structure and track your funding projects: AI-assisted drafting, logical framework, budget, funders and disbursements. Nothing is sent automatically.",

  "overview.greeting": ({ name }) => `Hello${name}.`,
  "overview.description": "Keep track of your applications and choose the next useful step.",
  "overview.newApplication": "New application",
  "overview.kicker": "YOUR NEXT STEP",
  "overview.nextProfile": "Complete your Master Profile",
  "overview.nextFollowups": "Review your scheduled follow-ups",
  "overview.nextOpportunity": "Add your next opportunity",
  "overview.nextProfileText": ({ count }) =>
    `${count} key details are missing. A complete profile helps assess jobs without inventing your background.`,
  "overview.nextFollowupsText": ({ count }) =>
    `${count} follow-up${Number(count) === 1 ? "" : "s"} to review. No message will be sent automatically.`,
  "overview.nextOpportunityText": "Save a job offer to prepare an application and track every step.",
  "overview.ctaProfile": "Complete my profile",
  "overview.ctaFollowups": "View my follow-ups",
  "overview.ctaSearch": "Set up my job search",
  "overview.statsAria": "Your job search at a glance",
  "overview.statActive": "Active applications",
  "overview.statActiveDetail": "Jobs and applications in progress",
  "overview.statSubmitted": "Tracked applications",
  "overview.statSubmittedDetail": "Sent or awaiting a reply",
  "overview.statInterviews": "Interviews",
  "overview.statInterviewsDetail": "To prepare or upcoming",
  "overview.talentAria": "What’s new in AUBAINE spaces",
  "overview.tileCopilotKicker": "New · more than a job board",
  "overview.tileCopilotTitle": "Career copilot",
  "overview.tileCopilotText": "Prioritised briefing, opportunity radar and STAR interview simulator, fully local.",
  "overview.tileCompassKicker": "New · innovation",
  "overview.tileCompassTitle": "Career compass",
  "overview.tileCompassText": "Readiness score, skills to strengthen, salary benchmark and a 90-day plan.",
  "overview.tileTalentKicker": "Aubaine Talent",
  "overview.tileTalentTitle": "HRIS & talent marketplace",
  "overview.tileTalentText": "Attendance, payroll, verified recruitment and pricing for organisations.",
  "overview.tileFormationKicker": "Free space",
  "overview.tileFormationTitle": "AUBAINE FREE TRAINING",
  "overview.tileFormationText": "Official UN, humanitarian and development platforms to learn for free.",
  "overview.pricingAria": "AUBAINE JOB pricing",
  "overview.pricingKicker": "DRC PRICING · COMMUNITY",
  "overview.pricingTitle": "Free for talent. From $4.90 for recruiters.",
  "overview.pricingText": "JOB remains 100% free: profile, CV, applications and Compass. Organisations pay in CDF or USD, and local associations get the community rate.",
  "overview.pricingCta": "View pricing",
  "overview.recentTitle": "Recent activity",
  "overview.recentDesc": "Most recently updated applications",
  "overview.seeAll": "View all",
  "overview.emptyTitle": "No applications yet",
  "overview.emptyDesc": "Add a job offer to start tracking.",
  "overview.addOffer": "Add a job offer",
  "overview.sideTitle": "At your own pace, in control",
  "overview.sideText": "External searches, outreach and applications are never simulated. You stay in control of every submission.",
  "overview.sideCta": "See available channels",

  "cvs.title": "My CVs",
  "cvs.description": "Import your CV once. AI extracts your background, completes your profile and prepares versions tailored to each job offer.",
  "applications.title": "Applications",
  "applications.description": ({ count, expired }) => {
    const total = Number(count);
    const expiredCount = Number(expired);
    return `${total} application${total === 1 ? "" : "s"}${expiredCount ? ` · ${expiredCount} expired job${expiredCount === 1 ? "" : "s"} to clean up` : ""} · Every step remains editable.`;
  },
  "applications.evaluate": "Evaluate all jobs",
  "applications.evaluating": "Evaluating…",
  "applications.prepareEmails": "Prepare all e-mails (ZIP)",
  "applications.preparingEmails": "Generating…",
  "applications.addOffer": "Add a job offer",
  "profile.title": "Master Profile",
  "profile.description": "Your verified reference. Only the information entered here is used in your applications.",
  "search.title": "Job search",
  "search.description": "In-depth search across ReliefWeb, Humanitaires Jobs, Emploi.cd and offers published by organisations: only listings matching your profile are kept. Nothing is sent automatically.",
  "preparation.title": "Preparation",
  "preparation.description": "Tailor your CV and cover letter to each job offer, then review and export before applying yourself.",
  "reports.title": "Reports",
  "reports.description": "Export a readable summary of your applications, filtered by submission date.",
  "settings.title": "Settings",
  "settings.description": "Manage your workspace and view service information.",
  "formation.title": "AUBAINE Free Training Space",
  "formation.description": ({ count }) =>
    `${count} official free training platforms · external links to check before signing up.`,
  "compass.kicker": "AUBAINE JOB INNOVATION",
  "compass.title": "Career compass",
  "compass.description": "Stop searching at random: measure your real readiness, see the missing skills, benchmark your salary and get a 90-day plan linked to your applications.",
  "compass.export": "Export the plan",

  "settings.languageTitle": "Interface language",
  "settings.languageDescription": "Choose the language for menus, headings and system messages. Detailed content on the other pages is being translated progressively.",
  "settings.languageLabel": "Language",
  "settings.languageFr": "Français",
  "settings.languageEn": "English",

  "aiWriting.title": "AI-writing check",
  "aiWriting.clean": "No AI-writing patterns detected",
  "aiWriting.score": ({ score, count }) => `Score ${score}/100 · ${count} pattern${Number(count) > 1 ? "s" : ""} flagged`,
  "aiWriting.note": "Based on Wikipedia:Signs of AI writing. Exported documents are cleaned automatically before generation.",
  "aiWriting.example": "Flagged example: “{match}”",
};

export const MESSAGE_KEYS = Object.keys(fr) as MessageKey[];

const dictionaries: Record<Locale, Record<MessageKey, Message>> = { fr, en };
const listeners = new Set<() => void>();

function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && (SUPPORTED_LOCALES as readonly string[]).includes(value);
}

function readStoredLocale(): Locale {
  try {
    const stored = window.localStorage.getItem(LOCALE_STORAGE_KEY);
    return isLocale(stored) ? stored : DEFAULT_LOCALE;
  } catch {
    return DEFAULT_LOCALE;
  }
}

function applyDocumentLocale(locale: Locale) {
  if (typeof document !== "undefined") document.documentElement.lang = locale;
}

let currentLocale: Locale = typeof window === "undefined" ? DEFAULT_LOCALE : readStoredLocale();
applyDocumentLocale(currentLocale);

export function getLocale(): Locale {
  return currentLocale;
}

export function setLocale(locale: Locale): void {
  if (!isLocale(locale) || locale === currentLocale) return;
  currentLocale = locale;
  try {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, locale);
  } catch {
    // Stockage indisponible (navigation privée stricte) : la langue reste active pour la session.
  }
  applyDocumentLocale(locale);
  listeners.forEach((listener) => listener());
}

function subscribeLocale(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function localeIntlTag(locale: Locale): string {
  return INTL_TAGS[locale];
}

function interpolate(template: string, vars?: MessageVars): string {
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (match, key: string) =>
    key in vars ? String(vars[key]) : match,
  );
}

/** Traduit une clé dans la langue demandée ; repli sur le français si la clé manque. */
export function translate(locale: Locale, key: MessageKey, vars?: MessageVars): string {
  const message = dictionaries[locale][key] ?? fr[key];
  if (typeof message === "function") return message(vars ?? {});
  return interpolate(message, vars);
}

export function useLocale(): Locale {
  return useSyncExternalStore(subscribeLocale, getLocale, () => DEFAULT_LOCALE);
}

export function useI18n() {
  const locale = useLocale();
  const t = useCallback(
    (key: MessageKey, vars?: MessageVars) => translate(locale, key, vars),
    [locale],
  );
  return { locale, t, setLocale };
}

export type { MessageKey };
