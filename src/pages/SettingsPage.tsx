import { useEffect, useState } from "react";
import { ArrowDownToLine, ArrowRight, FileText, Languages, Mail, MapPin, Phone, Puzzle, RotateCcw, ShieldCheck, Sparkles } from "lucide-react";
import { PageHeading } from "../components/ui";
import { useI18n } from "../lib/i18n";
import { APP_VERSION } from "../lib/app-version";
import { resolveBackupTarget, type BackupDestination } from "../lib/backup-target";
import type { AutoPilotSettings } from "../lib/auto-pilot";
import {
  backupFileName,
  clearDriveClientId,
  decryptWorkspace,
  encryptWorkspace,
  getDriveClientId,
  prepareGoogleIdentity,
  requestDriveToken,
  saveDriveClientId,
  uploadBackupToDrive,
  uploadBackupToSupabase,
} from "../lib/drive-backup";
import { downloadBlob } from "../lib/report";
import { supabase } from "../lib/supabase";
import type { WorkspaceState } from "../types";

export function SettingsPage({
  isLocalMode,
  workspace,
  userId,
  onRestore,
  autoSettings,
  onAutoSettings,
  onRunAuto,
}: {
  isLocalMode: boolean;
  workspace: WorkspaceState;
  userId?: string;
  onRestore: (backup: WorkspaceState) => Promise<void>;
  autoSettings: AutoPilotSettings;
  onAutoSettings: (settings: AutoPilotSettings) => void;
  onRunAuto: () => void;
}) {
  const { locale, setLocale, t } = useI18n();
  const [showCompany, setShowCompany] = useState(false);
  const [backupPassphrase, setBackupPassphrase] = useState("");
  const [backupConfirmation, setBackupConfirmation] = useState("");
  const [backupBusy, setBackupBusy] = useState(false);
  const [driveReady, setDriveReady] = useState(false);
  const [googleClientId, setGoogleClientId] = useState(getDriveClientId());
  const [driveClientInput, setDriveClientInput] = useState("");
  const [backupFile, setBackupFile] = useState<File | null>(null);
  const [savedBackups, setSavedBackups] = useState<string[]>([]);
  const [backupMessage, setBackupMessage] = useState("");
  const [backupError, setBackupError] = useState("");
  const [driveLink, setDriveLink] = useState("");

  useEffect(() => {
    if (!googleClientId) {
      setDriveReady(false);
      return;
    }
    let mounted = true;
    setDriveReady(false);
    prepareGoogleIdentity()
      .then(() => { if (mounted) setDriveReady(true); })
      .catch(() => { if (mounted) setDriveReady(false); });
    return () => { mounted = false; };
  }, [googleClientId]);

  const activateDrive = () => {
    setBackupError("");
    setBackupMessage("");
    try {
      const id = saveDriveClientId(driveClientInput);
      setGoogleClientId(id);
      setDriveClientInput("");
      setBackupMessage("ID client Google enregistré dans ce navigateur. L’envoi nécessitera votre autorisation Google.");
    } catch (error) {
      setBackupError(error instanceof Error ? error.message : "Activation impossible.");
    }
  };

  const removeDriveClientId = () => {
    clearDriveClientId();
    const remaining = getDriveClientId();
    setGoogleClientId(remaining);
    setDriveClientInput("");
    setBackupError("");
    setBackupMessage(remaining
      ? "L’ID local a été retiré ; l’identifiant configuré dans l’application reste actif."
      : "L’identifiant Google enregistré dans ce navigateur a été retiré.");
  };

  const refreshSupabaseBackups = async () => {
    if (!supabase || !userId) return;
    const { data, error } = await supabase.storage.from("aubaine-job-backups")
      .list(userId, { limit: 100, sortBy: { column: "name", order: "desc" } });
    if (!error && data) setSavedBackups(data.map((item) => item.name).filter((name) => name.endsWith(".json")));
  };

  useEffect(() => {
    void refreshSupabaseBackups();
  }, [userId]);

  const runBackup = async (destination: BackupDestination) => {
    setBackupError("");
    setBackupMessage("");
    if (backupPassphrase.length < 12) {
      setBackupError("Choisissez une phrase secrète d’au moins 12 caractères.");
      return;
    }
    if (backupPassphrase !== backupConfirmation) {
      setBackupError("Les phrases secrètes ne correspondent pas.");
      return;
    }
    // Sans identifiant Google, la sauvegarde cloud utilise automatiquement l’espace privé Supabase.
    const target = resolveBackupTarget(destination, {
      driveReady,
      clientId: googleClientId,
      supabaseAvailable: Boolean(supabase),
      userId,
    });
    setBackupBusy(true);
    try {
      // L'appel OAuth a lieu pendant le clic pour ne pas bloquer la fenêtre Google.
      const token = target === "drive" ? await requestDriveToken() : "";
      const file = await encryptWorkspace(workspace, backupPassphrase);
      const name = backupFileName();
      if (target === "drive") {
        const url = await uploadBackupToDrive(token, name, file);
        setBackupMessage(`Sauvegarde chiffrée enregistrée sur Google Drive : ${name}`);
        setDriveLink(url);
      } else if (target === "supabase") {
        if (!supabase || !userId) throw new Error("Connectez-vous pour utiliser les sauvegardes Supabase.");
        await uploadBackupToSupabase(supabase, userId, name, file);
        setBackupMessage(`Sauvegarde chiffrée enregistrée automatiquement dans votre espace Supabase privé : ${name}`);
        setDriveLink("");
        void refreshSupabaseBackups();
      } else {
        downloadBlob(file, name);
        setBackupMessage(`Sauvegarde chiffrée téléchargée : ${name}. Conservez votre phrase secrète.`);
        setDriveLink("");
      }
      setBackupPassphrase("");
      setBackupConfirmation("");
    } catch (error) {
      setBackupError(error instanceof Error ? error.message : "Sauvegarde impossible. Réessayez.");
    } finally {
      setBackupBusy(false);
    }
  };
  const runRestore = async () => {
    setBackupError("");
    setBackupMessage("");
    if (!backupFile) {
      setBackupError("Sélectionnez d’abord un fichier de sauvegarde chiffrée.");
      return;
    }
    setBackupBusy(true);
    try {
      const recovered = await decryptWorkspace(backupFile, backupPassphrase);
      if (!window.confirm(
        `Restaurer « ${backupFile.name} » ? Le profil et les préférences actuels seront remplacés. ` +
        `${recovered.applications.length} candidature(s) seront ajoutées ; aucune candidature existante ne sera supprimée.`,
      )) return;
      await onRestore(recovered);
      setBackupMessage("Sauvegarde restaurée. Vos candidatures existantes ont été conservées.");
      setBackupFile(null);
      setBackupPassphrase("");
      setBackupConfirmation("");
    } catch (error) {
      setBackupError(error instanceof Error ? error.message : "Restauration impossible.");
    } finally {
      setBackupBusy(false);
    }
  };
  const downloadSupabaseBackup = async (name: string) => {
    if (!supabase || !userId) return;
    setBackupError("");
    const { data, error } = await supabase.storage.from("aubaine-job-backups").download(`${userId}/${name}`);
    if (error || !data) {
      setBackupError("Téléchargement de la sauvegarde Supabase impossible.");
      return;
    }
    downloadBlob(data, name);
  };
  const restoreSupabaseBackup = async (name: string) => {
    if (!supabase || !userId) return;
    setBackupError("");
    setBackupMessage("");
    if (backupPassphrase.length < 12) {
      setBackupError("Saisissez la phrase secrète de cette sauvegarde avant de la restaurer.");
      return;
    }
    setBackupBusy(true);
    try {
      const { data, error } = await supabase.storage.from("aubaine-job-backups").download(`${userId}/${name}`);
      if (error || !data) throw new Error("Téléchargement de la sauvegarde Supabase impossible.");
      const recovered = await decryptWorkspace(data, backupPassphrase);
      if (!window.confirm(
        `Restaurer « ${name} » ? Le profil et les préférences actuels seront remplacés. ` +
        `${recovered.applications.length} candidature(s) seront ajoutées ; aucune candidature existante ne sera supprimée.`,
      )) return;
      await onRestore(recovered);
      setBackupMessage("Sauvegarde restaurée. Vos candidatures existantes ont été conservées.");
      setBackupPassphrase("");
      setBackupConfirmation("");
    } catch (error) {
      setBackupError(error instanceof Error ? error.message : "Restauration impossible.");
    } finally {
      setBackupBusy(false);
    }
  };

  if (showCompany) {
    return (
      <>
        <PageHeading
          title="Aubaine Service"
          description="L’entreprise derrière AUBAINE JOB."
          action={<button className="button button-outline" onClick={() => setShowCompany(false)}>Retour aux paramètres</button>}
        />
        <section className="company-about">
          <img
            className="company-logo"
            src="/aubaine-service-logo.png"
            alt="Aubaine Service — Tech Solution Pro"
            width={760}
            height={480}
          />
          <h2>Aubaine Service</h2>
          <p>Aubaine Service est l’entreprise à l’origine de AUBAINE JOB, votre espace pour organiser et suivre votre recherche d’emploi.</p>
          <div className="company-contact">
            <h3>Nous contacter</h3>
            <div className="company-contact-grid">
              <div className="company-contact-item">
                <Phone size={16} />
                <div>
                  <span className="contact-label">Téléphone</span>
                  <a href="tel:+243851306600">+243 851 306 600</a>
                  <a href="tel:+243962864878">0962 864 878</a>
                  <a href="tel:+243823634117">0823 634 117</a>
                </div>
              </div>
              <div className="company-contact-item">
                <Mail size={16} />
                <div>
                  <span className="contact-label">E-mail</span>
                  <a href="mailto:aubaineservice6@gmail.com">aubaineservice6@gmail.com</a>
                  <a href="mailto:josuemitimajoseph@gmail.com">josuemitimajoseph@gmail.com</a>
                </div>
              </div>
              <div className="company-contact-item">
                <MapPin size={16} />
                <div>
                  <span className="contact-label">Adresse</span>
                  <span>Bukavu, RDC</span>
                </div>
              </div>
            </div>
          </div>
          <p className="company-note">Ces coordonnées sont celles communiquées par Aubaine Service pour toute question sur AUBAINE JOB.</p>
        </section>
      </>
    );
  }

  return (
    <>
      <PageHeading title={t("settings.title")} description={t("settings.description")} />
      <div className="settings-stack">
        <section className="settings-panel language-settings-panel">
          <div className="settings-panel-icon"><Languages size={19} /></div>
          <div className="settings-panel-copy">
            <h2>{t("settings.languageTitle")}</h2>
            <p>{t("settings.languageDescription")}</p>
          </div>
          <label className="language-select">
            <span className="sr-only">{t("settings.languageLabel")}</span>
            <select value={locale} onChange={(event) => setLocale(event.target.value as "fr" | "en")}>
              <option value="fr">{t("settings.languageFr")}</option>
              <option value="en">{t("settings.languageEn")}</option>
            </select>
          </label>
        </section>
        <section className="settings-panel">
          <div className="settings-panel-icon"><ShieldCheck size={19} /></div>
          <div className="settings-panel-copy">
            <h2>Stockage de vos données</h2>
            <p>{isLocalMode
              ? "Votre espace est enregistré dans ce navigateur uniquement. Les données ne sont pas synchronisées entre appareils."
              : "Votre espace utilise la base Supabase configurée. L’accès à vos dossiers est protégé par votre session et les règles RLS."}</p>
          </div>
          <span className={`storage-badge ${isLocalMode ? "storage-local" : "storage-cloud"}`}>
            <span />{isLocalMode ? "Cet appareil" : "Espace sécurisé"}
          </span>
        </section>
        <section className="settings-panel extension-settings-panel">
          <div className="settings-panel-icon"><Puzzle size={19} /></div>
          <div className="settings-panel-copy">
            <h2>Remplissage automatique des formulaires</h2>
            <p>
              Installez l’extension AUBAINE JOB pour remplir les formulaires de candidature sur LinkedIn,
              Indeed et les autres portails. L’IA prépare vos réponses à partir de votre profil maître.
            </p>
            <ol className="extension-steps">
              <li>Téléchargez l’extension et décompressez le dossier.</li>
              <li>Ouvrez <code>chrome://extensions</code> (ou <code>edge://extensions</code>) et activez le mode développeur.</li>
              <li>Cliquez sur « Charger l’extension non empaquetée » et choisissez le dossier décompressé.</li>
              <li>Connectez-vous avec votre compte AUBAINE JOB, ouvrez une offre, puis cliquez sur l’icône de l’extension.</li>
            </ol>
            <div className="extension-actions">
              <a className="button button-primary" href="/aubaine-job-extension.zip?v=1.1.4" download>
                <ArrowDownToLine size={15} /> Télécharger l’extension
              </a>
              <a className="button button-outline" href="/guide-aubaine-job.html" target="_blank" rel="noopener noreferrer">
                <FileText size={15} /> Consulter le guide
              </a>
              <span className="extension-version">Chrome et Edge · version 1.1.4</span>
            </div>
            <p className="extension-guard">
              <ShieldCheck size={14} /> Envoi assisté uniquement après votre vérification et votre accord explicite. Vérifiez la confirmation sur le site employeur.
            </p>
          </div>
        </section>
        <section className="settings-panel">
          <div className="settings-panel-icon"><Sparkles size={19} /></div>
          <div className="settings-panel-copy">
            <h2>Pilotage automatique des offres</h2>
            <p>Une fois par jour, AUBAINE JOB recherche les offres correspondant à votre profil et ajoute jusqu’à {autoSettings.maxOffers} offres pertinentes à votre suivi. Aucune candidature n’est envoyée : vous restez seul décisionnaire.</p>
            <label className="auto-pilot-toggle">
              <input type="checkbox" checked={autoSettings.enabled} onChange={(event) => onAutoSettings({ ...autoSettings, enabled: event.target.checked })} />
              Activer le cycle automatique
            </label>
            <p className="backup-note">Dernier cycle : {autoSettings.lastRunAt ? new Date(autoSettings.lastRunAt).toLocaleString("fr-FR") : "jamais"}.</p>
            <div className="extension-actions">
              <button className="button button-outline" type="button" onClick={onRunAuto}>Lancer le cycle maintenant</button>
            </div>
          </div>
        </section>
        <section className="settings-panel">
          <div className="settings-panel-icon"><ShieldCheck size={19} /></div>
          <div className="settings-panel-copy">
            <h2>Sauvegarder votre espace</h2>
            <p>Créez une copie chiffrée de votre profil, de vos préférences et de vos candidatures. Supabase reste votre espace de travail principal ; une sauvegarde n’est jamais envoyée sans votre clic.</p>
            <div className="backup-inputs">
              <label htmlFor="backup-passphrase">Phrase secrète de la sauvegarde (12 caractères minimum)</label>
              <input id="backup-passphrase" type="password" autoComplete="new-password" value={backupPassphrase} onChange={(event) => setBackupPassphrase(event.target.value)} />
              <label htmlFor="backup-confirmation">Confirmer la phrase secrète</label>
              <input id="backup-confirmation" type="password" autoComplete="new-password" value={backupConfirmation} onChange={(event) => setBackupConfirmation(event.target.value)} />
            </div>
            <p><strong>Conservez cette phrase secrète hors de l’application.</strong> Nous ne pouvons pas la récupérer. La sauvegarde est chiffrée avant de quitter votre navigateur. La même phrase sert à restaurer un fichier.</p>
            <div className="extension-actions">
              <button className="button button-primary" type="button" disabled={backupBusy} onClick={() => void runBackup("cloud")}>
                {driveReady ? "Sauvegarde cloud (Google Drive)" : "Sauvegarde cloud automatique"}
              </button>
              {!isLocalMode && <button className="button button-outline" type="button" disabled={backupBusy} onClick={() => void runBackup("supabase")}>Sauvegarder sur Supabase</button>}
              <button className="button button-outline" type="button" disabled={backupBusy} onClick={() => void runBackup("download")}>Télécharger la sauvegarde</button>
            </div>
            {!googleClientId && <p className="backup-note">La sauvegarde cloud est active sans configuration : elle utilise automatiquement votre espace privé Supabase. Pour enregistrer aussi sur Google Drive, saisissez votre ID client public ci-dessous.</p>}
            {googleClientId && !driveReady && <p className="backup-note">Connexion Google en cours de chargement. La sauvegarde cloud utilise Supabase en attendant.</p>}
            {googleClientId && driveReady && <p className="backup-note">Connexion Google prête : « Sauvegarde cloud (Google Drive) » ouvrira la fenêtre d’autorisation Google. Utilisez Chrome ou Edge.</p>}
            <details className="backup-admin">
              <summary>Configurer Google Drive (ID client public)</summary>
              <p>
                Collez l’ID client OAuth public d’une application Web Google, avec
                <code> drive.file</code> et l’adresse du site autorisée. Il est conservé
                seulement dans ce navigateur et ne donne accès à aucun mot de passe Google.
                {googleClientId && " Vous pouvez corriger l’ID actuel ici."}
              </p>
              <ol className="backup-admin-steps">
                <li>Ouvrez <code>console.cloud.google.com</code> avec le compte Google qui doit héberger les sauvegardes, puis créez ou sélectionnez un projet.</li>
                <li>Dans <strong>APIs &amp; Services → Library</strong>, activez <strong>Google Drive API</strong>.</li>
                <li>Dans <strong>Google Auth Platform</strong>, choisissez le type <strong>Externe</strong>, ajoutez le scope <code>https://www.googleapis.com/auth/drive.file</code> et inscrivez votre adresse comme utilisateur test (ou publiez l’application).</li>
                <li>Dans <strong>Credentials → Create credentials → OAuth client ID → Web application</strong>, ajoutez l’origine autorisée <code>https://aubaine-job.josuemitimajoseph.workers.dev</code> (aucun redirect URI n’est nécessaire).</li>
                <li>Copiez l’<strong>ID client</strong> (il se termine par <code>.apps.googleusercontent.com</code>) et collez-le ci-dessous. Ne collez jamais le <em>client secret</em>.</li>
              </ol>
              <p className="backup-note">
                La fenêtre d’autorisation Google ne s’ouvre pas dans le navigateur intégré de l’application :
                faites le test de sauvegarde dans Chrome ou Edge. Le reste de l’application fonctionne ici.
              </p>
              <div className="backup-admin-row">
                <input
                  type="text"
                  inputMode="url"
                  autoComplete="off"
                  spellCheck={false}
                  aria-label="ID client OAuth Google"
                  placeholder="1234567890-abc.apps.googleusercontent.com"
                  value={driveClientInput}
                  onChange={(event) => setDriveClientInput(event.target.value)}
                />
                <button className="button button-outline" type="button" disabled={!driveClientInput.trim()} onClick={activateDrive}>
                  {googleClientId ? "Modifier l’ID" : "Enregistrer l’ID"}
                </button>
                {googleClientId && (
                  <button className="button button-outline" type="button" onClick={removeDriveClientId}>
                    Retirer l’ID local
                  </button>
                )}
              </div>
            </details>
            {savedBackups.length > 0 && (
              <div className="backup-restore">
                <strong>Vos sauvegardes privées Supabase</strong>
                {savedBackups.map((name) => (
                  <div className="backup-file-row" key={name}>
                    <span className="backup-file-name">{name}</span>
                    <button className="backup-file-action" type="button" disabled={backupBusy} onClick={() => void downloadSupabaseBackup(name)}>
                      <ArrowDownToLine size={13} /> Télécharger
                    </button>
                    <button className="backup-file-action" type="button" disabled={backupBusy || backupPassphrase.length < 12} onClick={() => void restoreSupabaseBackup(name)}>
                      <RotateCcw size={13} /> Restaurer
                    </button>
                  </div>
                ))}
                <p>Saisissez la phrase secrète ci-dessus, puis cliquez sur « Restaurer » pour une sauvegarde Supabase.</p>
              </div>
            )}
            <div className="backup-restore">
              <label htmlFor="backup-file">Restaurer un fichier chiffré (.json)</label>
              <input id="backup-file" type="file" accept=".json,application/json" onChange={(event) => setBackupFile(event.target.files?.[0] ?? null)} />
              <button className="button button-outline" type="button" disabled={backupBusy || !backupFile} onClick={() => void runRestore()}>Restaurer avec la phrase secrète</button>
              <p>Pour une sauvegarde Google Drive, téléchargez le fichier puis sélectionnez-le ici. Les sauvegardes Supabase se restaurent directement dans la liste ci-dessus. Le profil et les préférences seront remplacés ; les candidatures seront ajoutées sans supprimer les dossiers actuels.</p>
            </div>
            {backupMessage && <p className="backup-success" role="status">{backupMessage} {driveLink && <a href={driveLink} target="_blank" rel="noopener noreferrer">Voir dans Drive</a>}</p>}
            {backupError && <p className="backup-error" role="alert">{backupError}</p>}
          </div>
        </section>
        <section className="settings-panel company-settings-panel">
          <div className="company-settings-copy">
            <span className="company-kicker">À PROPOS DU SERVICE</span>
            <h2>Conçu par Aubaine Service</h2>
            <p>En savoir plus sur l’entreprise derrière AUBAINE JOB.</p>
          </div>
          <button className="company-about-button" onClick={() => setShowCompany(true)}>
            À propos <ArrowRight size={15} />
          </button>
        </section>
        <section className="settings-panel">
          <div className="settings-panel-icon"><Phone size={19} /></div>
          <div className="settings-panel-copy">
            <h2>Contact Aubaine Service</h2>
            <p className="settings-contact">
              <span><MapPin size={12} /> Bukavu, RDC</span>
              <a href="tel:+243851306600">+243 851 306 600</a>
              <a href="tel:+243962864878">0962 864 878</a>
              <a href="tel:+243823634117">0823 634 117</a>
              <a href="mailto:aubaineservice6@gmail.com">aubaineservice6@gmail.com</a>
              <a href="mailto:josuemitimajoseph@gmail.com">josuemitimajoseph@gmail.com</a>
            </p>
          </div>
        </section>
        <p className="settings-footnote">AUBAINE JOB v{APP_VERSION} · Les envois de candidatures restent soumis à votre autorisation.</p>
      </div>
    </>
  );
}

