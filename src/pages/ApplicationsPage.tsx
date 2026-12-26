import { useMemo, useState, type FormEvent } from "react";
import {
  ArrowDownToLine,
  ArrowRight,
  CalendarDays,
  ChevronDown,
  ClipboardList,
  FileText,
  Filter,
  MapPin,
  Plus,
  Search,
  Send,
  Settings2,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import {
  STATUS_LABELS,
  type ApplicationRecord,
  type ApplicationStatus,
  type CvAdaptation,
  type CvDocument,
  type MasterProfile,
  type MatchFactors,
} from "../types";
import { downloadBlob, isFollowUpDue } from "../lib/report";
import { parseOfferFromText, type OfferTextResult } from "../lib/cv-import";
import { calculateMatchScore } from "../lib/scoring";
import { getRecommendation } from "../lib/recommendation";
import { APPLIED_STATUSES } from "../lib/offer-duplicate";
import { offerDeadlineIso, offerExpiryInfo, writeDeadlineToNotes } from "../lib/offer-expiry";
import { evaluateApplication, profileEvaluationText } from "../lib/auto-evaluate";
import { createEmailDraftZip } from "../lib/email-draft";
import { EmptyState, Field, PageHeading, RecommendationBadge, StatusBadge, formatDate } from "../components/ui";
import { useI18n } from "../lib/i18n";
import { blankApplication, hasDraftContent } from "../lib/application-record";

export function ApplicationsPage({
  applications,
  profile,
  cvDocuments,
  cvAdaptations,
  scoreThreshold,
  onSave,
  onDelete,
}: {
  applications: ApplicationRecord[];
  profile: MasterProfile;
  cvDocuments: CvDocument[];
  cvAdaptations: CvAdaptation[];
  scoreThreshold: number;
  onSave: (record: ApplicationRecord) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}) {
  const { t } = useI18n();
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [recommendationFilter, setRecommendationFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [sortBy, setSortBy] = useState("recent");
  const [editing, setEditing] = useState<ApplicationRecord | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [sendTarget, setSendTarget] = useState<ApplicationRecord | null>(null);
  const [evaluating, setEvaluating] = useState(false);
  const [evalMessage, setEvalMessage] = useState("");
  const [emailBusy, setEmailBusy] = useState(false);
  const [emailMessage, setEmailMessage] = useState("");
  const [cleanupOpen, setCleanupOpen] = useState(false);
  const [cleaning, setCleaning] = useState(false);
  const [cleanupMessage, setCleanupMessage] = useState("");
  const recommendationFor = (item: ApplicationRecord) => getRecommendation(item, scoreThreshold);
  const today = new Date().toLocaleDateString("sv-SE");
  const hasFilters = Boolean(query) || statusFilter !== "all" || recommendationFilter !== "all" || categoryFilter !== "all";
  const expired = useMemo(() => applications.filter((item) => offerExpiryInfo(item).expired), [applications]);
  const appliedCount = useMemo(() => applications.filter((item) => APPLIED_STATUSES.has(item.status)).length, [applications]);
  const draftCount = useMemo(() => applications.filter(hasDraftContent).length, [applications]);
  const toApplyCount = applications.length - appliedCount - draftCount;
  const deadlineLabel = (item: ApplicationRecord) => {
    const { deadline } = offerExpiryInfo(item);
    return deadline === null ? "—" : new Date(deadline).toLocaleDateString("fr-FR");
  };
  const filtered = useMemo(() => {
    const q = query.trim().toLocaleLowerCase("fr");
    return applications.filter((item) => {
      const matchesQuery = !q || `${item.company} ${item.role} ${item.location}`.toLocaleLowerCase("fr").includes(q);
      const matchesStatus = statusFilter === "expired"
        ? offerExpiryInfo(item).expired
        : statusFilter === "all" || item.status === statusFilter;
      const matchesRecommendation = recommendationFilter === "all" || getRecommendation(item, scoreThreshold) === recommendationFilter;
      const matchesCategory = categoryFilter === "all"
        || (categoryFilter === "applied" && APPLIED_STATUSES.has(item.status))
        || (categoryFilter === "draft" && hasDraftContent(item))
        || (categoryFilter === "to_apply" && !APPLIED_STATUSES.has(item.status) && !hasDraftContent(item));
      return matchesQuery && matchesStatus && matchesRecommendation && matchesCategory;
    });
  }, [applications, query, statusFilter, recommendationFilter, categoryFilter, scoreThreshold]);
  const sorted = useMemo(() => {
    const list = [...filtered];
    const statusOrder = (status: ApplicationStatus) => [...APPLIED_STATUSES].indexOf(status);
    if (sortBy === "score") return list.sort((a, b) => (b.matchScore ?? -1) - (a.matchScore ?? -1) || b.updatedAt.localeCompare(a.updatedAt));
    if (sortBy === "applied") return list.sort((a, b) => (b.appliedAt || "").localeCompare(a.appliedAt || "") || b.updatedAt.localeCompare(a.updatedAt));
    if (sortBy === "company") return list.sort((a, b) => a.company.localeCompare(b.company, "fr") || a.role.localeCompare(b.role, "fr"));
    if (sortBy === "status") return list.sort((a, b) => (statusOrder(a.status) < 0 ? 99 : statusOrder(a.status)) - (statusOrder(b.status) < 0 ? 99 : statusOrder(b.status)) || b.updatedAt.localeCompare(a.updatedAt));
    return list.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }, [filtered, sortBy]);
  const keepDraft = async (item: ApplicationRecord) => {
    if (APPLIED_STATUSES.has(item.status)) return;
    try {
      await onSave({ ...item, status: "prepared", updatedAt: new Date().toISOString() });
    } catch {
      // L’erreur est déjà signalée par le formulaire principal.
    }
  };

  const prepareAllEmails = async () => {
    const primaryCv = cvDocuments.find((item) => item.isPrimary) ?? cvDocuments[0] ?? null;
    const statusRank = (status: ApplicationRecord["status"]) =>
      status === "prepared" ? 0 : status === "analyzed" ? 1 : status === "discovered" ? 2 : 3;
    const ordered = [...applications].sort((a, b) => statusRank(a.status) - statusRank(b.status) || b.updatedAt.localeCompare(a.updatedAt));
    const entries = ordered.slice(0, 40).map((application) => ({
      application,
      cv: primaryCv,
      adaptation: cvAdaptations.find((item) => item.applicationId === application.id) ?? null,
    }));
    setEmailBusy(true);
    setEmailMessage("Génération des brouillons d’e-mails en cours…");
    try {
      const { blob, fileName, count, skipped } = await createEmailDraftZip(entries, profile);
      downloadBlob(blob, fileName);
      setEmailMessage(`${count} brouillon${count === 1 ? "" : "s"} d’e-mail créé${count === 1 ? "" : "s"}${skipped ? ` · ${skipped} ignoré${skipped === 1 ? "" : "s"} (dossier incomplet ou adresse invalide)` : ""}. Aucun e-mail n’a été envoyé : ouvrez chaque brouillon, vérifiez le destinataire et envoyez vous-même.`);
    } catch (error) {
      setEmailMessage(error instanceof Error ? error.message : "Génération impossible.");
    } finally {
      setEmailBusy(false);
    }
  };

  const evaluateAll = async () => {
    const profileText = profileEvaluationText(profile);
    if (profileText.trim().length < 20) {
      setEvalMessage("Complétez votre profil maître avant l’évaluation.");
      return;
    }
    const STALE_ZERO_MS = 7 * 24 * 60 * 60 * 1000;
    const evaluable = (item: ApplicationRecord) => {
      const hasDescription = item.jobDescription.trim().length >= 40 || item.notes.trim().length >= 40;
      if (!hasDescription) return false;
      if (item.matchScore === null) return true;
      if (item.matchScore !== 0) return false;
      if (!item.disqualifierReason.trim()) return true;
      const age = Date.now() - Date.parse(item.updatedAt);
      return !Number.isFinite(age) || age > STALE_ZERO_MS;
    };
    const targets = applications.filter(evaluable).slice(0, 24);
    const totalWaiting = applications.filter(evaluable).length;
    if (!targets.length) {
      setEvalMessage("Toutes les offres avec description ont été évaluées. Aucune candidature n’a été envoyée.");
      return;
    }
    setEvaluating(true);
    setEvalMessage(`Évaluation en cours : 0/${targets.length}…`);
    let done = 0;
    let failed = 0;
    for (const item of targets) {
      try {
        const result = await evaluateApplication(profileText, item);
        await onSave({
          ...item,
          matchScore: result.matchScore,
          matchFactors: result.matchFactors,
          disqualifierReason: result.disqualifierReason,
          status: item.status === "discovered" ? "analyzed" : item.status,
          updatedAt: new Date().toISOString(),
        });
        done += 1;
      } catch {
        failed += 1;
      }
      setEvalMessage(`Évaluation en cours : ${done + failed}/${targets.length}…`);
    }
    const remaining = Math.max(0, totalWaiting - done);
    setEvalMessage(`${done} offre${done === 1 ? "" : "s"} évaluée${done === 1 ? "" : "s"}${failed ? ` · ${failed} échec${failed === 1 ? "" : "s"}` : ""}. ${remaining ? `${remaining} en attente — relancez pour continuer.` : "Toutes les offres avec description sont évaluées."} Aucune candidature n’a été envoyée.`);
    setEvaluating(false);
  };

  const openNew = () => {
    setEditing(blankApplication());
    setError("");
    setEditorOpen(true);
  };
  const save = async (record: ApplicationRecord) => {
    setSaving(true);
    setError("");
    try {
      await onSave(record);
      setEditorOpen(false);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "La sauvegarde a échoué.");
    } finally {
      setSaving(false);
    }
  };
  const remove = async (record: ApplicationRecord) => {
    if (!window.confirm(`Supprimer le dossier « ${record.role} — ${record.company} » ?`)) return;
    try {
      await onDelete(record.id);
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : "La suppression a échoué.");
    }
  };

  const cleanExpired = async () => {
    setCleaning(true);
    setCleanupMessage("");
    let removed = 0;
    const failures: string[] = [];
    for (const item of expired) {
      try {
        await onDelete(item.id);
        removed += 1;
      } catch {
        failures.push(`${item.role} — ${item.company}`);
      }
    }
    setCleaning(false);
    setCleanupOpen(false);
    setCleanupMessage(
      `${removed} offre${removed === 1 ? "" : "s"} expirée${removed === 1 ? "" : "s"} supprimée${removed === 1 ? "" : "s"}.` +
      (failures.length ? ` ${failures.length} dossier(s) n’ont pas pu être supprimés : ${failures.join(", ")}.` : " Le suivi est à jour."),
    );
  };

  return (
    <>
      <PageHeading
        title={t("applications.title")}
        description={t("applications.description", { count: applications.length, expired: expired.length })}
        action={<div className="page-heading-actions"><button className="button button-outline" type="button" disabled={evaluating} onClick={() => void evaluateAll()}>{evaluating ? t("applications.evaluating") : t("applications.evaluate")}</button><button className="button button-outline" type="button" disabled={emailBusy} onClick={() => void prepareAllEmails()}>{emailBusy ? t("applications.preparingEmails") : t("applications.prepareEmails")}</button><button className="button button-primary" onClick={openNew}><Plus size={17} /> {t("applications.addOffer")}</button></div>}
      />
      {evalMessage && <p className="cv-notice" role="status">{evalMessage}</p>}
      {emailMessage && <p className="cv-notice" role="status">{emailMessage}</p>}
      {cleanupMessage && <p className="cv-notice" role="status">{cleanupMessage}</p>}
      {expired.length > 0 && (
        <section className="expired-cleanup" aria-label="Offres expirées à nettoyer">
          <div className="expired-cleanup-copy">
            <span className="expired-cleanup-icon"><CalendarDays size={19} /></span>
            <div>
              <strong>{expired.length} offre{expired.length === 1 ? "" : "s"} expirée{expired.length === 1 ? "" : "s"}</strong>
              <span>La date limite est dépassée. Supprimez-les pour garder un suivi fiable — aucune suppression n’est faite sans votre confirmation.</span>
            </div>
          </div>
          <div className="expired-cleanup-actions">
            <button className="button button-outline" type="button" onClick={() => setStatusFilter(statusFilter === "expired" ? "all" : "expired")}>{statusFilter === "expired" ? "Voir tous les dossiers" : "Voir les expirées"}</button>
            <button className="button button-primary" type="button" onClick={() => { setCleanupMessage(""); setCleanupOpen(true); }}><Trash2 size={15} /> Supprimer les expirées</button>
          </div>
        </section>
      )}
      <section className="toolbar" aria-label="Filtres des candidatures">
        <label className="search-field">
          <Search size={17} />
          <span className="sr-only">Rechercher une entreprise, un poste ou un lieu</span>
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Entreprise, poste ou lieu…" />
        </label>
        <label className="select-filter">
          <Filter size={16} />
          <span className="sr-only">Filtrer par statut</span>
          <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
            <option value="all">Tous les statuts</option>
            <option value="expired">Offres expirées ({expired.length})</option>
            {Object.entries(STATUS_LABELS).map(([value, label]) => <option value={value} key={value}>{label}</option>)}
          </select>
          <ChevronDown size={15} />
        </label>
        <label className="select-filter">
          <Sparkles size={16} />
          <span className="sr-only">Filtrer par recommandation</span>
          <select value={recommendationFilter} onChange={(event) => setRecommendationFilter(event.target.value)}>
            <option value="all">Toutes les recommandations</option>
            <option value="recommended">Recommandées (≥ {scoreThreshold}/100)</option>
            <option value="below">Sous le seuil (&lt; {scoreThreshold}/100)</option>
            <option value="unrated">Non évaluées</option>
          </select>
          <ChevronDown size={15} />
        </label>
        <label className="select-filter">
          <ClipboardList size={16} />
          <span className="sr-only">Catégorie des offres</span>
          <select value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)}>
            <option value="all">Toutes catégories ({applications.length})</option>
            <option value="applied">Déjà postulées ({appliedCount})</option>
            <option value="draft">Brouillons gardés ({draftCount})</option>
            <option value="to_apply">À postuler ({toApplyCount})</option>
          </select>
          <ChevronDown size={15} />
        </label>
        <label className="select-filter">
          <ArrowDownToLine size={16} />
          <span className="sr-only">Trier les candidatures</span>
          <select value={sortBy} onChange={(event) => setSortBy(event.target.value)}>
            <option value="recent">Trier : plus récentes</option>
            <option value="score">Trier : meilleur score</option>
            <option value="applied">Trier : date d’envoi</option>
            <option value="company">Trier : entreprise A–Z</option>
            <option value="status">Trier : statut</option>
          </select>
          <ChevronDown size={15} />
        </label>
        <span className="result-count">{sorted.length} résultat{sorted.length === 1 ? "" : "s"}</span>
      </section>
      {categoryFilter === "applied" && (
        <section className="applied-ranking" aria-label="Classement des offres déjà postulées">
          <div className="applied-ranking-head">
            <div><span className="panel-kicker">CLASSEMENT</span><h3>Offres déjà postulées</h3></div>
            <span>{appliedCount} dossier{appliedCount === 1 ? "" : "s"}</span>
          </div>
          <div className="applied-groups">
            {[...APPLIED_STATUSES].map((status) => {
              const count = applications.filter((item) => item.status === status).length;
              return <span className="applied-group" key={status}><StatusBadge status={status} /><strong>{count}</strong></span>;
            })}
          </div>
          {sorted.length > 0 && (
            <ol className="applied-top">
              {sorted.slice(0, 5).map((item) => <li key={item.id}>
                <strong>{item.role}</strong> · {item.company}
                <span>{item.matchScore === null ? "Score non évalué" : `${item.matchScore}/100`} · <StatusBadge status={item.status} /></span>
              </li>)}
            </ol>
          )}
          <p className="muted">Classement indicatif : vérifiez toujours les réponses et les dates de relance sur le site de l’employeur. Aucun envoi automatique.</p>
        </section>
      )}
      {error && <div className="inline-error" role="alert">{error}</div>}
      {sorted.length ? (
        <section className="application-table-wrap" aria-label="Liste des candidatures">
          <table className="application-table">
            <thead><tr><th>Poste et entreprise</th><th>Localisation</th><th>Compatibilité</th><th>Statut</th><th>Prochaine étape</th><th><span className="sr-only">Actions</span></th></tr></thead>
            <tbody>{sorted.map((item) => {
              const itemExpired = offerExpiryInfo(item).expired;
              return (
              <tr key={item.id} className={itemExpired ? "application-row-expired" : undefined}>
                <td>
                  <button className="job-link" onClick={() => { setEditing(item); setError(""); setEditorOpen(true); }}>
                    <strong>{item.role}</strong><span>{item.company}{item.isDemo && <em className="example-tag">Exemple</em>}</span>
                  </button>
                </td>
                <td className="location-cell"><MapPin size={14} />{item.location || "—"}</td>
                <td>
                  <div className="score-cell">
                    {item.matchScore === null ? <span className="muted-cell">Non évaluée</span> : <span className="score-pill">{item.matchScore}<small>/100</small></span>}
                    <RecommendationBadge recommendation={recommendationFor(item)} />
                  </div>
                </td>
                <td>
                  <div className="status-stack">
                    <StatusBadge status={item.status} />
                    {itemExpired && <span className="expired-tag">Expirée</span>}
                  </div>
                </td>
                <td className="date-cell">{itemExpired ? `Date limite dépassée · ${deadlineLabel(item)}` : item.followUpAt ? `${isFollowUpDue(item, today) ? "Relance à faire" : "Relance"} · ${formatDate(item.followUpAt)}` : item.appliedAt ? `Envoi déclaré · ${formatDate(item.appliedAt)}` : "À définir"}</td>
                <td><div className="row-actions">
                  {!APPLIED_STATUSES.has(item.status) && <button className="icon-button small-icon-button" aria-label={`Garder ${item.role} en brouillon`} title="Garder le brouillon, sans envoi" onClick={() => void keepDraft(item)}><FileText size={16} /></button>}
                  <button className="icon-button small-icon-button send-action" aria-label={`Envoyer ${item.role} chez ${item.company}`} title={itemExpired ? "Offre expirée : envoi désactivé" : "Envoyer avec l’extension"} disabled={itemExpired} onClick={() => setSendTarget(item)}><Send size={16} /></button>
                  <button className="icon-button small-icon-button" aria-label={`Modifier ${item.role} chez ${item.company}`} onClick={() => { setEditing(item); setError(""); setEditorOpen(true); }}><Settings2 size={16} /></button>
                  <button className="icon-button small-icon-button delete-action" aria-label={`Supprimer ${item.role} chez ${item.company}`} onClick={() => void remove(item)}><X size={16} /></button>
                </div></td>
              </tr>
            );})}</tbody>
          </table>
          <div className="application-cards">{sorted.map((item) => {
            const itemExpired = offerExpiryInfo(item).expired;
            return (
            <article className={`application-card ${itemExpired ? "application-card-expired" : ""}`} key={item.id}>
              <div className="application-card-top">
                <StatusBadge status={item.status} />
                <div className="card-score-stack">
                  <span className="score-pill">{item.matchScore === null ? "—" : `${item.matchScore}/100`}</span>
                  <RecommendationBadge recommendation={recommendationFor(item)} />
                </div>
              </div>
              {itemExpired && <span className="expired-tag">Expirée · limite {deadlineLabel(item)}</span>}
              <h2>{item.role}</h2><p>{item.company}{item.isDemo && <em className="example-tag">Exemple</em>}</p>
              <div className="application-card-meta"><span><MapPin size={14} />{item.location || "Lieu non précisé"}</span><span>{itemExpired ? "Cette offre ne peut plus aboutir" : item.followUpAt ? `${isFollowUpDue(item, today) ? "Relance à faire" : "Relance"} · ${formatDate(item.followUpAt)}` : "Prochaine étape à définir"}</span></div>
              <div className="application-card-actions">
                {!APPLIED_STATUSES.has(item.status) && <button className="button button-outline" title="Garder le brouillon, sans envoi" onClick={() => void keepDraft(item)}><FileText size={14} /> Garder le brouillon</button>}
                <button className="button button-primary" disabled={itemExpired} title={itemExpired ? "Offre expirée : envoi désactivé" : undefined} onClick={() => setSendTarget(item)}><Send size={14} /> Envoyer</button>
                <button className="button button-outline" onClick={() => { setEditing(item); setError(""); setEditorOpen(true); }}>Ouvrir le dossier</button>
                <button className="icon-button small-icon-button delete-action" aria-label={`Supprimer ${item.role} chez ${item.company}`} onClick={() => void remove(item)}><X size={16} /></button>
              </div>
            </article>
          );})}</div>
        </section>
      ) : (
        <EmptyState
          title={hasFilters ? "Aucun résultat avec ces filtres" : "Votre suivi commence ici"}
          description={hasFilters ? "Essayez une autre recherche ou retirez un filtre." : "Enregistrez une annonce réelle avec son lien source pour garder une trace fiable."}
          action={<button className="button button-primary" onClick={openNew}><Plus size={16} /> Ajouter une offre</button>}
        />
      )}
      {editorOpen && editing && (
        <ApplicationEditor
          initial={editing}
          busy={saving}
          error={error}
          onClose={() => setEditorOpen(false)}
          onSave={save}
        />
      )}
      {sendTarget && (
        <div className="modal-backdrop" role="presentation" onClick={() => setSendTarget(null)}>
          <div className="modal-card send-guide-modal" role="dialog" aria-modal="true" aria-label="Envoyer avec l’extension" onClick={(event) => event.stopPropagation()}>
            <button className="modal-close" type="button" aria-label="Fermer" onClick={() => setSendTarget(null)}><X size={17} /></button>
            <span className="panel-kicker">BOUTON D’ENVOI</span>
            <h2>Envoyer « {sendTarget.role} » chez {sendTarget.company}</h2>
            <p>L’envoi se fait sur le site de l’employeur avec l’extension. AUBAINE JOB ne transmet rien et n’envoie aucune candidature automatiquement.</p>
            <ol>
              <li>Ouvrez l’annonce sur le site employeur.</li>
              <li>Cliquez sur l’icône AUBAINE JOB puis « Remplir cette page ».</li>
              <li>Vérification automatique : ajoutez CV et consentements, cochez « J’ai relu ».</li>
              <li>Cliquez sur « Envoyer cette candidature » dans l’extension, puis vérifiez la confirmation du site.</li>
            </ol>
            <div className="extension-actions">
              {sendTarget.url && <a className="button button-primary" href={sendTarget.url} target="_blank" rel="noopener noreferrer" onClick={() => setSendTarget(null)}>Ouvrir l’offre <ArrowRight size={14} /></a>}
              <a className="button button-outline" href="/aubaine-job-extension.zip?v=1.1.4" download>Télécharger l’extension 1.1.4</a>
              <a className="button button-outline" href="/guide-aubaine-job.html#remplir" target="_blank" rel="noopener noreferrer">Guide étape par étape</a>
            </div>
            <p className="extension-guard"><ShieldCheck size={14} /> Accord explicite exigé pour chaque candidature. Aucun envoi en masse.</p>
          </div>
        </div>
      )}
      {cleanupOpen && (
        <div className="modal-backdrop" role="presentation" onClick={() => { if (!cleaning) setCleanupOpen(false); }}>
          <div className="modal-card expired-modal" role="dialog" aria-modal="true" aria-label="Supprimer les offres expirées" onClick={(event) => event.stopPropagation()}>
            <button className="modal-close" type="button" aria-label="Fermer" disabled={cleaning} onClick={() => setCleanupOpen(false)}><X size={17} /></button>
            <span className="panel-kicker">NETTOYAGE DU SUIVI</span>
            <h2>Supprimer {expired.length} offre{expired.length === 1 ? "" : "s"} expirée{expired.length === 1 ? "" : "s"} ?</h2>
            <p>Leur date limite est dépassée : elles ne peuvent plus aboutir. La suppression est définitive et retire ces dossiers du suivi. Les versions de CV déjà générées restent dans « Préparation ».</p>
            <ul className="expired-list">
              {expired.slice(0, 10).map((item) => (
                <li key={item.id}>
                  <div><strong>{item.role}</strong><span>{item.company}{item.location ? ` · ${item.location}` : ""}</span></div>
                  <em>Limite : {deadlineLabel(item)}</em>
                </li>
              ))}
              {expired.length > 10 && <li className="expired-list-more">… et {expired.length - 10} autre{expired.length - 10 === 1 ? "" : "s"} dossier{expired.length - 10 === 1 ? "" : "s"} expiré{expired.length - 10 === 1 ? "" : "s"}.</li>}
            </ul>
            <div className="extension-actions">
              <button className="button button-outline" type="button" disabled={cleaning} onClick={() => setCleanupOpen(false)}>Conserver</button>
              <button className="button button-primary" type="button" disabled={cleaning} onClick={() => void cleanExpired()}>{cleaning ? "Suppression…" : "Supprimer définitivement"}</button>
            </div>
            <p className="extension-guard"><ShieldCheck size={14} /> Aucune autre donnée n’est modifiée. Vous gardez la main.</p>
          </div>
        </div>
      )}
    </>
  );
}


