import { describe, expect, it } from "vitest";
import type { ApplicationRecord, CvAdaptation, CvDocument, MasterProfile } from "../types";
import {
  buildActionPlanHtml,
  buildCopilotCalendarEvents,
  buildCopilotIcs,
  type CopilotCalendarEvent,
} from "./copilot-export";

const NOW = Date.parse("2027-01-10T10:00:00.000Z");
const TODAY = "2027-01-10";

const profile: MasterProfile = {
  fullName: "Amina Kabila",
  email: "amina@example.org",
  phone: "",
  city: "Goma",
  country: "RDC",
  headline: "Data Manager DHIS2",
  summary: "Suivi-évaluation dans des ONG de santé.",
  experience: "3 ans de gestion de données DHIS2 et tableaux de bord Power BI.",
  education: "Licence en informatique.",
  certifications: "DHIS2 Analytics",
  otherQualifications: "",
  skills: "DHIS2, Power BI, SQL, KoBoToolbox",
  languages: "Français, anglais",
  achievements: "Rapports hebdomadaires pour 12 structures de santé.",
  missingFacts: "",
};

const cvDocuments: CvDocument[] = [
  { id: "cv-1", name: "CV Data", sourceText: "CV", isPrimary: true, createdAt: "2027-01-01", updatedAt: "2027-01-01" },
];

const cvAdaptations: CvAdaptation[] = [
  {
    id: "adapt-1",
    applicationId: "app-1",
    headline: "Data Manager",
    summary: "Résumé adapté.",
    skills: "DHIS2",
    experience: "Expérience",
    education: "Licence",
    coverLetter: "Lettre adaptée.",
    interviewQuestions: ["Parlez-nous d'un tableau de bord DHIS2 que vous avez conçu."],
    createdAt: "2027-01-09",
    updatedAt: "2027-01-09",
  },
];

function makeApp(overrides: Partial<ApplicationRecord> = {}): ApplicationRecord {
  return {
    id: "app-1",
    company: "ONG Santé Plus",
    role: "Data Manager DHIS2",
    location: "Goma",
    source: "ReliefWeb",
    url: "https://exemple.org/offre/data-manager",
    publishedAt: "2027-01-08T08:00:00.000Z",
    contractType: "CDI",
    workMode: "Hybride",
    salary: "",
    matchScore: 82,
    matchFactors: { skills: 85, experience: 80, education: 80, location: 100, conditions: 70, careerFit: 80 },
    disqualifierReason: "",
    status: "prepared",
    appliedAt: "",
    jobDescription: "Gestion des données de santé avec DHIS2 et Power BI. suivi-évaluation, tableaux de bord, formation des équipes.",
    cvVersion: "",
    coverLetter: "Lettre de motivation vérifiée.",
    recruiterMessage: "",
    recruiterContact: "recrutement@santeplus.org",
    followUpAt: "",
    notes: "Échéance : 2027-01-12",
    isDemo: false,
    createdAt: "2027-01-08T09:00:00.000Z",
    updatedAt: "2027-01-09T09:00:00.000Z",
    ...overrides,
  };
}

