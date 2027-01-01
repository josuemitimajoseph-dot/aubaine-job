import { useEffect, useState, type FormEvent } from "react";
import { ArrowDownToLine, ArrowRight, BriefcaseBusiness, Check, ClipboardList, FileText, Files, Mail, Plus, Send, ShieldCheck, Sparkles, Trash2, UserRound, X } from "lucide-react";
import { type ApplicationRecord, type CvAdaptation, type CvDocument, type MasterProfile, type PreparationKind, type PreparationKit } from "../types";
import { createDocxCv, downloadBlob } from "../lib/report";
import { adaptCvWithAi, extractOfferFromPdf, importOfferFromUrl, parseOfferFromText, prepareWithAi, readOfferPdf, type ImportedOfferResult } from "../lib/cv-import";
import {
  buildApplicationDossier,
  createApplicationDossierDocx,
  createApplicationDossierZip,
  type ApplicationDossier,
} from "../lib/application-dossier";
import { duplicateOfferMessage, findDuplicateOffer } from "../lib/offer-duplicate";
import { createAtsPack, createAtsZip } from "../lib/ats-export";
import { Field, PageHeading } from "../components/ui";
import { AiWritingAudit } from "../components/AiWritingAudit";
import { cleanProse } from "../lib/ai-writing";
import { useI18n } from "../lib/i18n";
import { blankApplication } from "../lib/application-record";

