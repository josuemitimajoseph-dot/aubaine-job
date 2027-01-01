import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import { Check } from "lucide-react";
import { ArrowDownToLine, ArrowRight, BriefcaseBusiness, CircleHelp, Search, Settings2, ShieldCheck, Sparkles } from "lucide-react";
import { type AppSection, type ApplicationRecord, type MasterProfile, type SearchPreferences } from "../types";

import { HEALTH_JOB_PORTALS, HUMANITARIAN_JOB_PORTALS, isManualSearchDisabled, PUBLIC_JOB_PORTALS, UN_JOB_PORTALS } from "../lib/search-links";
import { discoverJobs, discoveredJobToApplication, isJobInRegion, jobMatchesProfile, profileForMatching, type DiscoveryResult, type DiscoveredJob } from "../lib/job-discovery";
import { hasUsableProfileSignals } from "../lib/job-match";

import { parseVeilleExport, veilleOfferToApplication } from "../lib/veille-import";
import { findDuplicateOffer, isAlreadyApplied } from "../lib/offer-duplicate";



import { Field, PageHeading } from "../components/ui";
import { useI18n } from "../lib/i18n";


export function SearchPage({
  preferences, profile, applications, onSave, onImport, onNavigate,
}: {
  preferences: SearchPreferences;
  profile: MasterProfile;
  applications: ApplicationRecord[];
  onSave: (preferences: SearchPreferences) => Promise<void>;
  onImport: (record: ApplicationRecord) => Promise<void>;
  onNavigate: (section: AppSection) => void;
}) {
  const { t } = useI18n();
  const [form, setForm] = useState(preferences);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  const [discovery, setDiscovery] = useState<DiscoveryResult | null>(null);
  const [discoveryBusy, setDiscoveryBusy] = useState(false);
  const [discoveryError, setDiscoveryError] = useState("");
  const [importingUrl, setImportingUrl] = useState("");
  const [regionMessage, setRegionMessage] = useState("");
  const [veilleMessage, setVeilleMessage] = useState("");
  useEffect(() => setForm(preferences), [preferences]);
  const update = (key: keyof SearchPreferences, value: SearchPreferences[keyof SearchPreferences]) => setForm((current) => ({ ...current, [key]: value }));
  const toggle = (key: "workModes" | "contractTypes" | "sourceChannels", value: string) => {
    const current = form[key];
    update(key, current.includes(value) ? current.filter((entry) => entry !== value) : [...current, value]);
  };
  const activateAll = () => setForm((current) => ({
    ...current,
    workModes: ["onsite", "hybrid", "remote"],
    contractTypes: ["full_time", "part_time", "contract", "internship"],
    sourceChannels: ["published", "spontaneous", "contacts", "visibility"],
  }));
  // Même exigence que la recherche approfondie : un profil maître renseigné (10 caractères)
  // et au moins un signal exploitable pour la correspondance.
  const profileContent = [profile.headline, profile.summary, profile.skills, profile.experience, profile.education, profile.languages]
    .join(" ").trim().length >= 10;
  const profileReady = profileContent && hasUsableProfileSignals(profileForMatching(profile, form));
  const searchTerms = [form.targetTitles, form.sectors].map((value) => value.trim()).filter(Boolean).join(" ");
  const location = form.locations.split(/[,;\n]/).map((value) => value.trim()).find(Boolean) ?? "";
  const jobQuery = [searchTerms, location, "emploi"].filter(Boolean).join(" ");
  const webQuery = (terms: string) => `https://www.google.com/search?q=${encodeURIComponent(terms)}`;
  const manualSearches = [
    { key: "published", label: "Offres publiées", links: [
      { name: "LinkedIn Jobs", url: `https://www.linkedin.com/jobs/search/?${new URLSearchParams({ keywords: searchTerms, location })}` },
      { name: "Indeed · RDC", url: `https://cd.indeed.com/jobs?${new URLSearchParams({ q: searchTerms, l: location })}` },
      { name: "Google Jobs", url: webQuery(jobQuery) },
      ...PUBLIC_JOB_PORTALS,
    ] },
    { key: "un", label: "Nations Unies · emplois et volontariat", links: UN_JOB_PORTALS },
    { key: "humanitarian", label: "Emploi humanitaire · ONG et développement", links: HUMANITARIAN_JOB_PORTALS },
    { key: "health", label: "Santé · soignants.org", links: HEALTH_JOB_PORTALS },
    { key: "spontaneous", label: "Candidatures spontanées", links: [
      { name: "Chercher des pages carrière", url: webQuery(`site:*.cd carrière recrutement ${searchTerms} ${location}`) },
      { name: "Chercher des candidatures spontanées", url: webQuery(`"candidature spontanée" ${form.sectors} ${location}`) },
    ] },
    { key: "contacts", label: "Contacts directs", links: [
      { name: "Chercher des recruteurs", url: `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(`recruteur ${searchTerms} ${location}`)}` },
      { name: "Rechercher des responsables RH", url: webQuery(`responsable RH recrutement ${searchTerms} ${location}`) },
    ] },
    { key: "visibility", label: "Visibilité professionnelle", links: [
      { name: "Ouvrir LinkedIn", url: "https://www.linkedin.com/" },
      { name: "Conseils pour votre profil", url: webQuery(`optimiser profil LinkedIn ${searchTerms}`) },
    ] },
  ].filter((channel) => form.sourceChannels.includes(["un", "humanitarian", "health"].includes(channel.key) ? "published" : channel.key));
  const searchAutomatically = async () => {
    setDiscoveryBusy(true);
    setDiscoveryError("");
    setDiscovery(null);
    try {
      setDiscovery(await discoverJobs(profile, form));
    } catch (failure) {
      setDiscoveryError(failure instanceof Error ? failure.message : "Recherche indisponible.");
    } finally {
      setDiscoveryBusy(false);
    }
  };
  const importJob = async (job: DiscoveredJob) => {
    setImportingUrl(job.url);
    setDiscoveryError("");
    try {
      await onImport(discoveredJobToApplication(job));
      onNavigate("preparation");
    } catch (failure) {
      setDiscoveryError(failure instanceof Error ? failure.message : "Enregistrement impossible.");
    } finally {
      setImportingUrl("");
    }
  };
  // Double contrôle côté navigateur : la région ne suffit jamais, le profil reste prioritaire.
  const regionJobs = discovery
    ? discovery.jobs.filter((job) => isJobInRegion(job, form.locations) && jobMatchesProfile(job, profile, form))
    : [];
  const importRegionJobs = async () => {
    if (!profileReady) {
      setRegionMessage("Complétez d’abord votre profil maître pour enregistrer des offres.");
      return;
    }
    setImportingUrl("region");
    setDiscoveryError("");
    setRegionMessage("");
    let count = 0;
    for (const job of regionJobs.slice(0, 8)) {
      if (findDuplicateOffer(applications, discoveredJobToApplication(job))) continue;
      try {
        await onImport(discoveredJobToApplication(job));
        count += 1;
      } catch {
        // Les doublons et erreurs réseau ne bloquent pas les autres offres.
      }
    }
    setRegionMessage(`${count} offre${count === 1 ? "" : "s"} de votre région enregistrée${count === 1 ? "" : "s"}. Aucune candidature n’a été envoyée.`);
    setImportingUrl("");
  };
  const importVeilleFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    setVeilleMessage("");
    setImportingUrl("veille");
    try {
      const offers = parseVeilleExport(await file.text());
      if (!profileReady) {
        setVeilleMessage("Complétez d’abord votre profil maître (poste ciblé, compétences ou expérience) : aucune offre hors profil n’est ajoutée. Aucune candidature envoyée.");
        return;
      }
      let count = 0;
      let deja = 0;
      let horsProfil = 0;
      for (const offer of offers.slice(0, 50)) {
        const record = veilleOfferToApplication(offer);
        // Le titre et la localisation de la veille ne sont retenus que s’ils correspondent au profil.
        if (!jobMatchesProfile({ title: offer.title, organization: "", location: offer.location, summary: "" }, profile, form)) {
          horsProfil += 1;
          continue;
        }
        const duplicate = findDuplicateOffer(applications, record);
        if (duplicate) {
          if (isAlreadyApplied(duplicate)) deja += 1;
          continue;
        }
        await onImport(record);
        count += 1;
      }
      setVeilleMessage(`${count} offre${count === 1 ? "" : "s"} de la veille locale enregistrée${count === 1 ? "" : "s"} pour relecture${horsProfil ? ` · ${horsProfil} offre${horsProfil === 1 ? "" : "s"} hors profil ignorée${horsProfil === 1 ? "" : "s"}` : ""}${deja ? ` · ${deja} déjà postulée${deja === 1 ? "" : "s"} ignorée${deja === 1 ? "" : "s"}` : ""}. Aucune candidature envoyée.`);
    } catch (failure) {
      setVeilleMessage(failure instanceof Error ? failure.message : "Import de la veille impossible.");
    } finally {
      setImportingUrl("");
      input.value = "";
    }
  };
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    setSaved(false);
    try {
      await onSave(form);
      setSaved(true);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Les critères n’ont pas pu être enregistrés.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeading title={t("search.title")} description={t("search.description")} />
      <form className="search-settings" onSubmit={(event) => void submit(event)}>
        <div className="search-settings-main">
          <section className="form-section">
            <div className="form-section-heading"><div><h2>Offres proposées selon votre profil</h2><p>Recherche approfondie propre à chaque candidat : ReliefWeb, Humanitaires Jobs (page pays, domaines et métiers), Emploi.cd et offres des organisations et communautés AUBAINE. Emploi.cd reste proposé en lien direct lorsque sa lecture automatique est bloquée.</p></div><Sparkles size={19} /></div>
            <p className="discovery-intro">Le logiciel construit des requêtes à partir de vos postes ciblés, compétences, secteur et pays, puis n’affiche que les offres réellement en rapport avec votre profil : la localisation seule ne suffit jamais. Vos coordonnées ne sont jamais transmises aux sites. Vérifiez toujours l’annonce complète, sa date limite et vos qualifications avant toute candidature.</p>
            {!profileReady && <p className="search-hint" role="note"><CircleHelp size={15} /> Ajoutez un poste ciblé, vos compétences ou une expérience dans votre profil maître pour lancer la recherche approfondie et n’importer que les offres qui vous correspondent.</p>}
            <button type="button" className="button button-primary" disabled={discoveryBusy || importingUrl !== ""} onClick={() => void searchAutomatically()}>{discoveryBusy ? "Recherche en cours…" : "Chercher des offres adaptées"}</button>
            {discoveryError && <p className="inline-error" role="alert">{discoveryError}</p>}
            {discovery && (
              <div className="discovery-results" aria-live="polite">
                <h3>{discovery.jobs.length} offre{discovery.jobs.length === 1 ? "" : "s"} {discovery.jobs.length === 1 ? "correspond" : "correspondent"} à votre profil</h3>
                <p>
                  {discovery.source} · {discovery.method} · {discovery.feedsAvailable}/{discovery.feedsRequested} sources disponibles
                  {typeof discovery.totalFound === "number" ? ` · ${discovery.totalFound} offre${discovery.totalFound === 1 ? "" : "s"} analysée${discovery.totalFound === 1 ? "" : "s"}` : ""}
                  {typeof discovery.excluded === "number" ? ` · ${discovery.excluded} écartée${discovery.excluded === 1 ? "" : "s"} car hors profil` : ""}
                  {discovery.organizationOffers ? ` · dont ${discovery.organizationOffers} offre${discovery.organizationOffers === 1 ? "" : "s"} d’organisations AUBAINE` : ""}. Cette sélection ne couvre pas tous les sites ni toutes les offres.
                </p>
                {discovery.queries && discovery.queries.length > 0 && (
                  <p className="discovery-queries"><strong>Recherches effectuées pour votre profil :</strong> {discovery.queries.join(" · ")}</p>
                )}
                {regionJobs.length > 0 && (
                  <div className="discovery-region">
                    <button type="button" className="button button-primary" disabled={importingUrl !== ""} onClick={() => void importRegionJobs()}>
                      {importingUrl === "region" ? "Enregistrement…" : `Enregistrer les ${regionJobs.length} offre${regionJobs.length === 1 ? "" : "s"} de ${form.locations.split(/[,;\n]/)[0] || "votre région"} qui correspondent à votre profil`}
                    </button>
                    {regionMessage && <span>{regionMessage}</span>}
                  </div>
                )}
                {!discovery.jobs.length && (
                  <div className="discovery-empty">
                    <p>
                      Aucune offre ne correspond actuellement à votre profil parmi les annonces analysées
                      {typeof discovery.totalFound === "number" ? ` (${discovery.totalFound} analysée${discovery.totalFound === 1 ? "" : "s"}, ${discovery.excluded ?? 0} écartée${(discovery.excluded ?? 0) === 1 ? "" : "s"} car hors profil)` : ""}.
                      Précisez vos compétences et votre poste ciblé, élargissez la période ou consultez les offres des organisations.
                    </p>
                    <button type="button" className="button button-outline" onClick={() => onNavigate("organizations")}>Voir les offres des organisations et communautés</button>
                  </div>
                )}
                <div className="discovery-list">{discovery.jobs.map((job) => {
                  const duplicate = findDuplicateOffer(applications, discoveredJobToApplication(job));
                  const imported = Boolean(duplicate);
                  return <article className="discovery-job" key={job.url}>
                    <h4>{job.title}</h4>
                    <p><strong>{job.organization || "Organisation à vérifier"}</strong>{job.location ? ` · ${job.location}` : ""}</p>
                    <p>Publié : {job.publishedAt || "à vérifier"} · Clôture : {job.closingAt || "à vérifier"} · Correspondance profil : {job.relevance}/100{job.profileReasons && job.profileReasons.length ? ` · ${job.profileReasons.join(" · ")}` : ""} · Indices communs : {job.matchingTerms.length ? job.matchingTerms.join(", ") : "aucun terme trouvé"}</p>
                    <p>{job.summary.slice(0, 280)}{job.summary.length > 280 ? "…" : ""}</p>
                    <div className="discovery-actions">
                      <a className="button button-outline" href={job.url} target="_blank" rel="noopener noreferrer">Lire l’offre sur {job.source} <ArrowRight size={14} /></a>
                      <button type="button" className="button button-primary" disabled={imported || importingUrl !== ""} onClick={() => void importJob(job)}>{imported ? (isAlreadyApplied(duplicate) ? "Déjà postulée" : "Déjà enregistrée") : importingUrl === job.url ? "Enregistrement…" : "Enregistrer et préparer"}</button>
                    </div>
                  </article>;
                })}</div>
              </div>
            )}
            <p className="discovery-caution">Aucune candidature n’est envoyée ici. La préparation par IA nécessite un CV importé et une relecture ; l’extension ne peut soumettre une offre qu’après votre accord explicite pour cette offre.</p>
            <p className="discovery-intro">Entreprises, ONG, associations, écoles et communautés publient aussi leurs offres sur AUBAINE JOB. <button type="button" className="text-button" onClick={() => onNavigate("organizations")}>Voir les offres des organisations et communautés</button></p>
          </section>
          <section className="form-section">
            <div className="form-section-heading"><div><h2>Veille locale AUBAINE</h2><p>Importez le fichier produit par AUBAINE VEILLE EMPLOI. Seules les offres en rapport avec votre profil sont enregistrées comme « à vérifier », sans envoi et sans coordonnées transmises. Complétez votre profil maître si aucune offre n’est retenue.</p></div><ArrowDownToLine size={19} /></div>
            <input
              type="file"
              accept="application/json,.json"
              aria-label="Fichier d’export de la veille locale"
              disabled={importingUrl !== ""}
              onChange={(event) => void importVeilleFile(event)}
            />
            {(veilleMessage || importingUrl === "veille") && (
              <p className="backup-note" role="status">{importingUrl === "veille" ? "Import de la veille en cours…" : veilleMessage}</p>
            )}
          </section>
          <section className="form-section">
            <div className="form-section-heading"><div><h2>Votre cible</h2><p>Des critères précis réduisent les offres hors sujet.</p></div><Search size={19} /></div>
            <Field label="Postes recherchés"><textarea rows={2} placeholder="Ex. Assistant de projet, chargé de programme…" value={form.targetTitles} onChange={(event) => update("targetTitles", event.target.value)} /></Field>
            <Field label="Secteurs d’activité"><textarea rows={2} placeholder="Ex. ONG, santé, services…" value={form.sectors} onChange={(event) => update("sectors", event.target.value)} /></Field>
            <Field label="Villes et pays"><input placeholder="Ex. Kinshasa, Lubumbashi, RDC" value={form.locations} onChange={(event) => update("locations", event.target.value)} /></Field>
            <div className="form-grid">
              <Field label="Salaire minimum souhaité"><input type="number" min="0" value={form.minimumSalary} onChange={(event) => update("minimumSalary", event.target.value)} /></Field>
              <Field label="Devise"><select value={form.salaryCurrency} onChange={(event) => update("salaryCurrency", event.target.value)}><option value="CDF">CDF — Franc congolais</option><option value="USD">USD — Dollar américain</option><option value="EUR">EUR — Euro</option></select></Field>
            </div>
          </section>
          <section className="form-section">
            <div className="form-section-heading"><div><h2>Conditions</h2><p>Vos préférences et seuils de pertinence.</p></div><Settings2 size={19} /></div>
            <ChoiceGroup label="Modalité de travail" values={[["onsite", "Présentiel"], ["hybrid", "Hybride"], ["remote", "À distance"]]} selected={form.workModes} onToggle={(value) => toggle("workModes", value)} />
            <ChoiceGroup label="Type de contrat" values={[["full_time", "Temps plein"], ["part_time", "Temps partiel"], ["contract", "Contrat"], ["internship", "Stage"]]} selected={form.contractTypes} onToggle={(value) => toggle("contractTypes", value)} />
            <div className="form-grid">
              <Field label="Fraîcheur des annonces">
                <select value={form.recencyDays} onChange={(event) => update("recencyDays", Number(event.target.value))}>
                  <option value={7}>7 derniers jours</option><option value={30}>30 derniers jours</option>
                </select>
              </Field>
              <Field label="Score minimum">
                <div className="range-field"><input type="range" min="60" max="100" step="5" value={form.scoreThreshold} onChange={(event) => update("scoreThreshold", Number(event.target.value))} /><strong>{form.scoreThreshold}/100</strong></div>
                {form.scoreThreshold >= 95 && <p className="search-hint">Un seuil de {form.scoreThreshold} ne laisse passer que les offres quasi parfaites. 70 à 85 équilibre pertinence et découverte. <button type="button" className="button button-outline" onClick={() => update("scoreThreshold", 70)}>Revenir à 70</button></p>}
              </Field>
            </div>
          </section>
          <section className="form-section">
            <div className="form-section-heading"><div><h2>Canaux souhaités</h2><p>Tous les canaux et toutes les options sont actifs. Enregistrez pour conserver ce choix.</p></div><BriefcaseBusiness size={19} /></div>
            <ChoiceGroup label="Types d’opportunité" values={[["published", "Offres publiées"], ["spontaneous", "Candidatures spontanées"], ["contacts", "Contacts directs"], ["visibility", "Visibilité professionnelle"]]} selected={form.sourceChannels} onToggle={(value) => toggle("sourceChannels", value)} />
            <p className="activate-all-note"><button type="button" className="button button-outline" onClick={activateAll}>Activer toutes les options</button>Modalités, types de contrat et canaux : tout est coché.</p>
            <div className="manual-search-panel">
              <div className="manual-search-heading">
                <div><span className="panel-kicker">RECHERCHE MULTICANAL</span><h3>Ouvrir vos recherches ciblées</h3></div>
                <span className="manual-search-count">{manualSearches.reduce((sum, channel) => sum + channel.links.length, 0)} liens</span>
              </div>
              {!searchTerms && <p className="search-hint"><CircleHelp size={15} />Ajoutez un poste ou un secteur pour créer des recherches ciblées ; les portails restent accessibles directement.</p>}
              {manualSearches.map((channel) => (
                <div className="search-channel" key={channel.key}>
                  <div className="search-channel-title"><span className="source-status-icon"><Search size={15} /></span><strong>{channel.label}</strong><span>Liens publics · non vérifiés par AUBAINE JOB</span></div>
                  <div className="search-link-row">{channel.links.map((link) => (
                    <a
                      className={`search-link ${isManualSearchDisabled(Boolean(searchTerms), channel.key, link.url) ? "search-link-disabled" : ""}`}
                      href={link.url}
                      key={link.name}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-disabled={isManualSearchDisabled(Boolean(searchTerms), channel.key, link.url)}
                      onClick={(event) => {
                        if (isManualSearchDisabled(Boolean(searchTerms), channel.key, link.url)) event.preventDefault();
                      }}
                    >
                      {link.name}<ArrowRight size={13} />
                    </a>
                  ))}</div>
                </div>
              ))}
              <div className="search-disclaimer"><ShieldCheck size={17} /><p>Ces raccourcis ouvrent des sites tiers dans un nouvel onglet. L’application ne récupère pas leurs résultats : vérifiez chaque annonce, son statut et le site de candidature. Ne versez jamais de frais de recrutement pour postuler ou passer un entretien ; certains sites tiers proposent des services payants facultatifs.</p></div>
            </div>
          </section>
          <div className="search-save-row">
            <div>{error && <span className="form-alert">{error}</span>}{saved && <span className="form-success">Critères enregistrés.</span>}</div>
            <button className="button button-primary" disabled={busy}>{busy ? "Enregistrement…" : "Enregistrer mes critères"}</button>
          </div>
        </div>
        <aside className="rubric-panel">
          <span className="panel-kicker">ÉVALUATION TRANSPARENTE</span>
          <h2>Un score sur 100</h2>
          <p>Les facteurs sont pondérés et les critères éliminatoires ne sont jamais compensés.</p>
          <RubricRow label="Compétences professionnelles" points={30} />
          <RubricRow label="Expérience pertinente" points={20} />
          <RubricRow label="Formation et qualifications" points={15} />
          <RubricRow label="Localisation et mobilité" points={15} />
          <RubricRow label="Conditions et rémunération" points={10} />
          <RubricRow label="Cohérence de carrière" points={10} />
          <div className="rubric-total"><span>Total</span><strong>100 points</strong></div>
          <div className="score-bands">
            <span>90–100 · Priorité exceptionnelle</span>
            <span>80–89 · Très bonne correspondance</span>
            <span>70–79 · Correspondance intéressante</span>
            <span>60–69 · Candidature secondaire</span>
            <span>&lt; 60 · Écartée par défaut</span>
          </div>
          <div className="rubric-note">Une offre sous le seuil reste visible avec sa justification, mais n’est pas recommandée.</div>
        </aside>
      </form>
    </>
  );
}



function RubricRow({ label, points }: { label: string; points: number }) {
  return <div className="rubric-row"><span>{label}</span><strong>{points}</strong></div>;
}

function ChoiceGroup({
  label,
  values,
  selected,
  onToggle,
}: {
  label: string;
  values: [string, string][];
  selected: string[];
  onToggle: (value: string) => void;
}) {
  return (
    <fieldset className="choice-group">
      <legend>{label}</legend>
      <div className="choice-options">{values.map(([value, text]) => (
        <label className="choice-option" key={value}>
          <input type="checkbox" checked={selected.includes(value)} onChange={() => onToggle(value)} />
          <span className="custom-check"><Check size={13} /></span><span>{text}</span>
        </label>
      ))}</div>
    </fieldset>
  );
}
