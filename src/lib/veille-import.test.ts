import { describe, expect, it } from "vitest";
import { parseVeilleExport, veilleOfferToApplication } from "./veille-import";

const validExport = JSON.stringify({
  format: "aubaine-veille-emploi/v1",
  exportedAt: "2026-12-12T12:00:00.000Z",
  count: 2,
  offers: [
    {
      title: "Support Officer - DRC (National)",
      url: "https://reliefweb.int/job/4241937/support-officer-drc-national",
      source: "reliefweb",
      location: "Bunia",
      points: 8,
      discoveredAt: "2026-12-12T04:00:00.000Z",
    },
    {
      title: "Data Entry - Opérateur de Saisie - Kinshasa",
      url: "https://www.emploi.cd/offre-emploi-rdc/data-entry-510868",
      source: "emploiCd",
      location: "Kinshasa",
      points: 7,
      discoveredAt: "2026-12-12T04:05:00.000Z",
    },
    {
      title: "Programme Management Assistant, G5 - Goma",
      url: "https://africarrieres.com/rd-congo/fr/emplois/assistant-a-la-gestion-des-programmes-g5",
      source: "africarrieres",
      location: "Goma",
      points: 8,
      discoveredAt: "2026-12-13T06:00:00.000Z",
    },
  ],
});

describe("import de la veille locale AUBAINE", () => {
  it("accepte un export valide et déduplique les offres", () => {
    const offers = parseVeilleExport(validExport);
    expect(offers).toHaveLength(3);
    const duplicate = JSON.stringify({
      format: "aubaine-veille-emploi/v1",
      offers: [JSON.parse(validExport).offers[0], JSON.parse(validExport).offers[0]],
    });
    expect(parseVeilleExport(duplicate)).toHaveLength(1);
  });

  it("refuse un format inconnu, un JSON cassé ou une URL non autorisée", () => {
    expect(() => parseVeilleExport("pas du json")).toThrow(/JSON invalide/);
    expect(() => parseVeilleExport(JSON.stringify({ format: "autre", offers: [] }))).toThrow(/Format de veille/);
    expect(() => parseVeilleExport(JSON.stringify({
      format: "aubaine-veille-emploi/v1",
      offers: [{ title: "Une offre valide par ailleurs", url: "https://exemple.com/offre", points: 5 }],
    }))).toThrow(/Aucune offre valide/);
  });

  it("crée une fiche discovered sans envoyer ni inventer de coordonnées", () => {
    const offer = parseVeilleExport(validExport)[0];
    const record = veilleOfferToApplication(offer);
    expect(record.status).toBe("discovered");
    expect(record.role).toBe("Support Officer - DRC (National)");
    expect(record.url).toBe(offer.url);
    expect(record.matchScore).toBeNull();
    expect(record.appliedAt).toBe("");
    expect(record.recruiterContact).toBe("");
    expect(record.notes).toContain("Aucune candidature envoyée");
  });

  it("accepte aussi les offres Humanitaires Jobs produites par la veille automatique", () => {
    const offers = parseVeilleExport(JSON.stringify({
      format: "aubaine-veille-emploi/v1",
      offers: [{
        title: "Expert SIG / Cartographie (RD Congo)",
        url: "https://humanitairejobs.org/fr/offre/rw-4242874-expert-sig-cartographie/",
        source: "Humanitaires Jobs",
        location: "RD Congo",
        points: 12,
        discoveredAt: "2026-12-25T06:00:00.000Z",
      }],
    }));
    expect(offers).toHaveLength(1);
    expect(offers[0].source).toBe("Humanitaires Jobs");
  });
});
