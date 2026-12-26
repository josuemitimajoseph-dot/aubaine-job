import type { SupabaseClient } from "@supabase/supabase-js";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DEMO_APPLICATIONS } from "./demo-data";
import {
  deleteRemoteApplication,
  deleteRemoteCvAdaptation,
  deleteRemoteCvDocument,
  getLocalWorkspace,
  loadRemoteWorkspace,
  persistLocalWorkspace,
  saveRemoteApplication,
  saveRemoteCvAdaptation,
  saveRemoteCvDocument,
  saveRemotePreferences,
  saveRemoteProfile,
} from "./repository";
import {
  DEFAULT_PREFERENCES,
  EMPTY_PROFILE,
  type ApplicationRecord,
  type CvAdaptation,
  type CvDocument,
  type MasterProfile,
  type SearchPreferences,
} from "../types";

class MemoryStorage {
  private values = new Map<string, string>();

  getItem(key: string) {
    return this.values.get(key) ?? null;
  }

  setItem(key: string, value: string) {
    this.values.set(key, value);
  }

  removeItem(key: string) {
    this.values.delete(key);
  }

  clear() {
    this.values.clear();
  }
}

interface FakeResult {
  data?: unknown;
  error?: unknown;
}

interface FakeOperation {
  table: string;
  op: string;
  payload?: unknown;
  options?: unknown;
  filters: Array<[string, unknown]>;
}

function createFakeClient() {
  const operations: FakeOperation[] = [];
  const queue: FakeResult[] = [];
  const from = vi.fn((table: string) => {
    const record: FakeOperation = { table, op: "select", filters: [] };
    const terminal = () => {
      operations.push({ ...record, filters: [...record.filters] });
      return Promise.resolve(queue.shift() ?? { data: null, error: null });
    };
    const builder: Record<string, unknown> = {};
    builder.select = vi.fn(() => builder);
    builder.eq = vi.fn((column: string, value: unknown) => {
      record.filters.push([column, value]);
      return builder;
    });
    builder.neq = vi.fn((column: string, value: unknown) => {
      record.filters.push([`neq:${column}`, value]);
      return builder;
    });
    builder.order = vi.fn(() => builder);
    builder.maybeSingle = vi.fn(() => terminal());
    builder.single = vi.fn(() => terminal());
    builder.upsert = vi.fn((payload: unknown, options?: unknown) => {
      record.op = "upsert";
      record.payload = payload;
      record.options = options;
      return builder;
    });
    builder.update = vi.fn((payload: unknown) => {
      record.op = "update";
      record.payload = payload;
      return builder;
    });
    builder.delete = vi.fn(() => {
      record.op = "delete";
      return builder;
    });
    builder.then = (
      resolve: (value: FakeResult) => unknown,
      reject?: (reason: unknown) => unknown,
    ) => terminal().then(resolve, reject);
    return builder;
  });
  return {
    client: { from } as unknown as SupabaseClient,
    operations,
    enqueue: (...results: FakeResult[]) => {
      queue.push(...results);
    },
  };
}

const profile: MasterProfile = {
  ...EMPTY_PROFILE,
  fullName: "Amina Mukendi",
  email: "amina@example.com",
  phone: "+243 000 000 000",
  city: "Bukavu",
  country: "RDC",
  headline: "Data Manager",
  summary: "Profil data.",
  experience: "8 ans",
  education: "Informatique",
  certifications: "DHIS2",
  otherQualifications: "Formation continue",
  skills: "SQL, Power BI; DHIS2\nKoboToolbox",
  languages: "Français, Anglais",
  achievements: "Tableaux de bord",
  missingFacts: "",
};

const preferences: SearchPreferences = {
  ...DEFAULT_PREFERENCES,
  targetTitles: "Data Manager, Analyste",
  sectors: "Santé; ONG",
  locations: "Bukavu, RDC",
  workModes: ["remote", "hybrid"],
  contractTypes: ["cdi"],
  minimumSalary: "500",
  salaryCurrency: "USD",
  recencyDays: 14,
  scoreThreshold: 80,
  sourceChannels: ["published", "contacts"],
};

const application: ApplicationRecord = {
  ...DEMO_APPLICATIONS[0],
  id: "app-1",
  company: "ONG",
  role: "Data Manager",
  matchScore: 75,
  matchFactors: { skills: 1, experience: 0.8, education: 0.7, location: 0.6, conditions: 0.5, careerFit: 0.9 },
  status: "discovered",
  appliedAt: "",
  followUpAt: "",
  publishedAt: "",
  isDemo: false,
};

