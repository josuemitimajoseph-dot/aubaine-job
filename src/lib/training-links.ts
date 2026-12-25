export interface TrainingLink {
  name: string;
  organization: string;
  domains: string;
  category: "ONU" | "Humanitaire" | "Développement";
  url: string;
}

/** Ressources publiques de formation gratuite listées par l’utilisateur. */
export const TRAINING_LINKS: TrainingLink[] = [
  { name: "UNICEF – Agora", organization: "UNICEF", domains: "protection, éducation, inclusion, leadership", category: "ONU", url: "https://agora.unicef.org/" },
  { name: "OMS – OpenWHO", organization: "Organisation mondiale de la Santé", domains: "santé publique, épidémies, urgences sanitaires", category: "ONU", url: "https://openwho.org/" },
  { name: "FAO – FAO eLearning Academy", organization: "FAO", domains: "agriculture durable, nutrition, sécurité alimentaire", category: "ONU", url: "https://elearning.fao.org/" },
  { name: "Banque mondiale – Open Learning Campus", organization: "Banque mondiale", domains: "développement, économie, gouvernance, data", category: "Développement", url: "https://olc.worldbank.org/" },
  { name: "Nations Unies – UN SDG:Learn", organization: "Nations Unies", domains: "Objectifs de développement durable (ODD)", category: "ONU", url: "https://unsdglearn.org/" },
  { name: "UNITAR – Free & Open Courses", organization: "UNITAR", domains: "climat, droits humains, développement, diplomatie", category: "ONU", url: "https://lnkd.in/dEEhtmWS" },
  { name: "UN CC:eLearn", organization: "UNFCCC", domains: "changement climatique, adaptation, résilience", category: "ONU", url: "https://unccelearn.org/" },
  { name: "UNESCO – Open Learning", organization: "UNESCO", domains: "éducation, inclusion, culture", category: "ONU", url: "https://lnkd.in/dBPbdxBi" },
  { name: "OIM – eCampus", organization: "Organisation Internationale pour les Migrations", domains: "migration, mobilité humaine, communication", category: "ONU", url: "https://ecampus.iom.int/" },
  { name: "ONU Femmes – Training Centre", organization: "ONU Femmes", domains: "égalité de genre, leadership, droits humains", category: "ONU", url: "https://lnkd.in/dGqrRARk" },
  { name: "OIT – ILO Learning", organization: "Organisation Internationale du Travail", domains: "travail décent, normes internationales, inclusion", category: "ONU", url: "https://lnkd.in/dSVAjMcK" },
  { name: "HCR / UNHCR – Learning Platform", organization: "HCR / UNHCR", domains: "protection des réfugiés, droits humains", category: "Humanitaire", url: "https://lnkd.in/deiHHeNS" },
  { name: "UNODC – eLearning", organization: "UNODC", domains: "justice, criminalité, prévention", category: "ONU", url: "https://lnkd.in/dra-frum" },
  { name: "PNUD – SDG Finance Academy", organization: "PNUD", domains: "finance durable, financement des ODD, politiques publiques", category: "ONU", url: "https://lnkd.in/dRWfuu4Q" },
  { name: "PNUE – Environmental Learning", organization: "PNUE (UNEP)", domains: "environnement, solutions climatiques, durabilité", category: "ONU", url: "https://lnkd.in/d_Gtq9vc" },
  { name: "Croix-Rouge / Croissant-Rouge – IFRC Learning", organization: "IFRC", domains: "action humanitaire, résilience, gestion des crises", category: "Humanitaire", url: "https://lnkd.in/dsK5WRvN" },
  { name: "MSF – Learning & Resources", organization: "Médecins Sans Frontières", domains: "santé humanitaire, gestion des urgences", category: "Humanitaire", url: "https://lnkd.in/d3jV2eMW" },
  { name: "Amnesty International – Human Rights Education", organization: "Amnesty International", domains: "droits humains, plaidoyer, citoyenneté", category: "Humanitaire", url: "https://lnkd.in/dfkJHEsc" },
  { name: "Oxfam – Oxfam Education", organization: "Oxfam", domains: "développement social, inégalités, justice sociale", category: "Humanitaire", url: "https://lnkd.in/d-zkTEKJ" },
  { name: "UN Volunteers – Learning Platform", organization: "UN Volunteers", domains: "volontariat global, engagement citoyen, leadership", category: "ONU", url: "https://www.unv.org/" },
];

export const TRAINING_CATEGORIES = ["Toutes", "ONU", "Humanitaire", "Développement"] as const;
