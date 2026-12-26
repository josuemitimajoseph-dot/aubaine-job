import { ClipboardList, Sparkles } from "lucide-react";
import type { ReactNode } from "react";
import { getLocale, localeIntlTag } from "../lib/i18n";
import { RECOMMENDATION_LABELS, type Recommendation } from "../lib/recommendation";
import { STATUS_LABELS, type ApplicationRecord, type ApplicationStatus } from "../types";

export function PageHeading({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="page-heading">
      <div><h1>{title}</h1><p>{description}</p></div>
      {action}
    </div>
  );
}

export function StatBlock({ label, value, detail, icon }: { label: string; value: number; detail: string; icon: ReactNode }) {
  return (
    <div className="stat-block">
      <div className="stat-head"><span>{label}</span><span className="stat-icon">{icon}</span></div>
      <div className="stat-value">{value.toString().padStart(2, "0")}</div>
      <div className="stat-detail">{detail}</div>
    </div>
  );
}

export function ApplicationRow({ application }: { application: ApplicationRecord }) {
  return (
    <div className="recent-row">
      <div className="recent-company-mark">{application.company.charAt(0).toUpperCase() || "•"}</div>
      <div className="recent-description"><strong>{application.role}{application.isDemo && <em className="example-tag">Exemple</em>}</strong><span>{application.company}{application.location ? ` · ${application.location}` : ""}</span></div>
      <StatusBadge status={application.status} />
      <span className="recent-date">{application.updatedAt ? formatDate(application.updatedAt.slice(0, 10)) : "—"}</span>
    </div>
  );
}

export function StatusBadge({ status }: { status: ApplicationStatus }) {
  return <span className={`status-badge status-${status}`}>{STATUS_LABELS[status]}</span>;
}

export function RecommendationBadge({ recommendation }: { recommendation: Recommendation }) {
  return (
    <span className={`recommendation-badge recommendation-${recommendation}`}>
      {recommendation === "recommended" && <Sparkles size={11} />}
      {RECOMMENDATION_LABELS[recommendation]}
    </span>
  );
}

export function EmptyState({ title, description, action }: { title: string; description: string; action?: ReactNode }) {
  return (
    <div className="empty-state">
      <div className="empty-state-mark"><ClipboardList size={22} /></div>
      <h2>{title}</h2><p>{description}</p>{action}
    </div>
  );
}

export function Field({ label, required, children }: { label: string; required?: boolean; children: ReactNode }) {
  return <label className="field"><span>{label}{required && <span className="required-mark"> *</span>}</span>{children}</label>;
}

export function formatDate(value: string, locale = getLocale()): string {
  const date = new Date(`${value.slice(0, 10)}T12:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(localeIntlTag(locale), { day: "numeric", month: "short", year: "numeric" }).format(date);
}
