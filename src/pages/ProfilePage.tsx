import { useEffect, useState, type FormEvent } from "react";
import { BriefcaseBusiness, ShieldCheck, UserRound } from "lucide-react";
import { Field, PageHeading } from "../components/ui";
import { useI18n } from "../lib/i18n";
import type { MasterProfile } from "../types";

export function ProfilePage({ profile, onSave }: { profile: MasterProfile; onSave: (profile: MasterProfile) => Promise<void> }) {
  const { t } = useI18n();
  const [form, setForm] = useState(profile);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  useEffect(() => setForm(profile), [profile]);
  const set = (key: keyof MasterProfile, value: string) => setForm((current) => ({ ...current, [key]: value }));
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    setSaved(false);
    try {
      await onSave(form);
      setSaved(true);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Le profil n’a pas pu être enregistré.");
    } finally {
      setBusy(false);
    }
  };
  const completeness = [
    form.fullName,
    form.headline,
    form.experience,
    form.education,
    form.skills,
    form.languages,
  ].filter((value) => value.trim()).length;

  return (
    <>
      <PageHeading title={t("profile.title")} description={t("profile.description")} />
      <div className="profile-layout">
        <form className="profile-form" onSubmit={(event) => void submit(event)}>
          <div className="profile-progress">
            <div><span>Profil renseigné</span><strong>{Math.round(completeness / 6 * 100)}%</strong></div>
            <div className="progress-track"><span style={{ transform: `scaleX(${completeness / 6})` }} /></div>
          </div>
          <section className="form-section">
            <div className="form-section-heading"><div><h2>Coordonnées</h2><p>Les informations personnelles restent privées.</p></div><UserRound size={19} /></div>
            <div className="form-grid">
              <Field label="Nom complet"><input autoComplete="name" value={form.fullName} onChange={(event) => set("fullName", event.target.value)} /></Field>
              <Field label="E-mail"><input type="email" autoComplete="email" value={form.email} onChange={(event) => set("email", event.target.value)} /></Field>
              <Field label="Téléphone"><input type="tel" autoComplete="tel" value={form.phone} onChange={(event) => set("phone", event.target.value)} /></Field>
              <Field label="Ville"><input autoComplete="address-level2" value={form.city} onChange={(event) => set("city", event.target.value)} /></Field>
              <Field label="Pays"><input autoComplete="country-name" value={form.country} onChange={(event) => set("country", event.target.value)} /></Field>
              <Field label="Titre professionnel"><input placeholder="Ex. Chargé de projet" value={form.headline} onChange={(event) => set("headline", event.target.value)} /></Field>
            </div>
          </section>
          <section className="form-section">
            <div className="form-section-heading"><div><h2>Parcours vérifié</h2><p>Inscrivez les faits exacts, avec dates et intitulés.</p></div><BriefcaseBusiness size={19} /></div>
            <Field label="Résumé professionnel"><textarea rows={3} value={form.summary} onChange={(event) => set("summary", event.target.value)} /></Field>
            <Field label="Expériences professionnelles"><textarea rows={5} placeholder="Poste · employeur · dates · responsabilités et résultats…" value={form.experience} onChange={(event) => set("experience", event.target.value)} /></Field>
            <Field label="Formation et diplômes"><textarea rows={3} placeholder="Diplôme · établissement · année…" value={form.education} onChange={(event) => set("education", event.target.value)} /></Field>
            <Field label="Certifications et attestations"><textarea rows={3} placeholder="Intitulé du certificat · organisme · année · référence vérifiable…" value={form.certifications ?? ""} onChange={(event) => set("certifications", event.target.value)} /></Field>
            <Field label="Autres qualifications"><textarea rows={3} placeholder="Permis, habilitations, formations complémentaires ou autres qualifications vérifiées…" value={form.otherQualifications ?? ""} onChange={(event) => set("otherQualifications", event.target.value)} /></Field>
            <div className="form-grid">
              <Field label="Compétences vérifiées"><textarea rows={3} placeholder="Séparez les compétences par une virgule." value={form.skills} onChange={(event) => set("skills", event.target.value)} /></Field>
              <Field label="Langues et niveau"><textarea rows={3} placeholder="Ex. Français — courant, anglais — intermédiaire." value={form.languages} onChange={(event) => set("languages", event.target.value)} /></Field>
            </div>
            <Field label="Réalisations concrètes"><textarea rows={3} placeholder="Résultats, projets et contributions vérifiables…" value={form.achievements} onChange={(event) => set("achievements", event.target.value)} /></Field>
            <Field label="Informations à confirmer"><textarea rows={2} placeholder="Éléments manquants ou à vérifier avant de les utiliser…" value={form.missingFacts} onChange={(event) => set("missingFacts", event.target.value)} /></Field>
          </section>
          {error && <div className="inline-error" role="alert">{error}</div>}
          {saved && <div className="form-success" role="status">Profil enregistré. Les éléments manquants restent signalés.</div>}
          <div className="sticky-save"><p><ShieldCheck size={16} /> Aucun diplôme ou résultat n’est déduit automatiquement.</p><button className="button button-primary" disabled={busy}>{busy ? "Enregistrement…" : "Enregistrer mon profil"}</button></div>
        </form>
        <aside className="profile-side-note">
          <span className="profile-note-icon"><ShieldCheck size={18} /></span>
          <h2>Une source fiable, pas des suppositions</h2>
          <p>Renseignez les faits que vous souhaitez réutiliser. Les informations laissées vides ne seront jamais inventées dans vos brouillons.</p>
          <div className="missing-box"><strong>{6 - completeness} champs essentiels à renseigner</strong><span>Nom, titre, expérience, formation, compétences et langues.</span></div>
            <div className="planned-box"><span className="planned-dot" />Importez votre CV dans « Mes CVs » ; vérifiez les diplômes et certificats extraits.</div>
        </aside>
      </div>
    </>
  );
}