describe("événements d'agenda du copilote", () => {
  it("reprend uniquement les dates limites et relances réelles à venir des dossiers actifs", () => {
    const apps = [
      makeApp({ id: "with-dates", notes: "Échéance : 2027-01-15", followUpAt: "2027-01-12" }),
      makeApp({ id: "today", notes: "", followUpAt: "2027-01-10" }),
      makeApp({ id: "expired", notes: "Échéance : 2027-01-08", followUpAt: "" }),
      makeApp({ id: "rejected", status: "rejected", notes: "Échéance : 2027-02-01", followUpAt: "2027-02-03" }),
      makeApp({ id: "closed", status: "closed", notes: "Échéance : 2027-02-01", followUpAt: "2027-02-03" }),
      makeApp({ id: "past-followup", notes: "", followUpAt: "2027-01-09" }),
      makeApp({ id: "invalid-date", notes: "Échéance : 2027-02-30", followUpAt: "2027-02-30" }),
      makeApp({
        id: "disqualified",
        notes: "Échéance : 2027-01-20",
        matchFactors: { ...makeApp().matchFactors!, disqualified: true },
      }),
    ];
    const events = buildCopilotCalendarEvents(apps, { now: NOW, today: TODAY, locale: "fr" });
    expect(events.map((event) => `${event.kind}:${event.applicationId}:${event.date}`)).toEqual([
      "follow_up:today:2027-01-10",
      "follow_up:with-dates:2027-01-12",
      "deadline:with-dates:2027-01-15",
    ]);
    expect(events[0]).toMatchObject({
      uid: "aubaine-job-today-followup@aubaine-job",
      summary: "Relance — Data Manager DHIS2 · ONG Santé Plus",
    });
    expect(events[2].summary).toContain("Date limite — Data Manager DHIS2 · ONG Santé Plus");
    expect(events[2].description).toContain("Vérifiez-la sur l’annonce d’origine");
  });

  it("produit les libellés anglais et gère les champs vides sans inventer de date", () => {
    const events = buildCopilotCalendarEvents(
      [
        makeApp({ id: "en", role: "", company: "", notes: "Échéance : 2027-01-15", followUpAt: "2027-01-12" }),
        makeApp({ id: "empty", role: "", company: "", notes: "", followUpAt: "" }),
      ],
      { now: NOW, today: TODAY, locale: "en" },
    );
    expect(events).toHaveLength(2);
    expect(events.every((event) => event.summary.startsWith("Follow-up") || event.summary.startsWith("Deadline"))).toBe(true);
    expect(events[0].summary).toContain("Role · Company");
    expect(events[0].description).toContain("Send it yourself");
  });

  it("utilise la date du jour par défaut sans erreur", () => {
    const events = buildCopilotCalendarEvents([makeApp({ notes: "", followUpAt: "2999-01-01" })]);
    expect(events).toHaveLength(1);
    expect(events[0].kind).toBe("follow_up");
    expect(events[0].date).toBe("2999-01-01");
  });
});

