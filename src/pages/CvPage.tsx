import { useState } from "react";
import { ArrowDownToLine, Files, ShieldCheck, Sparkles, Star, Trash2 } from "lucide-react";
import { type CvDocument, type MasterProfile } from "../types";

import { downloadBlob } from "../lib/report";
import { importCvWithAi, readCvFile } from "../lib/cv-import";






import { PageHeading, formatDate } from "../components/ui";
import { AiWritingAudit } from "../components/AiWritingAudit";
import { useI18n } from "../lib/i18n";


export function CvPage({
  documents,
  profile,
  onImport,
  onSave,
  onDelete,
}: {
  documents: CvDocument[];
  profile: MasterProfile;
  onImport: (document: CvDocument, profile: MasterProfile) => Promise<void>;
  onSave: (document: CvDocument) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}) {
  const { t: tr } = useI18n();
  const [file, setFile] = useState<File | null>(null);
  const [pasted, setPasted] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [result, setResult] = useState<{ profile: MasterProfile; cvText: string; fileName: string } | null>(null);
  const [replaceExisting, setReplaceExisting] = useState(false);

  const analyse = async () => {
    setBusy(true);
    setError("");
    setNotice("");
    setResult(null);
    try {
      const payload = file ? await readCvFile(file) : null;
      if (!file && pasted.trim().length < 20) {
        throw new Error("Importez un fichier ou collez le texte de votre CV.");
      }
      const imported = await importCvWithAi(
        payload ?? { kind: "text", text: pasted.trim().slice(0, 60_000), fileName: "CV collé" },
      );
      setResult({
        profile: imported.profile,
        cvText: imported.cvText,
        fileName: file?.name ?? "CV collé",
      });
      setNotice(`CV analysé par ${imported.provider === "cloudflare" ? "Cloudflare AI" : "Gemini"}. Vérifiez les informations avant de les enregistrer.`);
    } catch (analyseError) {
      setError(analyseError instanceof Error ? analyseError.message : "Analyse du CV impossible.");
    } finally {
      setBusy(false);
    }
  };

  const confirmImport = async () => {
    if (!result) return;
    setBusy(true);
    setError("");
    try {
      const merged = { ...profile } as MasterProfile;
      for (const key of Object.keys(result.profile) as (keyof MasterProfile)[]) {
        const incoming = result.profile[key]?.trim();
        if (incoming && (replaceExisting || !merged[key].trim())) merged[key] = incoming;
      }
      const now = new Date().toISOString();
      const document: CvDocument = {
        id: crypto.randomUUID(),
        name: result.fileName,
        sourceText: result.cvText,
        isPrimary: documents.length === 0 || !documents.some((item) => item.isPrimary),
        createdAt: now,
        updatedAt: now,
      };
      await onImport(document, merged);
      setResult(null);
      setFile(null);
      setPasted("");
      setNotice("CV enregistré. Votre profil a été complété avec les informations extraites.");
    } catch (importError) {
      setError(importError instanceof Error ? importError.message : "Enregistrement du CV impossible.");
    } finally {
      setBusy(false);
    }
  };

  const setPrimary = async (document: CvDocument) => {
    setBusy(true);
    setError("");
    try {
      await onSave({ ...document, isPrimary: true });
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Mise à jour impossible.");
    } finally {
      setBusy(false);
    }
  };

  const downloadText = (document: CvDocument) => {
    downloadBlob(new Blob([document.sourceText], { type: "text/plain;charset=utf-8" }), `${document.name.replace(/\.[^.]+$/, "")}.txt`);
  };

  return (
    <>
      <PageHeading
        title={tr("cvs.title")}
        description={tr("cvs.description")}
      />
      <div className="cv-layout">
        <section className="cv-import-card">
          <div className="form-section-heading">
            <div>
              <h2>Importer un CV</h2>
              <p>PDF, DOCX ou TXT · 6 Mo maximum pour un PDF.</p>
            </div>
            <Files size={20} />
          </div>
          <div className="cv-drop">
            <label htmlFor="cv-file"><strong>Choisir un fichier</strong><span>PDF, Word (.docx) ou texte</span></label>
            <input
              id="cv-file"
              type="file"
              accept=".pdf,.docx,.txt,.md,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
              onChange={(event) => {
                setFile(event.target.files?.[0] ?? null);
                setResult(null);
                setError("");
              }}
            />
          </div>
          <details className="cv-paste">
            <summary>Ou coller le texte du CV</summary>
            <textarea
              rows={8}
              aria-label="Contenu du CV à coller"
              value={pasted}
              onChange={(event) => {
                setPasted(event.target.value);
                setResult(null);
              }}
              placeholder="Collez ici le contenu de votre CV…"
            />
          </details>
          <div className="extension-actions">
            <button className="button button-primary" type="button" disabled={busy || (!file && pasted.trim().length < 20)} onClick={() => void analyse()}>
              <Sparkles size={15} /> {busy ? "Analyse en cours…" : "Analyser avec l’IA"}
            </button>
            <span className="extension-version">L’IA ne crée aucune expérience : elle reprend uniquement votre CV.</span>
          </div>
          {error && <div className="inline-error" role="alert">{error}</div>}
          {notice && <p className="cv-notice" role="status">{notice}</p>}
          {result && (
            <div className="cv-result">
              <h3>Informations détectées</h3>
              <div className="cv-result-grid">
                <span><strong>Nom</strong>{result.profile.fullName || "—"}</span>
                <span><strong>Titre</strong>{result.profile.headline || "—"}</span>
                <span><strong>E-mail</strong>{result.profile.email || "—"}</span>
                <span><strong>Téléphone</strong>{result.profile.phone || "—"}</span>
                <span><strong>Ville</strong>{[result.profile.city, result.profile.country].filter(Boolean).join(", ") || "—"}</span>
                <span><strong>Compétences</strong>{result.profile.skills || "—"}</span>
                <span><strong>Diplômes</strong>{result.profile.education || "—"}</span>
                <span><strong>Certificats</strong>{result.profile.certifications || "—"}</span>
                <span><strong>Autres qualifications</strong>{result.profile.otherQualifications || "—"}</span>
              </div>
              <details>
                <summary>Voir l’expérience extraite</summary>
                <pre>{result.profile.experience || "Aucune expérience détectée."}</pre>
              </details>
              <AiWritingAudit compact text={[
                result.profile.headline, result.profile.summary, result.profile.experience,
                result.profile.education, result.profile.certifications,
                result.profile.otherQualifications, result.profile.skills,
                result.profile.languages, result.profile.achievements,
              ].filter(Boolean).join("\n")} />
              <label className="cv-replace">
                <input type="checkbox" checked={replaceExisting} onChange={(event) => setReplaceExisting(event.target.checked)} />
                Remplacer aussi les champs déjà remplis dans mon profil
              </label>
              <button className="button button-primary" type="button" disabled={busy} onClick={() => void confirmImport()}>
                Enregistrer le CV et compléter mon profil
              </button>
            </div>
          )}
        </section>
        <aside className="cv-guide">
          <span className="panel-kicker">COMMENT ÇA MARCHE</span>
          <h2>Un CV, toutes vos candidatures</h2>
          <ol>
            <li><span>1</span>Importez votre CV actuel.</li>
            <li><span>2</span>L’IA structure votre parcours sans rien inventer.</li>
            <li><span>3</span>Dans Préparation, adaptez le CV et la lettre à chaque offre.</li>
            <li><span>4</span>Relisez, exportez en Word et postulez vous-même.</li>
          </ol>
          <div className="approval-reminder"><ShieldCheck size={17} /><span>Votre CV reste privé. Il n’est jamais envoyé à une entreprise sans votre action.</span></div>
        </aside>
      </div>
      <section className="cv-list-section">
        <div className="section-title-row">
          <div><h2>Mes CVs enregistrés</h2><p>{documents.length} document{documents.length === 1 ? "" : "s"} · le CV principal sert aux adaptations.</p></div>
        </div>
        {documents.length === 0 ? (
          <div className="report-empty"><Files size={22} /><p>Aucun CV importé pour le moment.</p></div>
        ) : (
          <div className="cv-list">
            {documents.map((document) => (
              <article className={`cv-item ${document.isPrimary ? "cv-item-primary" : ""}`} key={document.id}>
                <div className="cv-item-head">
                  <div>
                    <strong>{document.name || "CV importé"}</strong>
                    <span>Importé le {formatDate(document.createdAt.slice(0, 10))} · {document.sourceText.length.toLocaleString("fr")} caractères</span>
                  </div>
                  {document.isPrimary && <span className="cv-primary-badge"><Star size={12} /> Principal</span>}
                </div>
                <details className="cv-item-preview">
                  <summary>Aperçu du texte</summary>
                  <pre>{document.sourceText.slice(0, 2500)}{document.sourceText.length > 2500 ? "…" : ""}</pre>
                </details>
                <div className="cv-item-actions">
                  {!document.isPrimary && <button className="button button-outline" type="button" disabled={busy} onClick={() => void setPrimary(document)}>Définir comme principal</button>}
                  <button className="button button-outline" type="button" onClick={() => downloadText(document)}><ArrowDownToLine size={14} /> Texte</button>
                  <button className="button button-outline cv-delete" type="button" disabled={busy} onClick={() => { if (window.confirm(`Supprimer « ${document.name} » ?`)) void onDelete(document.id); }}><Trash2 size={14} /> Supprimer</button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </>
  );
}

