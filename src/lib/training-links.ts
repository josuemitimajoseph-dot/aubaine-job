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
  { name: "UNICEF Agora – Global Nutrition Cluster (GNC Learn)", organization: "UNICEF / Global Nutrition Cluster", domains: "nutrition, coordination humanitaire, gestion de l’information, urgences nutritionnelles", category: "Humanitaire", url: "https://agora.unicef.org/admin/tool/custompage/view.php?id=36" },
  { name: "OMS – OpenWHO", organization: "Organisation mondiale de la Santé", domains: "santé publique, épidémies, urgences sanitaires", category: "ONU", url: "https://openwho.org/" },
  { name: "FAO – FAO eLearning Academy", organization: "FAO", domains: "agriculture durable, nutrition, sécurité alimentaire", category: "ONU", url: "https://elearning.fao.org/" },
  { name: "Banque mondiale – Open Learning Campus", organization: "Banque mondiale", domains: "développement, économie, gouvernance, data", category: "Développement", url: "https://olc.worldbank.org/" },
  { name: "Nations Unies – UN SDG:Learn", organization: "Nations Unies", domains: "Objectifs de développement durable (ODD)", category: "ONU", url: "https://unsdglearn.org/" },
  { name: "UNITAR – Free & Open Courses", organization: "UNITAR", domains: "climat, droits humains, développement, diplomatie", category: "ONU", url: "https://unitar.org/free-and-open-courses" },
  { name: "UN CC:eLearn", organization: "UNFCCC", domains: "changement climatique, adaptation, résilience", category: "ONU", url: "https://unccelearn.org/" },
  { name: "UNESCO – Open Learning", organization: "UNESCO", domains: "éducation, inclusion, culture", category: "ONU", url: "https://openlearning.unesco.org/" },
  { name: "OIM – eCampus", organization: "Organisation Internationale pour les Migrations", domains: "migration, mobilité humaine, communication", category: "ONU", url: "https://ecampus.iom.int/" },
  { name: "ONU Femmes – Training Centre", organization: "ONU Femmes", domains: "égalité de genre, leadership, droits humains", category: "ONU", url: "https://trainingcentre.unwomen.org/" },
  { name: "OIT – ILO Learning", organization: "Organisation Internationale du Travail", domains: "travail décent, normes internationales, inclusion", category: "ONU", url: "https://www.ilo.org/topics-and-sectors/skills-and-lifelong-learning" },
  { name: "HCR / UNHCR – Learning Platform", organization: "HCR / UNHCR", domains: "protection des réfugiés, droits humains", category: "Humanitaire", url: "https://www.unhcr.org/learning-portal.html" },
  { name: "UNODC – eLearning", organization: "UNODC", domains: "justice, criminalité, prévention", category: "ONU", url: "https://elearningunodc.org/" },
  { name: "PNUD – SDG Finance Academy", organization: "PNUD", domains: "finance durable, financement des ODD, politiques publiques", category: "ONU", url: "https://www.unsdglearn.org/courses/sdg-finance-academy-e-learning-programme/" },
  { name: "PNUE – Environmental Learning", organization: "PNUE (UNEP)", domains: "environnement, solutions climatiques, durabilité", category: "ONU", url: "https://www.unep.org/resources" },
  { name: "Croix-Rouge / Croissant-Rouge – IFRC Learning", organization: "IFRC", domains: "action humanitaire, résilience, gestion des crises", category: "Humanitaire", url: "https://www.ifrc.org/get-involved/learn-us" },
  { name: "MSF – Learning & Resources", organization: "Médecins Sans Frontières", domains: "santé humanitaire, gestion des urgences", category: "Humanitaire", url: "https://www.msf.org/resource-centre" },
  { name: "Amnesty International – Human Rights Education", organization: "Amnesty International", domains: "droits humains, plaidoyer, citoyenneté", category: "Humanitaire", url: "https://www.amnesty.org/en/what-we-do/education/" },
  { name: "Oxfam – Oxfam Education", organization: "Oxfam", domains: "développement social, inégalités, justice sociale", category: "Humanitaire", url: "https://www.oxfam.org.uk/education/" },
  { name: "UN Volunteers – Learning Platform", organization: "UN Volunteers", domains: "volontariat global, engagement citoyen, leadership", category: "ONU", url: "https://www.unv.org/" },
];

export const TRAINING_CATEGORIES = ["Toutes", "ONU", "Humanitaire", "Développement"] as const;
