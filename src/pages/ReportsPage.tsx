import { useMemo, useState } from "react";
import { ArrowDownToLine, CalendarDays, FileText, ShieldCheck } from "lucide-react";
import { ApplicationRow, PageHeading, formatDate } from "../components/ui";
import { useI18n } from "../lib/i18n";
import { createDocxReport, createHtmlReport, downloadBlob, filterApplicationsByDate, isFollowUpDue } from "../lib/report";
import type { ApplicationRecord } from "../types";

export function ReportsPage({ applications }: { applications: ApplicationRecord[] }) {
  const { t } = useI18n();
  const [date, setDate] = useState("");
  const today = new Date().toLocaleDateString("sv-SE");
  const filtered = useMemo(() => filterApplicationsByDate(applications, date), [applications, date]);
  const onHtml = () => {
    const blob = new Blob([createHtmlReport(filtered, date)], { type: "text/html;charset=utf-8" });
    downloadBlob(blob, `aubaine-job-rapport${date ? `-${date}` : ""}.html`);
  };
  const onWord = async () => {
    const blob = await createDocxReport(filtered, date);
    downloadBlob(blob, `aubaine-job-rapport${date ? `-${date}` : ""}.docx`);
  };
  return (
    <>
      <PageHeading title={t("reports.title")} description={t("reports.description")} />
      <section className="report-controls">
        <div className="report-date">
          <span className="report-icon"><CalendarDays size={18} /></span>
          <label htmlFor="report-date"><strong>Rapport par date de candidature</strong><span>Choisissez une date ou laissez vide pour inclure tous les dossiers.</span></label>
          <input id="report-date" type="date" value={date} onChange={(event) => setDate(event.target.value)} />
        </div>
        <div className="report-summary">
          <div><span>Dossiers inclus</span><strong>{filtered.length}</strong></div>
          <div><span>Envois déclarés</span><strong>{filtered.filter((item) => item.appliedAt).length}</strong></div>
          <div><span>Entretiens</span><strong>{filtered.filter((item) => item.status === "interview").length}</strong></div>
          <div><span>Relances à faire</span><strong>{filtered.filter((item) => isFollowUpDue(item, today)).length}</strong></div>
        </div>
        <div className="report-actions">
          <button className="button button-outline" onClick={onHtml}><FileText size={17} /> Exporter HTML</button>
          <button className="button button-primary" onClick={() => void onWord()}><ArrowDownToLine size={17} /> Exporter Word</button>
        </div>
      </section>
      <section className="report-preview">
        <div className="section-title-row"><div><h2>Aperçu du rapport</h2><p>{date ? `Date de candidature : ${formatDate(date)}` : "Toutes les dates"}</p></div><span className="report-result">{filtered.length} dossier{filtered.length === 1 ? "" : "s"}</span></div>
        {filtered.length ? <div className="recent-list">{filtered.map((item) => <ApplicationRow application={item} key={item.id} />)}</div> : <div className="report-empty"><FileText size={22} /><p>Aucun dossier ne correspond à cette date.</p></div>}
      </section>
      <p className="report-footnote"><ShieldCheck size={15} /> Les exports sont générés dans votre navigateur. Les statuts et dates sont déclaratifs : vérifiez la réception sur le site de l’employeur. Aucun document n’est transmis à un service externe.</p>
    </>
  );
}

