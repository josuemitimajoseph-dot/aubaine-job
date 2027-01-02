import { afterEach, describe, expect, it, vi } from "vitest";
import {
  assessOpportunity,
  buildDailyBriefing,
  buildInterviewQuestions,
  buildOpportunityComparison,
  buildOpportunityRadar,
  copilotStorageKey,
  emptyCopilotStore,
  evaluateInterviewAnswer,
  latestAttemptFor,
  loadCopilotStore,
  missingProfileFields,
  recordInterviewAttempt,
  saveCopilotStore,
  sumOpportunityFactors,
  toggleComparisonSelection,
  type InterviewAttempt,
} from "./career-copilot";
import type { ApplicationRecord, CvAdaptation, CvDocument, MasterProfile } from "../types";

const NOW = Date.parse("2027-01-10T10:00:00.000Z");
const TODAY = "2027-01-10";

const completeProfile: MasterProfile = {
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

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("profil maître", () => {
  it("signale les champs clés manquants sans inventer de données", () => {
    const empty: MasterProfile = { ...completeProfile, fullName: "", headline: "", skills: "", experience: "", education: "", email: "", phone: "" };
    expect(missingProfileFields(empty)).toEqual(["fullName", "headline", "skills", "experience", "education", "contact"]);
    expect(missingProfileFields(completeProfile)).toEqual([]);
  });
});

describe("radar d'opportunités", () => {
  it("calcule un indice d'opportunité explicable et plafonné à 100", () => {
    const assessment = assessOpportunity(makeApp(), { cvDocuments, cvAdaptations, now: NOW, today: TODAY });
    expect(assessment.index).toBeGreaterThanOrEqual(75);
    expect(assessment.index).toBeLessThanOrEqual(100);
    expect(assessment.band).toBe("priority");
    expect(assessment.action).toBe("apply");
    expect(assessment.factors.map((factor) => factor.max)).toEqual([30, 20, 25, 15, 10]);
    expect(assessment.factors.reduce((sum, factor) => sum + factor.points, 0)).toBe(assessment.index);
    expect(assessment.factors.find((factor) => factor.key === "timing")).toMatchObject({ points: 20, detailCode: "deadline_days", detailValue: 2 });
    expect(assessment.factors.find((factor) => factor.key === "dossier")).toMatchObject({ points: 25, detailValue: 5 });
    expect(assessment.factors.find((factor) => factor.key === "channel")).toMatchObject({ points: 15, detailCode: "channel_email" });
  });

  it("archive une offre disqualifiée ou expirée sans la proposer à la candidature", () => {
    const disqualified = assessOpportunity(makeApp({ matchFactors: { ...makeApp().matchFactors!, disqualified: true } }), { cvDocuments, cvAdaptations, now: NOW, today: TODAY });
    expect(disqualified.band).toBe("archive");
    expect(disqualified.action).toBe("archive");
    expect(disqualified.factors.find((factor) => factor.key === "fit")).toMatchObject({ points: 0, detailCode: "fit_disqualified" });

    const expired = assessOpportunity(makeApp({ notes: "Échéance : 2027-01-08" }), { cvDocuments, cvAdaptations, now: NOW, today: TODAY });
    expect(expired.band).toBe("archive");
    expect(expired.action).toBe("archive");
    expect(expired.factors.find((factor) => factor.key === "timing")).toMatchObject({ points: 0, detailCode: "deadline_expired" });
  });

  it("propose de préparer l'entretien pour un dossier en entretien", () => {
    const assessment = assessOpportunity(makeApp({ status: "interview", followUpAt: "2027-01-09" }), { cvDocuments, cvAdaptations, now: NOW, today: TODAY });
    expect(assessment.action).toBe("prepare_interview");
    expect(assessment.band).toBe("priority");
  });

  it("classe le radar par indice décroissant", () => {
    const strong = makeApp({ id: "strong" });
    const low = makeApp({ id: "low", matchScore: 20, matchFactors: { skills: 20, experience: 20, education: 20, location: 20, conditions: 20, careerFit: 20 }, jobDescription: "", coverLetter: "", recruiterContact: "", notes: "", status: "discovered" });
    const radar = buildOpportunityRadar([low, strong], { cvDocuments, cvAdaptations, now: NOW, today: TODAY });
    expect(radar.map((item) => item.applicationId)).toEqual(["strong", "low"]);
    expect(radar[0].index).toBeGreaterThan(radar[1].index);
  });

  it("reconstruit la somme des cinq facteurs sans dépasser 100", () => {
    const assessment = assessOpportunity(makeApp(), { cvDocuments, cvAdaptations, now: NOW, today: TODAY });
    expect(sumOpportunityFactors(assessment.factors)).toBe(assessment.index);
    const capped = assessment.factors.map((factor) => ({ ...factor, points: factor.max }));
    expect(sumOpportunityFactors(capped)).toBe(100);
    expect(sumOpportunityFactors([])).toBe(0);
  });
});

describe("comparaison d'offres", () => {
  it("sélectionne puis retire une offre et plafonne à trois offres", () => {
    expect(toggleComparisonSelection([], "a")).toEqual(["a"]);
    expect(toggleComparisonSelection(["a"], "b")).toEqual(["a", "b"]);
    expect(toggleComparisonSelection(["a", "b"], "c")).toEqual(["a", "b", "c"]);
    expect(toggleComparisonSelection(["a", "b", "c"], "d")).toEqual(["a", "b", "c"]);
    expect(toggleComparisonSelection(["a", "b", "c"], "b")).toEqual(["a", "c"]);
    expect(toggleComparisonSelection(["a"], "a")).toEqual([]);
  });

  it("compare les offres dans l'ordre choisi en ignorant doublons et inconnus", () => {
    const first = makeApp({ id: "first", role: "Data Manager", company: "ONG A" });
    const second = makeApp({ id: "second", role: "Analyste", company: "ONG B", matchScore: 50, status: "discovered" });
    const third = makeApp({ id: "third", role: "Chargé de projet", company: "ONG C", notes: "" });
    const comparison = buildOpportunityComparison(
      [first, second, third],
      { cvDocuments, cvAdaptations, now: NOW, today: TODAY },
      ["second", "inconnu", "second", "first", "third", "first"],
    );
    expect(comparison.map((item) => item.applicationId)).toEqual(["second", "first", "third"]);
    expect(comparison[0].index).toBeLessThan(comparison[1].index);
    expect(comparison[0].role).toBe("Analyste");
    expect(buildOpportunityComparison([first, second], { cvDocuments, cvAdaptations, now: NOW, today: TODAY }, ["first", "second"], 1))
      .toHaveLength(1);
  });
});

describe("briefing quotidien", () => {
  it("priorise la date limite proche, l'entretien et les relances avec des cibles de navigation", () => {
    const apps = [
      makeApp({ id: "deadline", notes: "Échéance : 2027-01-11" }),
      makeApp({ id: "interview", status: "interview", notes: "", followUpAt: "" }),
      makeApp({ id: "followup", status: "submitted", appliedAt: "2027-01-02", followUpAt: "2027-01-09", notes: "" }),
      makeApp({ id: "quick", status: "analyzed", matchScore: 88, coverLetter: "", notes: "" }),
    ];
    const briefing = buildDailyBriefing({
      applications: apps,
      profile: completeProfile,
      cvDocuments,
      cvAdaptations,
      now: NOW,
      today: TODAY,
    });
    const kinds = briefing.map((item) => item.kind);
    expect(kinds[0]).toBe("deadline");
    expect(kinds).toContain("interview");
    expect(kinds).toContain("follow_up");
    expect(kinds).toContain("quick_apply");
    expect(briefing.find((item) => item.kind === "interview")).toMatchObject({ applicationId: "interview", target: "simulator" });
    expect(briefing.find((item) => item.kind === "deadline")).toMatchObject({ target: "preparation", params: { daysLeft: 1 } });
    expect(briefing.every((item, index) => index === 0 || briefing[index - 1].priority >= item.priority)).toBe(true);
    expect(briefing.length).toBeLessThanOrEqual(8);
  });

  it("ajoute les rappels CV, profil et nettoyage des offres expirées", () => {
    const briefing = buildDailyBriefing({
      applications: [makeApp({ notes: "Échéance : 2027-01-05" })],
      profile: { ...completeProfile, skills: "", experience: "", education: "" },
      cvDocuments: [],
      cvAdaptations: [],
      now: NOW,
      today: TODAY,
    });
    const kinds = briefing.map((item) => item.kind);
    expect(kinds).toContain("cv");
    expect(kinds).toContain("profile");
    expect(kinds).toContain("expired");
    expect(briefing.find((item) => item.kind === "profile")?.params).toMatchObject({ count: 3, fields: ["skills", "experience", "education"] });
    expect(briefing.find((item) => item.kind === "expired")?.params).toMatchObject({ count: 1 });
  });

  it("propose d'ajouter une première offre quand l'espace est vide", () => {
    const briefing = buildDailyBriefing({
      applications: [],
      profile: completeProfile,
      cvDocuments,
      cvAdaptations: [],
      now: NOW,
      today: TODAY,
    });
    expect(briefing.map((item) => item.kind)).toContain("first_offer");
    expect(briefing.find((item) => item.kind === "first_offer")).toMatchObject({ target: "search" });
  });
});

describe("simulateur d'entretien", () => {
  it("adapte les questions à l'offre, réutilise les questions préparées et déduplique", () => {
    const app = makeApp();
    const adaptation: CvAdaptation = {
      ...cvAdaptations[0],
      interviewQuestions: [
        "Parlez-nous d'un tableau de bord DHIS2 que vous avez conçu.",
        "Parlez-nous d'un tableau de bord DHIS2 que vous avez conçu.",
        "Comment gérez-vous une urgence de rapport ?",
        "Comment gérez-vous une urgence de rapport ?",
      ],
    };
    const questions = buildInterviewQuestions(app, { profile: completeProfile, adaptation, locale: "fr", limit: 8 });
    expect(questions[0].id).toBe("motivation");
    expect(questions.filter((question) => question.source === "adaptation")).toHaveLength(2);
    expect(questions.find((question) => question.id === "technical")?.prompt).toContain("dhis2");
    expect(new Set(questions.map((question) => question.prompt)).size).toBe(questions.length);
    expect(questions.length).toBeLessThanOrEqual(8);
  });

  it("répond en anglais quand la langue est l'anglais", () => {
    const questions = buildInterviewQuestions(makeApp(), { profile: completeProfile, locale: "en" });
    expect(questions[0].prompt).toContain("Why does the");
    expect(questions.every((question) => /[a-z]/i.test(question.hint))).toBe(true);
  });

  it("valorise une réponse STAR chiffrée et reliée à l'offre", () => {
    const answer = [
      "Lorsque j'étais Data Manager dans une ONG de santé à Goma, nous devions consolider les rapports de 12 structures de santé chaque semaine.",
      "Ma mission était de réduire le délai de production des tableaux de bord DHIS2 et Power BI sans perdre en qualité.",
      "J'ai conçu un audit des indicateurs, puis j'ai formé 8 agents à la saisie et automatisé 5 rapports hebdomadaires.",
      "Résultat : le délai de production est passé de 5 jours à 1 jour, avec 95 % de complétude des données et une baisse de 30 % des erreurs.",
    ].join(" ");
    const evaluation = evaluateInterviewAnswer(answer, makeApp(), completeProfile);
    expect(evaluation.score).toBeGreaterThanOrEqual(70);
    expect(evaluation.star).toMatchObject({ situation: true, task: true, action: true, result: true });
    expect(evaluation.quantifiedCount).toBeGreaterThan(0);
    expect(evaluation.strengths).toEqual(expect.arrayContaining(["star_strong", "quantified"]));
    expect(evaluation.improvements).not.toContain("too_short");
    expect(evaluation.dimensions.structure).toBeGreaterThanOrEqual(20);
  });

  it("signale une réponse trop courte, vague ou truffée de tics d'écriture IA", () => {
    const vague = evaluateInterviewAnswer("J'ai travaillé sur des projets.", makeApp(), completeProfile);
    expect(vague.score).toBeLessThan(50);
    expect(vague.improvements).toEqual(expect.arrayContaining(["too_short", "add_situation", "add_task", "add_result", "add_numbers"]));
    expect(vague.followUp).toBe("example");

    const artificial = evaluateInterviewAnswer(
      "Dans un monde en constante évolution, il convient de noter que j'ai mis en place une synergie holistique et transformationnelle. Cette approche cruciale a eu un impact positif sur les résultats. En conclusion, grâce à une véritable synergie, j'ai permis des gains. Il est important de souligner que cette pierre angulaire reste incontournable.",
      makeApp(),
      completeProfile,
    );
    expect(artificial.aiWritingScore).toBeGreaterThanOrEqual(25);
    expect(artificial.improvements).toContain("ai_tics");
  });

  it("ne plante pas sur une réponse vide", () => {
    const empty = evaluateInterviewAnswer("   ", makeApp(), completeProfile);
    expect(empty.score).toBe(0);
    expect(empty.wordCount).toBe(0);
    expect(empty.improvements).toContain("too_short");
  });
});

describe("persistance des tentatives", () => {
  it("relit et enregistre les analyses par compte", () => {
    const memory = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => memory.get(key) ?? null,
      setItem: (key: string, value: string) => void memory.set(key, value),
    });
    const attempt: InterviewAttempt = {
      id: "attempt-1",
      applicationId: "app-1",
      questionId: "motivation",
      question: "Pourquoi ?",
      answer: "Réponse",
      evaluation: evaluateInterviewAnswer("J'ai fait ceci.", makeApp(), completeProfile),
      createdAt: "2027-01-10T10:00:00.000Z",
    };
    const store = recordInterviewAttempt(emptyCopilotStore(), attempt);
    saveCopilotStore("user-1", store);
    expect(memory.has(copilotStorageKey("user-1"))).toBe(true);
    const loaded = loadCopilotStore("user-1");
    expect(loaded.attempts).toHaveLength(1);
    expect(latestAttemptFor(loaded, "app-1", "motivation")?.evaluation.score).toBe(attempt.evaluation.score);
    expect(loadCopilotStore("autre-compte").attempts).toEqual([]);
  });

  it("ignore un stockage corrompu sans erreur", () => {
    const memory = new Map<string, string>([[copilotStorageKey("user-1"), "{pas du json"]]);
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => memory.get(key) ?? null,
      setItem: (key: string, value: string) => void memory.set(key, value),
    });
    expect(loadCopilotStore("user-1").attempts).toEqual([]);
  });
});
