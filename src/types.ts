export type AppSection =
  | "overview"
  | "applications"
  | "cvs"
  | "profile"
  | "search"
  | "organizations"
  | "preparation"
  | "reports"
  | "settings"
  | "compass"
  | "formation"
  | "talent"
  | "impact"
  | "soignants";

export type ApplicationStatus =
  | "discovered"
  | "analyzed"
  | "prepared"
  | "awaiting_approval"
  | "submitted"
  | "confirmation_unverified"
  | "follow_up"
  | "interview"
  | "rejected"
  | "offer_received"
  | "closed";

export interface MatchFactors {
  skills: number;
  experience: number;
  education: number;
  location: number;
  conditions: number;
  careerFit: number;
  disqualified?: boolean;
}

export interface ApplicationRecord {
  id: string;
  company: string;
  role: string;
  location: string;
  source: string;
  url: string;
  publishedAt: string;
  contractType: string;
  workMode: string;
  salary: string;
  matchScore: number | null;
  matchFactors: MatchFactors | null;
  disqualifierReason: string;
  status: ApplicationStatus;
  appliedAt: string;
  jobDescription: string;
  cvVersion: string;
  coverLetter: string;
  recruiterMessage: string;
  recruiterContact: string;
  followUpAt: string;
  notes: string;
  isDemo: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface MasterProfile {
  fullName: string;
  email: string;
  phone: string;
  city: string;
  country: string;
  headline: string;
  summary: string;
  experience: string;
  education: string;
  certifications: string;
  otherQualifications: string;
  skills: string;
  languages: string;
  achievements: string;
  missingFacts: string;
}

export interface SearchPreferences {
  targetTitles: string;
  sectors: string;
  locations: string;
  workModes: string[];
  contractTypes: string[];
  minimumSalary: string;
  salaryCurrency: string;
  recencyDays: number;
  scoreThreshold: number;
  sourceChannels: string[];
}

export interface CvDocument {
  id: string;
  name: string;
  sourceText: string;
  isPrimary: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CvAdaptation {
  id: string;
  applicationId: string;
  headline: string;
  summary: string;
  skills: string;
  experience: string;
  education: string;
  coverLetter: string;
  interviewQuestions: string[];
  /** Kit de préparation complète : humanisation, entretien, tests d'embauche. */
  preparation?: PreparationKit;
  createdAt: string;
  updatedAt: string;
}

export type PreparationKind = "humanize" | "interview" | "hiring_test";

export interface HumanizedDocuments {
  summary: string;
  coverLetter: string;
}

export interface InterviewQa {
  question: string;
  answer: string;
}

export interface InterviewPreparation {
  pitch: string;
  qa: InterviewQa[];
  questionsToAsk: string[];
}

export interface HiringTest {
  name: string;
  description: string;
  examples: string[];
}

export interface HiringTestPreparation {
  tests: HiringTest[];
  tips: string[];
}

export interface PreparationKit {
  humanized?: HumanizedDocuments;
  interview?: InterviewPreparation;
  hiringTest?: HiringTestPreparation;
  updatedAt: string;
}

export interface WorkspaceState {
  profile: MasterProfile;
  preferences: SearchPreferences;
  applications: ApplicationRecord[];
  cvDocuments: CvDocument[];
  cvAdaptations: CvAdaptation[];
}

export const EMPTY_PROFILE: MasterProfile = {
  fullName: "",
  email: "",
  phone: "",
  city: "",
  country: "",
  headline: "",
  summary: "",
  experience: "",
  education: "",
  certifications: "",
  otherQualifications: "",
  skills: "",
  languages: "",
  achievements: "",
  missingFacts: "",
};

export const DEFAULT_PREFERENCES: SearchPreferences = {
  targetTitles: "",
  sectors: "",
  locations: "",
  workModes: ["onsite", "hybrid", "remote"],
  contractTypes: ["full_time", "part_time", "contract", "internship"],
  minimumSalary: "",
  salaryCurrency: "CDF",
  recencyDays: 7,
  scoreThreshold: 70,
  sourceChannels: ["published", "spontaneous", "contacts", "visibility"],
};

export const STATUS_LABELS: Record<ApplicationStatus, string> = {
  discovered: "Offre découverte",
  analyzed: "Offre analysée",
  prepared: "Candidature préparée",
  awaiting_approval: "En attente de validation",
  submitted: "Candidature envoyée",
  confirmation_unverified: "Confirmation à vérifier",
  follow_up: "Relance prévue",
  interview: "Entretien obtenu",
  rejected: "Refus reçu",
  offer_received: "Offre reçue",
  closed: "Clôturée",
};
