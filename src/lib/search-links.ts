export const VOLUNTEER_PORTAL_URL = "https://app.unv.org/";

export const PUBLIC_JOB_PORTALS = [
  { name: "Emploi.cd", url: "https://www.emploi.cd/" },
  { name: "Optioncarriere · RDC", url: "https://www.optioncarriere.cd/" },
  { name: "MediaCongo · offres d’emploi", url: "https://www.mediacongo.net/emplois.html" },
  { name: "Tala-Com · offres d’emploi", url: "https://www.tala-com.com/offres-demploi" },
  { name: "Julisha · offres RDC", url: "https://www.julisha.cd/" },
  { name: "TonJob · offres RDC", url: "https://tonjob.net/offres" },
  { name: "MonCongo Jobs", url: "https://moncongojobs.com/jobs" },
  { name: "Carrières RDC · Bukavu", url: "https://www.carrieresrdc.com/emplois/bukavu" },
] as const;

export const UN_JOB_PORTALS = [
  { name: "ONU · carrières générales", url: "https://careers.un.org/" },
  { name: "PAM · Programme alimentaire mondial", url: "https://www.wfp.org/careers" },
  { name: "OMS · Organisation mondiale de la Santé", url: "https://www.who.int/careers" },
  { name: "UNICEF · Fonds pour l’enfance", url: "https://www.unicef.org/careers" },
  { name: "PNUD · développement", url: "https://www.undp.org/careers" },
  { name: "UNV · volontaires des Nations Unies", url: VOLUNTEER_PORTAL_URL },
  { name: "HCR · réfugiés", url: "https://www.unhcr.org/careers" },
  { name: "OIM · migrations", url: "https://www.iom.int/iom-career-gateways" },
  { name: "FAO · alimentation et agriculture", url: "https://www.fao.org/employment/home/en" },
  { name: "UNFPA · population", url: "https://www.unfpa.org/jobs" },
  { name: "ONU Femmes · égalité", url: "https://www.unwomen.org/en/about-us/employment" },
  { name: "UNESCO · éducation et culture", url: "https://careers.unesco.org/" },
  { name: "OIT · travail", url: "https://jobs.ilo.org/" },
  { name: "UNOPS · services d’appui aux projets", url: "https://careers.unops.org/" },
  { name: "UIT · télécommunications", url: "https://jobs.itu.int/" },
] as const;

export const HUMANITARIAN_JOB_PORTALS = [
  { name: "ReliefWeb Jobs", url: "https://reliefweb.int/jobs" },
  { name: "Humanitaire Jobs", url: "https://www.humanitairejobs.org/fr" },
  { name: "NGO Jobs Africa", url: "https://jobs.ngoportal.africa/" },
  { name: "Impactpool", url: "https://www.impactpool.org/jobs" },
  { name: "UNjobs · indépendant de l’ONU", url: "https://unjobs.org/" },
  { name: "Devex Jobs", url: "https://www.devex.com/jobs" },
  { name: "PollsAfrica Jobs", url: "https://pollsafrica.com/jobs" },
  { name: "Coordination SUD · emploi", url: "https://www.coordinationsud.org/espace-emploi/" },
  { name: "JobnetAfrica", url: "https://www.jobnetafrica.com/" },
  { name: "AfriCareers", url: "https://www.africareers.net/" },
] as const;

export const HEALTH_JOB_PORTALS = [
  { name: "Soignants.org · offres d’emploi santé", url: "https://www.soignants.org/offres/" },
] as const;

/** Les portails à accueil général restent accessibles sans critères de recherche. */
export function isManualSearchDisabled(hasTerms: boolean, channel: string, url: string): boolean {
  return !hasTerms && channel !== "visibility"
    && ![...PUBLIC_JOB_PORTALS, ...UN_JOB_PORTALS, ...HUMANITARIAN_JOB_PORTALS, ...HEALTH_JOB_PORTALS]
      .some((portal) => portal.url === url);
}
