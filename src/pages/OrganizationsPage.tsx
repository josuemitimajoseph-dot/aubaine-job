import { useCallback, useEffect, useState, type FormEvent } from "react";
import { ArrowRight, Building2, CheckCircle2, Trash2, Users } from "lucide-react";
import type { AccountRole } from "../lib/account-role";
import { Field, PageHeading, formatDate } from "../components/ui";
import { hasUsableProfileSignals } from "../lib/job-match";
import { jobMatchesProfile, profileForMatching } from "../lib/job-discovery";
import { findDuplicateOffer, isAlreadyApplied } from "../lib/offer-duplicate";
import { loadOrganizationOffers, publishOrganizationOffer, removeOrganizationOffer } from "../lib/organizations";
import {
  CONTRACT_TYPES,
  EMPTY_ORGANIZATION_OFFER,
  ORGANIZATION_KINDS,
  WORK_MODES,
  orgOfferToApplication,
  organizationKindLabel,
  type OrganizationOffer,
  type OrganizationOfferInput,
} from "../lib/org-offers";
import type { AppSection, ApplicationRecord, MasterProfile, SearchPreferences } from "../types";

/**
 * Espace ouvert aux entreprises, ONG, associations, écoles, coopératives et
 * communautés : publication gratuite d’offres, lecture publique et ajout au
 * suivi candidat uniquement lorsque l’offre correspond au profil maître.
 */