const cvDocument: CvDocument = {
  id: "cv-1",
  name: "CV principal",
  sourceText: "Texte du CV",
  isPrimary: true,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-02T00:00:00.000Z",
};

const adaptation: CvAdaptation = {
  id: "ad-1",
  applicationId: "app-1",
  headline: "Data Manager",
  summary: "Résumé adapté",
  skills: "SQL, Power BI",
  experience: "8 ans",
  education: "Informatique",
  coverLetter: "Madame, Monsieur…",
  interviewQuestions: ["Parlez-nous de DHIS2."],
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-02T00:00:00.000Z",
};

describe("getLocalWorkspace", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("migrates saved applications that predate scoring fields", () => {
    const storage = new MemoryStorage();
    storage.setItem("capemploi360-workspace-v1", JSON.stringify({
      profile: { fullName: "Profil local" },
      applications: [{
        ...DEMO_APPLICATIONS[0],
        matchFactors: undefined,
        disqualifierReason: undefined,
        jobDescription: undefined,
      }],
    }));
    vi.stubGlobal("localStorage", storage);

    const workspace = getLocalWorkspace();

    expect(workspace.profile.fullName).toBe("Profil local");
    expect(workspace.applications[0].matchFactors).toBeNull();
    expect(workspace.applications[0].disqualifierReason).toBe("");
    expect(workspace.applications[0].jobDescription).toBe("");
    expect(workspace.demoMode).toBe(true);
  });

  it("initialise et persiste l’espace de démonstration quand le stockage est vide", () => {
    const storage = new MemoryStorage();
    vi.stubGlobal("localStorage", storage);

    const workspace = getLocalWorkspace();

    expect(workspace.applications).toEqual(DEMO_APPLICATIONS);
    expect(workspace.demoMode).toBe(true);
    expect(workspace.cvDocuments).toEqual([]);
    expect(workspace.cvAdaptations).toEqual([]);
    const saved = JSON.parse(storage.getItem("capemploi360-workspace-v1")!) as { applications: unknown[] };
    expect(saved.applications).toHaveLength(DEMO_APPLICATIONS.length);
  });

  it("complète les préférences et listes absentes d’un espace existant", () => {
    const storage = new MemoryStorage();
    storage.setItem("capemploi360-workspace-v1", JSON.stringify({
      profile: { fullName: "Profil local" },
      preferences: { targetTitles: "Data" },
      applications: [],
      demoMode: false,
    }));
    vi.stubGlobal("localStorage", storage);

    const workspace = getLocalWorkspace();

    expect(workspace.profile.email).toBe("");
    expect(workspace.preferences.targetTitles).toBe("Data");
    expect(workspace.preferences.scoreThreshold).toBe(DEFAULT_PREFERENCES.scoreThreshold);
    expect(workspace.cvDocuments).toEqual([]);
    expect(workspace.cvAdaptations).toEqual([]);
    expect(workspace.demoMode).toBe(false);
  });

  it("signale un stockage local illisible", () => {
    const storage = new MemoryStorage();
    storage.setItem("capemploi360-workspace-v1", "{illisible");
    vi.stubGlobal("localStorage", storage);
    expect(() => getLocalWorkspace()).toThrow("Les données locales sont illisibles");
  });

  it("persiste un espace fourni", () => {
    const storage = new MemoryStorage();
    vi.stubGlobal("localStorage", storage);
    persistLocalWorkspace({
      profile,
      preferences,
      applications: [application],
      cvDocuments: [cvDocument],
      cvAdaptations: [adaptation],
      demoMode: false,
    });
    const saved = JSON.parse(storage.getItem("capemploi360-workspace-v1")!) as { profile: MasterProfile };
    expect(saved.profile.fullName).toBe("Amina Mukendi");
  });
});

