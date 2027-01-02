import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import type { User } from "@supabase/supabase-js";
import {
  Building2,
  CalendarDays,
  Check,
  CircleHelp,
  ClipboardList,
  Compass,
  FileText,
  Files,
  GraduationCap,
  HeartHandshake,
  LayoutDashboard,
  LogOut,
  Menu,
  Search,
  Settings2,
  ShieldCheck,
  Sparkles,
  UserRound,
  Users,
  WifiOff,
  X,
} from "lucide-react";
import {
  EMPTY_PROFILE,
  type AppSection,
  type ApplicationRecord,
  type CvAdaptation,
  type CvDocument,
  type MasterProfile,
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
import { acquireAutoPilotLock, isAutoPilotDue, loadAutoPilot, pickAutoJobs, releaseAutoPilotLock, saveAutoPilot, type AutoPilotSettings } from "./lib/auto-pilot";
import { discoverJobs, discoveredJobToApplication } from "./lib/job-discovery";
import { duplicateOfferMessage, findDuplicateOffer } from "./lib/offer-duplicate";
import { translateAuthError } from "./lib/auth-errors";
import { initialAuthHash, supabase } from "./lib/supabase";
import {
  isAccessAllowed,
  markSessionEpoch,
  resolveAccessState,
  shouldForceSignOut,
  type AccessState,
} from "./lib/access-control";
import { OverviewPage } from "./pages/OverviewPage";
import { FormationPage } from "./pages/FormationPage";
import { ReportsPage } from "./pages/ReportsPage";
import { ProfilePage } from "./pages/ProfilePage";
import { SettingsPage } from "./pages/SettingsPage";
import { AuthScreen, PasswordRecoveryScreen } from "./pages/AuthScreens";
import { AccessGateScreen } from "./pages/AccessGate";
import { ApplicationsPage } from "./pages/ApplicationsPage";
import { CvPage } from "./pages/CvPage";
import { SearchPage } from "./pages/SearchPage";
import { OrganizationsPage } from "./pages/OrganizationsPage";
import { PreparationPage } from "./pages/PreparationPage";
import { roleFromUser } from "./lib/account-role";
import { localeIntlTag, useI18n, type MessageKey } from "./lib/i18n";

// Pages lourdes chargées à la demande : elles ne sont téléchargées qu'à l'ouverture de leur section.
const CareerCompassPage = lazy(() =>
  import("./pages/CareerCompass").then((module) => ({ default: module.CareerCompassPage })),
);
const TalentHubPage = lazy(() =>
  import("./pages/TalentHub").then((module) => ({ default: module.TalentHubPage })),
);
const ImpactPage = lazy(() =>
  import("./pages/ImpactPage").then((module) => ({ default: module.ImpactPage })),
);
const CareerCopilotPage = lazy(() =>
  import("./pages/CareerCopilot").then((module) => ({ default: module.CareerCopilotPage })),
);
const navigation: { id: AppSection; labelKey: MessageKey; icon: typeof LayoutDashboard }[] = [
  { id: "overview", labelKey: "nav.overview", icon: LayoutDashboard },
  { id: "copilot", labelKey: "nav.copilot", icon: Sparkles },
  { id: "cvs", labelKey: "nav.cvs", icon: Files },
  { id: "applications", labelKey: "nav.applications", icon: ClipboardList },
  { id: "profile", labelKey: "nav.profile", icon: UserRound },
  { id: "search", labelKey: "nav.search", icon: Search },
  { id: "organizations", labelKey: "nav.organizations", icon: Users },
  { id: "preparation", labelKey: "nav.preparation", icon: FileText },
  { id: "impact", labelKey: "nav.impact", icon: HeartHandshake },
  { id: "reports", labelKey: "nav.reports", icon: CalendarDays },
  { id: "settings", labelKey: "nav.settings", icon: Settings2 },
];

const talentNavigation: { id: AppSection; labelKey: MessageKey; icon: typeof LayoutDashboard }[] = [
  { id: "compass", labelKey: "nav.compass", icon: Compass },
  { id: "talent", labelKey: "nav.talent", icon: Building2 },
];

const formationNavigation: { id: AppSection; labelKey: MessageKey; icon: typeof LayoutDashboard }[] = [
  { id: "formation", labelKey: "nav.formation", icon: GraduationCap },
];

/** Liens directs (/impact, /copilote ou #impact, #copilote) après connexion. */
function initialSectionFromLocation(): AppSection {
  if (typeof window === "undefined") return "overview";
  const path = window.location.pathname.replace(/\/+$/, "").toLowerCase();
  const hash = window.location.hash.replace(/^#\/?/, "").toLowerCase();
  if (path === "/impact" || hash === "impact") return "impact";
  if (path === "/copilote" || path === "/copilot" || hash === "copilote" || hash === "copilot") return "copilot";
  return "overview";
}

function clearAuthHash() {
  if (typeof window === "undefined" || !window.location.href.includes("#")) return;
  window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}`);
}

function App() {
  const { locale, t } = useI18n();
  const [user, setUser] = useState<User | null>(null);
  const [workspace, setWorkspace] = useState<WorkspaceState | null>(null);
  const [section, setSection] = useState<AppSection>(initialSectionFromLocation);
  const [isLocalMode] = useState(!supabase);
  // Accès privé (décision du 31/12/2026) : aucun mode invité. Chaque compte connecté doit
  // être le propriétaire ou avoir été explicitement approuvé par lui.
  const [access, setAccess] = useState<AccessState | null>(null);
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
  const [isOnline, setIsOnline] = useState(() => (typeof navigator === "undefined" ? true : navigator.onLine));
  const [autoSettings, setAutoSettings] = useState<AutoPilotSettings>(() => loadAutoPilot());
  const autoRunning = useRef(false);
  const accessAllowed = !supabase || isAccessAllowed(access?.status);

  // Bandeau hors-ligne : signale la perte de réseau sans bloquer la consultation des données locales.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const goOnline = () => setIsOnline(true);
    const goOffline = () => setIsOnline(false);
    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);
    return () => {
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
    };
  }, []);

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
      // Déconnexion générale : tout navigateur connecté avant la décision d'accès privé
      // est déconnecté à sa première visite. Le marqueur évite de répéter l'opération.
      if (shouldForceSignOut()) {
        try {
          await client.auth.signOut({ scope: "local" });
        } catch {
          // Session déjà absente ou stockage inaccessible.
        }
        markSessionEpoch();
        if (!active) return;
        setUser(null);
        setAccess(null);
        setIsLoading(false);
        return;
      }
      const { data, error } = await client.auth.getSession();
      if (!active) return;
      if (error) setLoadError(translateAuthError(error.message));
      setUser(data.session?.user ?? null);
      setIsLoading(false);
    };
    void initialize();
    const { data } = client.auth.onAuthStateChange((event, session) => {
      if (shouldForceSignOut()) return;
      setUser(session?.user ?? null);
      setLoadError("");
      if (event === "PASSWORD_RECOVERY") setRecoveryMode(true);
    });
    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, []);

  // Statut d'accès du compte connecté : propriétaire, approuvé, en attente, refusé ou inconnu.
  useEffect(() => {
    const client = supabase;
    if (!client) return;
    if (!user) {
      setAccess(null);
      return;
    }
    let active = true;
    setAccess(null);
    void resolveAccessState(client, user.email).then((state) => {
      if (active) setAccess(state);
    });
    return () => {
      active = false;
    };
  }, [user]);

  const refreshAccess = async () => {
    if (!supabase || !user) return;
    const next = await resolveAccessState(supabase, user.email);
    setAccess(next);
    if (isAccessAllowed(next.status)) setToast("Accès accordé. Ouverture de votre espace…");
  };

  useEffect(() => {
    if (!supabase || !user) return;
    if (!accessAllowed) {
      setWorkspace(null);
      return;
    }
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
  }, [user, accessAllowed]);

  useEffect(() => {
    if (!toast) return;
    const timeout = window.setTimeout(() => setToast(""), 3600);
    return () => window.clearTimeout(timeout);
  }, [toast]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [section]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const path = window.location.pathname.replace(/\/+$/, "") || "/";
    const directSections: Partial<Record<AppSection, string>> = {
      impact: "/impact",
      copilot: "/copilote",
    };
    const target = directSections[section];
    if (target && path !== target) {
      window.history.replaceState(null, "", `${target}${window.location.search}`);
    } else if (!target && Object.values(directSections).includes(path)) {
      window.history.replaceState(null, "", `/${window.location.search}`);
    }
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
      setAccess(null);
      setWorkspace(null);
      setSection("overview");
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
  if (supabase && !user) {
    return <AuthScreen error={loadError || authLinkError} />;
  }
  if (supabase && user && !access) {
    return <div className="loading-screen" role="status">Vérification de votre accès…</div>;
  }
  if (supabase && user && access && !isAccessAllowed(access.status)) {
    return (
      <AccessGateScreen
        state={access}
        fullName={typeof user.user_metadata?.full_name === "string" ? user.user_metadata.full_name : ""}
        onRefresh={refreshAccess}
        onSignOut={signOut}
      />
    );
  }
  if (loadError && !workspace && (user || !supabase)) {
    return (
      <div className="error-screen">
        <div className="error-mark"><CircleHelp size={24} /></div>
        <h1>Votre espace n’a pas pu être ouvert</h1>
        <p>{loadError}</p>
        {user && (
          <div className="error-actions">
            <button className="button button-primary" onClick={() => window.location.reload()}>Réessayer</button>
            <button className="button button-outline" onClick={() => void signOut()}>Se déconnecter</button>
          </div>
        )}
      </div>
    );
  }
  if (!workspace) {
    return <div className="loading-screen" role="status">{t("shell.loadingWorkspace")}</div>;
  }

  const activeEntry = [
    ...navigation,
    ...talentNavigation,
    ...formationNavigation,
  ].find((item) => item.id === section);
  const activeSection = activeEntry ? t(activeEntry.labelKey) : t("nav.overview");
  const sectionContent: Record<AppSection, ReactNode> = {
    overview: (
      <OverviewPage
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
    organizations: (
      <OrganizationsPage
        profile={workspace.profile}
        preferences={workspace.preferences}
        applications={workspace.applications}
        role={user ? roleFromUser(user) : "candidate"}
        onImport={handleSaveApplication}
        onNavigate={setSection}
      />
    ),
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
    copilot: (
      <CareerCopilotPage
        applications={workspace.applications}
        profile={workspace.profile}
        cvDocuments={workspace.cvDocuments}
        cvAdaptations={workspace.cvAdaptations}
        ownerKey={user?.id ?? "local"}
        onNavigate={setSection}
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
    impact: <ImpactPage ownerKey={user?.id ?? "local"} />,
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
      <a className="skip-link" href="#main-content">{t("shell.skip")}</a>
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
        <div className="workspace-label">{t("shell.mySpace")}</div>
        <nav className="main-nav" aria-label={t("shell.mainNavAria")}>
          {navigation.map(({ id, labelKey, icon: Icon }) => (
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
              <span>{t(labelKey)}</span>
              {id === "applications" && (
                <span className="nav-count">{workspace.applications.length}</span>
              )}
              {id === "impact" && <span className="nav-new">{t("shell.impactBadge")}</span>}
            </button>
          ))}
        </nav>
        <div className="workspace-label" style={{ marginTop: 24 }}>{t("shell.talentSpace")}</div>
        <nav className="main-nav" aria-label={t("shell.talentNavAria")}>
          {talentNavigation.map(({ id, labelKey, icon: Icon }) => (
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
              <span>{t(labelKey)}</span>
              {id === "compass" && <span className="nav-new">NEW</span>}
            </button>
          ))}
        </nav>
        <div className="workspace-label" style={{ marginTop: 24 }}>{t("shell.formationSpace")}</div>
        <nav className="main-nav" aria-label={t("shell.formationNavAria")}>
          {formationNavigation.map(({ id, labelKey, icon: Icon }) => (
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
              <span>{t(labelKey)}</span>
              <span className="nav-new">{t("shell.freeBadge")}</span>
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className={`connection-card ${isLocalMode ? "connection-local" : ""}`}>
            <span className="connection-dot" />
            <div>
              <strong>{isLocalMode ? t("shell.localMode") : t("shell.secureSpace")}</strong>
              <span>{isLocalMode ? t("shell.localDetail") : t("shell.secureDetail")}</span>
            </div>
            <ShieldCheck size={17} />
          </div>
          {supabase && (
            <button className="nav-link signout-link" onClick={() => void signOut()}>
              <LogOut size={18} /><span>{t("shell.signOut")}</span>
            </button>
          )}
          <div className="sidebar-footnote">{t("shell.footnote")}</div>
        </div>
      </aside>

      {isMobileNavOpen && (
        <button
          className="nav-backdrop"
          aria-label={t("shell.closeMenu")}
          onClick={() => setIsMobileNavOpen(false)}
        />
      )}
      <main className="main-panel" id="main-content" tabIndex={-1}>
        <header className="topbar" id="accueil">
          <button
            className="icon-button mobile-menu-button"
            aria-label={isMobileNavOpen ? t("shell.closeMenu") : t("shell.openMenu")}
            onClick={() => setIsMobileNavOpen((open) => !open)}
          >
            {isMobileNavOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
          <div className="breadcrumb"><span>AUBAINE JOB</span><span className="breadcrumb-slash">/</span><strong>{activeSection}</strong></div>
          <div className="topbar-right">
            <span className="today-label">{new Intl.DateTimeFormat(localeIntlTag(locale), { dateStyle: "long" }).format(new Date())}</span>
            <button className="avatar" aria-label={t("shell.profileAria")} onClick={() => setSection("profile")}>
              {workspace.profile.fullName.trim().charAt(0).toUpperCase() || <UserRound size={17} />}
            </button>
          </div>
        </header>
        <div className="page-content">
          {!isOnline && (
            <div className="offline-notice" role="status">
              <WifiOff size={16} aria-hidden="true" />
              <span><strong>{t("shell.offlineTitle")}</strong> {t("shell.offlineText")}</span>
            </div>
          )}
          {isLocalMode && workspace.applications.some((item) => item.isDemo) && (
            <div className="demo-notice" role="note">
              <Sparkles size={16} />
              <span><strong>{t("shell.demoTitle")}</strong> {t("shell.demoText")}</span>
              <button onClick={() => {
                if (!workspace) return;
                const next = { ...workspace, applications: workspace.applications.filter((item) => !item.isDemo) };
                updateWorkspace(next);
                setToast(t("shell.examplesRemoved"));
              }}>{t("shell.removeExamples")}</button>
            </div>
          )}
          {loadError && (
            <div className="inline-error" role="alert">
              <CircleHelp size={17} /> {loadError}
            </div>
          )}
          <Suspense fallback={<div className="page-loading" role="status">{t("shell.loadingPage")}</div>}>
            {sectionContent[section]}
          </Suspense>
        </div>
      </main>
      {toast && <div className="toast" role="status"><Check size={17} />{toast}</div>}
    </div>
  );
}


export default App;
