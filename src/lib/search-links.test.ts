import { describe, expect, it } from "vitest";
import { HEALTH_JOB_PORTALS, HUMANITARIAN_JOB_PORTALS, isManualSearchDisabled, PUBLIC_JOB_PORTALS, UN_JOB_PORTALS, VOLUNTEER_PORTAL_URL } from "./search-links";
import { DEFAULT_PREFERENCES } from "../types";

describe("raccourci volontariat UNV", () => {
  it("utilise le portail indiqué par l’utilisateur", () => {
    expect(VOLUNTEER_PORTAL_URL).toBe("https://app.unv.org/");
  });

  it("ouvre UNV même sans poste saisi, contrairement aux recherches construites", () => {
    expect(isManualSearchDisabled(false, "published", VOLUNTEER_PORTAL_URL)).toBe(false);
    expect(isManualSearchDisabled(false, "published", "https://cd.indeed.com/jobs")).toBe(true);
    expect(isManualSearchDisabled(true, "published", "https://cd.indeed.com/jobs")).toBe(false);
  });

  it("répertorie les portails congolais sans doublon et les ouvre sans mots-clés", () => {
    expect(PUBLIC_JOB_PORTALS.map((portal) => portal.url)).toEqual([
      "https://www.emploi.cd/",
      "https://www.optioncarriere.cd/",
      "https://www.mediacongo.net/emplois.html",
      "https://www.tala-com.com/offres-demploi",
      "https://www.julisha.cd/",
      "https://tonjob.net/offres",
      "https://moncongojobs.com/jobs",
      "https://www.carrieresrdc.com/emplois/bukavu",
    ]);
    expect(new Set(PUBLIC_JOB_PORTALS.map((portal) => portal.url)).size).toBe(PUBLIC_JOB_PORTALS.length);
    for (const portal of PUBLIC_JOB_PORTALS) {
      expect(isManualSearchDisabled(false, "published", portal.url)).toBe(false);
    }
  });

  it("regroupe les principales carrières ONU et le volontariat sans doublon", () => {
    expect(UN_JOB_PORTALS.map((portal) => portal.url)).toEqual([
      "https://careers.un.org/",
      "https://www.wfp.org/careers",
      "https://www.who.int/careers",
      "https://www.unicef.org/careers",
      "https://www.undp.org/careers",
      VOLUNTEER_PORTAL_URL,
      "https://www.unhcr.org/careers",
      "https://www.iom.int/iom-career-gateways",
      "https://www.fao.org/employment/home/en",
      "https://www.unfpa.org/jobs",
      "https://www.unwomen.org/en/about-us/employment",
      "https://careers.unesco.org/",
      "https://jobs.ilo.org/",
      "https://careers.unops.org/",
      "https://jobs.itu.int/",
    ]);
    const urls = [...PUBLIC_JOB_PORTALS, ...UN_JOB_PORTALS].map((portal) => portal.url);
    expect(new Set(urls).size).toBe(urls.length);
    for (const portal of UN_JOB_PORTALS) {
      expect(isManualSearchDisabled(false, "un", portal.url)).toBe(false);
    }
  });

  it("répertorie les dix sites humanitaires fournis sans doublon et sans mots-clés", () => {
    expect(HUMANITARIAN_JOB_PORTALS.map((portal) => portal.url)).toEqual([
      "https://reliefweb.int/jobs",
      "https://www.humanitairejobs.org/fr",
      "https://jobs.ngoportal.africa/",
      "https://www.impactpool.org/jobs",
      "https://unjobs.org/",
      "https://www.devex.com/jobs",
      "https://pollsafrica.com/jobs",
      "https://www.coordinationsud.org/espace-emploi/",
      "https://www.jobnetafrica.com/",
      "https://www.africareers.net/",
    ]);
    const urls = [...PUBLIC_JOB_PORTALS, ...UN_JOB_PORTALS, ...HUMANITARIAN_JOB_PORTALS].map((portal) => portal.url);
    expect(new Set(urls).size).toBe(urls.length);
    for (const portal of HUMANITARIAN_JOB_PORTALS) {
      expect(isManualSearchDisabled(false, "humanitarian", portal.url)).toBe(false);
    }
  });

  it("ajoute Soignants.org comme portail santé ouvert sans mots-clés", () => {
    expect(HEALTH_JOB_PORTALS).toEqual([
      { name: "Soignants.org · offres d’emploi santé", url: "https://www.soignants.org/offres/" },
    ]);
    const urls = [...PUBLIC_JOB_PORTALS, ...UN_JOB_PORTALS, ...HUMANITARIAN_JOB_PORTALS, ...HEALTH_JOB_PORTALS].map((portal) => portal.url);
    expect(new Set(urls).size).toBe(urls.length);
    expect(isManualSearchDisabled(false, "published", HEALTH_JOB_PORTALS[0].url)).toBe(false);
    expect(isManualSearchDisabled(true, "published", HEALTH_JOB_PORTALS[0].url)).toBe(false);
  });
});

describe("préférences actives par défaut", () => {
  it("active tous les canaux, modes et types de contrat pour un nouvel espace", () => {
    expect(DEFAULT_PREFERENCES.sourceChannels).toEqual(["published", "spontaneous", "contacts", "visibility"]);
    expect(DEFAULT_PREFERENCES.workModes).toEqual(["onsite", "hybrid", "remote"]);
    expect(DEFAULT_PREFERENCES.contractTypes).toEqual(["full_time", "part_time", "contract", "internship"]);
  });
});
