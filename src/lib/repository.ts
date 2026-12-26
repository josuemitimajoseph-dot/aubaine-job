import type { SupabaseClient } from "@supabase/supabase-js";
import { DEMO_APPLICATIONS } from "./demo-data";
import { joinInterviewColumn, splitInterviewColumn } from "./preparation";
import {
  DEFAULT_PREFERENCES,
  EMPTY_PROFILE,
  type ApplicationRecord,
  type CvAdaptation,
  type CvDocument,
  type MatchFactors,
  type MasterProfile,
  type SearchPreferences,
  type WorkspaceState,
} from "../types";

const LOCAL_KEY = "capemploi360-workspace-v1";

interface LocalWorkspace extends WorkspaceState {
  demoMode: boolean;
}

const splitList = (value: string): string[] =>
  value
    .split(/[,;\n]/)
    .map((item) => item.trim())
    .filter(Boolean);

const joinList = (value: unknown): string =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === "string").join(", ") : "";

export function getLocalWorkspace(): LocalWorkspace {
  const existing = localStorage.getItem(LOCAL_KEY);
  if (existing) {
    try {
      const parsed = JSON.parse(existing) as Partial<LocalWorkspace>;
      const applications = Array.isArray(parsed.applications)
        ? parsed.applications.map((value) => {
            const application = value as ApplicationRecord;
            return {
              ...application,
              matchFactors: application.matchFactors ?? null,
              disqualifierReason: application.disqualifierReason ?? "",
              jobDescription: application.jobDescription ?? "",
              isDemo: Boolean(application.isDemo),
              createdAt: application.createdAt ?? new Date().toISOString(),
              updatedAt: application.updatedAt ?? new Date().toISOString(),
            };
          })
        : DEMO_APPLICATIONS;
      return {
        profile: { ...EMPTY_PROFILE, ...parsed.profile },
        preferences: { ...DEFAULT_PREFERENCES, ...parsed.preferences },
        applications,
        cvDocuments: Array.isArray(parsed.cvDocuments) ? parsed.cvDocuments : [],
        cvAdaptations: Array.isArray(parsed.cvAdaptations) ? parsed.cvAdaptations : [],
        demoMode: Boolean(parsed.demoMode) || applications.some((item) => item.isDemo),
      };
    } catch (error) {
      throw new Error("Les données locales sont illisibles. Exportez-les ou effacez le stockage du navigateur.", {
        cause: error,
      });
    }
  }

  const initial: LocalWorkspace = {
    profile: EMPTY_PROFILE,
    preferences: DEFAULT_PREFERENCES,
    applications: DEMO_APPLICATIONS,
    cvDocuments: [],
    cvAdaptations: [],
    demoMode: true,
  };
  persistLocalWorkspace(initial);
  return initial;
}

export function persistLocalWorkspace(workspace: LocalWorkspace): void {
  localStorage.setItem(LOCAL_KEY, JSON.stringify(workspace));
}

/** Espace vierge, non persisté : utilisé pour l’accès invité sans compte. */
export function createBlankWorkspace(): WorkspaceState {
  return {
    profile: { ...EMPTY_PROFILE },
    preferences: { ...DEFAULT_PREFERENCES },
    applications: [],
    cvDocuments: [],
    cvAdaptations: [],
  };
}

function profileFromRow(row: Record<string, unknown> | null): MasterProfile {
  if (!row) return EMPTY_PROFILE;
  return {
    fullName: String(row.full_name ?? ""),
    email: String(row.email ?? ""),
    phone: String(row.phone ?? ""),
    city: String(row.city ?? ""),
    country: String(row.country ?? ""),
    headline: String(row.headline ?? ""),
    summary: String(row.summary ?? ""),
    experience: String(row.experience ?? ""),
    education: String(row.education ?? ""),
    certifications: String(row.certifications ?? ""),
    otherQualifications: String(row.other_qualifications ?? ""),
    skills: joinList(row.skills),
    languages: joinList(row.languages),
    achievements: String(row.achievements ?? ""),
    missingFacts: String(row.missing_facts ?? ""),
  };
}

function preferencesFromRow(row: Record<string, unknown> | null): SearchPreferences {
  if (!row) return DEFAULT_PREFERENCES;
  return {
    targetTitles: joinList(row.target_titles),
    sectors: joinList(row.sectors),
    locations: joinList(row.locations),
    workModes: Array.isArray(row.work_modes) ? row.work_modes as string[] : [],
    contractTypes: Array.isArray(row.contract_types) ? row.contract_types as string[] : [],
    minimumSalary: row.minimum_salary === null || row.minimum_salary === undefined
      ? ""
      : String(row.minimum_salary),
    salaryCurrency: String(row.salary_currency ?? "CDF"),
    recencyDays: Number(row.recency_days ?? 7),
    scoreThreshold: Number(row.score_threshold ?? 70),
    sourceChannels: Array.isArray(row.source_channels) ? row.source_channels as string[] : ["published"],
  };
}