export function OrganizationsPage({
  profile,
  preferences,
  applications,
  role = "candidate",
  isGuest = false,
  onImport,
  onNavigate,
  onSignIn,
}: {
  profile: MasterProfile;
  preferences: SearchPreferences;
  applications: ApplicationRecord[];
  role?: AccountRole;
  isGuest?: boolean;
  onImport: (record: ApplicationRecord) => Promise<void>;
  onNavigate: (section: AppSection) => void;
  onSignIn?: () => void;
}) {
  const isCandidateView = role === "candidate";
  const [offers, setOffers] = useState<OrganizationOffer[]>([]);
  const [storage, setStorage] = useState<"cloud" | "local">("local");
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState("");
  const [form, setForm] = useState<OrganizationOfferInput>(EMPTY_ORGANIZATION_OFFER);
  const [showForm, setShowForm] = useState(role !== "candidate");
  const [publishing, setPublishing] = useState(false);
  const [publishError, setPublishError] = useState("");
  const [notice, setNotice] = useState("");
  const [offerMessage, setOfferMessage] = useState("");
  const [busyId, setBusyId] = useState("");

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const result = await loadOrganizationOffers();
      setOffers(result.offers);
      setStorage(result.storage);
      setListError("");
    } catch (failure) {
      setListError(failure instanceof Error ? failure.message : "Les offres des organisations sont momentanément indisponibles.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const update = <K extends keyof OrganizationOfferInput>(key: K, value: OrganizationOfferInput[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
  };

  const profileReady = hasUsableProfileSignals(profileForMatching(profile, preferences));

  const submitOffer = async (event: FormEvent) => {
    event.preventDefault();
    setPublishing(true);
    setPublishError("");
    setNotice("");
    try {
      const published = await publishOrganizationOffer(form);
      setOffers((current) => [published, ...current.filter((offer) => offer.id !== published.id)]);
      setForm(EMPTY_ORGANIZATION_OFFER);
      setNotice(published.localOnly
        ? "Offre enregistrée dans ce navigateur. Créez un compte gratuit ou connectez-vous pour la publier en ligne auprès de tous les candidats."
        : "Offre publiée. Les candidats dont le profil correspond la verront dans leur recherche approfondie.");
    } catch (failure) {
      setPublishError(failure instanceof Error ? failure.message : "La publication a échoué. Réessayez dans un instant.");
    } finally {
      setPublishing(false);
    }
  };

  const removeOffer = async (offer: OrganizationOffer) => {
    setOfferMessage("");
    setBusyId(`delete:${offer.id}`);
    try {
      await removeOrganizationOffer(offer.id);
      setOffers((current) => current.filter((entry) => entry.id !== offer.id));
      setOfferMessage("Offre supprimée.");
    } catch (failure) {
      setOfferMessage(failure instanceof Error ? failure.message : "Suppression impossible. Réessayez dans un instant.");
    } finally {
      setBusyId("");
    }
  };

  const importOffer = async (offer: OrganizationOffer) => {
    if (!profileReady) return;
    setOfferMessage("");
    setBusyId(`import:${offer.id}`);
    try {
      await onImport(orgOfferToApplication(offer));
      onNavigate("preparation");
    } catch (failure) {
      setOfferMessage(failure instanceof Error ? failure.message : "Enregistrement impossible.");
    } finally {
      setBusyId("");
    }
  };

  return (
    <>
      <PageHeading
        title="Organisations & communautés"
        description="Entreprises, ONG, associations, écoles, coopératives et communautés : publiez gratuitement vos offres. Les candidats ne reçoivent que les annonces en rapport avec leur profil."
      />
      <div className="organizations-page">
        {isGuest && (
          <div className="organization-guest" role="note">
            <Users size={17} />
            <span>
              Vous découvrez AUBAINE JOB sans compte : les offres enregistrées dans ce navigateur restent privées. Créez un compte gratuit pour publier en ligne, lancer la recherche approfondie et suivre vos candidatures.
            </span>
            {onSignIn && (
              <button type="button" className="button button-primary" onClick={onSignIn}>Créer mon compte / me connecter</button>
            )}
          </div>
        )}

        <section className="form-section organization-section">
          <div className="form-section-heading">
            <div>
              <h2>Publier une offre</h2>
              <p>Gratuit pour toutes les organisations et communautés. Chaque offre est validée avant publication et n’est proposée qu’aux candidats dont le profil correspond réellement.</p>
            </div>
            <Building2 size={19} />
          </div>
          <button
            type="button"
            className="button button-primary"
            aria-expanded={showForm}
            onClick={() => setShowForm((open) => !open)}
          >
            {showForm ? "Masquer le formulaire" : "Publier une offre"}
          </button>
          {notice && <p className="backup-note organization-notice" role="status"><CheckCircle2 size={15} /> {notice}</p>}
          {showForm && (
            <form className="organization-form" onSubmit={(event) => void submitOffer(event)}>
              <div className="organization-form-grid">
                <Field label="Intitulé du poste" required>
                  <input required maxLength={140} value={form.title} onChange={(event) => update("title", event.target.value)} />
                </Field>
                <Field label="Organisation" required>
                  <input required maxLength={120} value={form.organization} onChange={(event) => update("organization", event.target.value)} />
                </Field>
                <Field label="Type d’organisation">
                  <select value={form.organizationKind} onChange={(event) => update("organizationKind", event.target.value as OrganizationOfferInput["organizationKind"])}>
                    {ORGANIZATION_KINDS.map((kind) => <option key={kind.value} value={kind.value}>{kind.label}</option>)}
                  </select>
                </Field>
                <Field label="Ville et pays" required>
                  <input required maxLength={120} placeholder="Ex. Kinshasa, RDC" value={form.location} onChange={(event) => update("location", event.target.value)} />
                </Field>
                <Field label="Secteur (optionnel)">
                  <input maxLength={80} placeholder="Ex. Santé, logistique, informatique…" value={form.sector} onChange={(event) => update("sector", event.target.value)} />
                </Field>
                <Field label="Type de contrat">
                  <select value={form.contractType} onChange={(event) => update("contractType", event.target.value)}>
                    {CONTRACT_TYPES.map((type) => <option key={type} value={type}>{type}</option>)}
                  </select>
                </Field>
                <Field label="Modalité de travail">
                  <select value={form.workMode} onChange={(event) => update("workMode", event.target.value)}>
                    {WORK_MODES.map((mode) => <option key={mode} value={mode}>{mode}</option>)}
                  </select>
                </Field>
                <Field label="Date limite (optionnel)">
                  <input type="date" value={form.closingAt} onChange={(event) => update("closingAt", event.target.value)} />
                </Field>
                <Field label="Lien de candidature (optionnel)">
                  <input type="url" maxLength={500} placeholder="https://…" value={form.applyUrl} onChange={(event) => update("applyUrl", event.target.value)} />
                </Field>
                <Field label="E-mail de candidature (optionnel)">
                  <input type="email" maxLength={160} placeholder="recrutement@organisation.org" value={form.applyEmail} onChange={(event) => update("applyEmail", event.target.value)} />
                </Field>
              </div>
              <Field label="Description du poste" required>
                <textarea required rows={5} maxLength={3000} placeholder="Missions, profils recherchés, compétences attendues, conditions…" value={form.description} onChange={(event) => update("description", event.target.value)} />
              </Field>
              <p className="discovery-caution">Ajoutez au moins un lien ou un e-mail pour recevoir les candidatures. Aucune candidature n’est envoyée ni collectée automatiquement par AUBAINE JOB.</p>
              {publishError && <p className="inline-error" role="alert">{publishError}</p>}
              <div className="discovery-actions">
                <button className="button button-primary" disabled={publishing}>{publishing ? "Publication…" : "Publier l’offre"}</button>
                <button
                  type="button"
                  className="button button-outline"
                  disabled={publishing}
                  onClick={() => {
                    setForm(EMPTY_ORGANIZATION_OFFER);
                    setPublishError("");
                  }}
                >Réinitialiser</button>
              </div>
            </form>
          )}
        </section>

        <section className="form-section organization-section">
          <div className="form-section-heading">
            <div>
              <h2>Offres des organisations</h2>
              <p>{isCandidateView
                ? "Toutes les organisations publient au même endroit. Enregistrez une offre seulement si elle correspond à votre profil : aucune candidature n’est envoyée automatiquement."
                : "Retrouvez ici toutes les offres publiées par les organisations et communautés, y compris les vôtres."}</p>
            </div>
            <Users size={19} />
          </div>
          <p className="discovery-intro">
            {storage === "cloud"
              ? "Offres synchronisées depuis le serveur AUBAINE JOB."
              : "Mode local ou invité : les offres affichées sont enregistrées dans ce navigateur."}
            {offers.length > 0 ? ` ${offers.length} offre${offers.length === 1 ? "" : "s"} en ligne.` : ""}
          </p>
          {offerMessage && <p className="backup-note" role="status">{offerMessage}</p>}
          {loading && <p role="status">Chargement des offres…</p>}
          {listError && <p className="inline-error" role="alert">{listError}</p>}
          {!loading && !offers.length && (
            <p className="discovery-intro">Aucune offre publiée pour le moment. Soyez la première organisation à publier une opportunité.</p>
          )}
          <div className="discovery-list organization-list">
            {offers.map((offer) => {
              const matched = profileReady && jobMatchesProfile({
                title: offer.title,
                organization: offer.organization,
                location: offer.location,
                summary: offer.description,
              }, profile, preferences);
              const duplicate = findDuplicateOffer(applications, orgOfferToApplication(offer));
              const applyHref = offer.applyUrl || `mailto:${offer.applyEmail}`;
              const meta = [
                organizationKindLabel(offer.organizationKind),
                offer.sector,
                offer.contractType,
                offer.workMode,
                offer.publishedAt ? `Publiée le ${formatDate(offer.publishedAt)}` : "",
                offer.closingAt ? `Clôture le ${formatDate(offer.closingAt)}` : "",
              ].filter(Boolean).join(" · ");
              return (
                <article className="discovery-job organization-offer" key={offer.id}>
                  <h4>
                    {offer.title}
                    {offer.mine && <em className="example-tag">Votre offre</em>}
                  </h4>
                  <p><strong>{offer.organization}</strong>{offer.location ? ` · ${offer.location}` : ""}</p>
                  <p>{meta}</p>
                  <p>{offer.description.slice(0, 280)}{offer.description.length > 280 ? "…" : ""}</p>
                  <div className="discovery-actions">
                    <a className="button button-outline" href={applyHref} target="_blank" rel="noopener noreferrer">
                      Lire l’annonce <ArrowRight size={14} />
                    </a>
                    {isCandidateView && profileReady && matched && !duplicate && (
                      <>
                        <button
                          type="button"
                          className="button button-primary"
                          disabled={busyId !== ""}
                          onClick={() => void importOffer(offer)}
                        >
                          {busyId === `import:${offer.id}` ? "Enregistrement…" : "Enregistrer et préparer"}
                        </button>
                        <span className="offer-match"><CheckCircle2 size={14} /> Correspond à votre profil</span>
                      </>
                    )}
                    {isCandidateView && profileReady && duplicate && (
                      <button type="button" className="button button-primary" disabled>
                        {isAlreadyApplied(duplicate) ? "Déjà postulée" : "Déjà enregistrée"}
                      </button>
                    )}
                    {isCandidateView && profileReady && !matched && (
                      <span className="offer-match offer-match-off">Hors profil : non ajoutée à votre suivi</span>
                    )}
                    {isCandidateView && !profileReady && (
                      <>
                        <span className="offer-match offer-match-off">Complétez votre profil maître (poste ciblé, compétences ou expérience) pour enregistrer les offres qui vous correspondent.</span>
                        <button type="button" className="button button-outline" onClick={() => onNavigate("profile")}>Compléter mon profil</button>
                      </>
                    )}
                    {offer.mine && (
                      <button
                        type="button"
                        className="button button-outline"
                        disabled={busyId !== ""}
                        onClick={() => void removeOffer(offer)}
                      >
                        <Trash2 size={14} /> {busyId === `delete:${offer.id}` ? "Suppression…" : "Supprimer"}
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      </div>
    </>
  );
}
