import { lazy, Suspense, useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from "react";
import type { User } from "@supabase/supabase-js";
import {
  ArrowDownToLine,
  ArrowRight,
  BriefcaseBusiness,
  Building2,
  CalendarDays,
  Check,
  ChevronDown,
  CircleHelp,
  ClipboardList,
  Compass,
  FileText,
  Files,
  Filter,
  LayoutDashboard,
  LogOut,
  Mail,
  MapPin,
  Menu,
  Phone,
  Plus,
  Puzzle,
  RotateCcw,
  Search,
  Send,
  Settings2,
  ShieldCheck,
  Sparkles,
  Star,
  Trash2,
  UserRound,
  X,
} from "lucide-react";
import {
  EMPTY_PROFILE,
  STATUS_LABELS,
  type AppSection,
  type ApplicationRecord,
  type ApplicationStatus,
  type CvAdaptation,
  type CvDocument,
  type MasterProfile,
  type MatchFactors,
  type PreparationKind,
  type PreparationKit,
  type SearchPreferences,
  type WorkspaceState,
} from "./types";
import {
  deleteRemoteApplication,
  deleteRemoteCvAdaptation,
  deleteRemoteCvDocument,
  getLocalWorkspace,
  loadRemoteWorkspace,
  persistLocalWorkspace,
  saveRemoteApplication,
  saveRemoteCvAdaptation,
  saveRemoteCvDocument,
  saveRemotePreferences,
  saveRemoteProfile,
} from "./lib/repository";
import {
  createDocxCv,
  createDocxReport,
  createHtmlReport,
  downloadBlob,
  filterApplicationsByDate,
  isFollowUpDue,
} from "./lib/report";
import { adaptCvWithAi, extractOfferFromPdf, importCvWithAi, importOfferFromUrl, parseOfferFromText, prepareWithAi, readCvFile, readOfferPdf, type ImportedOfferResult, type OfferTextResult } from "./lib/cv-import";
import {
  buildApplicationDossier,
  createApplicationDossierDocx,
  createApplicationDossierZip,
  type ApplicationDossier,
} from "./lib/application-dossier";
import { calculateMatchScore } from "./lib/scoring";
import { getRecommendation, RECOMMENDATION_LABELS, type Recommendation } from "./lib/recommendation";
import { HUMANITARIAN_JOB_PORTALS, isManualSearchDisabled, PUBLIC_JOB_PORTALS, UN_JOB_PORTALS } from "./lib/search-links";
import { discoverJobs, discoveredJobToApplication, isJobInRegion, type DiscoveryResult, type DiscoveredJob } from "./lib/job-discovery";
import { acquireAutoPilotLock, isAutoPilotDue, loadAutoPilot, pickAutoJobs, releaseAutoPilotLock, saveAutoPilot, type AutoPilotSettings } from "./lib/auto-pilot";
import { parseVeilleExport, veilleOfferToApplication } from "./lib/veille-import";
import { APPLIED_STATUSES, duplicateOfferMessage, findDuplicateOffer, isAlreadyApplied } from "./lib/offer-duplicate";
import { translateAuthError } from "./lib/auth-errors";
import { offerDeadlineIso, offerExpiryInfo, writeDeadlineToNotes } from "./lib/offer-expiry";
import { createAtsPack, createAtsZip } from "./lib/ats-export";
import { evaluateApplication, profileEvaluationText } from "./lib/auto-evaluate";
import { createEmailDraftZip } from "./lib/email-draft";
import { resolveBackupTarget, type BackupDestination } from "./lib/backup-target";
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
} from "./lib/drive-backup";
import { initialAuthHash, supabase } from "./lib/supabase";
import { APP_VERSION } from "./lib/app-version";
import { TRAINING_CATEGORIES, TRAINING_LINKS } from "./lib/training-links";

// Pages lourdes chargées à la demande : elles ne sont téléchargées qu'à l'ouverture de leur section.
const CareerCompassPage = lazy(() =>
  import("./pages/CareerCompass").then((module) => ({ default: module.CareerCompassPage })),
);
const TalentHubPage = lazy(() =>
  import("./pages/TalentHub").then((module) => ({ default: module.TalentHubPage })),
);

const DRAFT_STATUSES = new Set<ApplicationStatus>(["prepared", "awaiting_approval"]);
const hasDraftContent = (item: ApplicationRecord) =>
  DRAFT_STATUSES.has(item.status) || Boolean(item.coverLetter.trim() || item.recruiterMessage.trim());

const navigation: { id: AppSection; label: string; icon: typeof LayoutDashboard }[] = [
  { id: "overview", label: "Vue d’ensemble", icon: LayoutDashboard },
  { id: "cvs", label: "Mes CVs", icon: Files },
  { id: "applications", label: "Mes candidatures", icon: ClipboardList },
  { id: "profile", label: "Profil maître", icon: UserRound },
  { id: "search", label: "Recherche", icon: Search },
  { id: "preparation", label: "Préparation", icon: FileText },
  { id: "reports", label: "Rapports", icon: CalendarDays },
  { id: "settings", label: "Paramètres", icon: Settings2 },
  { id: "formation", label: "Formation", icon: Compass },
];

const talentNavigation: { id: AppSection; label: string; icon: typeof LayoutDashboard }[] = [
  { id: "compass", label: "Boussole carrière", icon: Compass },
  { id: "talent", label: "Aubaine Talent", icon: Building2 },
];

const blankApplication = (): ApplicationRecord => ({
  id: crypto.randomUUID(),
  company: "",
  role: "",
  location: "",
  source: "",
  url: "",
  publishedAt: "",
  contractType: "",
  workMode: "",
  salary: "",
  matchScore: null,
  matchFactors: null,
  disqualifierReason: "",
  status: "discovered",
  appliedAt: "",
  jobDescription: "",
  cvVersion: "",
  coverLetter: "",
  recruiterMessage: "",
  recruiterContact: "",
  followUpAt: "",
  notes: "",
  isDemo: false,
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
});