function applicationFromRow(row: Record<string, unknown>): ApplicationRecord {
  const rawFactors = row.match_factors;
  const matchFactors = rawFactors && typeof rawFactors === "object" && !Array.isArray(rawFactors)
    ? rawFactors as MatchFactors
    : null;
  return {
    id: String(row.id),
    company: String(row.company ?? ""),
    role: String(row.role ?? ""),
    location: String(row.location ?? ""),
    source: String(row.source ?? ""),
    url: String(row.url ?? ""),
    publishedAt: String(row.published_at ?? ""),
    contractType: String(row.contract_type ?? ""),
    workMode: String(row.work_mode ?? ""),
    salary: String(row.salary ?? ""),
    matchScore: row.match_score === null || row.match_score === undefined ? null : Number(row.match_score),
    matchFactors,
    disqualifierReason: String(row.disqualifier_reason ?? ""),
    status: String(row.status ?? "discovered") as ApplicationRecord["status"],
    appliedAt: String(row.applied_at ?? ""),
    jobDescription: String(row.job_description ?? ""),
    cvVersion: String(row.cv_version ?? ""),
    coverLetter: String(row.cover_letter ?? ""),
    recruiterMessage: String(row.recruiter_message ?? ""),
    recruiterContact: String(row.recruiter_contact ?? ""),
    followUpAt: String(row.follow_up_at ?? ""),
    notes: String(row.notes ?? ""),
    isDemo: Boolean(row.is_demo),
    createdAt: String(row.created_at ?? new Date().toISOString()),
    updatedAt: String(row.updated_at ?? new Date().toISOString()),
  };
}

function cvDocumentFromRow(row: Record<string, unknown>): CvDocument {
  return {
    id: String(row.id),
    name: String(row.name ?? ""),
    sourceText: String(row.source_text ?? ""),
    isPrimary: Boolean(row.is_primary),
    createdAt: String(row.created_at ?? new Date().toISOString()),
    updatedAt: String(row.updated_at ?? new Date().toISOString()),
  };
}

function cvAdaptationFromRow(row: Record<string, unknown>): CvAdaptation {
  const { questions, preparation } = splitInterviewColumn(row.interview_questions);
  return {
    id: String(row.id),
    applicationId: String(row.application_id ?? ""),
    headline: String(row.headline ?? ""),
    summary: String(row.summary ?? ""),
    skills: String(row.skills ?? ""),
    experience: String(row.experience ?? ""),
    education: String(row.education ?? ""),
    coverLetter: String(row.cover_letter ?? ""),
    interviewQuestions: questions,
    preparation,
    createdAt: String(row.created_at ?? new Date().toISOString()),
    updatedAt: String(row.updated_at ?? new Date().toISOString()),
  };
}

export async function loadRemoteWorkspace(
  client: SupabaseClient,
  userId: string,
): Promise<WorkspaceState> {
  const [profileResult, preferencesResult, applicationsResult, cvResult, adaptationResult] = await Promise.all([
    client.from("profiles").select("*").eq("user_id", userId).maybeSingle(),
    client.from("search_preferences").select("*").eq("user_id", userId).maybeSingle(),
    client.from("applications").select("*").eq("user_id", userId).order("updated_at", { ascending: false }),
    client.from("cv_documents").select("*").eq("user_id", userId).order("created_at", { ascending: false }),
    client.from("cv_adaptations").select("*").eq("user_id", userId).order("updated_at", { ascending: false }),
  ]);
  if (profileResult.error) throw profileResult.error;
  if (preferencesResult.error) throw preferencesResult.error;
  if (applicationsResult.error) throw applicationsResult.error;
  if (cvResult.error) throw cvResult.error;
  if (adaptationResult.error) throw adaptationResult.error;
  return {
    profile: profileFromRow(profileResult.data as Record<string, unknown> | null),
    preferences: preferencesFromRow(preferencesResult.data as Record<string, unknown> | null),
    applications: (applicationsResult.data as Record<string, unknown>[]).map(applicationFromRow),
    cvDocuments: (cvResult.data as Record<string, unknown>[]).map(cvDocumentFromRow),
    cvAdaptations: (adaptationResult.data as Record<string, unknown>[]).map(cvAdaptationFromRow),
  };
}

