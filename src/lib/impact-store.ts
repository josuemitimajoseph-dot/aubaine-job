import {
  IMPACT_SECTORS,
  createEmptyImpactProject,
  isImpactStatus,
  type ImpactActivity,
  type ImpactBudgetLine,
  type ImpactDisbursement,
  type ImpactProject,
  type ImpactRisk,
} from "./impact";

const STORAGE_PREFIX = "aubaine-job.impact.v1";

export interface ImpactStoreState {
  projects: ImpactProject[];
  customSectors: string[];
}

function emptyState(): ImpactStoreState {
  return { projects: [], customSectors: [] };
}

function storageKey(ownerKey: string): string {
  return `${STORAGE_PREFIX}:${ownerKey || "local"}`;
}

function strings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string" && item.trim().length > 0) : [];
}

function toNumber(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function normalizeProject(value: unknown): ImpactProject | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  const base = createEmptyImpactProject();
  const activities: ImpactActivity[] = (Array.isArray(row.activities) ? row.activities : [])
    .map((item) => {
      const line = (item && typeof item === "object" ? item : {}) as Record<string, unknown>;
      return {
        activity: String(line.activity ?? ""),
        timeline: String(line.timeline ?? ""),
        indicator: String(line.indicator ?? ""),
      };
    })
    .filter((item) => item.activity.trim());
  const budgetLines: ImpactBudgetLine[] = (Array.isArray(row.budgetLines) ? row.budgetLines : [])
    .map((item, index) => {
      const line = (item && typeof item === "object" ? item : {}) as Record<string, unknown>;
      return {
        id: String(line.id ?? `line-${index + 1}`),
        category: String(line.category ?? ""),
        label: String(line.label ?? ""),
        quantity: toNumber(line.quantity),
        unitCost: toNumber(line.unitCost),
      };
    })
    .filter((item) => item.label.trim() || item.category.trim());
  const risks: ImpactRisk[] = (Array.isArray(row.risks) ? row.risks : [])
    .map((item) => {
      const line = (item && typeof item === "object" ? item : {}) as Record<string, unknown>;
      return { risk: String(line.risk ?? ""), mitigation: String(line.mitigation ?? "") };
    })
    .filter((item) => item.risk.trim());
  const disbursements: ImpactDisbursement[] = (Array.isArray(row.disbursements) ? row.disbursements : [])
    .map((item, index) => {
      const line = (item && typeof item === "object" ? item : {}) as Record<string, unknown>;
      return {
        id: String(line.id ?? `disb-${index + 1}`),
        date: String(line.date ?? ""),
        amount: toNumber(line.amount),
        note: String(line.note ?? ""),
      };
    })
    .filter((item) => item.amount > 0 || item.note.trim());
  const project: ImpactProject = {
    ...base,
    id: String(row.id ?? base.id),
    title: String(row.title ?? ""),
    sector: String(row.sector ?? ""),
    country: String(row.country ?? base.country),
    province: String(row.province ?? ""),
    beneficiaries: String(row.beneficiaries ?? ""),
    beneficiariesDirect: Math.max(0, toNumber(row.beneficiariesDirect)),
    beneficiariesIndirect: Math.max(0, toNumber(row.beneficiariesIndirect)),
    problem: String(row.problem ?? ""),
    idea: String(row.idea ?? ""),
    summary: String(row.summary ?? ""),
    context: String(row.context ?? ""),
    generalObjective: String(row.generalObjective ?? ""),
    specificObjectives: strings(row.specificObjectives),
    results: strings(row.results),
    activities,
    indicators: strings(row.indicators),
    risks,
    budgetLines,
    currency: String(row.currency ?? "USD").toUpperCase() || "USD",
    fundingPlan: String(row.fundingPlan ?? ""),
    timeline: String(row.timeline ?? ""),
    sustainability: String(row.sustainability ?? ""),
    safeguarding: String(row.safeguarding ?? ""),
    exitStrategy: String(row.exitStrategy ?? ""),
    status: isImpactStatus(row.status) ? row.status : "idea",
    targetFunder: String(row.targetFunder ?? ""),
    deadline: String(row.deadline ?? ""),
    notes: String(row.notes ?? ""),
    disbursements,
    aiGenerated: Boolean(row.aiGenerated),
    createdAt: String(row.createdAt ?? base.createdAt),
    updatedAt: String(row.updatedAt ?? base.updatedAt),
  };
  if (!project.title.trim() && !project.summary.trim() && !project.idea.trim()) return null;
  return project;
}

export function loadImpactStore(ownerKey: string): ImpactStoreState {
  try {
    const raw = localStorage.getItem(storageKey(ownerKey));
    if (!raw) return emptyState();
    const parsed = JSON.parse(raw) as Partial<ImpactStoreState>;
    const projects = (Array.isArray(parsed.projects) ? parsed.projects : [])
      .map(normalizeProject)
      .filter((item): item is ImpactProject => Boolean(item));
    const customSectors = strings(parsed.customSectors)
      .filter((sector) => !IMPACT_SECTORS.includes(sector))
      .slice(0, 50);
    return { projects, customSectors };
  } catch {
    return emptyState();
  }
}

export function saveImpactStore(ownerKey: string, state: ImpactStoreState): void {
  try {
    localStorage.setItem(storageKey(ownerKey), JSON.stringify(state));
  } catch {
    // Stockage saturé ou désactivé : les données restent en mémoire pour la session.
  }
}
