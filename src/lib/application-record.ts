import type { ApplicationRecord, ApplicationStatus } from "../types";

export const DRAFT_STATUSES = new Set<ApplicationStatus>(["prepared", "awaiting_approval"]);

export const hasDraftContent = (item: ApplicationRecord) =>
  DRAFT_STATUSES.has(item.status) || Boolean(item.coverLetter.trim() || item.recruiterMessage.trim());

export const blankApplication = (): ApplicationRecord => {
  // Un seul horodatage pour createdAt/updatedAt : l’éditeur reconnaît ainsi un nouveau dossier
  // de façon déterministe (un double appel à new Date() pouvait changer de milliseconde).
  const now = new Date().toISOString();
  return {
    id: crypto.randomUUID(),
    company: "",
    role: "",
    location: "",
    source: "",
    url: "",
    publishedAt: "",
    contractType: "",
    workMode: "",
    salary: "",
    matchScore: null,
    matchFactors: null,
    disqualifierReason: "",
    status: "discovered",
    appliedAt: "",
    jobDescription: "",
    cvVersion: "",
    coverLetter: "",
    recruiterMessage: "",
    recruiterContact: "",
    followUpAt: "",
    notes: "",
    isDemo: false,
    createdAt: now,
    updatedAt: now,
  };
};