export async function saveRemoteProfile(
  client: SupabaseClient,
  userId: string,
  profile: MasterProfile,
): Promise<void> {
  const { error } = await client.from("profiles").upsert({
    user_id: userId,
    full_name: profile.fullName,
    email: profile.email,
    phone: profile.phone,
    city: profile.city,
    country: profile.country,
    headline: profile.headline,
    summary: profile.summary,
    experience: profile.experience,
    education: profile.education,
    certifications: profile.certifications ?? "",
    other_qualifications: profile.otherQualifications ?? "",
    skills: splitList(profile.skills),
    languages: splitList(profile.languages),
    achievements: profile.achievements,
    missing_facts: profile.missingFacts,
  });
  if (error) throw error;
}

export async function saveRemotePreferences(
  client: SupabaseClient,
  userId: string,
  preferences: SearchPreferences,
): Promise<void> {
  const { error } = await client.from("search_preferences").upsert({
    user_id: userId,
    target_titles: splitList(preferences.targetTitles),
    sectors: splitList(preferences.sectors),
    locations: splitList(preferences.locations),
    work_modes: preferences.workModes,
    contract_types: preferences.contractTypes,
    minimum_salary: preferences.minimumSalary === "" ? null : Number(preferences.minimumSalary),
    salary_currency: preferences.salaryCurrency,
    recency_days: preferences.recencyDays,
    score_threshold: preferences.scoreThreshold,
    source_channels: preferences.sourceChannels,
  });
  if (error) throw error;
}

export async function saveRemoteApplication(
  client: SupabaseClient,
  userId: string,
  application: ApplicationRecord,
): Promise<ApplicationRecord> {
  const { data, error } = await client
    .from("applications")
    .upsert({
      id: application.id.startsWith("demo-") ? undefined : application.id,
      user_id: userId,
      company: application.company,
      role: application.role,
      location: application.location,
      source: application.source,
      url: application.url,
      published_at: application.publishedAt || null,
      contract_type: application.contractType,
      work_mode: application.workMode,
      salary: application.salary,
      match_score: application.matchScore,
      match_factors: application.matchFactors,
      disqualifier_reason: application.disqualifierReason,
      status: application.status,
      applied_at: application.appliedAt || null,
      job_description: application.jobDescription ?? "",
      cv_version: application.cvVersion,
      cover_letter: application.coverLetter,
      recruiter_message: application.recruiterMessage,
      recruiter_contact: application.recruiterContact,
      follow_up_at: application.followUpAt || null,
      notes: application.notes,
      is_demo: false,
    })
    .select("*")
    .single();
  if (error) throw error;
  return applicationFromRow(data as Record<string, unknown>);
}

export async function deleteRemoteApplication(
  client: SupabaseClient,
  userId: string,
  id: string,
): Promise<void> {
  const { error } = await client.from("applications").delete().eq("user_id", userId).eq("id", id);
  if (error) throw error;
}

export async function saveRemoteCvDocument(
  client: SupabaseClient,
  userId: string,
  document: CvDocument,
): Promise<CvDocument> {
  if (document.isPrimary) {
    const { error: resetError } = await client
      .from("cv_documents")
      .update({ is_primary: false })
      .eq("user_id", userId)
      .neq("id", document.id);
    if (resetError) throw resetError;
  }
  const { data, error } = await client
    .from("cv_documents")
    .upsert({
      id: document.id,
      user_id: userId,
      name: document.name,
      source_text: document.sourceText,
      is_primary: document.isPrimary,
    })
    .select("*")
    .single();
  if (error) throw error;
  return cvDocumentFromRow(data as Record<string, unknown>);
}

export async function deleteRemoteCvDocument(
  client: SupabaseClient,
  userId: string,
  id: string,
): Promise<void> {
  const { error } = await client.from("cv_documents").delete().eq("user_id", userId).eq("id", id);
  if (error) throw error;
}

export async function saveRemoteCvAdaptation(
  client: SupabaseClient,
  userId: string,
  adaptation: CvAdaptation,
): Promise<CvAdaptation> {
  const { data, error } = await client
    .from("cv_adaptations")
    .upsert({
      id: adaptation.id,
      user_id: userId,
      application_id: adaptation.applicationId,
      headline: adaptation.headline,
      summary: adaptation.summary,
      skills: adaptation.skills,
      experience: adaptation.experience,
      education: adaptation.education,
      cover_letter: adaptation.coverLetter,
      interview_questions: joinInterviewColumn(adaptation.interviewQuestions, adaptation.preparation),
    }, { onConflict: "user_id,application_id" })
    .select("*")
    .single();
  if (error) throw error;
  return cvAdaptationFromRow(data as Record<string, unknown>);
}

export async function deleteRemoteCvAdaptation(
  client: SupabaseClient,
  userId: string,
  id: string,
): Promise<void> {
  const { error } = await client.from("cv_adaptations").delete().eq("user_id", userId).eq("id", id);
  if (error) throw error;
}