describe("loadRemoteWorkspace", () => {
  it("convertit les lignes Supabase en espace de travail typé", async () => {
    const fake = createFakeClient();
    fake.enqueue(
      {
        data: {
          full_name: "Amina Mukendi",
          email: "amina@example.com",
          skills: ["SQL", "Power BI"],
          languages: ["Français", "Anglais"],
          other_qualifications: "Formation continue",
          missing_facts: "",
        },
        error: null,
      },
      {
        data: {
          target_titles: ["Data Manager"],
          sectors: ["Santé"],
          locations: ["Bukavu"],
          work_modes: ["remote"],
          contract_types: ["cdi"],
          minimum_salary: 500,
          salary_currency: "USD",
          recency_days: 14,
          score_threshold: 80,
          source_channels: ["published"],
        },
        error: null,
      },
      {
        data: [{
          id: "app-1",
          company: "ONG",
          role: "Data Manager",
          status: "discovered",
          match_score: 75,
          match_factors: { skills: 1 },
          is_demo: false,
          created_at: "2026-01-01T00:00:00.000Z",
          updated_at: "2026-01-02T00:00:00.000Z",
        }],
        error: null,
      },
      {
        data: [{
          id: "cv-1",
          name: "CV principal",
          source_text: "Texte du CV",
          is_primary: true,
          created_at: "2026-01-01T00:00:00.000Z",
          updated_at: "2026-01-02T00:00:00.000Z",
        }],
        error: null,
      },
      {
        data: [{
          id: "ad-1",
          application_id: "app-1",
          headline: "Data Manager",
          interview_questions: ["Parlez-nous de DHIS2."],
          created_at: "2026-01-01T00:00:00.000Z",
          updated_at: "2026-01-02T00:00:00.000Z",
        }],
        error: null,
      },
    );

    const workspace = await loadRemoteWorkspace(fake.client, "user-1");

    expect(workspace.profile).toMatchObject({
      fullName: "Amina Mukendi",
      email: "amina@example.com",
      skills: "SQL, Power BI",
      languages: "Français, Anglais",
      otherQualifications: "Formation continue",
    });
    expect(workspace.preferences).toMatchObject({
      targetTitles: "Data Manager",
      sectors: "Santé",
      locations: "Bukavu",
      workModes: ["remote"],
      contractTypes: ["cdi"],
      minimumSalary: "500",
      salaryCurrency: "USD",
      recencyDays: 14,
      scoreThreshold: 80,
      sourceChannels: ["published"],
    });
    expect(workspace.applications[0]).toMatchObject({
      id: "app-1",
      company: "ONG",
      role: "Data Manager",
      matchScore: 75,
      matchFactors: { skills: 1 },
      isDemo: false,
      createdAt: "2026-01-01T00:00:00.000Z",
    });
    expect(workspace.cvDocuments[0]).toMatchObject({
      id: "cv-1",
      name: "CV principal",
      isPrimary: true,
    });
    expect(workspace.cvAdaptations[0]).toMatchObject({
      id: "ad-1",
      applicationId: "app-1",
      interviewQuestions: ["Parlez-nous de DHIS2."],
    });
    expect(fake.operations.map((item) => item.table)).toEqual([
      "profiles",
      "search_preferences",
      "applications",
      "cv_documents",
      "cv_adaptations",
    ]);
  });

  it("applique les valeurs par défaut quand profil et préférences sont absents", async () => {
    const fake = createFakeClient();
    fake.enqueue(
      { data: null, error: null },
      { data: null, error: null },
      { data: [], error: null },
      { data: [], error: null },
      { data: [], error: null },
    );

    const workspace = await loadRemoteWorkspace(fake.client, "user-1");

    expect(workspace.profile).toEqual(EMPTY_PROFILE);
    expect(workspace.preferences).toEqual(DEFAULT_PREFERENCES);
    expect(workspace.applications).toEqual([]);
    expect(workspace.cvDocuments).toEqual([]);
    expect(workspace.cvAdaptations).toEqual([]);
  });

  it("propage l’erreur de chacune des cinq requêtes", async () => {
    for (let failing = 0; failing < 5; failing += 1) {
      const fake = createFakeClient();
      const results: FakeResult[] = Array.from({ length: 5 }, (_, index) => (
        index === failing
          ? { data: null, error: new Error(`erreur-${index}`) }
          : { data: index < 2 ? null : [], error: null }
      ));
      fake.enqueue(...results);
      await expect(loadRemoteWorkspace(fake.client, "user-1")).rejects.toThrow(`erreur-${failing}`);
    }
  });
});