export function PreparationPage({
  applications,
  profile,
  cvDocuments,
  cvAdaptations,
  onSave,
  onSaveAdaptation,
  onDeleteAdaptation,
}: {
  applications: ApplicationRecord[];
  profile: MasterProfile;
  cvDocuments: CvDocument[];
  cvAdaptations: CvAdaptation[];
  onSave: (record: ApplicationRecord) => Promise<void>;
  onSaveAdaptation: (adaptation: CvAdaptation) => Promise<CvAdaptation>;
  onDeleteAdaptation: (id: string) => Promise<void>;
}) {
  const { t } = useI18n();
  const eligible = applications.filter((item) => !["closed", "rejected"].includes(item.status));
  const primaryCv = cvDocuments.find((item) => item.isPrimary) ?? cvDocuments[0] ?? null;
  const [selectedId, setSelectedId] = useState(eligible[0]?.id ?? "");
  const [draft, setDraft] = useState<ApplicationRecord | null>(eligible[0] ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [adapting, setAdapting] = useState(false);
  const [adaptError, setAdaptError] = useState("");
  const [adaptNotice, setAdaptNotice] = useState("");
  const [preview, setPreview] = useState<CvAdaptation | null>(null);
  const [preparingAll, setPreparingAll] = useState(false);
  const [prepareMessage, setPrepareMessage] = useState("");
  const [atsBusy, setAtsBusy] = useState(false);
  const [atsMessage, setAtsMessage] = useState("");
  const [sendGuideOpen, setSendGuideOpen] = useState(false);
  const [quickOpen, setQuickOpen] = useState(false);
  const [quickBusy, setQuickBusy] = useState(false);
  const [quickError, setQuickError] = useState("");
  const [quick, setQuick] = useState({ company: "", role: "", location: "", url: "", recruiterContact: "", jobDescription: "" });
  const [quickImport, setQuickImport] = useState<"url" | "pdf" | "text" | null>(null);
  const [quickNotice, setQuickNotice] = useState("");
  const [prepKind, setPrepKind] = useState<PreparationKind | null>(null);
  const [prepError, setPrepError] = useState("");
  const [prepNotice, setPrepNotice] = useState("");
  useEffect(() => {
    const selected = eligible.find((item) => item.id === selectedId) ?? eligible[0] ?? null;
    setDraft(selected);
    if (selected) setSelectedId(selected.id);
  }, [applications, selectedId]);
  useEffect(() => {
    setPreview(null);
    setAdaptError("");
    setAdaptNotice("");
    setPrepError("");
    setPrepNotice("");
  }, [selectedId]);
  const savedAdaptation = draft
    ? cvAdaptations.find((item) => item.applicationId === draft.id) ?? null
    : null;
  const shown = preview ?? savedAdaptation;
  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!draft) return;
    setBusy(true);
    setError("");
    try {
      await onSave(draft);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Le brouillon n’a pas pu être enregistré.");
    } finally {
      setBusy(false);
    }
  };

  /** Ajoute une offre à préparer depuis cet espace (sans envoi). */
  const addOfferToPrepare = async (event: FormEvent) => {
    event.preventDefault();
    if (!quick.role.trim() || !quick.company.trim()) {
      setQuickError("Indiquez au moins l’entreprise et le poste visé.");
      return;
    }
    const duplicate = findDuplicateOffer(applications, {
      company: quick.company.trim(),
      role: quick.role.trim(),
      url: quick.url.trim(),
    });
    if (duplicate) {
      setQuickError(duplicateOfferMessage(duplicate));
      return;
    }
    setQuickBusy(true);
    setQuickError("");
    try {
      const now = new Date().toISOString();
      const record: ApplicationRecord = {
        ...blankApplication(),
        company: quick.company.trim(),
        role: quick.role.trim(),
        location: quick.location.trim(),
        url: quick.url.trim(),
        source: "Ajout manuel",
        recruiterContact: quick.recruiterContact.trim(),
        jobDescription: quick.jobDescription.trim(),
        status: "discovered",
        createdAt: now,
        updatedAt: now,
      };
      await onSave(record);
      setSelectedId(record.id);
      setDraft(record);
      setQuick({ company: "", role: "", location: "", url: "", recruiterContact: "", jobDescription: "" });
      setQuickOpen(false);
    } catch (saveFailure) {
      setQuickError(saveFailure instanceof Error ? saveFailure.message : "L’offre n’a pas pu être ajoutée.");
    } finally {
      setQuickBusy(false);
    }
  };

  /** Remplit le formulaire rapide à partir d'une offre importée (lien ou PDF). */
  const applyImportedOffer = (offer: ImportedOfferResult) => {
    setQuick((current) => ({
      company: offer.company.trim() || current.company,
      role: offer.title.trim() || current.role,
      location: offer.location?.trim() || current.location,
      url: offer.url.trim() || current.url,
      recruiterContact: offer.contactEmail?.trim() || current.recruiterContact,
      jobDescription: offer.description.trim() || current.jobDescription,
    }));
    setQuickNotice(
      offer.warning
        ? "Offre partiellement lue : complétez la description si besoin."
        : offer.contactEmail?.trim()
          ? "Offre importée avec l’e-mail de contact détecté : vérifiez les champs puis cliquez sur « Ajouter à préparer »."
          : "Offre importée : vérifiez les champs puis cliquez sur « Ajouter à préparer ».",
    );
  };

  /** Importe l'offre depuis un lien externe (ex. page de recrutement). */
  const importOfferFromLink = async () => {
    const url = quick.url.trim();
    if (!url) {
      setQuickError("Collez d’abord le lien de l’offre dans le champ « Lien de l’offre ».");
      return;
    }
    setQuickImport("url");
    setQuickError("");
    setQuickNotice("");
    try {
      const offer = await importOfferFromUrl(url);
      applyImportedOffer(offer);
    } catch (importFailure) {
      setQuickError(importFailure instanceof Error ? importFailure.message : "Lecture du lien impossible.");
    } finally {
      setQuickImport(null);
    }
  };

  /** Importe l'offre depuis un fichier PDF (lecture IA du document). */
  const importOfferFromPdfFile = async (file: File | null | undefined) => {
    if (!file) return;
    setQuickImport("pdf");
    setQuickError("");
    setQuickNotice("");
    try {
      const base64 = await readOfferPdf(file);
      const offer = await extractOfferFromPdf(base64);
      applyImportedOffer({ ...offer, url: offer.url || quick.url });
    } catch (importFailure) {
      setQuickError(importFailure instanceof Error ? importFailure.message : "Lecture du PDF impossible.");
    } finally {
      setQuickImport(null);
    }
  };

  const fillQuickFromText = async () => {
    const text = quick.jobDescription.trim();
    if (text.length < 40) {
      setQuickError("Collez d’abord au moins 40 caractères de l’annonce dans la description.");
      setQuickNotice("");
      return;
    }
    setQuickImport("text");
    setQuickError("");
    setQuickNotice("");
    try {
      const offer = await parseOfferFromText(text);
      applyImportedOffer(offer);
      setQuickNotice(
        `Champs remplis par ${offer.provider === "cloudflare" ? "Cloudflare AI" : "Gemini"}. Vérifiez puis cliquez sur « Ajouter à préparer ».`,
      );
    } catch (importFailure) {
      setQuickError(importFailure instanceof Error ? importFailure.message : "Remplissage automatique impossible.");
    } finally {
      setQuickImport(null);
    }
  };

  const adapt = async () => {
    if (!draft) return;
    if (!primaryCv) {
      setAdaptError("Importez d’abord votre CV dans « Mes CVs » pour pouvoir l’adapter.");
      return;
    }
    if (draft.jobDescription.trim().length < 40 && draft.notes.trim().length < 40) {
      setAdaptError("Ajoutez la description de l’offre dans le dossier : elle sert de base à l’adaptation.");
      return;
    }
    setAdapting(true);
    setAdaptError("");
    setAdaptNotice("");
    try {
      const result = await adaptCvWithAi({
        profile: {
          fullName: profile.fullName,
          email: profile.email,
          phone: profile.phone,
          city: profile.city,
          country: profile.country,
          headline: profile.headline,
          summary: profile.summary,
          experience: profile.experience,
          education: profile.education,
          certifications: profile.certifications,
          otherQualifications: profile.otherQualifications,
          skills: profile.skills,
          languages: profile.languages,
          achievements: profile.achievements,
        },
        cvText: primaryCv.sourceText,
        job: {
          title: draft.role,
          company: draft.company,
          location: draft.location,
          url: draft.url,
          description: draft.jobDescription,
          notes: draft.notes,
        },
      });
      const now = new Date().toISOString();
      setPreview({
        id: savedAdaptation?.id ?? crypto.randomUUID(),
        applicationId: draft.id,
        headline: result.headline,
        summary: result.summary,
        skills: result.skills,
        experience: result.experience,
        education: result.education,
        coverLetter: result.coverLetter,
        interviewQuestions: result.interviewQuestions,
        preparation: savedAdaptation?.preparation,
        createdAt: savedAdaptation?.createdAt ?? now,
        updatedAt: now,
      });
      setAdaptNotice(
        result.provider === "profil vérifié"
          ? "L’IA était momentanément indisponible : une adaptation de secours a été construite uniquement à partir de votre CV et de votre profil vérifiés. Relisez chaque ligne avant de l’utiliser."
          : `Adaptation générée par ${result.provider === "cloudflare" ? "Cloudflare AI" : "Gemini"}. Relisez chaque ligne : l’IA ne crée aucune expérience.`,
      );
    } catch (adaptFailure) {
      setAdaptError(adaptFailure instanceof Error ? adaptFailure.message : "L’adaptation du CV a échoué.");
    } finally {
      setAdapting(false);
    }
  };

  /**
   * Préparation complète : humanisation des documents préparés, préparation
   * à l'entretien ou préparation aux tests d'embauche. Aucun envoi.
   */
  const runPreparation = async (kind: PreparationKind) => {
    if (!draft || !shown) return;
    if (kind === "humanize" && !shown.summary.trim() && !shown.coverLetter.trim()) {
      setPrepError("Générez d’abord une version adaptée du CV : c’est elle qui sera humanisée.");
      return;
    }
    if (kind !== "humanize" && draft.jobDescription.trim().length < 40 && draft.notes.trim().length < 40) {
      setPrepError("Ajoutez la description de l’offre dans le dossier : elle sert de base à la préparation.");
      return;
    }
    setPrepKind(kind);
    setPrepError("");
    setPrepNotice("");
    try {
      const result = await prepareWithAi({
        kind,
        profile: {
          fullName: profile.fullName,
          email: profile.email,
          phone: profile.phone,
          city: profile.city,
          country: profile.country,
          headline: profile.headline,
          summary: profile.summary,
          experience: profile.experience,
          education: profile.education,
          certifications: profile.certifications,
          otherQualifications: profile.otherQualifications,
          skills: profile.skills,
          languages: profile.languages,
          achievements: profile.achievements,
        },
        cvText: primaryCv?.sourceText ?? "",
        job: {
          title: draft.role,
          company: draft.company,
          location: draft.location,
          url: draft.url,
          description: draft.jobDescription,
          notes: draft.notes,
        },
        current: kind === "humanize"
          ? { summary: shown.summary, coverLetter: shown.coverLetter }
          : undefined,
      });
      const now = new Date().toISOString();
      const preparation: PreparationKit = { ...shown.preparation, updatedAt: now };
      if (result.kind === "humanize") {
        preparation.humanized = { summary: result.summary, coverLetter: result.coverLetter };
      } else if (result.kind === "interview") {
        preparation.interview = { pitch: result.pitch, qa: result.qa, questionsToAsk: result.questionsToAsk };
      } else {
        preparation.hiringTest = { tests: result.tests, tips: result.tips };
      }
      const updated: CvAdaptation = { ...shown, preparation, updatedAt: now };
      setPreview(updated);
      if (savedAdaptation) {
        try {
          const saved = await onSaveAdaptation(updated);
          setPreview(saved);
          setPrepNotice(
            kind === "humanize"
              ? "Documents humanisés et enregistrés. Relisez-les : aucun fait n’a été modifié."
              : kind === "interview"
                ? "Préparation à l’entretien enregistrée. Entraînez-vous avec le pitch et les questions."
                : "Préparation aux tests d’embauche enregistrée. Entraînez-vous avec les exemples fournis.",
          );
          return;
        } catch {
          // Non enregistré : le kit reste en aperçu, l’utilisateur peut sauvegarder.
        }
      }
      setPrepNotice(
        "Préparation générée (aperçu). Cliquez sur « Enregistrer cette version » pour la conserver. Aucune candidature n’a été envoyée.",
      );
    } catch (prepFailure) {
      setPrepError(prepFailure instanceof Error ? prepFailure.message : "La préparation a échoué. Réessayez.");
    } finally {
      setPrepKind(null);
    }
  };

  const prepareAll = async () => {
    const profileText = [
      profile.headline, profile.summary, profile.experience, profile.education,
      profile.certifications, profile.otherQualifications, profile.skills,
      profile.languages, profile.achievements,
    ].filter(Boolean).join("\n");
    const cvText = primaryCv?.sourceText || profileText;
    if (cvText.trim().length < 20) {
      setAdaptError("Complétez votre profil maître ou importez un CV pour préparer les dossiers.");
      return;
    }
    const preparedIds = new Set(cvAdaptations.map((item) => item.applicationId));
    const targets = eligible
      .filter((item) => item.jobDescription.trim().length >= 40 || item.notes.trim().length >= 40)
      .filter((item) => !preparedIds.has(item.id))
      .slice(0, 12);
    if (!targets.length) {
      setAdaptError("Aucun dossier ne contient assez de description d’offre pour être préparé.");
      return;
    }
    setPreparingAll(true);
    setAdaptError("");
    setPrepareMessage(`Préparation en cours : 0/${targets.length}…`);
    let done = 0;
    let failed = 0;
    for (const item of targets) {
      try {
        const result = await adaptCvWithAi({
          profile: {
            fullName: profile.fullName, email: profile.email, phone: profile.phone,
            city: profile.city, country: profile.country, headline: profile.headline,
            summary: profile.summary, experience: profile.experience, education: profile.education,
            certifications: profile.certifications, otherQualifications: profile.otherQualifications,
            skills: profile.skills, languages: profile.languages, achievements: profile.achievements,
          },
          cvText,
          job: {
            title: item.role, company: item.company, location: item.location,
            url: item.url, description: item.jobDescription, notes: item.notes,
          },
        });
        const now = new Date().toISOString();
        const existing = cvAdaptations.find((entry) => entry.applicationId === item.id);
        const saved = await onSaveAdaptation({
          id: existing?.id ?? crypto.randomUUID(),
          applicationId: item.id,
          headline: result.headline,
          summary: result.summary,
          skills: result.skills,
          experience: result.experience,
          education: result.education,
          coverLetter: result.coverLetter,
          interviewQuestions: result.interviewQuestions,
          preparation: existing?.preparation,
          createdAt: existing?.createdAt ?? now,
          updatedAt: now,
        });
        await onSave({
          ...item,
          status: "prepared",
          coverLetter: saved.coverLetter,
          jobDescription: item.jobDescription || `Description à vérifier sur ${item.url || "le site source"}.`,
          updatedAt: now,
        });
        done += 1;
      } catch {
        failed += 1;
      }
      setPrepareMessage(`Préparation en cours : ${done + failed}/${targets.length}…`);
    }
    const nowPreparedIds = new Set([...preparedIds, ...targets.map((item) => item.id)]);
    const remaining = eligible.filter((item) => {
      const hasDescription = item.jobDescription.trim().length >= 40 || item.notes.trim().length >= 40;
      return hasDescription && !nowPreparedIds.has(item.id);
    }).length;
    setPrepareMessage(`${done} dossier${done === 1 ? "" : "s"} préparé${done === 1 ? "" : "s"}${failed ? ` · ${failed} échec${failed === 1 ? "" : "s"}` : ""}. ${remaining ? `${remaining} en attente — relancez pour continuer.` : "Tous les dossiers préparables sont traités."} Aucune candidature n’a été envoyée.`);
    setPreparingAll(false);
  };

  const exportAtsOne = async (adaptation: CvAdaptation) => {
    if (!draft) return;
    setAtsBusy(true);
    setAtsMessage("");
    try {
      const { zip, fileName } = await createAtsPack(draft, adaptation, profile);
      downloadBlob(zip, fileName);
      setAtsMessage(`Dossier ATS exporté : ${fileName}`);
    } catch (error) {
      setAtsMessage(error instanceof Error ? error.message : "Export ATS impossible.");
    } finally {
      setAtsBusy(false);
    }
  };

  const exportAtsAll = async () => {
    const entries = cvAdaptations
      .filter((adaptation) => eligible.some((item) => item.id === adaptation.applicationId))
      .slice(0, 24)
      .map((adaptation) => ({
        adaptation,
        application: eligible.find((item) => item.id === adaptation.applicationId)!,
      }));
    if (!entries.length) {
      setAtsMessage("Aucune version adaptée à exporter. Préparez d’abord les dossiers.");
      return;
    }
    setAtsBusy(true);
    setAtsMessage("Génération des dossiers ATS en cours…");
    try {
      const { blob, fileName, count } = await createAtsZip(entries, profile);
      downloadBlob(blob, fileName);
      setAtsMessage(`${count} dossiers ATS exportés dans ${fileName}. Relisez-les avant tout envoi.`);
    } catch (error) {
      setAtsMessage(error instanceof Error ? error.message : "Export ATS impossible.");
    } finally {
      setAtsBusy(false);
    }
  };

  const persistAdaptation = async (adaptation: CvAdaptation) => {
    setAdapting(true);
    setAdaptError("");
    try {
      const saved = await onSaveAdaptation(adaptation);
      setPreview(saved);
      setAdaptNotice("Version adaptée enregistrée pour ce dossier.");
    } catch (saveFailure) {
      setAdaptError(saveFailure instanceof Error ? saveFailure.message : "Enregistrement impossible.");
    } finally {
      setAdapting(false);
    }
  };

  const removeAdaptation = async (adaptation: CvAdaptation) => {
    if (!window.confirm("Supprimer cette version adaptée du CV ?")) return;
    setAdapting(true);
    setAdaptError("");
    try {
      await onDeleteAdaptation(adaptation.id);
      setPreview(null);
      setAdaptNotice("Version adaptée supprimée.");
    } catch (deleteFailure) {
      setAdaptError(deleteFailure instanceof Error ? deleteFailure.message : "Suppression impossible.");
    } finally {
      setAdapting(false);
    }
  };

  const useLetter = (adaptation: CvAdaptation) => {
    if (!draft) return;
    setDraft({ ...draft, coverLetter: adaptation.coverLetter });
    setAdaptNotice("Lettre reprise dans le brouillon. Enregistrez le brouillon pour la conserver.");
  };

  const exportWord = async (adaptation: CvAdaptation) => {
    setAdaptError("");
    try {
      const blob = await createDocxCv({
        fullName: profile.fullName,
        headline: adaptation.headline || profile.headline,
        email: profile.email,
        phone: profile.phone,
        city: profile.city,
        country: profile.country,
        summary: adaptation.summary,
        skills: adaptation.skills,
        experience: adaptation.experience,
        education: adaptation.education,
        certifications: profile.certifications,
        otherQualifications: profile.otherQualifications,
        languages: profile.languages,
        achievements: profile.achievements,
      });
      const company = (draft?.company || "candidature").replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "");
      downloadBlob(blob, `CV-${company || "candidature"}.docx`);
    } catch (exportFailure) {
      setAdaptError(exportFailure instanceof Error ? exportFailure.message : "Export Word impossible.");
    }
  };

  return (
    <>
      <PageHeading
        title={t("preparation.title")}
        description={t("preparation.description")}
        action={<button className="button button-primary" type="button" onClick={() => { setQuickOpen((open) => !open); setQuickError(""); }}><Plus size={17} /> Ajouter une offre</button>}
      />
      <div className="send-guide-callout">
        <div>
          <strong>Où se trouve le bouton « Envoyer » ?</strong>
          <p>Il n’y a pas d’envoi depuis cet espace. Ouvrez l’offre sur le site de l’employeur, remplissez le formulaire avec l’extension Chrome/Edge, cochez « J’ai relu » puis cliquez sur « Envoyer cette candidature » dans la fenêtre de l’extension.</p>
        </div>
        <div className="send-guide-actions">
          <a className="button button-primary" href="/aubaine-job-extension.zip?v=1.1.4" download>Télécharger l’extension</a>
          <a className="button button-outline" href="/guide-aubaine-job.html#remplir" target="_blank" rel="noopener noreferrer">Voir les étapes</a>
        </div>
      </div>
      {(quickOpen || !draft) && (
        <form className="draft-editor quick-add-offer" onSubmit={(event) => void addOfferToPrepare(event)} aria-label="Ajouter une offre à préparer">
          <div className="form-section-heading">
            <div>
              <h2>{draft ? "Ajouter une autre offre à préparer" : "Ajouter une offre à préparer"}</h2>
              <p>Collez l’annonce : elle servira de base à l’adaptation du CV et de la lettre. Aucune candidature n’est envoyée depuis cet espace.</p>
            </div>
            <BriefcaseBusiness size={19} />
          </div>
          <div className="form-grid">
            <Field label="Entreprise" required>
              <input value={quick.company} onChange={(event) => setQuick({ ...quick, company: event.target.value })} placeholder="Ex. ONG, PAM, entreprise locale…" />
            </Field>
            <Field label="Poste visé" required>
              <input value={quick.role} onChange={(event) => setQuick({ ...quick, role: event.target.value })} placeholder="Ex. Responsable logistique" />
            </Field>
            <Field label="Lieu">
              <input value={quick.location} onChange={(event) => setQuick({ ...quick, location: event.target.value })} placeholder="Ex. Bukavu, RD Congo" />
            </Field>
            <Field label="Lien de l’offre">
              <div className="quick-import-row">
                <input type="url" value={quick.url} onChange={(event) => setQuick({ ...quick, url: event.target.value })} placeholder="https://…" />
                <button
                  className="button button-outline"
                  type="button"
                  disabled={quickImport !== null}
                  onClick={() => void importOfferFromLink()}
                >
                  <ArrowDownToLine size={14} />
                  {quickImport === "url" ? "Lecture…" : "Importer ce lien"}
                </button>
              </div>
            </Field>
            <Field label="Contact recruteur (e-mail, facultatif)">
              <input
                type="email"
                value={quick.recruiterContact}
                onChange={(event) => setQuick({ ...quick, recruiterContact: event.target.value })}
                placeholder="Ex. rh@organisation.cd"
              />
            </Field>
          </div>
          <div className="quick-import-bar">
            <span className="panel-kicker">IMPORT DEPUIS L’EXTÉRIEUR</span>
            <div className="quick-import-row">
              <label className="button button-outline quick-pdf-label">
                <FileText size={14} />
                {quickImport === "pdf" ? "Lecture du PDF…" : "Importer un PDF de l’offre"}
                <input
                  type="file"
                  accept="application/pdf,.pdf"
                  disabled={quickImport !== null}
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    event.target.value = "";
                    void importOfferFromPdfFile(file);
                  }}
                />
              </label>
              <p>Collez le lien de l’annonce ou joignez son PDF : l’IA en extrait le titre, l’entreprise et le texte de l’offre. Aucune candidature n’est envoyée.</p>
            </div>
          </div>
          <Field label="Description de l’offre (base de l’adaptation)">
            <textarea rows={6} value={quick.jobDescription} onChange={(event) => setQuick({ ...quick, jobDescription: event.target.value })} placeholder="Collez ici l’annonce : missions, compétences attendues, profil recherché." />
          </Field>
          <div className="quick-import-bar">
            <button className="button button-outline" type="button" disabled={quickImport !== null} onClick={() => void fillQuickFromText()}>
              {quickImport === "text" ? "Remplissage IA…" : "Remplir les champs depuis ce texte"}
            </button>
            <p>Le texte collé est structuré par le même moteur IA : poste, entreprise, lieu, lien et description. Aucune candidature n’est envoyée.</p>
          </div>
          {quickNotice && <p className="cv-notice" role="status">{quickNotice}</p>}
          {quickError && <div className="inline-error" role="alert">{quickError}</div>}
          <div className="draft-footer">
            <p><ShieldCheck size={16} /> Offre enregistrée dans vos dossiers, prête à être préparée. Rien n’est envoyé.</p>
            <div className="draft-footer-actions">
              {draft && <button className="button button-outline" type="button" onClick={() => { setQuickOpen(false); setQuickError(""); }}>Annuler</button>}
              <button className="button button-primary" disabled={quickBusy}>{quickBusy ? "Ajout en cours…" : "Ajouter à préparer"}</button>
            </div>
          </div>
        </form>
      )}
      {draft ? (
        <>
          <div className="preparation-layout">
            <form className="draft-editor" onSubmit={(event) => void save(event)}>
              <Field label="Dossier à préparer">
                <select value={selectedId} onChange={(event) => {
                  const id = event.target.value;
                  setSelectedId(id);
                  setDraft(eligible.find((item) => item.id === id) ?? null);
                }}>
                  {eligible.map((item) => <option key={item.id} value={item.id}>{item.role} — {item.company}{item.isDemo ? " (exemple fictif)" : ""}</option>)}
                </select>
              </Field>
              <div className="draft-target"><div className="draft-target-icon"><BriefcaseBusiness size={19} /></div><div><strong>{draft.role}</strong><span>{draft.company} · {draft.location || "Lieu non précisé"}</span></div></div>
              <Field label="Description de l’offre (base de l’adaptation)">
                <textarea
                  rows={7}
                  value={draft.jobDescription}
                  onChange={(event) => setDraft({ ...draft, jobDescription: event.target.value })}
                  placeholder="Collez ici l’annonce : missions, compétences attendues, profil recherché."
                />
              </Field>
              <Field label="Lettre de motivation — brouillon">
                <textarea rows={10} placeholder="Rédigez un brouillon à partir de votre parcours vérifié et des besoins spécifiques de l’annonce." value={draft.coverLetter} onChange={(event) => setDraft({ ...draft, coverLetter: event.target.value })} />
              </Field>
              <Field label="Message court au recruteur">
                <textarea rows={5} maxLength={1000} placeholder="Message personnalisé à relire avant tout contact." value={draft.recruiterMessage} onChange={(event) => setDraft({ ...draft, recruiterMessage: event.target.value })} />
              </Field>
              <Field label="Version du CV utilisée"><input value={draft.cvVersion} onChange={(event) => setDraft({ ...draft, cvVersion: event.target.value })} placeholder="Nom ou date de la version adaptée." /></Field>
              {error && <div className="inline-error" role="alert">{error}</div>}
              <div className="draft-footer"><p><ShieldCheck size={16} /> Brouillons modifiables. Rien n'est envoyé depuis cet espace.</p><div className="draft-footer-actions"><button className="button button-outline" type="button" onClick={() => setSendGuideOpen(true)}><Send size={15} /> Envoyer avec l’extension</button><button className="button button-primary" disabled={busy}>{busy ? "Enregistrement…" : "Enregistrer les brouillons"}</button></div></div>
            </form>
            <aside className="preparation-guide">
              <span className="panel-kicker">AVANT DE VALIDER</span>
              <h2>Votre contrôle qualité</h2>
              <ul>
                <li><Check size={15} /> Dates, intitulés et diplômes exacts</li>
                <li><Check size={15} /> Exemples liés aux besoins de l’annonce</li>
                <li><Check size={15} /> Coordonnées et version du CV à jour</li>
                <li><Check size={15} /> Aucune information non vérifiée</li>
              </ul>
              <div className="approval-reminder"><ShieldCheck size={17} /><span>Un brouillon n’est pas une candidature envoyée. Votre accord explicite sera nécessaire avant tout envoi.</span></div>
            </aside>
          </div>
          <section className="cv-adapt-section">
            <div className="section-title-row">
              <div>
                <h2>CV adapté à cette offre</h2>
                <p>
                  {primaryCv
                    ? `Base : ${primaryCv.name || "CV principal"} · l’IA reformule uniquement les éléments réels de votre CV.`
                    : "Aucun CV importé : ajoutez votre CV dans « Mes CVs » pour activer l’adaptation."}
                </p>
              </div>
              <div className="batch-prepare-actions">
                <button className="button button-primary" type="button" disabled={adapting || !primaryCv} onClick={() => void adapt()}>
                  <Sparkles size={15} /> {adapting ? "Adaptation en cours…" : shown ? "Réadapter avec l’IA" : "Adapter mon CV avec l’IA"}
                </button>
                <button className="button button-outline" type="button" disabled={preparingAll || adapting} onClick={() => void prepareAll()}>
                  {preparingAll ? "Préparation en cours…" : "Préparer tous les dossiers"}
                </button>
                <button className="button button-outline" type="button" disabled={atsBusy} onClick={() => void exportAtsAll()}>
                  {atsBusy ? "Export ATS en cours…" : "Exporter tous les dossiers ATS (ZIP)"}
                </button>
              </div>
            </div>
            {atsMessage && <p className="cv-notice" role="status">{atsMessage}</p>}
            {prepareMessage && <p className="cv-notice" role="status">{prepareMessage}</p>}
            <p className="batch-prepare-note">Sans CV importé, la préparation utilise uniquement votre profil maître vérifié. Aucune candidature n’est envoyée.</p>
            {adaptError && <div className="inline-error" role="alert">{adaptError}</div>}
            {adaptNotice && <p className="cv-notice" role="status">{adaptNotice}</p>}
            {prepError && <div className="inline-error" role="alert">{prepError}</div>}
            {prepNotice && <p className="cv-notice" role="status">{prepNotice}</p>}
            {shown ? (
              <AdaptationCard
                adaptation={shown}
                saved={savedAdaptation?.id === shown.id}
                busy={adapting}
                prepKind={prepKind}
                onPrepare={(kind) => void runPreparation(kind)}
                onSave={(item) => void persistAdaptation(item)}
                onUseLetter={useLetter}
                onExport={(item) => void exportWord(item)}
                onExportAts={(item) => void exportAtsOne(item)}
                onDelete={(item) => void removeAdaptation(item)}
              />
            ) : (
              <div className="report-empty"><Sparkles size={22} /><p>Collez la description de l’offre puis lancez l’adaptation : CV reformulé, lettre personnalisée et questions d’entretien.</p></div>
            )}
          </section>
          <DossierSection
            key={draft.id}
            application={draft}
            dossier={buildApplicationDossier(draft, profile, primaryCv, shown)}
          />
        </>
      ) : (
        <p className="batch-prepare-note"><Sparkles size={16} /> Une fois l’offre ajoutée, importez votre CV dans « Mes CVs » pour activer l’adaptation automatique.</p>
      )}
      {sendGuideOpen && (
        <div className="modal-backdrop" role="presentation" onClick={() => setSendGuideOpen(false)}>
          <div className="modal-card send-guide-modal" role="dialog" aria-modal="true" aria-label="Envoyer avec l’extension" onClick={(event) => event.stopPropagation()}>
            <button className="modal-close" type="button" aria-label="Fermer" onClick={() => setSendGuideOpen(false)}><X size={17} /></button>
            <span className="panel-kicker">ENVOI ASSISTÉ</span>
            <h2>Envoyer « {draft?.role || "cette offre"} »</h2>
            <p>Ce bouton ne transmet rien depuis AUBAINE JOB. L’envoi se fait sur le site de l’employeur avec l’extension, après votre relecture.</p>
            <ol>
              <li>Ouvrez l’offre sur le site employeur.</li>
              <li>Cliquez sur l’icône AUBAINE JOB, puis « Remplir cette page ».</li>
              <li>Ajoutez votre CV et les consentements requis, cochez « J’ai relu », puis cliquez sur « Envoyer cette candidature ».</li>
              <li>Vérifiez la confirmation affichée par le site employeur.</li>
            </ol>
            <div className="extension-actions">
              {draft?.url && <a className="button button-primary" href={draft.url} target="_blank" rel="noopener noreferrer" onClick={() => setSendGuideOpen(false)}>Ouvrir l’offre <ArrowRight size={14} /></a>}
              <a className="button button-outline" href="/aubaine-job-extension.zip?v=1.1.4" download>Télécharger l’extension</a>
              <a className="button button-outline" href="/guide-aubaine-job.html#remplir" target="_blank" rel="noopener noreferrer">Guide complet</a>
            </div>
            <p className="extension-guard"><ShieldCheck size={14} /> Aucun envoi automatique : votre accord explicite est nécessaire pour chaque candidature.</p>
          </div>
        </div>
      )}
    </>
  );
}