function clearAuthHash() {
  if (typeof window === "undefined" || !window.location.href.includes("#")) return;
  window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}`);
}

function App() {
  const [user, setUser] = useState<User | null>(null);
  const [workspace, setWorkspace] = useState<WorkspaceState | null>(null);
  const [section, setSection] = useState<AppSection>("overview");
  const [isLocalMode] = useState(!supabase);
  const [isLoading, setIsLoading] = useState(Boolean(supabase));
  const [loadError, setLoadError] = useState("");
  const [authLinkError] = useState(() => {
    const params = new URLSearchParams(initialAuthHash.slice(1));
    const description = params.get("error_description");
    return description ? translateAuthError(description.replace(/\+/g, " ")) : "";
  });
  const [recoveryMode, setRecoveryMode] = useState(
    () => Boolean(supabase) && initialAuthHash.includes("type=recovery"),
  );
  const [toast, setToast] = useState("");
  const [isMobileNavOpen, setIsMobileNavOpen] = useState(false);
  const [autoSettings, setAutoSettings] = useState<AutoPilotSettings>(() => loadAutoPilot());
  const autoRunning = useRef(false);

  useEffect(() => {
    const client = supabase;
    if (!client) {
      try {
        const saved = getLocalWorkspace();
        setWorkspace(saved);
      } catch (error) {
        setLoadError(error instanceof Error ? error.message : "Impossible de charger les données locales.");
      } finally {
        setIsLoading(false);
      }
      return;
    }

    if (initialAuthHash.includes("error_description")) clearAuthHash();

    let active = true;
    const initialize = async () => {
      const { data, error } = await client.auth.getSession();
      if (!active) return;
      if (error) setLoadError(translateAuthError(error.message));
      setUser(data.session?.user ?? null);
      setIsLoading(false);
    };
    void initialize();
    const { data } = client.auth.onAuthStateChange((event, session) => {
      setUser(session?.user ?? null);
      setLoadError("");
      if (event === "PASSWORD_RECOVERY") setRecoveryMode(true);
    });
    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!supabase || !user) return;
    let active = true;
    setWorkspace(null);
    setIsLoading(true);
    void loadRemoteWorkspace(supabase, user.id)
      .then((loaded) => {
        if (active) {
          setWorkspace(loaded);
          setLoadError("");
        }
      })
      .catch((error: unknown) => {
        if (active) setLoadError(error instanceof Error ? error.message : "Impossible de charger votre espace.");
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user]);

  useEffect(() => {
    if (!toast) return;
    const timeout = window.setTimeout(() => setToast(""), 3600);
    return () => window.clearTimeout(timeout);
  }, [toast]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [section]);

  const updateWorkspace = (next: WorkspaceState | ((current: WorkspaceState) => WorkspaceState)) => {
    setWorkspace((current) => {
      if (!current) return null;
      const resolved = typeof next === "function" ? next(current) : next;
      if (isLocalMode) {
        persistLocalWorkspace({ ...resolved, demoMode: resolved.applications.some((item) => item.isDemo) });
      }
      return resolved;
    });
  };

  const handleSaveApplication = async (record: ApplicationRecord) => {
    if (!workspace) return;
    const updated = { ...record, updatedAt: new Date().toISOString() };
    const duplicate = findDuplicateOffer(
      workspace.applications.filter((item) => item.id !== updated.id),
      updated,
    );
    if (duplicate) {
      throw new Error(duplicateOfferMessage(duplicate));
    }
    if (supabase && user) {
      const saved = await saveRemoteApplication(supabase, user.id, updated);
      setWorkspace((current) => current && ({
        ...current,
        applications: [saved, ...current.applications.filter((item) => item.id !== saved.id)],
      }));
    } else {
      setWorkspace((current) => {
        const next = current && {
          ...current,
          applications: [updated, ...current.applications.filter((item) => item.id !== updated.id)],
        };
        if (next) persistLocalWorkspace({ ...next, demoMode: next.applications.some((item) => item.isDemo) });
        return next;
      });
    }
    setToast("Candidature enregistrée.");
  };

  const handleDeleteApplication = async (id: string) => {
    if (!workspace) return;
    if (supabase && user && !id.startsWith("demo-")) {
      await deleteRemoteApplication(supabase, user.id, id);
    }
    updateWorkspace({
      ...workspace,
      applications: workspace.applications.filter((item) => item.id !== id),
    });
    setToast("Candidature supprimée.");
  };

  const handleSaveProfile = async (profile: MasterProfile) => {
    if (!workspace) return;
    if (supabase && user) await saveRemoteProfile(supabase, user.id, profile);
    updateWorkspace({ ...workspace, profile });
    setToast("Profil maître enregistré.");
  };

  const handleSavePreferences = async (preferences: SearchPreferences) => {
    if (!workspace) return;
    if (supabase && user) await saveRemotePreferences(supabase, user.id, preferences);
    updateWorkspace({ ...workspace, preferences });
    setToast("Critères de recherche enregistrés.");
  };

  const runAutoPilot = async (force = false) => {
    if (!workspace || autoRunning.current) return;
    if (!force && !isAutoPilotDue(autoSettings)) return;
    if (!force && !acquireAutoPilotLock()) return;
    autoRunning.current = true;
    try {
      const result = await discoverJobs(workspace.profile, workspace.preferences);
      const picked = pickAutoJobs(result.jobs, workspace.applications, autoSettings);
      let saved = 0;
      for (const job of picked) {
        try {
          if (supabase && user) await saveRemoteApplication(supabase, user.id, discoveredJobToApplication(job));
          saved += 1;
        } catch {
          // Une offre déjà suivie ou un échec réseau ne bloque pas le cycle.
        }
      }
      if (saved && supabase && user) setWorkspace(await loadRemoteWorkspace(supabase, user.id));
      const next = { ...autoSettings, lastRunAt: new Date().toISOString() };
      setAutoSettings(next);
      saveAutoPilot(next);
      setToast(saved
        ? `${saved} offre${saved === 1 ? "" : "s"} ajoutée${saved === 1 ? "" : "s"} automatiquement. Aucune candidature n’a été envoyée.`
        : "Cycle automatique terminé : aucune nouvelle offre pertinente.");
    } catch (error) {
      setToast(error instanceof Error ? `Cycle automatique : ${error.message}` : "Cycle automatique indisponible.");
    } finally {
      releaseAutoPilotLock();
      autoRunning.current = false;
    }
  };

  useEffect(() => {
    if (!workspace || !user) return;
    if (!isAutoPilotDue(autoSettings)) return;
    void runAutoPilot();
  }, [workspace, user, autoSettings]);

  const handleSaveDraft = async (record: ApplicationRecord) => {
    await handleSaveApplication(record);
    setToast("Votre brouillon est enregistré. Aucun envoi n’a été effectué.");
  };

  const handleSaveCvDocument = async (document: CvDocument) => {
    if (!workspace) return;
    let saved = document;
    if (supabase && user) {
      saved = await saveRemoteCvDocument(supabase, user.id, document);
    }
    updateWorkspace({
      ...workspace,
      cvDocuments: [
        saved,
        ...workspace.cvDocuments
          .filter((item) => item.id !== saved.id)
          .map((item) => (saved.isPrimary ? { ...item, isPrimary: false } : item)),
      ],
    });
    setToast(saved.isPrimary ? "CV principal enregistré." : "CV enregistré.");
  };

  const handleDeleteCvDocument = async (id: string) => {
    if (!workspace) return;
    if (supabase && user) await deleteRemoteCvDocument(supabase, user.id, id);
    updateWorkspace({ ...workspace, cvDocuments: workspace.cvDocuments.filter((item) => item.id !== id) });
    setToast("CV supprimé.");
  };

  const handleSaveCvAdaptation = async (adaptation: CvAdaptation): Promise<CvAdaptation> => {
    if (!workspace) throw new Error("Votre espace n’est pas chargé.");
    let saved = adaptation;
    const isDemo = adaptation.applicationId.startsWith("demo-");
    if (supabase && user && !isDemo) saved = await saveRemoteCvAdaptation(supabase, user.id, adaptation);
    updateWorkspace((current) => ({
      ...current,
      cvAdaptations: [saved, ...current.cvAdaptations.filter((item) => item.applicationId !== saved.applicationId)],
    }));
    setToast("CV adapté enregistré.");
    return saved;
  };

  const handleDeleteCvAdaptation = async (id: string) => {
    if (!workspace) return;
    const target = workspace.cvAdaptations.find((item) => item.id === id);
    if (supabase && user && target && !target.applicationId.startsWith("demo-")) {
      await deleteRemoteCvAdaptation(supabase, user.id, id);
    }
    updateWorkspace({ ...workspace, cvAdaptations: workspace.cvAdaptations.filter((item) => item.id !== id) });
    setToast("Adaptation supprimée.");
  };

  const handleImportCv = async (document: CvDocument, profile: MasterProfile) => {
    if (!workspace) return;
    let saved = document;
    if (supabase && user) {
      saved = await saveRemoteCvDocument(supabase, user.id, document);
      await saveRemoteProfile(supabase, user.id, profile);
    }
    updateWorkspace({
      ...workspace,
      profile,
      cvDocuments: [
        saved,
        ...workspace.cvDocuments
          .filter((item) => item.id !== saved.id)
          .map((item) => (saved.isPrimary ? { ...item, isPrimary: false } : item)),
      ],
    });
    setToast("CV importé et profil complété. Vérifiez les informations avant de les utiliser.");
  };

  const handleRestoreBackup = async (backup: WorkspaceState) => {
    if (!workspace) throw new Error("Votre espace n’est pas chargé.");
    const restoredProfile = { ...EMPTY_PROFILE, ...backup.profile };
    // Une restauration ne supprime jamais de dossiers existants. De nouveaux identifiants
    // évitent de modifier par erreur les candidatures d'un autre compte.
    const idMap = new Map<string, string>();
    const copies = backup.applications.map((item) => {
      const id = crypto.randomUUID();
      idMap.set(item.id, id);
      return { ...item, id, jobDescription: item.jobDescription ?? "", isDemo: false };
    });
    const cvDocuments = (backup.cvDocuments ?? []).map((item) => ({ ...item, id: crypto.randomUUID() }));
    const cvAdaptations = (backup.cvAdaptations ?? []).map((item) => ({
      ...item,
      id: crypto.randomUUID(),
      applicationId: idMap.get(item.applicationId) ?? "",
    })).filter((item) => item.applicationId);
    if (supabase && user) {
      await saveRemoteProfile(supabase, user.id, restoredProfile);
      await saveRemotePreferences(supabase, user.id, backup.preferences);
      for (const item of copies) await saveRemoteApplication(supabase, user.id, item);
      for (const item of cvDocuments) await saveRemoteCvDocument(supabase, user.id, item);
      for (const item of cvAdaptations) await saveRemoteCvAdaptation(supabase, user.id, item);
      setWorkspace(await loadRemoteWorkspace(supabase, user.id));
    } else {
      updateWorkspace({
        profile: restoredProfile,
        preferences: backup.preferences,
        applications: [...copies, ...workspace.applications],
        cvDocuments: [...cvDocuments, ...workspace.cvDocuments],
        cvAdaptations: [...cvAdaptations, ...workspace.cvAdaptations],
      });
    }
  };

  const signOut = async () => {
    if (!supabase) return;
    const { error } = await supabase.auth.signOut();
    if (error) setLoadError(`Déconnexion impossible : ${error.message}`);
    else {
      setWorkspace(null);
      setToast("Vous êtes déconnecté·e.");
    }
  };

  if (isLoading) {
    return <div className="loading-screen" role="status">Ouverture de votre espace…</div>;
  }
  if (supabase && recoveryMode) {
    return (
      <PasswordRecoveryScreen
        onDone={() => {
          clearAuthHash();
          setRecoveryMode(false);
        }}
      />
    );
  }
  if (loadError && !workspace && (user || !supabase)) {
    return (
      <div className="error-screen">
        <div className="error-mark"><CircleHelp size={24} /></div>
        <h1>Votre espace n’a pas pu être ouvert</h1>
        <p>{loadError}</p>
        {supabase && !user && <AuthScreen error={authLinkError} />}
        {user && (
          <div className="error-actions">
            <button className="button button-primary" onClick={() => window.location.reload()}>Réessayer</button>
            <button className="button button-outline" onClick={() => void signOut()}>Se déconnecter</button>
          </div>
        )}
      </div>
    );
  }
  if (supabase && !user) {
    return <AuthScreen error={loadError || authLinkError} />;
  }
  if (!workspace) {
    return <div className="loading-screen" role="status">Préparation de votre espace…</div>;
  }

  const activeSection =
    [...navigation, ...talentNavigation].find((item) => item.id === section)?.label ?? "Vue d’ensemble";
  const sectionContent: Record<AppSection, ReactNode> = {
    overview: (
      <Overview
        applications={workspace.applications}
        profile={workspace.profile}
        onNavigate={setSection}
        onNewApplication={() => setSection("applications")}
      />
    ),
    applications: (
      <ApplicationsPage
        applications={workspace.applications}
        profile={workspace.profile}
        cvDocuments={workspace.cvDocuments}
        cvAdaptations={workspace.cvAdaptations}
        scoreThreshold={workspace.preferences.scoreThreshold}
        onSave={handleSaveApplication}
        onDelete={handleDeleteApplication}
      />
    ),
    cvs: (
      <CvPage
        documents={workspace.cvDocuments}
        profile={workspace.profile}
        onImport={handleImportCv}
        onSave={handleSaveCvDocument}
        onDelete={handleDeleteCvDocument}
      />
    ),
    profile: <ProfilePage profile={workspace.profile} onSave={handleSaveProfile} />,
    search: <SearchPage
      preferences={workspace.preferences}
      profile={workspace.profile}
      applications={workspace.applications}
      onSave={handleSavePreferences}
      onImport={handleSaveApplication}
      onNavigate={setSection}
    />,
    preparation: (
      <PreparationPage
        applications={workspace.applications}
        profile={workspace.profile}
        cvDocuments={workspace.cvDocuments}
        cvAdaptations={workspace.cvAdaptations}
        onSave={handleSaveDraft}
        onSaveAdaptation={handleSaveCvAdaptation}
        onDeleteAdaptation={handleDeleteCvAdaptation}
      />
    ),
    reports: <ReportsPage applications={workspace.applications} />,
    formation: <FormationPage />,
    compass: (
      <CareerCompassPage
        profile={workspace.profile}
        preferences={workspace.preferences}
        applicationCount={workspace.applications.length}
        onSavePreferences={handleSavePreferences}
        onNavigate={setSection}
      />
    ),
    talent: <TalentHubPage onNavigate={setSection} />,
    settings: <SettingsPage
      isLocalMode={isLocalMode}
      workspace={workspace}
      userId={user?.id}
      onRestore={handleRestoreBackup}
      autoSettings={autoSettings}
      onAutoSettings={(next) => {
        setAutoSettings(next);
        saveAutoPilot(next);
      }}
      onRunAuto={() => void runAutoPilot(true)}
    />,
  };

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">Aller au contenu principal</a>
      <aside className={`sidebar ${isMobileNavOpen ? "sidebar-open" : ""}`}>
        <a
          href="#accueil"
          className="brand"
          onClick={(event) => {
            event.preventDefault();
            setSection("overview");
            setIsMobileNavOpen(false);
          }}
        >
          <span className="brand-mark"><img className="brand-logo" src="/aubaine-service-mark.png" alt="" /></span>
          <span className="brand-name">AUBAINE <span>JOB</span></span>
        </a>
        <div className="workspace-label">MON ESPACE</div>
        <nav className="main-nav" aria-label="Navigation principale">
          {navigation.map(({ id, label, icon: Icon }) => (
            <button
              className={`nav-link ${section === id ? "nav-link-active" : ""}`}
              key={id}
              onClick={() => {
                setSection(id);
                setIsMobileNavOpen(false);
              }}
              aria-current={section === id ? "page" : undefined}
            >
              <Icon size={18} />
              <span>{label}</span>
              {id === "applications" && (
                <span className="nav-count">{workspace.applications.length}</span>
              )}
            </button>
          ))}
        </nav>
        <div className="workspace-label" style={{ marginTop: 24 }}>AUBAINE TALENT</div>
        <nav className="main-nav" aria-label="Espace talents">
          {talentNavigation.map(({ id, label, icon: Icon }) => (
            <button
              className={`nav-link ${section === id ? "nav-link-active" : ""}`}
              key={id}
              onClick={() => {
                setSection(id);
                setIsMobileNavOpen(false);
              }}
              aria-current={section === id ? "page" : undefined}
            >
              <Icon size={18} />
              <span>{label}</span>
              {id === "compass" && <span className="nav-new">NEW</span>}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className={`connection-card ${isLocalMode ? "connection-local" : ""}`}>
            <span className="connection-dot" />
            <div>
              <strong>{isLocalMode ? "Mode local" : "Espace sécurisé"}</strong>
              <span>{isLocalMode ? "Enregistré sur cet appareil" : "Données privées"}</span>
            </div>
            <ShieldCheck size={17} />
          </div>
          {supabase && (
            <button className="nav-link signout-link" onClick={() => void signOut()}>
              <LogOut size={18} /><span>Se déconnecter</span>
            </button>
          )}
          <div className="sidebar-footnote">AUBAINE JOB · Toutes les fonctions actives</div>
        </div>
      </aside>

      {isMobileNavOpen && (
        <button
          className="nav-backdrop"
          aria-label="Fermer le menu"
          onClick={() => setIsMobileNavOpen(false)}
        />
      )}
      <main className="main-panel" id="main-content" tabIndex={-1}>
        <header className="topbar" id="accueil">
          <button
            className="icon-button mobile-menu-button"
            aria-label={isMobileNavOpen ? "Fermer le menu" : "Ouvrir le menu"}
            onClick={() => setIsMobileNavOpen((open) => !open)}
          >
            {isMobileNavOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
          <div className="breadcrumb"><span>AUBAINE JOB</span><span className="breadcrumb-slash">/</span><strong>{activeSection}</strong></div>
          <div className="topbar-right">
            <span className="today-label">{new Intl.DateTimeFormat("fr-FR", { dateStyle: "long" }).format(new Date())}</span>
            <button className="avatar" aria-label="Voir mon profil" onClick={() => setSection("profile")}>
              {workspace.profile.fullName.trim().charAt(0).toUpperCase() || <UserRound size={17} />}
            </button>
          </div>
        </header>
        <div className="page-content">
          {isLocalMode && workspace.applications.some((item) => item.isDemo) && (
            <div className="demo-notice" role="note">
              <Sparkles size={16} />
              <span><strong>Mode de démonstration.</strong> Les dossiers « Exemple » sont fictifs et restent dans ce navigateur.</span>
              <button onClick={() => {
                if (!workspace) return;
                const next = { ...workspace, applications: workspace.applications.filter((item) => !item.isDemo) };
                updateWorkspace(next);
                setToast("Les exemples ont été retirés.");
              }}>Retirer les exemples</button>
            </div>
          )}
          {loadError && (
            <div className="inline-error" role="alert">
              <CircleHelp size={17} /> {loadError}
            </div>
          )}
          <Suspense fallback={<div className="page-loading" role="status">Chargement de l’espace…</div>}>
            {sectionContent[section]}
          </Suspense>
        </div>
      </main>
      {toast && <div className="toast" role="status"><Check size={17} />{toast}</div>}
    </div>
  );
}

type AuthMode = "signin" | "signup" | "reset";

function AuthScreen({ error: initialError = "" }: { error?: string }) {
  const [mode, setMode] = useState<AuthMode>("signin");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState(initialError);
  const [notice, setNotice] = useState("");
  const [confirmationRequired, setConfirmationRequired] = useState(false);
  const [busy, setBusy] = useState(false);

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setError("");
    setNotice("");
    setConfirmationRequired(false);
    setPassword("");
    setConfirmPassword("");
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!supabase) return;
    setBusy(true);
    setError("");
    setNotice("");
    setConfirmationRequired(false);

    if (mode === "reset") {
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: window.location.origin,
      });
      setBusy(false);
      if (resetError) {
        setError(translateAuthError(resetError.message));
        return;
      }
      setNotice("Si un compte existe pour cette adresse, un lien de réinitialisation vient d’être envoyé.");
      return;
    }

    if (mode === "signup" && password !== confirmPassword) {
      setBusy(false);
      setError("Les deux mots de passe ne correspondent pas.");
      return;
    }

    const result = mode === "signin"
      ? await supabase.auth.signInWithPassword({ email: email.trim(), password })
      : await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { data: { full_name: fullName.trim() }, emailRedirectTo: window.location.origin },
        });
    setBusy(false);
    if (result.error) {
      setError(translateAuthError(result.error.message));
      setConfirmationRequired(result.error.message.toLowerCase().includes("email not confirmed"));
      return;
    }
    if (mode === "signup" && !result.data.session) {
      setConfirmationRequired(true);
      setNotice("Compte créé. Vérifiez votre adresse e-mail pour confirmer l’inscription.");
    }
  };

  const resendConfirmation = async () => {
    if (!supabase) return;
    if (!email.trim()) {
      setError("Saisissez d’abord votre adresse e-mail.");
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    const { error: resendError } = await supabase.auth.resend({
      type: "signup",
      email: email.trim(),
      options: { emailRedirectTo: window.location.origin },
    });
    setBusy(false);
    if (resendError) {
      setError(translateAuthError(resendError.message));
      return;
    }
    setConfirmationRequired(false);
    setNotice("Un nouvel e-mail de confirmation vient d’être envoyé. Pensez à vérifier les courriers indésirables.");
  };

  const title = mode === "signin"
    ? "Retrouvez votre espace."
    : mode === "signup"
      ? "Créez votre espace."
      : "Réinitialisez votre mot de passe.";
  const subtitle = mode === "signin"
    ? "Votre recherche d’emploi, organisée et protégée."
    : mode === "signup"
      ? "Un compte personnel, isolé et protégé par Supabase."
      : "Saisissez votre adresse e-mail pour recevoir un lien sécurisé.";

  return (
    <div className="auth-page">
      <div className="auth-shell">
      <form className="auth-panel" onSubmit={(event) => void submit(event)}>
        <a className="auth-brand" href="/" aria-label="Aubaine Service — Tech Solution Pro">
          <img
            className="auth-logo"
            src="/aubaine-service-logo.png"
            alt="Aubaine Service — Tech Solution Pro"
            width={760}
            height={480}
          />
          <span className="auth-app-name">AUBAINE JOB</span>
        </a>
        <h1>{title}</h1>
        <p>{subtitle}</p>
        {error && <div className="form-alert" role="alert">{error}</div>}
        {notice && <div className="form-success" role="status">{notice}</div>}
        {confirmationRequired && (
          <button
            type="button"
            className="text-button auth-resend"
            disabled={busy}
            onClick={() => void resendConfirmation()}
          >
            Renvoyer l’e-mail de confirmation
          </button>
        )}
        {mode === "signup" && (
          <label className="field">
            <span>Nom complet</span>
            <input autoComplete="name" required value={fullName} onChange={(event) => setFullName(event.target.value)} />
          </label>
        )}
        <label className="field">
          <span>Adresse e-mail</span>
          <input type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} />
        </label>
        {mode !== "reset" && (
          <label className="field">
            <span>Mot de passe</span>
            <input
              type="password"
              autoComplete={mode === "signin" ? "current-password" : "new-password"}
              minLength={8}
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </label>
        )}
        {mode === "signup" && (
          <label className="field">
            <span>Confirmer le mot de passe</span>
            <input
              type="password"
              autoComplete="new-password"
              minLength={8}
              required
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
            />
          </label>
        )}
        <button className="button button-primary auth-submit" disabled={busy}>
          {busy ? "Un instant…" : mode === "signin" ? "Se connecter" : mode === "signup" ? "Créer mon compte" : "Envoyer le lien"}
        </button>
        {mode === "signin" && (
          <button type="button" className="text-button auth-forgot" onClick={() => switchMode("reset")}>
            Mot de passe oublié ?
          </button>
        )}
        <button
          type="button"
          className="text-button auth-switch"
          onClick={() => switchMode(mode === "signin" ? "signup" : "signin")}
        >
          {mode === "reset"
            ? "Revenir à la connexion"
            : mode === "signin"
              ? "Première visite ? Créer un compte"
              : "Déjà un compte ? Se connecter"}
        </button>
        <p className="auth-privacy"><ShieldCheck size={15} /> Vos données restent isolées dans votre espace.</p>
        <p className="auth-contact">
          Besoin d’aide ? <a href="mailto:aubaineservice6@gmail.com">aubaineservice6@gmail.com</a>
          <span aria-hidden="true">·</span>
          <a href="mailto:josuemitimajoseph@gmail.com">josuemitimajoseph@gmail.com</a>
          <span aria-hidden="true">·</span>
          <a href="tel:+243851306600">+243 851 306 600</a>
        </p>
      </form>
      <aside className="auth-story">
        <span className="auth-story-badge"><Sparkles size={13} /> AUBAINE TALENT</span>
        <h2>Votre carrière ne se joue pas au hasard.</h2>
        <p>Un espace professionnel qui relie votre profil, vos candidatures et les décisions qui font réellement avancer votre parcours.</p>
        <ul>
          <li><Compass size={18} /><div><strong>Boussole de carrière</strong><span>Score de préparation, compétences, salaire et plan 90 jours.</span></div></li>
          <li><Building2 size={18} /><div><strong>Aubaine Talent</strong><span>SIRH, présences, paie et marketplace de talents vérifiés.</span></div></li>
          <li><ShieldCheck size={18} /><div><strong>Vous gardez le contrôle</strong><span>Aucune candidature envoyée sans votre accord explicite.</span></div></li>
        </ul>
        <div className="auth-story-foot">AUBAINE JOB · RDC & Afrique</div>
      </aside>
      </div>
    </div>
  );
}

function PasswordRecoveryScreen({ onDone }: { onDone: () => void }) {
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!supabase || saved) return;
    if (password !== confirmPassword) {
      setError("Les deux mots de passe ne correspondent pas.");
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    const { error: updateError } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (updateError) {
      setError(translateAuthError(updateError.message));
      return;
    }
    setSaved(true);
    setNotice("Votre mot de passe a bien été mis à jour. Ouverture de votre espace…");
    window.setTimeout(onDone, 1200);
  };

  return (
    <div className="auth-page">
      <form className="auth-panel" onSubmit={(event) => void submit(event)}>
        <a className="auth-brand" href="/" aria-label="Aubaine Service — Tech Solution Pro">
          <img
            className="auth-logo"
            src="/aubaine-service-logo.png"
            alt="Aubaine Service — Tech Solution Pro"
            width={760}
            height={480}
          />
          <span className="auth-app-name">AUBAINE JOB</span>
        </a>
        <h1>Choisissez un nouveau mot de passe.</h1>
        <p>Votre lien de réinitialisation est actif. Définissez un mot de passe d’au moins 8 caractères.</p>
        {error && <div className="form-alert" role="alert">{error}</div>}
        {notice && <div className="form-success" role="status">{notice}</div>}
        <label className="field">
          <span>Nouveau mot de passe</span>
          <input
            type="password"
            autoComplete="new-password"
            minLength={8}
            required
            autoFocus
            disabled={saved}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </label>
        <label className="field">
          <span>Confirmer le mot de passe</span>
          <input
            type="password"
            autoComplete="new-password"
            minLength={8}
            required
            disabled={saved}
            value={confirmPassword}
            onChange={(event) => setConfirmPassword(event.target.value)}
          />
        </label>
        <button className="button button-primary auth-submit" disabled={busy || saved}>
          {busy ? "Un instant…" : saved ? "Mot de passe enregistré" : "Enregistrer le mot de passe"}
        </button>
        <button type="button" className="text-button auth-switch" onClick={() => void cancelRecovery(onDone)}>
          Revenir à la connexion
        </button>
        <p className="auth-privacy"><ShieldCheck size={15} /> Vos données restent isolées dans votre espace.</p>
        <p className="auth-contact">
          Besoin d’aide ? <a href="mailto:aubaineservice6@gmail.com">aubaineservice6@gmail.com</a>
          <span aria-hidden="true">·</span>
          <a href="mailto:josuemitimajoseph@gmail.com">josuemitimajoseph@gmail.com</a>
          <span aria-hidden="true">·</span>
          <a href="tel:+243851306600">+243 851 306 600</a>
        </p>
      </form>
    </div>
  );
}

async function cancelRecovery(onDone: () => void) {
  await supabase?.auth.signOut();
  onDone();
}

function PageHeading({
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

function Overview({
  applications,
  profile,
  onNavigate,
  onNewApplication,
}: {
  applications: ApplicationRecord[];
  profile: MasterProfile;
  onNavigate: (section: AppSection) => void;
  onNewApplication: () => void;
}) {
  const active = applications.filter((item) => !["closed", "rejected"].includes(item.status));
  const submitted = applications.filter((item) => ["submitted", "confirmation_unverified", "follow_up", "interview", "offer_received"].includes(item.status));
  const interviews = applications.filter((item) => item.status === "interview");
  const dueFollowUps = applications.filter((item) => item.followUpAt && item.followUpAt <= new Date().toISOString().slice(0, 10));
  const missingProfile = [
    !profile.fullName,
    !profile.headline,
    !profile.experience,
    !profile.education,
    !profile.skills,
    !profile.languages,
  ].filter(Boolean).length;
  const recent = [...applications].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 4);

  return (
    <>
      <PageHeading
        title={`Bonjour${profile.fullName ? `, ${profile.fullName.split(" ")[0]}` : ""}.`}
        description="Gardez le fil de vos démarches et choisissez la prochaine action utile."
        action={<button className="button button-primary" onClick={onNewApplication}><Plus size={17} /> Nouvelle candidature</button>}
      />
      <section className="next-action-panel" aria-labelledby="next-action-title">
        <div className="next-action-copy">
          <div className="panel-kicker"><span className="pulse-dot" /> VOTRE PROCHAINE ÉTAPE</div>
          <h2 id="next-action-title">{missingProfile ? "Complétez votre Profil Maître" : dueFollowUps.length ? "Vérifiez vos relances prévues" : "Ajoutez votre prochaine opportunité"}</h2>
          <p>
            {missingProfile
              ? `${missingProfile} informations clés manquent. Un profil complet aide à évaluer les offres sans inventer votre parcours.`
              : dueFollowUps.length
                ? `${dueFollowUps.length} relance${dueFollowUps.length > 1 ? "s" : ""} à examiner. Aucun message ne sera envoyé automatiquement.`
                : "Enregistrez une offre pour préparer un dossier et suivre chaque étape."}
          </p>
          <button className="button button-light" onClick={() => onNavigate(missingProfile ? "profile" : dueFollowUps.length ? "applications" : "search")}>
            {missingProfile ? "Compléter mon profil" : dueFollowUps.length ? "Voir mes relances" : "Configurer ma recherche"} <ArrowRight size={16} />
          </button>
        </div>
        <div className="next-action-art" aria-hidden="true">
          <div className="orbit orbit-one"></div><div className="orbit orbit-two"></div>
          <div className="orbit-marker"><BriefcaseBusiness size={24} /></div>
          <span className="orbit-spark orbit-spark-one">✦</span><span className="orbit-spark orbit-spark-two">✳</span>
        </div>
      </section>

      <section className="stat-grid" aria-label="Résumé de votre recherche">
        <StatBlock label="Dossiers actifs" value={active.length} detail="Offres et candidatures en cours" icon={<ClipboardList size={17} />} />
        <StatBlock label="Candidatures suivies" value={submitted.length} detail="Envoyées ou en attente de réponse" icon={<ArrowDownToLine size={17} />} />
        <StatBlock label="Entretiens" value={interviews.length} detail="À préparer ou à venir" icon={<CalendarDays size={17} />} />
      </section>

      <section className="talent-strip" aria-label="Nouveautés AUBAINE TALENT">
        <button className="talent-tile talent-tile-compass" onClick={() => onNavigate("compass")}>
          <span className="talent-tile-icon"><Compass size={19} /></span>
          <div>
            <span className="talent-tile-kicker">Nouveau · innovation</span>
            <h3>Boussole de carrière</h3>
            <p>Score de préparation, compétences à renforcer, salaire et plan 90 jours.</p>
          </div>
          <ArrowRight size={17} />
        </button>
        <button className="talent-tile" onClick={() => onNavigate("talent")}>
          <span className="talent-tile-icon"><Building2 size={19} /></span>
          <div>
            <span className="talent-tile-kicker">Aubaine Talent</span>
            <h3>SIRH & marketplace talents</h3>
            <p>Présences, paie, recrutement vérifié et tarifs pour les organisations.</p>
          </div>
          <ArrowRight size={17} />
        </button>
      </section>

      <section className="job-pricing-banner" aria-label="Tarifs AUBAINE JOB">
        <div>
          <span className="job-pricing-kicker">TARIFS RDC · COMMUNAUTÉ</span>
          <strong>Gratuit pour les talents. Dès 4,90 $ pour les recruteurs.</strong>
          <p>JOB reste 100 % gratuit : profil, CV, candidatures et Boussole. Les organisations paient en CDF ou en USD, et les associations locales accèdent au tarif communauté.</p>
        </div>
        <button className="button button-outline" type="button" onClick={() => onNavigate("talent")}>Voir les tarifs <ArrowRight size={15} /></button>
      </section>

      <div className="overview-lower">
        <section className="content-section recent-section">
          <div className="section-title-row">
            <div><h2>Activité récente</h2><p>Les dossiers modifiés en dernier</p></div>
            <button className="text-button" onClick={() => onNavigate("applications")}>Tout voir <ArrowRight size={15} /></button>
          </div>
          {recent.length ? (
            <div className="recent-list">
              {recent.map((item) => <ApplicationRow key={item.id} application={item} />)}
            </div>
          ) : (
            <EmptyState title="Aucun dossier pour le moment" description="Ajoutez une offre pour commencer votre suivi." action={<button className="button button-outline" onClick={onNewApplication}><Plus size={16} /> Ajouter une offre</button>} />
          )}
        </section>
        <aside className="side-note">
          <div className="side-note-icon"><ShieldCheck size={19} /></div>
          <h2>À votre rythme, avec contrôle</h2>
          <p>Les recherches externes, prises de contact et candidatures ne sont jamais simulées. Vous gardez la main sur chaque envoi.</p>
          <button className="text-button" onClick={() => onNavigate("search")}>Voir les canaux disponibles <ArrowRight size={15} /></button>
        </aside>
      </div>
    </>
  );
}

function StatBlock({ label, value, detail, icon }: { label: string; value: number; detail: string; icon: ReactNode }) {
  return (
    <div className="stat-block">
      <div className="stat-head"><span>{label}</span><span className="stat-icon">{icon}</span></div>
      <div className="stat-value">{value.toString().padStart(2, "0")}</div>
      <div className="stat-detail">{detail}</div>
    </div>
  );
}

function ApplicationsPage({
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
        title="Candidatures"
        description={`${applications.length} dossier${applications.length === 1 ? "" : "s"}${expired.length ? ` · ${expired.length} offre${expired.length === 1 ? "" : "s"} expirée${expired.length === 1 ? "" : "s"} à nettoyer` : ""} · Chaque étape reste modifiable.`}
        action={<div className="page-heading-actions"><button className="button button-outline" type="button" disabled={evaluating} onClick={() => void evaluateAll()}>{evaluating ? "Évaluation en cours…" : "Évaluer toutes les offres"}</button><button className="button button-outline" type="button" disabled={emailBusy} onClick={() => void prepareAllEmails()}>{emailBusy ? "Génération…" : "Préparer tous les e-mails (ZIP)"}</button><button className="button button-primary" onClick={openNew}><Plus size={17} /> Ajouter une offre</button></div>}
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

function CvPage({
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
        title="Mes CVs"
        description="Importez votre CV une seule fois. L’IA en extrait votre parcours, complète votre profil et prépare des versions adaptées à chaque offre."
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

function ProfilePage({ profile, onSave }: { profile: MasterProfile; onSave: (profile: MasterProfile) => Promise<void> }) {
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
      <PageHeading title="Profil Maître" description="Votre référence vérifiée. Seules les informations saisies ici servent à vos dossiers." />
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

function SearchPage({
  preferences, profile, applications, onSave, onImport, onNavigate,
}: {
  preferences: SearchPreferences;
  profile: MasterProfile;
  applications: ApplicationRecord[];
  onSave: (preferences: SearchPreferences) => Promise<void>;
  onImport: (record: ApplicationRecord) => Promise<void>;
  onNavigate: (section: AppSection) => void;
}) {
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
  ].filter((channel) => form.sourceChannels.includes(["un", "humanitarian"].includes(channel.key) ? "published" : channel.key));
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
  const regionJobs = discovery ? discovery.jobs.filter((job) => isJobInRegion(job, form.locations)) : [];
  const importRegionJobs = async () => {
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
      let count = 0;
      let deja = 0;
      for (const offer of offers.slice(0, 20)) {
        const duplicate = findDuplicateOffer(applications, veilleOfferToApplication(offer));
        if (duplicate) {
          if (isAlreadyApplied(duplicate)) deja += 1;
          continue;
        }
        await onImport(veilleOfferToApplication(offer));
        count += 1;
      }
      setVeilleMessage(`${count} offre${count === 1 ? "" : "s"} de la veille locale enregistrée${count === 1 ? "" : "s"} pour relecture${deja ? ` · ${deja} déjà postulée${deja === 1 ? "" : "s"} ignorée${deja === 1 ? "" : "s"}` : ""}. Aucune candidature envoyée.`);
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
      <PageHeading title="Recherche" description="Cherchez des offres sur ReliefWeb et Humanitaires Jobs selon votre profil, ou ouvrez les autres portails dont Emploi.cd directement. Aucun envoi automatique." />
      <form className="search-settings" onSubmit={(event) => void submit(event)}>
        <div className="search-settings-main">
          <section className="form-section">
            <div className="form-section-heading"><div><h2>Offres proposées selon votre profil</h2><p>Recherche à la demande sur plusieurs sources publiques : ReliefWeb et Humanitaires Jobs (RD Congo). Emploi.cd est proposé en lien direct lorsque sa lecture automatique est bloquée.</p></div><Sparkles size={19} /></div>
            <p className="discovery-intro">Le logiciel interroge ces sources avec vos critères, puis classe les offres selon le profil maître et votre pays. Vos coordonnées ne sont jamais transmises aux sites. Le classement est indicatif : vérifiez l’annonce complète, sa date limite et vos qualifications avant toute candidature.</p>
            <button type="button" className="button button-primary" disabled={discoveryBusy || importingUrl !== ""} onClick={() => void searchAutomatically()}>{discoveryBusy ? "Recherche en cours…" : "Chercher des offres adaptées"}</button>
            {discoveryError && <p className="inline-error" role="alert">{discoveryError}</p>}
            {discovery && (
              <div className="discovery-results" aria-live="polite">
                <h3>{discovery.jobs.length} offre{discovery.jobs.length === 1 ? "" : "s"} repérée{discovery.jobs.length === 1 ? "" : "s"}</h3>
                <p>{discovery.source} · {discovery.method} · {discovery.feedsAvailable}/{discovery.feedsRequested} sources disponibles. Cette sélection ne couvre pas tous les sites ni toutes les offres.</p>
                {regionJobs.length > 0 && (
                  <div className="discovery-region">
                    <button type="button" className="button button-primary" disabled={importingUrl !== ""} onClick={() => void importRegionJobs()}>
                      {importingUrl === "region" ? "Enregistrement…" : `Enregistrer les ${regionJobs.length} offres de ${form.locations.split(/[,;\n]/)[0] || "votre région"}`}
                    </button>
                    {regionMessage && <span>{regionMessage}</span>}
                  </div>
                )}
                {!discovery.jobs.length && <p>Aucune annonce récente dans ces sources pour ces critères. Essayez les liens directs ci-dessous ou élargissez les critères.</p>}
                <div className="discovery-list">{discovery.jobs.map((job) => {
                  const duplicate = findDuplicateOffer(applications, discoveredJobToApplication(job));
                  const imported = Boolean(duplicate);
                  return <article className="discovery-job" key={job.url}>
                    <h4>{job.title}</h4>
                    <p><strong>{job.organization || "Organisation à vérifier"}</strong>{job.location ? ` · ${job.location}` : ""}</p>
                    <p>Publié : {job.publishedAt || "à vérifier"} · Clôture : {job.closingAt || "à vérifier"} · Pertinence indicative : {job.relevance}/100 · Indices communs : {job.matchingTerms.length ? job.matchingTerms.join(", ") : "aucun terme trouvé"}</p>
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
          </section>
          <section className="form-section">
            <div className="form-section-heading"><div><h2>Veille locale AUBAINE</h2><p>Importez le fichier produit par AUBAINE VEILLE EMPLOI. Les offres sont enregistrées comme « à vérifier », sans envoi et sans coordonnées transmises.</p></div><ArrowDownToLine size={19} /></div>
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

function PreparationPage({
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
        `Adaptation générée par ${result.provider === "cloudflare" ? "Cloudflare AI" : "Gemini"}. Relisez chaque ligne : l’IA ne crée aucune expérience.`,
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
        title="Préparation"
        description="Adaptez votre CV et votre lettre à chaque offre, puis relisez et exportez avant de postuler vous-même."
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
      dossier.coverLetter || dossier.recruiterMessage || "Je vous adresse ma candidature pour ce poste.",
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

function FormationPage() {
  const [category, setCategory] = useState<(typeof TRAINING_CATEGORIES)[number]>("Toutes");
  const [query, setQuery] = useState("");
  const q = query.trim().toLocaleLowerCase("fr");
  const visible = TRAINING_LINKS.filter((link) =>
    (category === "Toutes" || link.category === category)
    && (!q || `${link.name} ${link.organization} ${link.domains}`.toLocaleLowerCase("fr").includes(q)),
  );
  return (
    <>
      <PageHeading
        title="Formation gratuite"
        description={`${TRAINING_LINKS.length} plateformes officielles de formation gratuite · liens externes à vérifier avant inscription.`}
      />
      <div className="alert alert-info"><span>
        AUBAINE JOB ne dispense pas ces cours et ne collecte aucun compte sur ces plateformes.
        Les liens s’ouvrent dans un nouvel onglet ; vérifiez toujours l’adresse officielle avant de créer un compte.
      </span></div>
      <section className="toolbar" aria-label="Filtres des formations">
        <label className="search-field">
          <Search size={17} />
          <span className="sr-only">Rechercher une formation</span>
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Organisation, domaine, compétence…" />
        </label>
        <label className="select-filter">
          <Filter size={16} />
          <span className="sr-only">Catégorie de formation</span>
          <select value={category} onChange={(event) => setCategory(event.target.value as (typeof TRAINING_CATEGORIES)[number])}>
            {TRAINING_CATEGORIES.map((item) => <option value={item} key={item}>{item}</option>)}
          </select>
          <ChevronDown size={15} />
        </label>
        <span className="result-count">{visible.length} plateforme{visible.length === 1 ? "" : "s"}</span>
      </section>
      <div className="formation-grid">
        {visible.map((link) => <article className="formation-card" key={link.name}>
          <div className="formation-card-top"><span className="formation-category">{link.category}</span><span className="formation-free">Gratuit</span></div>
          <h3>{link.name}</h3>
          <p className="formation-org">{link.organization}</p>
          <p className="formation-domains">{link.domains}</p>
          <a className="button button-outline" href={link.url} target="_blank" rel="noopener noreferrer">Ouvrir la plateforme <ArrowRight size={14} /></a>
        </article>)}
      </div>
    </>
  );
}

function ReportsPage({ applications }: { applications: ApplicationRecord[] }) {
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
      <PageHeading title="Rapports" description="Exportez un état lisible de vos candidatures, filtré par date d’envoi." />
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

function SettingsPage({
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
      <PageHeading title="Paramètres" description="Gérez votre espace et consultez les informations du service." />
      <div className="settings-stack">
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

function ApplicationRow({ application }: { application: ApplicationRecord }) {
  return (
    <div className="recent-row">
      <div className="recent-company-mark">{application.company.charAt(0).toUpperCase() || "•"}</div>
      <div className="recent-description"><strong>{application.role}{application.isDemo && <em className="example-tag">Exemple</em>}</strong><span>{application.company}{application.location ? ` · ${application.location}` : ""}</span></div>
      <StatusBadge status={application.status} />
      <span className="recent-date">{application.updatedAt ? formatDate(application.updatedAt.slice(0, 10)) : "—"}</span>
    </div>
  );
}

function StatusBadge({ status }: { status: ApplicationStatus }) {
  return <span className={`status-badge status-${status}`}>{STATUS_LABELS[status]}</span>;
}

function RecommendationBadge({ recommendation }: { recommendation: Recommendation }) {
  return (
    <span className={`recommendation-badge recommendation-${recommendation}`}>
      {recommendation === "recommended" && <Sparkles size={11} />}
      {RECOMMENDATION_LABELS[recommendation]}
    </span>
  );
}

function EmptyState({ title, description, action }: { title: string; description: string; action?: ReactNode }) {
  return (
    <div className="empty-state">
      <div className="empty-state-mark"><ClipboardList size={22} /></div>
      <h2>{title}</h2><p>{description}</p>{action}
    </div>
  );
}

function Field({ label, required, children }: { label: string; required?: boolean; children: ReactNode }) {
  return <label className="field"><span>{label}{required && <span className="required-mark"> *</span>}</span>{children}</label>;
}

function formatDate(value: string): string {
  const date = new Date(`${value.slice(0, 10)}T12:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", year: "numeric" }).format(date);
}

export default App;