describe("enregistrement distant", () => {
  it("enregistre le profil avec les listes converties", async () => {
    const fake = createFakeClient();
    fake.enqueue({ error: null });
    await saveRemoteProfile(fake.client, "user-1", profile);
    expect(fake.operations).toHaveLength(1);
    expect(fake.operations[0]).toMatchObject({
      table: "profiles",
      op: "upsert",
      payload: {
        user_id: "user-1",
        full_name: "Amina Mukendi",
        other_qualifications: "Formation continue",
        skills: ["SQL", "Power BI", "DHIS2", "KoboToolbox"],
        languages: ["Français", "Anglais"],
      },
    });

    const failing = createFakeClient();
    failing.enqueue({ error: new Error("profil refusé") });
    await expect(saveRemoteProfile(failing.client, "user-1", profile)).rejects.toThrow("profil refusé");
  });

  it("enregistre les préférences avec un salaire vide ou numérique", async () => {
    const fake = createFakeClient();
    fake.enqueue({ error: null });
    await saveRemotePreferences(fake.client, "user-1", preferences);
    expect(fake.operations[0]).toMatchObject({
      table: "search_preferences",
      op: "upsert",
      payload: {
        user_id: "user-1",
        target_titles: ["Data Manager", "Analyste"],
        sectors: ["Santé", "ONG"],
        locations: ["Bukavu", "RDC"],
        minimum_salary: 500,
        salary_currency: "USD",
        recency_days: 14,
        score_threshold: 80,
      },
    });

    const emptySalary = createFakeClient();
    emptySalary.enqueue({ error: null });
    await saveRemotePreferences(emptySalary.client, "user-1", { ...preferences, minimumSalary: "" });
    expect((emptySalary.operations[0].payload as Record<string, unknown>).minimum_salary).toBeNull();

    const failing = createFakeClient();
    failing.enqueue({ error: new Error("préférences refusées") });
    await expect(saveRemotePreferences(failing.client, "user-1", preferences)).rejects.toThrow("préférences refusées");
  });

  it("enregistre une candidature et retire l’identifiant des exemples de démonstration", async () => {
    const fake = createFakeClient();
    fake.enqueue({
      data: {
        id: "app-1",
        company: "ONG",
        role: "Data Manager",
        status: "discovered",
        match_score: 75,
        match_factors: application.matchFactors,
        is_demo: false,
        created_at: "2026-01-01T00:00:00.000Z",
        updated_at: "2026-01-02T00:00:00.000Z",
      },
      error: null,
    });
    const saved = await saveRemoteApplication(fake.client, "user-1", application);
    expect(saved).toMatchObject({ id: "app-1", company: "ONG", role: "Data Manager", matchScore: 75 });
    expect(fake.operations[0]).toMatchObject({
      table: "applications",
      op: "upsert",
      payload: {
        id: "app-1",
        user_id: "user-1",
        published_at: null,
        applied_at: null,
        follow_up_at: null,
        is_demo: false,
      },
    });

    const demo = createFakeClient();
    demo.enqueue({ data: { id: "app-2", company: "ONG", role: "Data" }, error: null });
    await saveRemoteApplication(demo.client, "user-1", { ...application, id: "demo-1" });
    expect((demo.operations[0].payload as Record<string, unknown>).id).toBeUndefined();

    const failing = createFakeClient();
    failing.enqueue({ error: new Error("candidature refusée") });
    await expect(saveRemoteApplication(failing.client, "user-1", application)).rejects.toThrow("candidature refusée");
  });

  it("supprime une candidature avec les filtres utilisateur et identifiant", async () => {
    const fake = createFakeClient();
    fake.enqueue({ error: null });
    await deleteRemoteApplication(fake.client, "user-1", "app-1");
    expect(fake.operations[0]).toMatchObject({
      table: "applications",
      op: "delete",
      filters: [["user_id", "user-1"], ["id", "app-1"]],
    });

    const failing = createFakeClient();
    failing.enqueue({ error: new Error("suppression refusée") });
    await expect(deleteRemoteApplication(failing.client, "user-1", "app-1")).rejects.toThrow("suppression refusée");
  });

  it("enregistre un CV principal en réinitialisant d’abord les autres", async () => {
    const fake = createFakeClient();
    fake.enqueue(
      { error: null },
      {
        data: {
          id: "cv-1",
          name: "CV principal",
          source_text: "Texte du CV",
          is_primary: true,
          created_at: "2026-01-01T00:00:00.000Z",
          updated_at: "2026-01-02T00:00:00.000Z",
        },
        error: null,
      },
    );
    const saved = await saveRemoteCvDocument(fake.client, "user-1", cvDocument);
    expect(saved).toMatchObject({ id: "cv-1", name: "CV principal", isPrimary: true });
    expect(fake.operations).toHaveLength(2);
    expect(fake.operations[0]).toMatchObject({
      table: "cv_documents",
      op: "update",
      payload: { is_primary: false },
      filters: [["user_id", "user-1"], ["neq:id", "cv-1"]],
    });
    expect(fake.operations[1]).toMatchObject({
      table: "cv_documents",
      op: "upsert",
      payload: { id: "cv-1", user_id: "user-1", is_primary: true },
    });

    const secondary = createFakeClient();
    secondary.enqueue({
      data: { id: "cv-2", name: "CV secondaire", source_text: "Texte", is_primary: false },
      error: null,
    });
    await saveRemoteCvDocument(secondary.client, "user-1", { ...cvDocument, id: "cv-2", isPrimary: false });
    expect(secondary.operations).toHaveLength(1);
    expect(secondary.operations[0].op).toBe("upsert");

    const resetFails = createFakeClient();
    resetFails.enqueue({ error: new Error("réinitialisation refusée") });
    await expect(saveRemoteCvDocument(resetFails.client, "user-1", cvDocument)).rejects.toThrow("réinitialisation refusée");

    const upsertFails = createFakeClient();
    upsertFails.enqueue({ error: null }, { error: new Error("CV refusé") });
    await expect(saveRemoteCvDocument(upsertFails.client, "user-1", cvDocument)).rejects.toThrow("CV refusé");
  });

  it("supprime un CV avec les filtres utilisateur et identifiant", async () => {
    const fake = createFakeClient();
    fake.enqueue({ error: null });
    await deleteRemoteCvDocument(fake.client, "user-1", "cv-1");
    expect(fake.operations[0]).toMatchObject({
      table: "cv_documents",
      op: "delete",
      filters: [["user_id", "user-1"], ["id", "cv-1"]],
    });

    const failing = createFakeClient();
    failing.enqueue({ error: new Error("suppression CV refusée") });
    await expect(deleteRemoteCvDocument(failing.client, "user-1", "cv-1")).rejects.toThrow("suppression CV refusée");
  });

  it("enregistre une adaptation avec ses questions et son kit de préparation", async () => {
    const fake = createFakeClient();
    fake.enqueue({
      data: {
        id: "ad-1",
        application_id: "app-1",
        headline: "Data Manager",
        summary: "Résumé adapté",
        skills: "SQL, Power BI",
        experience: "8 ans",
        education: "Informatique",
        cover_letter: "Madame, Monsieur…",
        interview_questions: ["Parlez-nous de DHIS2."],
        created_at: "2026-01-01T00:00:00.000Z",
        updated_at: "2026-01-02T00:00:00.000Z",
      },
      error: null,
    });
    const saved = await saveRemoteCvAdaptation(fake.client, "user-1", adaptation);
    expect(saved).toMatchObject({
      id: "ad-1",
      applicationId: "app-1",
      headline: "Data Manager",
      interviewQuestions: ["Parlez-nous de DHIS2."],
    });
    expect(fake.operations[0]).toMatchObject({
      table: "cv_adaptations",
      op: "upsert",
      options: { onConflict: "user_id,application_id" },
      payload: {
        id: "ad-1",
        user_id: "user-1",
        application_id: "app-1",
        interview_questions: ["Parlez-nous de DHIS2."],
      },
    });

    const failing = createFakeClient();
    failing.enqueue({ error: new Error("adaptation refusée") });
    await expect(saveRemoteCvAdaptation(failing.client, "user-1", adaptation)).rejects.toThrow("adaptation refusée");
  });

  it("supprime une adaptation avec les filtres utilisateur et identifiant", async () => {
    const fake = createFakeClient();
    fake.enqueue({ error: null });
    await deleteRemoteCvAdaptation(fake.client, "user-1", "ad-1");
    expect(fake.operations[0]).toMatchObject({
      table: "cv_adaptations",
      op: "delete",
      filters: [["user_id", "user-1"], ["id", "ad-1"]],
    });

    const failing = createFakeClient();
    failing.enqueue({ error: new Error("suppression adaptation refusée") });
    await expect(deleteRemoteCvAdaptation(failing.client, "user-1", "ad-1")).rejects.toThrow("suppression adaptation refusée");
  });
});