describe("calendrier iCalendar", () => {
  const event: CopilotCalendarEvent = {
    uid: "aubaine-job-app-1-followup@aubaine-job",
    kind: "follow_up",
    applicationId: "app-1",
    date: "2027-01-12",
    summary: "Relance — Rôles, tests; 100% \\ fin",
    description: "Première ligne\nDeuxième ligne avec un texte suffisamment long pour vérifier le repliage des lignes iCalendar au-delà de soixante-quinze octets.",
  };

  it("construit un VCALENDAR valide, échappé et replié à 75 octets", () => {
    const ics = buildCopilotIcs([event], { now: NOW, locale: "fr" });
    expect(ics.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
    expect(ics).toContain("VERSION:2.0");
    expect(ics).toContain("CALSCALE:GREGORIAN");
    expect(ics).toContain("X-WR-CALNAME:AUBAINE JOB — Échéances et relances");
    expect(ics).toContain("BEGIN:VEVENT");
    expect(ics).toContain("UID:aubaine-job-app-1-followup@aubaine-job");
    expect(ics).toContain("DTSTAMP:20270110T100000Z");
    expect(ics).toContain("DTSTART;VALUE=DATE:20270112");
    expect(ics).toContain("DTEND;VALUE=DATE:20270113");
    expect(ics).toContain("TRIGGER:-P1D");
    expect(ics).toContain("SUMMARY:Relance — Rôles\\, tests\\; 100% \\\\ fin");
    expect(ics).toContain("DESCRIPTION:Première ligne\\nDeuxième ligne");
    expect(ics).not.toMatch(/[^\r]\n/);

    const encoder = new TextEncoder();
    const lines = ics.split("\r\n").filter((line) => line.length > 0);
    expect(lines.every((line) => encoder.encode(line).length <= 75)).toBe(true);
    const continuationLines = lines.filter((line) => line.startsWith(" "));
    expect(continuationLines.length).toBeGreaterThan(0);
  });

  it("gère un calendrier vide et le libellé anglais", () => {
    const empty = buildCopilotIcs([], { now: NOW, locale: "en" });
    expect(empty).toContain("X-WR-CALNAME:AUBAINE JOB — Deadlines and follow-ups");
    expect(empty).not.toContain("BEGIN:VEVENT");
    expect(empty.endsWith("END:VCALENDAR\r\n")).toBe(true);
    const defaulted = buildCopilotIcs([event]);
    expect(defaulted).toContain("BEGIN:VEVENT");
    expect(defaulted).toContain("X-WR-CALNAME:AUBAINE JOB — Échéances et relances");
  });

  it("passe d'un jour à l'autre, y compris en fin de mois et d'année", () => {
    const ics = buildCopilotIcs(
      [
        { ...event, uid: "month-end", date: "2027-01-31" },
        { ...event, uid: "year-end", date: "2027-12-31" },
      ],
      { now: NOW },
    );
    expect(ics).toContain("DTSTART;VALUE=DATE:20270131\r\nDTEND;VALUE=DATE:20270201");
    expect(ics).toContain("DTSTART;VALUE=DATE:20271231\r\nDTEND;VALUE=DATE:20280101");
  });
});

describe("plan d'action HTML", () => {
  it("présente le briefing, le radar détaillé et les garde-fous en français", () => {
    const html = buildActionPlanHtml({
      applications: [makeApp()],
      profile,
      cvDocuments,
      cvAdaptations,
      now: NOW,
      today: TODAY,
      locale: "fr",
    });
    expect(html).toContain("<!doctype html>");
    expect(html).toContain('<html lang="fr">');
    expect(html).toContain("Plan d’action du jour");
    expect(html).toContain("Établi le 2027-01-10");
    expect(html).toContain("1. Actions prioritaires");
    expect(html).toContain("2. Radar d’opportunités (indice indicatif)");
    expect(html).toContain("Data Manager DHIS2");
    expect(html).toContain("ONG Santé Plus");
    expect(html).toContain("Adéquation ");
    expect(html).toContain("/30");
    expect(html).toContain("Postuler maintenant");
    expect(html).toContain("ce n’est ni une probabilité de réponse ni une garantie de recrutement");
    expect(html).not.toMatch(/<script/i);
  });

  it("échappe les données des dossiers pour empêcher toute injection HTML", () => {
    const html = buildActionPlanHtml({
      applications: [
        makeApp({
          id: "xss",
          role: '<script>alert("x")</script>',
          company: "A & B <img src=x onerror=alert(1)>",
        }),
      ],
      profile,
      cvDocuments,
      cvAdaptations: [],
      now: NOW,
      today: TODAY,
    });
    expect(html).not.toMatch(/<script/i);
    expect(html).not.toContain("<img src=x");
    expect(html).toContain("&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;");
    expect(html).toContain("A &amp; B &lt;img src=x onerror=alert(1)&gt;");
  });

  it("couvre les actions du briefing, le profil incomplet et les dossiers vides", () => {
    const now = Date.parse("2027-01-20T10:00:00.000Z");
    const today = "2027-01-20";
    const apps = [
      makeApp({ id: "deadline", notes: "Échéance : 2027-01-21", matchScore: 30, status: "discovered" }),
      makeApp({ id: "interview", status: "interview", notes: "", followUpAt: "" }),
      makeApp({ id: "follow", status: "submitted", notes: "", appliedAt: "2027-01-10", followUpAt: "2027-01-19" }),
      makeApp({ id: "schedule", status: "submitted", notes: "", appliedAt: "2027-01-10", followUpAt: "" }),
      makeApp({ id: "draft", status: "prepared", notes: "", followUpAt: "" }),
      makeApp({ id: "quick", status: "analyzed", notes: "", followUpAt: "" }),
      makeApp({ id: "expired", status: "submitted", notes: "Échéance : 2027-01-15", followUpAt: "" }),
    ];
    const rich = buildActionPlanHtml({
      applications: apps,
      profile,
      cvDocuments,
      cvAdaptations,
      now,
      today,
      locale: "fr",
    });
    for (const expected of [
      "clôture dans 1 j",
      "Entretien :",
      "Relancer ONG Santé Plus",
      "Programmer une relance",
      "Finaliser Data Manager DHIS2",
      "Opportunité prioritaire",
      "Nettoyer 1 offre expirée",
    ]) {
      expect(rich).toContain(expected);
    }

    const incomplete = buildActionPlanHtml({
      applications: [],
      profile: { ...profile, skills: "", experience: "", education: "" },
      cvDocuments: [],
      cvAdaptations: [],
      now,
      today,
      locale: "en",
    });
    expect(incomplete).toContain('<html lang="en">');
    expect(incomplete).toContain("Daily action plan");
    expect(incomplete).toContain("Generated on 2027-01-20");
    expect(incomplete).toContain("Add your main CV");
    expect(incomplete).toContain("Complete your master profile (3)");
    expect(incomplete).toContain("Missing key fields: skills, experience, education");
    expect(incomplete).toContain("Add your first job");
    expect(incomplete).toContain("No application to rank.");
    expect(incomplete).toContain("neither a reply probability nor a hiring guarantee");
  });

  it("utilise la date du jour par défaut", () => {
    const html = buildActionPlanHtml({
      applications: [],
      profile,
      cvDocuments,
      cvAdaptations: [],
    });
    const expected = new Date().toLocaleDateString("sv-SE");
    expect(html).toContain(`Établi le ${expected}`);
  });
});