function ApplicationEditor({
  initial,
  busy,
  error,
  onClose,
  onSave,
}: {
  initial: ApplicationRecord;
  busy: boolean;
  error: string;
  onClose: () => void;
  onSave: (record: ApplicationRecord) => Promise<void>;
}) {
  const [form, setForm] = useState(initial);
  const [closingAt, setClosingAt] = useState(() => offerDeadlineIso(initial));
  const [offerParsing, setOfferParsing] = useState(false);
  const [offerParseNotice, setOfferParseNotice] = useState("");
  const [offerParseError, setOfferParseError] = useState("");
  const factorKeys: (keyof Omit<MatchFactors, "disqualified">)[] = [
    "skills",
    "experience",
    "education",
    "location",
    "conditions",
    "careerFit",
  ];
  const factorLabels: Record<keyof Omit<MatchFactors, "disqualified">, string> = {
    skills: "Compétences professionnelles · 30 %",
    experience: "Expérience pertinente · 20 %",
    education: "Formation et qualifications · 15 %",
    location: "Localisation et mobilité · 15 %",
    conditions: "Conditions et rémunération · 10 %",
    careerFit: "Cohérence de carrière · 10 %",
  };
  const [factorValues, setFactorValues] = useState<Record<keyof Omit<MatchFactors, "disqualified">, string>>({
    skills: initial.matchFactors ? String(initial.matchFactors.skills) : "",
    experience: initial.matchFactors ? String(initial.matchFactors.experience) : "",
    education: initial.matchFactors ? String(initial.matchFactors.education) : "",
    location: initial.matchFactors ? String(initial.matchFactors.location) : "",
    conditions: initial.matchFactors ? String(initial.matchFactors.conditions) : "",
    careerFit: initial.matchFactors ? String(initial.matchFactors.careerFit) : "",
  });
  const [disqualifierReason, setDisqualifierReason] = useState(initial.disqualifierReason);
  const scoreReady = factorKeys.every((key) => factorValues[key] !== "");
  const isDisqualified = Boolean(disqualifierReason.trim());
  const readFactors = (): MatchFactors => ({
    skills: Number(factorValues.skills),
    experience: Number(factorValues.experience),
    education: Number(factorValues.education),
    location: Number(factorValues.location),
    conditions: Number(factorValues.conditions),
    careerFit: Number(factorValues.careerFit),
  });
  const calculatedScore = isDisqualified
    ? 0
    : scoreReady
    ? calculateMatchScore({ ...readFactors(), disqualified: isDisqualified })
      : null;
  const set = <K extends keyof ApplicationRecord>(key: K, value: ApplicationRecord[K]) =>
    setForm((current) => ({ ...current, [key]: value }));

  const fillFromDescription = async () => {
    const text = form.jobDescription.trim();
    if (text.length < 40) {
      setOfferParseError("Collez d’abord au moins 40 caractères de l’annonce dans la description.");
      setOfferParseNotice("");
      return;
    }
    setOfferParsing(true);
    setOfferParseError("");
    setOfferParseNotice("");
    try {
      const offer: OfferTextResult = await parseOfferFromText(text);
      setForm((current) => ({
        ...current,
        role: offer.title.trim() || current.role,
        company: offer.company.trim() || current.company,
        location: offer.location?.trim() || current.location,
        url: offer.url.trim() || current.url,
        source: offer.source.trim() || current.source,
        contractType: offer.contractType.trim() || current.contractType,
        workMode: offer.workMode.trim() || current.workMode,
        salary: offer.salary.trim() || current.salary,
        recruiterContact: offer.contactEmail?.trim() || current.recruiterContact,
        jobDescription: offer.description.trim() || current.jobDescription,
      }));
      setOfferParseNotice(
        `Champs remplis par ${offer.provider === "cloudflare" ? "Cloudflare AI" : "Gemini"}${offer.contactEmail ? " · e-mail de contact détecté" : ""}. Vérifiez chaque information avant d’enregistrer.`,
      );
    } catch (failure) {
      setOfferParseError(failure instanceof Error ? failure.message : "Remplissage automatique impossible.");
    } finally {
      setOfferParsing(false);
    }
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const matchFactors = scoreReady
      ? { ...readFactors(), disqualified: isDisqualified }
      : null;
    void onSave({
      ...form,
      company: form.company.trim(),
      role: form.role.trim(),
      notes: writeDeadlineToNotes(form.notes, closingAt),
      matchScore: calculatedScore,
      matchFactors: matchFactors ? { ...matchFactors, disqualified: isDisqualified } : null,
      disqualifierReason: disqualifierReason.trim(),
      isDemo: false,
    });
  };

  return (
    <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="editor-panel" role="dialog" aria-modal="true" aria-labelledby="editor-title">
        <div className="editor-header">
          <div><span className="panel-kicker">DOSSIER DE CANDIDATURE</span><h2 id="editor-title">{initial.createdAt === initial.updatedAt && !initial.company ? "Ajouter une offre" : "Modifier le dossier"}</h2></div>
          <button className="icon-button" aria-label="Fermer" onClick={onClose}><X size={20} /></button>
        </div>
        {error && <div className="inline-error" role="alert">{error}</div>}
        <form className="editor-form" onSubmit={submit}>
          <div className="form-grid">
            <Field label="Intitulé du poste" required><input autoFocus required value={form.role} onChange={(event) => set("role", event.target.value)} /></Field>
            <Field label="Entreprise" required><input required value={form.company} onChange={(event) => set("company", event.target.value)} /></Field>
            <Field label="Ville / pays"><input value={form.location} onChange={(event) => set("location", event.target.value)} /></Field>
            <Field label="Source de l’annonce"><input placeholder="Ex. site officiel, APEC…" value={form.source} onChange={(event) => set("source", event.target.value)} /></Field>
            <Field label="Lien direct"><input type="url" placeholder="https://" value={form.url} onChange={(event) => set("url", event.target.value)} /></Field>
            <Field label="Date de publication"><input type="date" value={form.publishedAt} onChange={(event) => set("publishedAt", event.target.value)} /></Field>
            <Field label="Date limite / clôture"><input type="date" value={closingAt} onChange={(event) => setClosingAt(event.target.value)} /></Field>
            <Field label="Type de contrat"><input placeholder="CDI, CDD, Stage…" value={form.contractType} onChange={(event) => set("contractType", event.target.value)} /></Field>
            <Field label="Modalité"><input placeholder="Présentiel, hybride…" value={form.workMode} onChange={(event) => set("workMode", event.target.value)} /></Field>
            <Field label="Salaire indiqué"><input value={form.salary} onChange={(event) => set("salary", event.target.value)} /></Field>
            <Field label="Statut"><select value={form.status} onChange={(event) => set("status", event.target.value as ApplicationStatus)}>{Object.entries(STATUS_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></Field>
            <Field label="Date de candidature"><input type="date" value={form.appliedAt} onChange={(event) => set("appliedAt", event.target.value)} /></Field>
            <Field label="Version du CV"><input placeholder="Ex. CV gestion de projet · nov. 2026" value={form.cvVersion} onChange={(event) => set("cvVersion", event.target.value)} /></Field>
            <Field label="Contact recruteur"><input value={form.recruiterContact} onChange={(event) => set("recruiterContact", event.target.value)} /></Field>
            <Field label="Date de relance"><input type="date" value={form.followUpAt} onChange={(event) => set("followUpAt", event.target.value)} /></Field>
          </div>
          <fieldset className="score-editor">
            <legend>Évaluer la compatibilité</legend>
            <p>Attribuez une part de correspondance à chaque critère. Une incompatibilité obligatoire met le score à zéro.</p>
            <div className="score-factor-grid">{factorKeys.map((key) => (
              <label className="field" key={key}>
                <span>{factorLabels[key]}</span>
                <select value={factorValues[key]} onChange={(event) => setFactorValues((current) => ({ ...current, [key]: event.target.value }))}>
                  <option value="">À évaluer</option>
                  <option value="0">0 % · aucun élément vérifié</option>
                  <option value="0.25">25 % · faible</option>
                  <option value="0.5">50 % · partiel</option>
                  <option value="0.75">75 % · bon</option>
                  <option value="1">100 % · complet</option>
                </select>
              </label>
            ))}</div>
            <Field label="Critère éliminatoire (facultatif)"><input value={disqualifierReason} onChange={(event) => setDisqualifierReason(event.target.value)} placeholder="Ex. permis obligatoire manquant" /></Field>
            <div className="score-result"><span>Score estimé par la grille</span><strong>{calculatedScore === null ? "À évaluer" : `${calculatedScore}/100`}</strong>{isDisqualified && <small>Élimination : {disqualifierReason}</small>}</div>
          </fieldset>
          <Field label="Notes de suivi"><textarea rows={3} value={form.notes} onChange={(event) => set("notes", event.target.value)} /></Field>
          <Field label="Description de l’offre (pour l’adaptation du CV)">
            <textarea
              rows={7}
              value={form.jobDescription}
              onChange={(event) => set("jobDescription", event.target.value)}
              placeholder="Collez ici le texte de l’annonce : missions, compétences attendues, profil recherché. Il sert uniquement à adapter votre CV et votre lettre."
            />
          </Field>
          <div className="offer-parse-bar">
            <button className="button button-outline" type="button" disabled={offerParsing} onClick={() => void fillFromDescription()}>
              {offerParsing ? "Remplissage IA…" : "Remplir les champs avec l’IA"}
            </button>
            {offerParseNotice && <p className="cv-notice" role="status">{offerParseNotice}</p>}
            {offerParseError && <p className="inline-error" role="alert">{offerParseError}</p>}
          </div>
          <div className="editor-footer">
            <p><ShieldCheck size={15} /> L’enregistrement ne transmet aucune donnée à l’entreprise.</p>
            <div><button type="button" className="button button-outline" onClick={onClose}>Annuler</button><button className="button button-primary" disabled={busy}>{busy ? "Enregistrement…" : "Enregistrer"}</button></div>
          </div>
        </form>
      </section>
    </div>
  );
}