function DossierSection({ application, dossier }: { application: ApplicationRecord; dossier: ApplicationDossier }) {
  const [evidence, setEvidence] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [emailNotice, setEmailNotice] = useState("");
  const fileBase = [dossier.company, dossier.role].filter(Boolean)
    .join("-").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9-]+/gi, "-").slice(0, 60) || "candidature";
  const exportDossier = async (asZip: boolean) => {
    setBusy(true);
    setError("");
    try {
      const blob = asZip
        ? await createApplicationDossierZip(dossier, evidence)
        : await createApplicationDossierDocx(dossier);
      downloadBlob(blob, `dossier-${fileBase}.${asZip ? "zip" : "docx"}`);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "L’export du dossier a échoué.");
    } finally {
      setBusy(false);
    }
  };
  const prepareEmail = async () => {
    setError("");
    setEmailNotice("");
    const address = application.recruiterContact.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) {
      setEmailNotice("Renseignez d’abord l’adresse e-mail du recruteur dans la fiche de candidature.");
      return;
    }
    const subject = `Candidature — ${dossier.role || "Poste"} — ${dossier.fullName || ""}`.trim();
    const body = [
      "Bonjour,",
      "",
      cleanProse(dossier.coverLetter || dossier.recruiterMessage) || "Je vous adresse ma candidature pour ce poste.",
      "",
      "Cordialement,",
      dossier.fullName,
      [dossier.phone, dossier.email].filter(Boolean).join(" · "),
    ].join("\n");
    window.location.href = `mailto:${encodeURIComponent(address)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    await exportDossier(false);
    setEmailNotice("Brouillon d’e-mail ouvert dans votre messagerie et dossier complet téléchargé. Aucun message n’a été envoyé : vérifiez la pièce jointe puis cliquez sur Envoyer vous-même.");
  };
  return (
    <section className="cv-adapt-section dossier-section">
      <div className="section-title-row">
        <div>
          <h2>Dossier complet pour cette offre</h2>
          <p>Construit à partir de votre profil, du CV principal et de la lettre du dossier. La présence des pièces est vérifiée, pas l’exactitude des faits : relisez tout avant l’envoi.</p>
        </div>
        <span className={`dossier-status ${dossier.missing.length ? "dossier-incomplete" : "dossier-ready"}`}>
          {dossier.missing.length ? `${dossier.missing.length} élément${dossier.missing.length > 1 ? "s" : ""} manquant${dossier.missing.length > 1 ? "s" : ""}` : "Prêt à exporter"}
        </span>
      </div>
      <div className="dossier-preview">
        <p><strong>Candidature :</strong> {dossier.role || "Poste manquant"} — {dossier.company || "Entreprise manquante"}</p>
        <p><strong>Candidat :</strong> {dossier.fullName || "Nom manquant"} · {dossier.email || "E-mail manquant"} · {dossier.phone || "Téléphone manquant"}</p>
        <p><strong>CV :</strong> {dossier.cvName || "Aucun CV importé"}{dossier.adapted ? " · version adaptée à l’offre" : " · profil maître"}</p>
        <p><strong>Diplômes :</strong> {dossier.education || "Non renseignés"}</p>
        <p><strong>Certifications :</strong> {dossier.certifications || "Aucune certification renseignée"}</p>
        <p><strong>Autres qualifications :</strong> {dossier.otherQualifications || "Aucune qualification complémentaire renseignée"}</p>
        <p><strong>Lettre :</strong> {dossier.coverLetter ? "Présente" : "Manquante"}</p>
      </div>
      <AiWritingAudit compact text={[
        dossier.headline, dossier.summary, dossier.experience, dossier.education,
        dossier.certifications, dossier.otherQualifications, dossier.skills,
        dossier.languages, dossier.achievements, dossier.coverLetter, dossier.recruiterMessage,
      ].filter(Boolean).join("\n")} />
      {dossier.missing.length > 0 && (
        <div className="dossier-checklist" role="status">
          <strong>À compléter dans le Profil maître, Mes CVs ou le brouillon :</strong>
          <ul>{dossier.missing.map((item) => <li key={item}>{item}</li>)}</ul>
        </div>
      )}
      <label className="dossier-file-label" htmlFor="dossier-justificatifs">
        Justificatifs facultatifs (diplômes, certificats, attestations, permis…)
      </label>
      <input
        id="dossier-justificatifs"
        type="file"
        multiple
        accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg"
        onChange={(event) => setEvidence(Array.from(event.target.files ?? []))}
      />
      <p className="dossier-privacy">PDF, PNG ou JPG · 5 Mo par fichier, 20 Mo au total. Les fichiers restent sur cet appareil et sont ajoutés au ZIP seulement au moment de l’export. Ils ne sont pas sauvegardés dans le profil ni ajoutés automatiquement à un formulaire externe.</p>
      {evidence.length > 0 && <p className="dossier-files">{evidence.length} pièce{evidence.length > 1 ? "s" : ""} sélectionnée{evidence.length > 1 ? "s" : ""} : {evidence.map((file) => file.name).join(", ")}</p>}
      {error && <div className="inline-error" role="alert">{error}</div>}
      <div className="cv-adapt-actions">
        <button type="button" className="button button-primary" disabled={busy || dossier.missing.length > 0} onClick={() => void exportDossier(false)}>
          <ArrowDownToLine size={14} /> Exporter le dossier Word
        </button>
        <button type="button" className="button button-outline" disabled={busy || dossier.missing.length > 0} onClick={() => void exportDossier(true)}>
          <Files size={14} /> Télécharger le ZIP avec justificatifs
        </button>
        <button type="button" className="button button-outline" disabled={busy || dossier.missing.length > 0} onClick={() => void prepareEmail()}>
          <Mail size={14} /> Préparer l’e-mail de candidature
        </button>
      </div>
      {emailNotice && <p className="cv-notice" role="status">{emailNotice}</p>}
    </section>
  );
}


function AdaptationCard({
  adaptation,
  saved,
  busy,
  prepKind,
  onPrepare,
  onSave,
  onUseLetter,
  onExport,
  onExportAts,
  onDelete,
}: {
  adaptation: CvAdaptation;
  saved: boolean;
  busy: boolean;
  prepKind: PreparationKind | null;
  onPrepare: (kind: PreparationKind) => void;
  onSave: (adaptation: CvAdaptation) => void;
  onUseLetter: (adaptation: CvAdaptation) => void;
  onExport: (adaptation: CvAdaptation) => void;
  onExportAts: (adaptation: CvAdaptation) => void;
  onDelete: (adaptation: CvAdaptation) => void;
}) {
  const kit = adaptation.preparation;
  const prepBusy = prepKind !== null;
  return (
    <article className="cv-adapt-card">
      <div className="cv-adapt-head">
        <div>
          <span className="panel-kicker">VERSION ADAPTÉE</span>
          <h3>{adaptation.headline || "CV adapté"}</h3>
        </div>
        {saved && <span className="cv-primary-badge"><Check size={12} /> Enregistrée</span>}
      </div>
      <div className="cv-adapt-grid">
        <div><h4>Profil reformulé</h4><p>{adaptation.summary || "—"}</p></div>
        <div><h4>Compétences mises en avant</h4><p>{adaptation.skills || "—"}</p></div>
      </div>
      <details className="cv-adapt-details"><summary>Expériences adaptées</summary><pre>{adaptation.experience || "—"}</pre></details>
      <details className="cv-adapt-details"><summary>Formation</summary><pre>{adaptation.education || "—"}</pre></details>
      <details className="cv-adapt-details" open><summary>Lettre de motivation</summary><pre>{adaptation.coverLetter || "—"}</pre></details>
      {adaptation.interviewQuestions.length > 0 && (
        <details className="cv-adapt-details">
          <summary>Questions d’entretien probables</summary>
          <ul className="cv-adapt-questions">
            {adaptation.interviewQuestions.map((question, index) => <li key={`${index}-${question.slice(0, 24)}`}>{question}</li>)}
          </ul>
        </details>
      )}
      <AiWritingAudit text={[
        adaptation.headline, adaptation.summary, adaptation.skills, adaptation.experience,
        adaptation.education, adaptation.coverLetter, ...adaptation.interviewQuestions,
        kit?.humanized?.summary, kit?.humanized?.coverLetter, kit?.interview?.pitch,
        ...(kit?.interview?.qa.flatMap((item) => [item.question, item.answer]) ?? []),
        ...(kit?.interview?.questionsToAsk ?? []),
        ...(kit?.hiringTest?.tests.flatMap((item) => [item.name, item.description, ...item.examples]) ?? []),
        ...(kit?.hiringTest?.tips ?? []),
      ].filter(Boolean).join("\n")} />

      {/* Préparation complète : humanisation, entretien, tests d'embauche. */}
      <div className="prep-panel">
        <div className="prep-panel-head">
          <span className="panel-kicker">PRÉPARATION COMPLÈTE</span>
          <p>Humanisez les documents préparés, entraînez-vous à l’entretien et aux tests d’embauche. Rien n’est envoyé.</p>
        </div>
        <div className="prep-actions">
          <button className="button button-outline" type="button" disabled={busy || prepBusy} onClick={() => onPrepare("humanize")}>
            <Sparkles size={14} /> {prepKind === "humanize" ? "Humanisation en cours…" : kit?.humanized ? "Re-humaniser les documents" : "Humaniser les documents"}
          </button>
          <button className="button button-outline" type="button" disabled={busy || prepBusy} onClick={() => onPrepare("interview")}>
            <UserRound size={14} /> {prepKind === "interview" ? "Préparation en cours…" : kit?.interview ? "Re-préparer l’entretien" : "Préparer l’entretien"}
          </button>
          <button className="button button-outline" type="button" disabled={busy || prepBusy} onClick={() => onPrepare("hiring_test")}>
            <ClipboardList size={14} /> {prepKind === "hiring_test" ? "Préparation en cours…" : kit?.hiringTest ? "Re-préparer les tests" : "Préparer les tests d’embauche"}
          </button>
        </div>

        {kit?.humanized && (
          <details className="cv-adapt-details" open>
            <summary>Documents humanisés</summary>
            <div className="cv-adapt-grid">
              <div><h4>Profil reformulé (version naturelle)</h4><p>{kit.humanized.summary || adaptation.summary || "—"}</p></div>
              <div><h4>Lettre de motivation (version naturelle)</h4><p>{kit.humanized.coverLetter || adaptation.coverLetter || "—"}</p></div>
            </div>
            <p className="prep-note"><ShieldCheck size={14} /> Aucun fait n’a été modifié : seule la manière de parler a changé. Relisez avant envoi.</p>
          </details>
        )}

        {kit?.interview && (
          <details className="cv-adapt-details" open={Boolean(kit.interview.pitch)}>
            <summary>Préparation à l’entretien</summary>
            {kit.interview.pitch && (
              <div className="prep-block">
                <h4>Votre pitch (30 à 45 secondes)</h4>
                <pre>{kit.interview.pitch}</pre>
              </div>
            )}
            {kit.interview.qa.length > 0 && (
              <div className="prep-block">
                <h4>Questions probables et réponses</h4>
                <ul className="prep-qa">
                  {kit.interview.qa.map((item, index) => (
                    <li key={`${index}-${item.question.slice(0, 24)}`}>
                      <strong>{item.question}</strong>
                      <span>{item.answer}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {kit.interview.questionsToAsk.length > 0 && (
              <div className="prep-block">
                <h4>Questions à poser au recruteur</h4>
                <ul className="cv-adapt-questions">
                  {kit.interview.questionsToAsk.map((item, index) => <li key={`${index}-${item.slice(0, 24)}`}>{item}</li>)}
                </ul>
              </div>
            )}
          </details>
        )}

        {kit?.hiringTest && (
          <details className="cv-adapt-details" open={Boolean(kit.hiringTest.tests.length)}>
            <summary>Préparation aux tests d’embauche</summary>
            {kit.hiringTest.tests.map((test, index) => (
              <div className="prep-block" key={`${index}-${test.name.slice(0, 24)}`}>
                <h4>{test.name}</h4>
                <p>{test.description}</p>
                {test.examples.length > 0 && (
                  <ul className="cv-adapt-questions">
                    {test.examples.map((example, exampleIndex) => <li key={`${exampleIndex}-${example.slice(0, 24)}`}>{example}</li>)}
                  </ul>
                )}
              </div>
            ))}
            {kit.hiringTest.tips.length > 0 && (
              <div className="prep-block">
                <h4>Conseils de préparation</h4>
                <ul className="cv-adapt-questions">
                  {kit.hiringTest.tips.map((tip, index) => <li key={`${index}-${tip.slice(0, 24)}`}>{tip}</li>)}
                </ul>
              </div>
            )}
            <p className="prep-note"><ShieldCheck size={14} /> Ces exercices sont des exemples générés à partir de l’offre : vérifiez le format exact sur le site de l’employeur.</p>
          </details>
        )}
      </div>

      <div className="cv-adapt-actions">
        <button className="button button-primary" type="button" disabled={busy || prepBusy} onClick={() => onSave(adaptation)}>
          <Check size={14} /> {saved ? "Mettre à jour" : "Enregistrer cette version"}
        </button>
        <button className="button button-outline" type="button" disabled={busy || prepBusy} onClick={() => onUseLetter(adaptation)}>
          Utiliser la lettre dans le brouillon
        </button>
        <button className="button button-outline" type="button" disabled={busy || prepBusy} onClick={() => onExport(adaptation)}>
          <ArrowDownToLine size={14} /> Exporter en Word
        </button>
        <button className="button button-outline" type="button" disabled={busy || prepBusy} onClick={() => onExportAts(adaptation)}>
          <ArrowDownToLine size={14} /> Exporter ATS (CV + lettre)
        </button>
        {saved && (
          <button className="button button-outline cv-delete" type="button" disabled={busy || prepBusy} onClick={() => onDelete(adaptation)}>
            <Trash2 size={14} /> Supprimer
          </button>
        )}
      </div>
    </article>
  );
}

