import { useMemo, useState } from "react";
import {
  ArrowLeft,
  CheckCircle2,
  Circle,
  Compass,
  ExternalLink,
  FileDown,
  FileSpreadsheet,
  FolderKanban,
  Landmark,
  Lightbulb,
  MapPin,
  Plus,
  Printer,
  Save,
  Search,
  Send,
  FileCheck2,
  Sparkles,
  Target,
  Trash2,
  Wallet,
  Workflow,
  Zap,
} from "lucide-react";
import { EmptyState, Field, PageHeading, formatDate } from "../components/ui";
import { useI18n } from "../lib/i18n";
import { generateImpactProject } from "../lib/impact-client";
import { createImpactDocx, printImpactProject } from "../lib/impact-export";
import { loadImpactStore, saveImpactStore, type ImpactStoreState } from "../lib/impact-store";
import {
  IMPACT_FUNDERS,
  IMPACT_FUNDER_CATEGORIES,
  IMPACT_FUNDING_PRIORITIES,
  IMPACT_LIFECYCLE,
  IMPACT_PROVINCES_RDC,
  IMPACT_SECTORS,
  HUMAN_PRE_SUBMISSION_CHECKS,
  IMPACT_STATUS_LABELS,
  IMPACT_STATUS_ORDER,
  IMPACT_SUBMISSION_STAGES,
  type ImpactSubmissionTrack,
  createEmptyImpactProject,
  filterImpactFunders,
  formatImpactAmount,
  impactBudgetTotal,
  impactDisbursedTotal,
  impactPriorityMatches,
  impactReadiness,
  impactProjectToHtml,
  impactBudgetCsv,
  type ImpactActivity,
  type ImpactBudgetLine,
  type ImpactDisbursement,
  type ImpactProject,
  type ImpactProjectStatus,
  type ImpactRisk,
} from "../lib/impact";
import { downloadBlob } from "../lib/report";
import { detectAiWriting, rewriteAiWriting } from "../lib/ai-writing";
import type { ImpactGenerateInput } from "../lib/impact-ai";
import {
  MARKET_SECTOR_OPTIONS,
  getLocalMarketStudy,
  ideaToGeneratorPrompt,
  quickFundingSearch,
  rankFundingPriorities,
  rankProjectIdeas,
  type LocalMarketInput,
  type RankedProjectIdea,
  IMPACT_PROJECT_IDEAS,
} from "../lib/impact-market";
import {
  DONOR_DIRECTORY_CATEGORIES,
  FUNDING_WATCH_CHECKLIST,
  filterDonorDirectory,
  getRdcPriorityPortals,
} from "../lib/impact-donor-directory";

type ImpactTab =
  | "dashboard"
  | "market"
  | "projects"
  | "generator"
  | "presubmission"
  | "funders"
  | "lifecycle";

const TABS: { id: ImpactTab; label: string; icon: typeof Target }[] = [
  { id: "dashboard", label: "Tableau de bord", icon: Target },
  { id: "market", label: "Étude de marché & idées", icon: Compass },
  { id: "projects", label: "Projets", icon: FolderKanban },
  { id: "generator", label: "Générateur IA", icon: Sparkles },
  { id: "presubmission", label: "Avant soumission", icon: FileCheck2 },
  { id: "funders", label: "Bailleurs & veille", icon: Landmark },
  { id: "lifecycle", label: "Cycle de vie", icon: Workflow },
];

const EMPTY_GENERATOR: ImpactGenerateInput = {
  idea: "",
  title: "",
  sector: IMPACT_SECTORS[0],
  country: "République démocratique du Congo",
  province: "",
  beneficiaries: "",
  beneficiariesDirect: 0,
  beneficiariesIndirect: 0,
  budget: 0,
  currency: "USD",
  targetFunder: "",
  deadline: "",
};

function splitLines(value: string): string[] {
  return value
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

function toLines(items: string[]): string {
  return items.join("\n");
}

function parseActivities(value: string): ImpactActivity[] {
  return splitLines(value).map((line) => {
    const [activity = "", timeline = "", indicator = ""] = line.split("|").map((part) => part.trim());
    return { activity, timeline, indicator };
  }).filter((item) => item.activity);
}

function activitiesToLines(items: ImpactActivity[]): string {
  return items
    .filter((item) => item.activity.trim())
    .map((item) => [item.activity, item.timeline, item.indicator].filter((part, index) => part || index === 0).join(" | "))
    .join("\n");
}

function parseRisks(value: string): ImpactRisk[] {
  return splitLines(value).map((line) => {
    const [risk = "", mitigation = ""] = line.split("|").map((part) => part.trim());
    return { risk, mitigation };
  }).filter((item) => item.risk);
}

function risksToLines(items: ImpactRisk[]): string {
  return items
    .filter((item) => item.risk.trim())
    .map((item) => [item.risk, item.mitigation].filter(Boolean).join(" | "))
    .join("\n");
}

function slug(value: string): string {
  return (value || "projet").replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "projet";
}

export function ImpactPage({ ownerKey }: { ownerKey: string }) {
  const { t } = useI18n();
  const [owner, setOwner] = useState(ownerKey);
  const [store, setStore] = useState<ImpactStoreState>(() => loadImpactStore(ownerKey));
  const [tab, setTab] = useState<ImpactTab>("dashboard");
  const [selectedId, setSelectedId] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [generator, setGenerator] = useState<ImpactGenerateInput>(EMPTY_GENERATOR);
  const [generating, setGenerating] = useState(false);
  const [marketInput, setMarketInput] = useState<LocalMarketInput>({
    province: "Kinshasa",
    country: "République démocratique du Congo",
    sector: "Tous les secteurs",
    beneficiaries: "",
  });
  const [submissionForm, setSubmissionForm] = useState({
    projectId: "",
    title: "",
    funder: "",
    deadline: "",
    portalUrl: "",
    notes: "",
  });

  if (ownerKey !== owner) {
    // Changement de compte dans le même onglet : recharge l'espace Impact du nouvel utilisateur.
    setOwner(ownerKey);
    setStore(loadImpactStore(ownerKey));
    setSelectedId("");
    setTab("dashboard");
  }

  const projects = useMemo(
    () => [...store.projects].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    [store.projects],
  );
  const selected = projects.find((project) => project.id === selectedId) ?? null;
  const sectors = useMemo(
    () => [...IMPACT_SECTORS, ...store.customSectors.filter((sector) => !IMPACT_SECTORS.includes(sector))],
    [store.customSectors],
  );

  const persist = (next: ImpactStoreState) => {
    setStore(next);
    saveImpactStore(ownerKey, next);
  };

  const upsertProject = (project: ImpactProject) => {
    const updated = { ...project, updatedAt: new Date().toISOString() };
    const exists = store.projects.some((item) => item.id === updated.id);
    persist({
      ...store,
      projects: exists
        ? store.projects.map((item) => (item.id === updated.id ? updated : item))
        : [updated, ...store.projects],
    });
  };

  const deleteProject = (id: string) => {
    const target = store.projects.find((item) => item.id === id);
    if (!window.confirm(`Supprimer définitivement le projet « ${target?.title || "sans titre"} » ?`)) return;
    persist({ ...store, projects: store.projects.filter((item) => item.id !== id) });
    if (selectedId === id) setSelectedId("");
    setNotice("Projet supprimé.");
  };

  const addEmptyProject = () => {
    const project = createEmptyImpactProject({ sector: sectors[0] ?? "" });
    upsertProject(project);
    setSelectedId(project.id);
    setTab("projects");
    setNotice("Projet vierge créé. Complétez les champs puis enregistrez.");
  };

  const prepareIdeaWithAi = (idea: RankedProjectIdea) => {
    setGenerator((current) => ({
      ...current,
      idea: ideaToGeneratorPrompt(idea, marketInput),
      title: idea.title,
      sector: idea.sector,
      country: marketInput.country,
      province: marketInput.province,
      beneficiaries: marketInput.beneficiaries || idea.beneficiaries,
      targetFunder: idea.funders[0]?.name ?? "",
    }));
    setTab("generator");
    setError("");
    setNotice(`Idée « ${idea.title} » préparée dans le générateur. Relisez et complétez les champs avant de lancer Aubaine AI.`);
  };

  const createProjectFromIdea = (idea: RankedProjectIdea) => {
    const project = createEmptyImpactProject({
      title: idea.title,
      sector: idea.sector,
      country: marketInput.country,
      province: marketInput.province,
      beneficiaries: marketInput.beneficiaries || idea.beneficiaries,
      summary: idea.concept,
      results: [...idea.results],
      targetFunder: idea.funders[0]?.name ?? "",
      notes: `Idée issue de l'étude de marché local (${marketInput.province || "zone non précisée"}).\nPriorité bailleur : ${idea.priorityLabel}.\nActivités suggérées : ${idea.activities.join(" ; ")}.\nBailleurs à vérifier : ${idea.funders.map((funder) => funder.name).join(", ")}.\nAucune candidature n'a été envoyée.`,
    });
    upsertProject(project);
    setSelectedId(project.id);
    setTab("projects");
    setNotice("Fiche projet créée à partir de l'étude de marché. Complétez le diagnostic terrain, le budget et le plan de financement avant toute soumission.");
  };

  const addSubmissionTrack = () => {
    const linked = projects.find((project) => project.id === submissionForm.projectId);
    const title = (submissionForm.title || linked?.title || "").trim();
    if (title.length < 3) {
      setError("Indiquez un projet ou choisissez une fiche projet à accompagner.");
      return;
    }
    const funder = (submissionForm.funder || linked?.targetFunder || "").trim();
    const funderPortal = IMPACT_FUNDERS.find((item) => item.name === funder);
    const track: ImpactSubmissionTrack = {
      id: crypto.randomUUID(),
      title,
      funder,
      sector: linked?.sector ?? "",
      province: linked?.province ?? "",
      deadline: submissionForm.deadline || linked?.deadline || "",
      portalUrl: submissionForm.portalUrl || funderPortal?.url || "",
      stage: "À reformuler",
      projectId: linked?.id ?? "",
      checklist: [],
      submittedAt: "",
      reference: "",
      notes: submissionForm.notes.trim(),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    persist({ ...store, submissions: [track, ...store.submissions] });
    setSubmissionForm({ projectId: "", title: "", funder: "", deadline: "", portalUrl: "", notes: "" });
    setError("");
    setNotice("Projet ajouté à l’accompagnement avant soumission. Reformulez-le, vérifiez l’éligibilité, puis déposez-le vous-même sur le portail du bailleur.");
  };

  const updateSubmissionTrack = (id: string, patch: Partial<ImpactSubmissionTrack>) => {
    persist({
      ...store,
      submissions: store.submissions.map((item) =>
        item.id === id ? { ...item, ...patch, updatedAt: new Date().toISOString() } : item,
      ),
    });
  };

  const removeSubmissionTrack = (id: string) => {
    persist({ ...store, submissions: store.submissions.filter((item) => item.id !== id) });
    setNotice("Suivi retiré.");
  };

  const runGenerator = async () => {
    setError("");
    setNotice("");
    if (generator.idea.trim().length < 10) {
      setError("Décrivez votre idée de projet en quelques phrases (10 caractères minimum).");
      return;
    }
    setGenerating(true);
    try {
      const result = await generateImpactProject(generator);
      const project = createEmptyImpactProject({
        title: result.title || generator.title || "Projet sans titre",
        sector: generator.sector,
        country: generator.country,
        province: generator.province,
        beneficiaries: generator.beneficiaries,
        beneficiariesDirect: generator.beneficiariesDirect,
        beneficiariesIndirect: generator.beneficiariesIndirect,
        idea: generator.idea,
        summary: result.summary,
        context: result.context,
        problem: result.problem,
        generalObjective: result.generalObjective,
        specificObjectives: result.specificObjectives,
        results: result.results,
        activities: result.activities,
        indicators: result.indicators,
        risks: result.risks,
        budgetLines: result.budgetLines.map((line, index) => ({ ...line, id: line.id || `line-${index + 1}` })),
        currency: generator.currency,
        fundingPlan: result.fundingPlan,
        timeline: result.timeline,
        sustainability: result.sustainability,
        safeguarding: result.safeguarding,
        exitStrategy: result.exitStrategy,
        targetFunder: generator.targetFunder,
        deadline: generator.deadline,
        aiGenerated: true,
        status: "design",
      });
      persist({ ...store, projects: [project, ...store.projects] });
      setSelectedId(project.id);
      setTab("projects");
      setNotice(
        result.provider === "brouillon structuré"
          ? result.warning || "L’IA était momentanément indisponible : un brouillon structuré à compléter a été créé."
          : `Proposition générée par ${result.provider === "cloudflare" ? "Cloudflare AI" : result.provider === "gemini" ? "Gemini" : "Aubaine AI"}. Relisez et corrigez chaque champ avant tout dépôt : aucune donnée n’est inventée sciemment, mais rien n’est envoyé automatiquement.`,
      );
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "La génération du projet a échoué. Réessayez.");
    } finally {
      setGenerating(false);
    }
  };

  return (
    <>
      <PageHeading
        title={t("impact.title")}
        description={t("impact.description")}
        action={(
          <div className="page-heading-actions">
            <button className="button button-outline" onClick={() => { setTab("market"); setError(""); }}>
              <Zap size={15} /> Financement rapide
            </button>
            <button className="button button-outline" onClick={addEmptyProject}>
              <Plus size={15} /> Projet vierge
            </button>
            <button className="button button-primary" onClick={() => { setTab("generator"); setError(""); }}>
              <Sparkles size={15} /> Générer avec Aubaine AI
            </button>
          </div>
        )}
      />
      <div className="alert alert-info" role="note">
        <span>
          Accompagnement au financement : aucune candidature ni demande de financement n’est envoyée automatiquement
          et aucun financement n’est garanti. La soumission d’une candidature de financement se fait uniquement par
          vous, manuellement, sur le portail officiel du bailleur. Vérifiez toujours les appels à projets sur les
          sites officiels des bailleurs. Vos projets Impact sont enregistrés dans ce navigateur pour ce compte.
        </span>
      </div>
      {error && <div className="inline-error" role="alert">{error}</div>}
      {notice && <p className="impact-notice" role="status"><CheckCircle2 size={15} /> {notice}</p>}

      <div className="impact-tabs" role="tablist" aria-label="Sections AUBAINE IMPACT">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            role="tab"
            aria-selected={tab === id}
            className={`impact-tab ${tab === id ? "impact-tab-active" : ""}`}
            onClick={() => { setTab(id); setError(""); }}
          >
            <Icon size={15} /> {label}
          </button>
        ))}
      </div>

      {tab === "dashboard" && (
        <ImpactDashboard
          projects={projects}
          onOpen={(id) => { setSelectedId(id); setTab("projects"); }}
          onGenerate={() => setTab("generator")}
          onCreate={addEmptyProject}
          onMarket={() => { setTab("market"); setError(""); }}
        />
      )}

      {tab === "market" && (
        <MarketPanel
          input={marketInput}
          sectors={MARKET_SECTOR_OPTIONS}
          onChange={setMarketInput}
          onUseIdea={prepareIdeaWithAi}
          onCreateProject={createProjectFromIdea}
        />
      )}

      {tab === "projects" && (
        selected ? (
          <ProjectEditor
            key={selected.id}
            project={selected}
            sectors={sectors}
            onBack={() => setSelectedId("")}
            onSave={(project) => { upsertProject(project); setNotice("Projet enregistré."); }}
            onDelete={() => deleteProject(selected.id)}
          />
        ) : (
          <ProjectsList projects={projects} onOpen={setSelectedId} onCreate={addEmptyProject} />
        )
      )}

      {tab === "generator" && (
        <section className="impact-panel">
          <h2><Sparkles size={18} /> Générateur intelligent de projets</h2>
          <p className="impact-hint">
            Décrivez votre idée en quelques phrases. Aubaine AI propose un projet structuré (résumé, objectifs,
            activités, indicateurs, risques, budget, sauvegarde) que vous relisez et modifiez librement. Il
            n’invente pas de statistiques : les informations manquantes sont marquées « [À compléter] ».
          </p>
          <div className="impact-form-grid">
            <div className="impact-field-wide">
              <Field label="Idée de projet ou besoin à couvrir" required>
                <textarea
                  rows={4}
                  value={generator.idea}
                  onChange={(event) => setGenerator({ ...generator, idea: event.target.value })}
                  placeholder="Ex. : Améliorer l’accès à l’eau potable dans trois villages du Nord-Kivu par des forages et la formation de comités de gestion."
                />
              </Field>
            </div>
            <Field label="Titre souhaité (facultatif)">
              <input
                value={generator.title}
                onChange={(event) => setGenerator({ ...generator, title: event.target.value })}
                placeholder="Ex. : Eau saine pour tous"
              />
            </Field>
            <Field label="Secteur / domaine">
              <select
                value={generator.sector}
                onChange={(event) => setGenerator({ ...generator, sector: event.target.value })}
              >
                {sectors.map((sector) => <option key={sector} value={sector}>{sector}</option>)}
              </select>
            </Field>
            <Field label="Pays">
              <input
                value={generator.country}
                onChange={(event) => setGenerator({ ...generator, country: event.target.value })}
              />
            </Field>
            <Field label="Province / région">
              <input
                list="impact-provinces"
                value={generator.province}
                onChange={(event) => setGenerator({ ...generator, province: event.target.value })}
                placeholder="Ex. : Nord-Kivu"
              />
              <datalist id="impact-provinces">
                {IMPACT_PROVINCES_RDC.map((province) => <option key={province} value={province} />)}
              </datalist>
            </Field>
            <Field label="Population bénéficiaire">
              <input
                value={generator.beneficiaries}
                onChange={(event) => setGenerator({ ...generator, beneficiaries: event.target.value })}
                placeholder="Ex. : ménages ruraux, jeunes, femmes enceintes…"
              />
            </Field>
            <Field label="Bénéficiaires directs">
              <input
                type="number"
                min={0}
                value={generator.beneficiariesDirect}
                onChange={(event) => setGenerator({ ...generator, beneficiariesDirect: Math.max(0, Number(event.target.value) || 0) })}
              />
            </Field>
            <Field label="Bénéficiaires indirects">
              <input
                type="number"
                min={0}
                value={generator.beneficiariesIndirect}
                onChange={(event) => setGenerator({ ...generator, beneficiariesIndirect: Math.max(0, Number(event.target.value) || 0) })}
              />
            </Field>
            <Field label="Budget indicatif">
              <input
                type="number"
                min={0}
                value={generator.budget}
                onChange={(event) => setGenerator({ ...generator, budget: Math.max(0, Number(event.target.value) || 0) })}
              />
            </Field>
            <Field label="Devise">
              <select
                value={generator.currency}
                onChange={(event) => setGenerator({ ...generator, currency: event.target.value })}
              >
                <option value="USD">USD ($)</option>
                <option value="CDF">CDF (FC)</option>
                <option value="EUR">EUR (€)</option>
              </select>
            </Field>
            <Field label="Bailleur ciblé (facultatif)">
              <input
                value={generator.targetFunder}
                onChange={(event) => setGenerator({ ...generator, targetFunder: event.target.value })}
                placeholder="Ex. : UNICEF, Fonds vert…"
              />
            </Field>
            <Field label="Date limite de candidature (facultatif)">
              <input
                type="date"
                value={generator.deadline}
                onChange={(event) => setGenerator({ ...generator, deadline: event.target.value })}
              />
            </Field>
          </div>
          <div className="impact-actions">
            <button className="button button-primary" disabled={generating} onClick={() => void runGenerator()}>
              <Sparkles size={15} /> {generating ? "Génération en cours…" : "Générer le projet avec Aubaine AI"}
            </button>
            <button className="button button-outline" disabled={generating} onClick={() => setGenerator(EMPTY_GENERATOR)}>
              Réinitialiser le formulaire
            </button>
          </div>
        </section>
      )}

      {tab === "presubmission" && (
        <PresubmissionPanel
          projects={projects}
          tracks={store.submissions}
          form={submissionForm}
          onFormChange={setSubmissionForm}
          onAdd={addSubmissionTrack}
          onUpdate={updateSubmissionTrack}
          onRemove={removeSubmissionTrack}
          onSaveCleaned={upsertProject}
          onOpenProject={(id) => { setSelectedId(id); setTab("projects"); }}
        />
      )}

      {tab === "funders" && (
        <FundersPanel
          sectors={sectors}
          onAddSector={(name) => {
            if (store.customSectors.some((sector) => sector.toLocaleLowerCase("fr") === name.toLocaleLowerCase("fr"))) return false;
            persist({ ...store, customSectors: [...store.customSectors, name] });
            return true;
          }}
        />
      )}

      {tab === "lifecycle" && <LifecyclePanel />}
    </>
  );
}

function ImpactDashboard({
  projects,
  onOpen,
  onGenerate,
  onCreate,
  onMarket,
}: {
  projects: ImpactProject[];
  onOpen: (id: string) => void;
  onGenerate: () => void;
  onCreate: () => void;
  onMarket: () => void;
}) {
  const totalsByCurrency = new Map<string, number>();
  let disbursed = 0;
  for (const project of projects) {
    const total = impactBudgetTotal(project.budgetLines);
    totalsByCurrency.set(project.currency, (totalsByCurrency.get(project.currency) ?? 0) + total);
    disbursed += impactDisbursedTotal(project.disbursements);
  }
  const readyCount = projects.filter((project) => impactReadiness(project).score >= 70).length;
  const priorityCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const project of projects) {
      for (const label of impactPriorityMatches(project)) counts.set(label, (counts.get(label) ?? 0) + 1);
    }
    return counts;
  }, [projects]);

  return (
    <div className="impact-dashboard">
      <div className="stat-grid impact-stats">
        <div className="stat-block">
          <div className="stat-head"><span>Projets suivis</span><span className="stat-icon"><FolderKanban size={16} /></span></div>
          <div className="stat-value">{String(projects.length).padStart(2, "0")}</div>
          <div className="stat-detail">Idées, dossiers et projets financés</div>
        </div>
        <div className="stat-block">
          <div className="stat-head"><span>Dossiers prêts (≥ 70 %)</span><span className="stat-icon"><CheckCircle2 size={16} /></span></div>
          <div className="stat-value">{String(readyCount).padStart(2, "0")}</div>
          <div className="stat-detail">Selon la checklist de préparation</div>
        </div>
        <div className="stat-block">
          <div className="stat-head"><span>Bailleurs référencés</span><span className="stat-icon"><Landmark size={16} /></span></div>
          <div className="stat-value">{String(IMPACT_FUNDERS.length).padStart(2, "0")}</div>
          <div className="stat-detail">Portails officiels à consulter</div>
        </div>
      </div>

      <section className="impact-market-cta">
        <div>
          <h2><Compass size={18} /> Étude de marché local & financement rapide</h2>
          <p className="impact-hint">
            Identifiez les besoins de votre province, les projets les plus recherchés par les bailleurs et les portails
            officiels à consulter, puis transformez une idée en fiche projet complète.
          </p>
        </div>
        <button className="button button-primary" onClick={onMarket}><Zap size={15} /> Lancer l’étude de marché</button>
      </section>

      {projects.length === 0 ? (
        <EmptyState
          title="Aucun projet Impact pour le moment"
          description="Décrivez une idée, laissez Aubaine AI proposer une structure, puis complétez votre dossier à votre rythme."
          action={(
            <div className="impact-actions">
              <button className="button button-primary" onClick={onGenerate}><Sparkles size={15} /> Générer un projet avec Aubaine AI</button>
              <button className="button button-outline" onClick={onCreate}><Plus size={15} /> Créer un projet vierge</button>
            </div>
          )}
        />
      ) : (
        <div className="impact-dashboard-grid">
          <section className="impact-panel">
            <h2><Wallet size={18} /> Portefeuille de projets</h2>
            <p className="impact-hint">
              Budgets cumulés par devise et décaissements saisis (total indicatif : {disbursed.toLocaleString("fr-FR")} toutes devises confondues).
            </p>
            <ul className="impact-currency-list">
              {[...totalsByCurrency.entries()].map(([currency, amount]) => (
                <li key={currency}><span>{currency}</span><strong>{formatImpactAmount(amount, currency)}</strong></li>
              ))}
            </ul>
            <div className="impact-project-list">
              {projects.slice(0, 6).map((project) => {
                const readiness = impactReadiness(project);
                const total = impactBudgetTotal(project.budgetLines);
                return (
                  <button key={project.id} className="impact-project-row" onClick={() => onOpen(project.id)}>
                    <span className="impact-project-row-title">{project.title || "Projet sans titre"}</span>
                    <span className="impact-project-row-meta">
                      {project.sector || "Secteur à préciser"} · {IMPACT_STATUS_LABELS[project.status]} · {formatImpactAmount(total, project.currency)} · Prêt à {readiness.score} %
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
          <section className="impact-panel">
            <h2><Target size={18} /> Priorités de financement humanitaire</h2>
            <p className="impact-hint">Repérage indicatif par mots-clés dans vos projets ; vérifiez les priorités réelles de chaque bailleur.</p>
            <ul className="impact-priority-list">
              {IMPACT_FUNDING_PRIORITIES.map((priority) => {
                const count = priorityCounts.get(priority.label) ?? 0;
                return (
                  <li key={priority.label}>
                    <span>{priority.label}</span>
                    <em className={count ? "impact-priority-hit" : ""}>{count ? `${count} projet${count > 1 ? "s" : ""}` : "—"}</em>
                  </li>
                );
              })}
            </ul>
          </section>
        </div>
      )}
    </div>
  );
}

function ProjectsList({
  projects,
  onOpen,
  onCreate,
}: {
  projects: ImpactProject[];
  onOpen: (id: string) => void;
  onCreate: () => void;
}) {
  if (!projects.length) {
    return (
      <EmptyState
        title="Aucun projet enregistré"
        description="Créez un projet vierge ou utilisez le générateur IA pour démarrer un dossier structuré."
        action={<button className="button button-primary" onClick={onCreate}><Plus size={15} /> Créer un projet</button>}
      />
    );
  }
  return (
    <div className="impact-project-grid">
      {projects.map((project) => {
        const readiness = impactReadiness(project);
        const total = impactBudgetTotal(project.budgetLines);
        return (
          <article key={project.id} className="impact-card">
            <div className="impact-card-top">
              <span className={`impact-status impact-status-${project.status}`}>{IMPACT_STATUS_LABELS[project.status]}</span>
              <span className="impact-readiness">{readiness.score} % prêt</span>
            </div>
            <h3>{project.title || "Projet sans titre"}</h3>
            <p className="impact-card-meta">
              {project.sector || "Secteur à préciser"}{project.province ? ` · ${project.province}` : ""}
            </p>
            <p className="impact-card-summary">{project.summary || project.idea || "Résumé à compléter."}</p>
            <dl className="impact-card-facts">
              <div><dt>Budget</dt><dd>{formatImpactAmount(total, project.currency)}</dd></div>
              <div><dt>Bailleur ciblé</dt><dd>{project.targetFunder || "—"}</dd></div>
              <div><dt>Échéance</dt><dd>{project.deadline ? formatDate(project.deadline) : "—"}</dd></div>
            </dl>
            <button className="button button-outline" onClick={() => onOpen(project.id)}>Ouvrir le dossier</button>
          </article>
        );
      })}
    </div>
  );
}

function ProjectEditor({
  project,
  sectors,
  onBack,
  onSave,
  onDelete,
}: {
  project: ImpactProject;
  sectors: string[];
  onBack: () => void;
  onSave: (project: ImpactProject) => void;
  onDelete: () => void;
}) {
  const [draft, setDraft] = useState<ImpactProject>(project);
  const [objectivesText, setObjectivesText] = useState(toLines(project.specificObjectives));
  const [resultsText, setResultsText] = useState(toLines(project.results));
  const [indicatorsText, setIndicatorsText] = useState(toLines(project.indicators));
  const [activitiesText, setActivitiesText] = useState(activitiesToLines(project.activities));
  const [risksText, setRisksText] = useState(risksToLines(project.risks));
  const [exportBusy, setExportBusy] = useState(false);
  const [localMessage, setLocalMessage] = useState("");

  const total = impactBudgetTotal(draft.budgetLines);
  const disbursed = impactDisbursedTotal(draft.disbursements);
  const readiness = impactReadiness({ ...draft, specificObjectives: splitLines(objectivesText) });

  const set = <K extends keyof ImpactProject>(key: K, value: ImpactProject[K]) => {
    setDraft((current) => ({ ...current, [key]: value }));
  };

  const save = () => {
    setLocalMessage("");
    const next: ImpactProject = {
      ...draft,
      specificObjectives: splitLines(objectivesText),
      results: splitLines(resultsText),
      indicators: splitLines(indicatorsText),
      activities: parseActivities(activitiesText),
      risks: parseRisks(risksText),
      budgetLines: draft.budgetLines.filter((line) => line.label.trim() || line.category.trim()),
      disbursements: draft.disbursements.filter((item) => item.amount > 0 || item.note.trim()),
    };
    onSave(next);
  };

  const updateBudgetLine = (id: string, patch: Partial<ImpactBudgetLine>) => {
    set("budgetLines", draft.budgetLines.map((line) => (line.id === id ? { ...line, ...patch } : line)));
  };
  const addBudgetLine = () => {
    set("budgetLines", [...draft.budgetLines, { id: crypto.randomUUID(), category: "", label: "", quantity: 1, unitCost: 0 }]);
  };
  const removeBudgetLine = (id: string) => {
    set("budgetLines", draft.budgetLines.filter((line) => line.id !== id));
  };
  const addDisbursement = () => {
    const item: ImpactDisbursement = { id: crypto.randomUUID(), date: "", amount: 0, note: "" };
    set("disbursements", [...draft.disbursements, item]);
  };
  const updateDisbursement = (id: string, patch: Partial<ImpactDisbursement>) => {
    set("disbursements", draft.disbursements.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  };
  const removeDisbursement = (id: string) => {
    set("disbursements", draft.disbursements.filter((item) => item.id !== id));
  };

  const exportWord = async () => {
    setExportBusy(true);
    setLocalMessage("");
    try {
      save();
      const blob = await createImpactDocx({ ...draft, specificObjectives: splitLines(objectivesText), results: splitLines(resultsText), indicators: splitLines(indicatorsText), activities: parseActivities(activitiesText), risks: parseRisks(risksText) });
      downloadBlob(blob, `projet-impact-${slug(draft.title)}.docx`);
      setLocalMessage("Export Word téléchargé.");
    } catch {
      setLocalMessage("L’export Word a échoué. Réessayez.");
    } finally {
      setExportBusy(false);
    }
  };
  const exportExcel = () => {
    const blob = new Blob([impactBudgetCsv(draft)], { type: "text/csv;charset=utf-8" });
    downloadBlob(blob, `budget-impact-${slug(draft.title)}.csv`);
    setLocalMessage("Budget exporté en CSV (ouvrable dans Excel).");
  };
  const exportPdf = () => {
    printImpactProject({
      ...draft,
      specificObjectives: splitLines(objectivesText),
      results: splitLines(resultsText),
      indicators: splitLines(indicatorsText),
      activities: parseActivities(activitiesText),
      risks: parseRisks(risksText),
    });
    setLocalMessage("Fenêtre d’impression ouverte : choisissez « Enregistrer au format PDF ».");
  };
  const exportHtml = () => {
    const html = impactProjectToHtml({
      ...draft,
      specificObjectives: splitLines(objectivesText),
      results: splitLines(resultsText),
      indicators: splitLines(indicatorsText),
      activities: parseActivities(activitiesText),
      risks: parseRisks(risksText),
    });
    downloadBlob(new Blob([html], { type: "text/html;charset=utf-8" }), `projet-impact-${slug(draft.title)}.html`);
    setLocalMessage("Version imprimable HTML téléchargée.");
  };

  return (
    <section className="impact-editor">
      <div className="impact-editor-head">
        <button className="button button-outline" onClick={onBack}><ArrowLeft size={15} /> Retour aux projets</button>
        <div className="impact-actions">
          <button className="button button-primary" onClick={save}><Save size={15} /> Enregistrer</button>
          <button className="button button-primary" disabled={exportBusy} onClick={() => void exportWord()}><FileDown size={15} /> Télécharger le dossier finalisé</button>
          <button className="button button-outline" disabled={exportBusy} onClick={() => void exportWord()}><FileDown size={15} /> Word</button>
          <button className="button button-outline" onClick={exportExcel}><FileSpreadsheet size={15} /> Excel (CSV)</button>
          <button className="button button-outline" onClick={exportPdf}><Printer size={15} /> PDF</button>
          <button className="button button-outline" onClick={exportHtml}><FileDown size={15} /> HTML</button>
          <button className="button button-outline delete-action" onClick={onDelete}><Trash2 size={15} /> Supprimer</button>
        </div>
      </div>
      {localMessage && <p className="impact-notice" role="status"><CheckCircle2 size={15} /> {localMessage}</p>}

      <div className="impact-readiness-box">
        <div>
          <strong>Préparation du dossier : {readiness.score} %</strong>
          <span className="impact-readiness-bar" aria-hidden="true"><i style={{ width: `${readiness.score}%` }} /></span>
        </div>
        <ul className="impact-checklist">
          {readiness.checks.map((check) => (
            <li key={check.label} className={check.ok ? "ok" : ""}>
              {check.ok ? <CheckCircle2 size={14} /> : <Circle size={14} />} {check.label}
            </li>
          ))}
        </ul>
      </div>

      <div className="impact-panel">
        <h2>Informations générales</h2>
        <div className="impact-form-grid">
          <div className="impact-field-wide">
            <Field label="Titre du projet" required>
              <input value={draft.title} onChange={(event) => set("title", event.target.value)} />
            </Field>
          </div>
          <Field label="Secteur / domaine">
            <select value={draft.sector} onChange={(event) => set("sector", event.target.value)}>
              <option value="">À préciser</option>
              {sectors.map((sector) => <option key={sector} value={sector}>{sector}</option>)}
            </select>
          </Field>
          <Field label="Statut">
            <select value={draft.status} onChange={(event) => set("status", event.target.value as ImpactProjectStatus)}>
              {IMPACT_STATUS_ORDER.map((status) => <option key={status} value={status}>{IMPACT_STATUS_LABELS[status]}</option>)}
            </select>
          </Field>
          <Field label="Pays">
            <input value={draft.country} onChange={(event) => set("country", event.target.value)} />
          </Field>
          <Field label="Province / région">
            <input list="impact-editor-provinces" value={draft.province} onChange={(event) => set("province", event.target.value)} />
            <datalist id="impact-editor-provinces">
              {IMPACT_PROVINCES_RDC.map((province) => <option key={province} value={province} />)}
            </datalist>
          </Field>
          <Field label="Population bénéficiaire">
            <input value={draft.beneficiaries} onChange={(event) => set("beneficiaries", event.target.value)} />
          </Field>
          <Field label="Bénéficiaires directs">
            <input type="number" min={0} value={draft.beneficiariesDirect} onChange={(event) => set("beneficiariesDirect", Math.max(0, Number(event.target.value) || 0))} />
          </Field>
          <Field label="Bénéficiaires indirects">
            <input type="number" min={0} value={draft.beneficiariesIndirect} onChange={(event) => set("beneficiariesIndirect", Math.max(0, Number(event.target.value) || 0))} />
          </Field>
          <Field label="Bailleur ciblé">
            <input value={draft.targetFunder} onChange={(event) => set("targetFunder", event.target.value)} />
          </Field>
          <Field label="Date limite de candidature">
            <input type="date" value={draft.deadline} onChange={(event) => set("deadline", event.target.value)} />
          </Field>
        </div>
      </div>

      <div className="impact-panel">
        <h2>Idée et description</h2>
        <div className="impact-form-stack">
          <Field label="Idée initiale / besoin exprimé">
            <textarea rows={2} value={draft.idea} onChange={(event) => set("idea", event.target.value)} />
          </Field>
          <Field label="Résumé exécutif">
            <textarea rows={4} value={draft.summary} onChange={(event) => set("summary", event.target.value)} />
          </Field>
          <Field label="Contexte et justification">
            <textarea rows={4} value={draft.context} onChange={(event) => set("context", event.target.value)} />
          </Field>
          <Field label="Problématique">
            <textarea rows={3} value={draft.problem} onChange={(event) => set("problem", event.target.value)} />
          </Field>
          <Field label="Objectif général">
            <textarea rows={2} value={draft.generalObjective} onChange={(event) => set("generalObjective", event.target.value)} />
          </Field>
        </div>
      </div>

      <div className="impact-panel">
        <h2>Cadre logique et suivi</h2>
        <div className="impact-form-stack">
          <Field label="Objectifs spécifiques (un par ligne)">
            <textarea rows={4} value={objectivesText} onChange={(event) => setObjectivesText(event.target.value)} />
          </Field>
          <Field label="Résultats attendus (un par ligne)">
            <textarea rows={4} value={resultsText} onChange={(event) => setResultsText(event.target.value)} />
          </Field>
          <Field label="Activités et chronogramme (une par ligne : Activité | Période | Indicateur)">
            <textarea rows={5} value={activitiesText} onChange={(event) => setActivitiesText(event.target.value)} />
          </Field>
          <Field label="Indicateurs de performance (un par ligne)">
            <textarea rows={4} value={indicatorsText} onChange={(event) => setIndicatorsText(event.target.value)} />
          </Field>
          <Field label="Risques et mesures d’atténuation (un par ligne : Risque | Mesure)">
            <textarea rows={4} value={risksText} onChange={(event) => setRisksText(event.target.value)} />
          </Field>
        </div>
      </div>

      <div className="impact-panel">
        <h2><Wallet size={18} /> Budget détaillé <span className="impact-total">{formatImpactAmount(total, draft.currency)}</span></h2>
        <div className="impact-table-wrap">
          <table className="impact-table">
            <thead>
              <tr><th>Catégorie</th><th>Libellé</th><th>Quantité</th><th>Coût unitaire</th><th>Montant</th><th aria-label="Actions" /></tr>
            </thead>
            <tbody>
              {draft.budgetLines.map((line) => (
                <tr key={line.id}>
                  <td><input aria-label="Catégorie" value={line.category} onChange={(event) => updateBudgetLine(line.id, { category: event.target.value })} /></td>
                  <td><input aria-label="Libellé" value={line.label} onChange={(event) => updateBudgetLine(line.id, { label: event.target.value })} /></td>
                  <td><input aria-label="Quantité" type="number" min={0} value={line.quantity} onChange={(event) => updateBudgetLine(line.id, { quantity: Math.max(0, Number(event.target.value) || 0) })} /></td>
                  <td><input aria-label="Coût unitaire" type="number" min={0} value={line.unitCost} onChange={(event) => updateBudgetLine(line.id, { unitCost: Math.max(0, Number(event.target.value) || 0) })} /></td>
                  <td className="impact-amount">{formatImpactAmount(line.quantity * line.unitCost, draft.currency)}</td>
                  <td><button className="small-icon-button delete-action" aria-label="Supprimer la ligne" onClick={() => removeBudgetLine(line.id)}><Trash2 size={14} /></button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="impact-actions">
          <button className="button button-outline" onClick={addBudgetLine}><Plus size={15} /> Ajouter une ligne</button>
          <label className="impact-inline-field">
            <span>Devise</span>
            <select value={draft.currency} onChange={(event) => set("currency", event.target.value)}>
              <option value="USD">USD</option>
              <option value="CDF">CDF</option>
              <option value="EUR">EUR</option>
            </select>
          </label>
        </div>
        <div className="impact-form-stack">
          <Field label="Plan de financement">
            <textarea rows={3} value={draft.fundingPlan} onChange={(event) => set("fundingPlan", event.target.value)} />
          </Field>
        </div>
      </div>

      <div className="impact-panel">
        <h2>Conventions, décaissements et durabilité</h2>
        <p className="impact-hint">
          Budget total : <strong>{formatImpactAmount(total, draft.currency)}</strong> · Décaissements saisis : <strong>{formatImpactAmount(disbursed, draft.currency)}</strong> · Reste à décaisser : <strong>{formatImpactAmount(Math.max(0, total - disbursed), draft.currency)}</strong>
        </p>
        <div className="impact-table-wrap">
          <table className="impact-table">
            <thead>
              <tr><th>Date</th><th>Montant</th><th>Note / tranche</th><th aria-label="Actions" /></tr>
            </thead>
            <tbody>
              {draft.disbursements.map((item) => (
                <tr key={item.id}>
                  <td><input aria-label="Date du décaissement" type="date" value={item.date} onChange={(event) => updateDisbursement(item.id, { date: event.target.value })} /></td>
                  <td><input aria-label="Montant du décaissement" type="number" min={0} value={item.amount} onChange={(event) => updateDisbursement(item.id, { amount: Math.max(0, Number(event.target.value) || 0) })} /></td>
                  <td><input aria-label="Note du décaissement" value={item.note} onChange={(event) => updateDisbursement(item.id, { note: event.target.value })} /></td>
                  <td><button className="small-icon-button delete-action" aria-label="Supprimer le décaissement" onClick={() => removeDisbursement(item.id)}><Trash2 size={14} /></button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="impact-actions">
          <button className="button button-outline" onClick={addDisbursement}><Plus size={15} /> Ajouter un décaissement</button>
        </div>
        <div className="impact-form-stack">
          <Field label="Chronogramme général">
            <textarea rows={3} value={draft.timeline} onChange={(event) => set("timeline", event.target.value)} />
          </Field>
          <Field label="Stratégie de pérennisation">
            <textarea rows={3} value={draft.sustainability} onChange={(event) => set("sustainability", event.target.value)} />
          </Field>
          <Field label="Mesures de protection et de sauvegarde">
            <textarea rows={3} value={draft.safeguarding} onChange={(event) => set("safeguarding", event.target.value)} />
          </Field>
          <Field label="Stratégie de sortie">
            <textarea rows={2} value={draft.exitStrategy} onChange={(event) => set("exitStrategy", event.target.value)} />
          </Field>
          <Field label="Notes internes">
            <textarea rows={2} value={draft.notes} onChange={(event) => set("notes", event.target.value)} />
          </Field>
        </div>
      </div>

      <div className="impact-actions impact-actions-bottom">
        <button className="button button-primary" onClick={save}><Save size={15} /> Enregistrer le projet</button>
        <button className="button button-outline" onClick={onBack}><ArrowLeft size={15} /> Retour aux projets</button>
      </div>
    </section>
  );
}

function FundersPanel({
  sectors,
  onAddSector,
}: {
  sectors: string[];
  onAddSector: (name: string) => boolean;
}) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<string>("Toutes");
  const [newSector, setNewSector] = useState("");
  const [sectorMessage, setSectorMessage] = useState("");
  const visible = useMemo(() => filterImpactFunders(query, category), [query, category]);

  const addSector = () => {
    const name = newSector.trim();
    if (name.length < 3) {
      setSectorMessage("Saisissez un intitulé de domaine d’au moins 3 caractères.");
      return;
    }
    if (sectors.some((sector) => sector.toLocaleLowerCase("fr") === name.toLocaleLowerCase("fr"))) {
      setSectorMessage("Ce domaine existe déjà dans le référentiel.");
      return;
    }
    if (!onAddSector(name)) {
      setSectorMessage("Ce domaine existe déjà dans le référentiel.");
      return;
    }
    setNewSector("");
    setSectorMessage(`Domaine « ${name} » ajouté au référentiel pour ce compte.`);
  };

  return (
    <div className="impact-funders">
      <section className="impact-panel">
        <h2><Landmark size={18} /> Moteur de recherche de bailleurs</h2>
        <p className="impact-hint">
          {IMPACT_FUNDERS.length} portails officiels référencés. Les liens s’ouvrent dans un nouvel onglet : vérifiez
          toujours l’adresse et les appels en cours sur le site officiel avant de préparer un dossier.
        </p>
        <div className="toolbar">
          <label className="search-field">
            <Search size={17} />
            <span className="sr-only">Rechercher un bailleur</span>
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Bailleur, thème, pays…" />
          </label>
          <label className="select-filter">
            <span className="sr-only">Catégorie de bailleur</span>
            <select value={category} onChange={(event) => setCategory(event.target.value)}>
              {IMPACT_FUNDER_CATEGORIES.map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
          </label>
          <span className="result-count">{visible.length} portail{visible.length === 1 ? "" : "s"}</span>
        </div>
        <div className="impact-funder-grid">
          {visible.map((funder) => (
            <article key={funder.name} className="impact-funder-card">
              <div className="impact-card-top">
                <span className="impact-category">{funder.category}</span>
                <span className="impact-scope">{funder.scope}</span>
              </div>
              <h3>{funder.name}</h3>
              <p>{funder.note}</p>
              <a className="button button-outline" href={funder.url} target="_blank" rel="noopener noreferrer">
                Consulter le site officiel
              </a>
            </article>
          ))}
          {!visible.length && <p className="impact-hint">Aucun portail ne correspond à cette recherche.</p>}
        </div>
      </section>

      <div className="impact-dashboard-grid">
        <section className="impact-panel">
          <h2><Target size={18} /> Priorités de financement humanitaire</h2>
          <ul className="impact-priority-list">
            {IMPACT_FUNDING_PRIORITIES.map((priority) => (
              <li key={priority.label}><span>{priority.label}</span></li>
            ))}
          </ul>
        </section>
        <section className="impact-panel">
          <h2><FolderKanban size={18} /> Référentiel des domaines ({sectors.length})</h2>
          <p className="impact-hint">Ajoutez un domaine propre à votre organisation : il sera proposé dans les formulaires sans modifier le code.</p>
          <div className="impact-sector-add">
            <input
              aria-label="Nouveau domaine d’intervention"
              value={newSector}
              onChange={(event) => setNewSector(event.target.value)}
              placeholder="Ex. : Pêche et aquaculture durable"
            />
            <button className="button button-outline" onClick={addSector}><Plus size={15} /> Ajouter le domaine</button>
          </div>
          {sectorMessage && <p className="impact-hint" role="status">{sectorMessage}</p>}
          <ul className="impact-sector-list">
            {sectors.map((sector, index) => (
              <li key={sector}>
                <span>{sector}</span>
                {index >= IMPACT_SECTORS.length && <em>Ajouté</em>}
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}

function LifecyclePanel() {
  return (
    <div className="impact-dashboard-grid">
      <section className="impact-panel">
        <h2><Workflow size={18} /> Cycle de vie accompagné par AUBAINE IMPACT</h2>
        <p className="impact-hint">
          Les {IMPACT_LIFECYCLE.length} étapes du parcours de financement, de la détection des besoins à la clôture et
          à l’audit. Chaque dossier avance selon son statut, sans envoi automatique.
        </p>
        <ol className="impact-lifecycle">
          {IMPACT_LIFECYCLE.map((step) => <li key={step}>{step}</li>)}
        </ol>
      </section>
      <section className="impact-panel">
        <h2><Target size={18} /> Statuts d’un projet</h2>
        <ol className="impact-status-flow">
          {IMPACT_STATUS_ORDER.map((status) => (
            <li key={status}>
              <span className={`impact-status impact-status-${status}`}>{IMPACT_STATUS_LABELS[status]}</span>
            </li>
          ))}
        </ol>
        <p className="impact-hint">
          Un projet peut revenir à une étape précédente (par exemple après un refus). Le suivi des décaissements et
          des conventions reste indicatif : conservez les pièces signées dans vos archives.
        </p>
      </section>
    </div>
  );
}

function MarketPanel({
  input,
  sectors,
  onChange,
  onUseIdea,
  onCreateProject,
}: {
  input: LocalMarketInput;
  sectors: string[];
  onChange: (next: LocalMarketInput) => void;
  onUseIdea: (idea: RankedProjectIdea) => void;
  onCreateProject: (idea: RankedProjectIdea) => void;
}) {
  const [selectedPriority, setSelectedPriority] = useState("");
  const [directoryQuery, setDirectoryQuery] = useState("");
  const [directoryCategory, setDirectoryCategory] = useState<string>("Toutes");
  const [showDirectory, setShowDirectory] = useState(false);

  const study = useMemo(
    () => getLocalMarketStudy({ province: input.province, country: input.country }),
    [input.province, input.country],
  );
  const priorities = useMemo(
    () => rankFundingPriorities(study, input.sector),
    [study, input.sector],
  );
  const ideas = useMemo(
    () => rankProjectIdeas(input, 6),
    [input],
  );
  const leads = useMemo(
    () => quickFundingSearch({ ...input, priority: selectedPriority || undefined }),
    [input, selectedPriority],
  );
  const rdcPriorityPortals = useMemo(() => getRdcPriorityPortals(), []);
  const directory = useMemo(
    () => filterDonorDirectory(directoryQuery, directoryCategory),
    [directoryQuery, directoryCategory],
  );

  const update = <K extends keyof LocalMarketInput>(key: K, value: LocalMarketInput[K]) => {
    onChange({ ...input, [key]: value });
  };

  return (
    <div className="impact-market">
      <section className="impact-panel">
        <h2><MapPin size={18} /> Étude de marché local</h2>
        <p className="impact-hint">
          Décrivez votre zone d’intervention : l’application croise des repères qualitatifs locaux avec les priorités
          de financement des bailleurs pour proposer les idées de projets les plus recherchées. Ces repères sont
          indicatifs et doivent être vérifiés sur le terrain.
        </p>
        <div className="impact-form-grid">
          <Field label="Pays">
            <input
              value={input.country}
              onChange={(event) => update("country", event.target.value)}
              placeholder="République démocratique du Congo"
            />
          </Field>
          <Field label="Province / région">
            <select value={input.province} onChange={(event) => update("province", event.target.value)}>
              {["", ...IMPACT_PROVINCES_RDC].map((province) => (
                <option value={province} key={province || "autre"}>{province || "Autre zone"}</option>
              ))}
            </select>
          </Field>
          <Field label="Secteur prioritaire">
            <select value={input.sector} onChange={(event) => update("sector", event.target.value)}>
              {sectors.map((sector) => <option value={sector} key={sector}>{sector}</option>)}
            </select>
          </Field>
          <Field label="Groupe bénéficiaire (facultatif)">
            <input
              value={input.beneficiaries}
              onChange={(event) => update("beneficiaries", event.target.value)}
              placeholder="Ex. : jeunes, femmes, personnes déplacées…"
            />
          </Field>
        </div>
        <div className="impact-market-diagnostic">
          <h3>Contexte local — {study.province}</h3>
          <p>{study.context}</p>
          {study.isGeneric && (
            <p className="impact-hint">Aucun profil provincial pré-rempli pour cette zone : les besoins génériques ci-dessous sont à confirmer par enquête locale.</p>
          )}
          <div className="impact-market-columns">
            <div>
              <h4>Besoins locaux à confirmer</h4>
              <ul>{study.needs.map((need) => <li key={need}>{need}</li>)}</ul>
            </div>
            <div>
              <h4>Acteurs à consulter</h4>
              <ul>{study.stakeholders.map((actor) => <li key={actor}>{actor}</li>)}</ul>
            </div>
          </div>
          <h4>Vérifications terrain avant de concevoir le projet</h4>
          <ul>{study.verification.map((step) => <li key={step}>{step}</li>)}</ul>
        </div>
      </section>

      <section className="impact-panel">
        <h2><Lightbulb size={18} /> Idées de projets les plus recherchées par les bailleurs</h2>
        <p className="impact-hint">
          Classement indicatif ({IMPACT_PROJECT_IDEAS.length} idées) selon la demande des bailleurs, les besoins locaux
          et le secteur choisi. Aucune statistique ni montant n’est inventé : les données manquantes restent à documenter.
        </p>
        <div className="impact-idea-list">
          {ideas.map((idea) => (
            <article className="impact-idea-card" key={idea.id}>
              <div className="impact-card-top">
                <span className="impact-category">{idea.priorityLabel}</span>
                <span className="impact-scope">Demande {idea.demand.toLowerCase()}</span>
              </div>
              <h3>{idea.title}</h3>
              <p>{idea.concept}</p>
              <ul className="impact-idea-meta">
                <li><strong>Secteur :</strong> {idea.sector}</li>
                <li><strong>Bénéficiaires :</strong> {input.beneficiaries || idea.beneficiaries}</li>
                <li><strong>Bailleurs à vérifier :</strong> {idea.funders.map((funder) => funder.name).join(", ")}</li>
                {idea.reasons.length > 0 && <li><strong>Pourquoi :</strong> {idea.reasons.join(" · ")}</li>}
              </ul>
              <div className="impact-actions">
                <button className="button button-primary" onClick={() => onUseIdea(idea)}>
                  <Sparkles size={14} /> Préparer avec Aubaine AI
                </button>
                <button className="button button-outline" onClick={() => onCreateProject(idea)}>
                  <Plus size={14} /> Créer une fiche projet
                </button>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="impact-panel">
        <h2><Zap size={18} /> Financement rapide — portails officiels ciblés</h2>
        <p className="impact-hint">
          Classement instantané des portails officiels selon le contexte local et la priorité sélectionnée. Vérifiez
          toujours les appels ouverts et les conditions d’éligibilité sur le site du bailleur : aucune candidature
          n’est envoyée automatiquement.
        </p>
        <div className="toolbar">
          <label className="select-filter">
            <span className="sr-only">Filtrer par priorité bailleur</span>
            <select value={selectedPriority} onChange={(event) => setSelectedPriority(event.target.value)}>
              <option value="">Toutes les priorités locales</option>
              {priorities.map((priority) => (
                <option value={priority.label} key={priority.label}>
                  {priority.label} — demande {priority.demand.toLowerCase()}
                </option>
              ))}
            </select>
          </label>
          <span className="result-count">{leads.length} portail{leads.length === 1 ? "" : "s"}</span>
        </div>
        <div className="impact-funder-grid">
          {leads.map((lead) => (
            <article className="impact-funder-card" key={lead.funder.name}>
              <div className="impact-card-top">
                <span className="impact-category">{lead.funder.category}</span>
                <span className="impact-scope">{lead.funder.scope}</span>
              </div>
              <h3>{lead.funder.name}</h3>
              <p>{lead.funder.note}</p>
              {lead.reason && <p className="impact-hint">{lead.reason}</p>}
              <a className="button button-outline" href={lead.funder.url} target="_blank" rel="noopener noreferrer">
                Voir les appels officiels <ExternalLink size={14} />
              </a>
            </article>
          ))}
        </div>
      </section>

      <section className="impact-panel">
        <h2><Landmark size={18} /> Sources prioritaires pour la RDC</h2>
        <p className="impact-hint">
          Les 10 portails à surveiller en premier pour la RDC. Le Fonds humanitaire RDC s’adresse aux ONG nationales
          et internationales intervenant auprès des populations touchées par les crises ; son accès direct nécessite une
          procédure d’éligibilité.
        </p>
        <ol className="impact-rdc-priority-list">
          {rdcPriorityPortals.map((portal) => (
            <li key={portal.name}>
              <a href={portal.url} target="_blank" rel="noopener noreferrer">
                <strong>{portal.name}</strong> — {portal.domains} <ExternalLink size={13} />
              </a>
            </li>
          ))}
        </ol>
        <button
          type="button"
          className="button button-outline"
          aria-expanded={showDirectory}
          onClick={() => setShowDirectory((current) => !current)}
        >
          {showDirectory ? "Masquer" : "Afficher"} le répertoire complet des bailleurs ({DONOR_DIRECTORY_CATEGORIES.length - 1} catégories)
        </button>
        {showDirectory && (
          <div className="impact-directory">
            <div className="toolbar">
              <label className="search-field">
                <Search size={17} />
                <span className="sr-only">Rechercher un bailleur ou un domaine</span>
                <input value={directoryQuery} onChange={(event) => setDirectoryQuery(event.target.value)} placeholder="Bailleur, secteur, programme…" />
              </label>
              <label className="select-filter">
                <span className="sr-only">Catégorie du répertoire</span>
                <select value={directoryCategory} onChange={(event) => setDirectoryCategory(event.target.value)}>
                  {DONOR_DIRECTORY_CATEGORIES.map((item) => <option value={item} key={item}>{item}</option>)}
                </select>
              </label>
              <span className="result-count">{directory.length} source{directory.length === 1 ? "" : "s"}</span>
            </div>
            <div className="impact-funder-grid">
              {directory.map((portal) => (
                <article className="impact-funder-card" key={portal.name}>
                  <div className="impact-card-top">
                    <span className="impact-category">{portal.category}</span>
                    {portal.rdcPriority && <span className="impact-scope">RDC #{portal.rdcPriority}</span>}
                  </div>
                  <h3>{portal.name}</h3>
                  <p>{portal.domains}</p>
                  {portal.note && <p className="impact-hint">{portal.note}</p>}
                  <a className="button button-outline" href={portal.url} target="_blank" rel="noopener noreferrer">
                    Site officiel <ExternalLink size={14} />
                  </a>
                </article>
              ))}
            </div>
          </div>
        )}
        <h3>Points à vérifier avant de recommander une opportunité</h3>
        <ul className="impact-watch-checklist">
          {FUNDING_WATCH_CHECKLIST.map((item) => <li key={item}>{item}</li>)}
        </ul>
      </section>
    </div>
  );
}

const CLEANABLE_PROSE_FIELDS = [
  "title", "summary", "context", "problem", "idea", "generalObjective",
  "fundingPlan", "sustainability", "safeguarding", "exitStrategy", "notes",
] as const satisfies readonly (keyof ImpactProject)[];

function PresubmissionPanel({
  projects,
  tracks,
  form,
  onFormChange,
  onAdd,
  onUpdate,
  onRemove,
  onSaveCleaned,
  onOpenProject,
}: {
  projects: ImpactProject[];
  tracks: ImpactSubmissionTrack[];
  form: {
    projectId: string;
    title: string;
    funder: string;
    deadline: string;
    portalUrl: string;
    notes: string;
  };
  onFormChange: (next: typeof form) => void;
  onAdd: () => void;
  onUpdate: (id: string, patch: Partial<ImpactSubmissionTrack>) => void;
  onRemove: (id: string) => void;
  onSaveCleaned: (project: ImpactProject) => void;
  onOpenProject: (id: string) => void;
}) {
  const [cleanId, setCleanId] = useState("");
  const [auditMessage, setAuditMessage] = useState("");
  const [downloadingId, setDownloadingId] = useState("");

  const selected = projects.find((project) => project.id === cleanId);
  const proseToAnalyze = selected
    ? CLEANABLE_PROSE_FIELDS.map((key) => selected[key]).filter((value): value is string => Boolean(value?.trim())).join("\n\n")
    : "";
  const audit = useMemo(() => detectAiWriting(proseToAnalyze), [proseToAnalyze]);
  const cleaned = useMemo(() => rewriteAiWriting(proseToAnalyze), [proseToAnalyze]);

  const applyCleaned = () => {
    if (!selected || !cleaned.changed) return;
    const next: ImpactProject = { ...selected, updatedAt: new Date().toISOString() };
    let first = cleaned.text;
    for (const key of CLEANABLE_PROSE_FIELDS) {
      const original = selected[key];
      if (typeof original !== "string" || !original.trim()) continue;
      const marker = original.trim();
      const at = first.indexOf(marker);
      if (at >= 0) {
        (next as unknown as Record<string, unknown>)[key] = rewriteAiWriting(original).text;
        first = first.slice(at + marker.length);
      }
    }
    onSaveCleaned(next);
    setAuditMessage("Version humanisée enregistrée dans le projet. Les faits n’ont pas été modifiés.");
  };

  const downloadTrackProject = async (track: ImpactSubmissionTrack) => {
    const project = projects.find((item) => item.id === track.projectId);
    if (!project) return;
    setDownloadingId(track.id);
    try {
      const blob = await createImpactDocx(project);
      downloadBlob(blob, `dossier-impact-${slug(project.title)}.docx`);
    } finally {
      setDownloadingId("");
    }
  };

  const setFormField = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => {
    onFormChange({ ...form, [key]: value });
  };

  return (
    <div className="impact-presubmission">
      <section className="impact-panel">
        <h2><Send size={18} /> Ajouter un projet à reformuler et à accompagner</h2>
        <p className="impact-hint">
          Choisissez une fiche projet ou saisissez un titre libre. Vous gardez la main sur chaque étape : reformulation,
          vérification de l’éligibilité, téléchargement du dossier finalisé, puis dépôt manuel sur le portail officiel.
          Aucune candidature n’est envoyée automatiquement.
        </p>
        <div className="impact-form-grid">
          <Field label="Fiche projet existante (facultatif)">
            <select
              value={form.projectId}
              onChange={(event) => {
                const id = event.target.value;
                const linked = projects.find((item) => item.id === id);
                onFormChange({
                  ...form,
                  projectId: id,
                  title: linked?.title ?? form.title,
                  funder: linked?.targetFunder ?? form.funder,
                  deadline: linked?.deadline ?? form.deadline,
                });
              }}
            >
              <option value="">Saisir un titre libre</option>
              {projects.map((project) => (
                <option value={project.id} key={project.id}>{project.title || "Projet sans titre"}</option>
              ))}
            </select>
          </Field>
          <Field label="Titre du projet">
            <input value={form.title} onChange={(event) => setFormField("title", event.target.value)} placeholder="Intitulé à reformuler" />
          </Field>
          <Field label="Bailleur visé">
            <input
              list="impact-funder-options"
              value={form.funder}
              onChange={(event) => setFormField("funder", event.target.value)}
              placeholder="Ex. : UNICEF, PNUD, OCHA…"
            />
            <datalist id="impact-funder-options">
              {IMPACT_FUNDERS.map((funder) => <option value={funder.name} key={funder.name} />)}
            </datalist>
          </Field>
          <Field label="Date limite (facultatif)">
            <input type="date" value={form.deadline} onChange={(event) => setFormField("deadline", event.target.value)} />
          </Field>
          <Field label="Lien officiel de dépôt (facultatif)">
            <input type="url" value={form.portalUrl} onChange={(event) => setFormField("portalUrl", event.target.value)} placeholder="https://…" />
          </Field>
          <Field label="Ce qu’il faut reformuler (facultatif)">
            <input value={form.notes} onChange={(event) => setFormField("notes", event.target.value)} placeholder="Ex. : clarifier le besoin local, chiffrer le budget" />
          </Field>
        </div>
        <div className="impact-actions">
          <button type="button" className="button button-primary" onClick={onAdd}>
            <Plus size={15} /> Ajouter à l’accompagnement
          </button>
        </div>
      </section>

      <section className="impact-panel">
        <h2><FileCheck2 size={18} /> Humaniser et nettoyer avant soumission</h2>
        <p className="impact-hint">
          Contrôle des tics d’écriture IA inspiré de Wikipédia (WP:AISIGNS) : vocabulaire générique, parallélismes
          négatifs, règle de trois, tirets cadratins, formules de dérobade, placeholders. Le score est
          <strong> indicatif et ne prouve rien</strong> ; les faits ne sont jamais inventés ni modifiés.
        </p>
        <div className="toolbar">
          <label className="select-filter">
            <span className="sr-only">Choisir un projet à analyser</span>
            <select value={cleanId} onChange={(event) => { setCleanId(event.target.value); setAuditMessage(""); }}>
              <option value="">Sélectionner un projet</option>
              {projects.map((project) => (
                <option value={project.id} key={project.id}>{project.title || "Projet sans titre"}</option>
              ))}
            </select>
          </label>
          <span className="result-count">
            {selected ? `Score indicatif : ${audit.score} / 100 · ${audit.findings.length} repère${audit.findings.length > 1 ? "s" : ""}` : "Aucun projet sélectionné"}
          </span>
        </div>
        {selected && (
          <>
            {audit.findings.length > 0 ? (
              <ul className="impact-watch-checklist">
                {audit.findings.slice(0, 12).map((finding, index) => (
                  <li key={`${finding.rule}-${finding.index}-${index}`}>
                    « {finding.match} » — {finding.message}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="impact-hint">Aucun tic détecté par le contrôle automatique. Relisez tout de même le fond et les sources.</p>
            )}
            <div className="impact-actions">
              <button type="button" className="button button-outline" disabled={!cleaned.changed} onClick={applyCleaned}>
                <CheckCircle2 size={14} /> Enregistrer la version humanisée
              </button>
              <button type="button" className="button button-outline" onClick={() => onOpenProject(selected.id)}>
                Ouvrir le projet
              </button>
            </div>
            {auditMessage && <p className="impact-notice" role="status"><CheckCircle2 size={15} /> {auditMessage}</p>}
          </>
        )}
      </section>

      <section className="impact-panel">
        <h2><FolderKanban size={18} /> Vos accompagnements ({tracks.length})</h2>
        <p className="impact-hint">
          Une étape à la fois, à votre rythme. Le dépôt final se fait toujours par vous, sur le site officiel du bailleur.
        </p>
        {tracks.length === 0 ? (
          <p className="impact-hint">Aucun projet en accompagnement pour l’instant. Ajoutez-en un ci-dessus.</p>
        ) : (
          <div className="impact-idea-list">
            {tracks.map((track) => {
              const linked = projects.find((item) => item.id === track.projectId);
              const stageIndex = IMPACT_SUBMISSION_STAGES.indexOf(track.stage);
              const nextStage = IMPACT_SUBMISSION_STAGES[stageIndex + 1];
              const portal = IMPACT_FUNDERS.find((item) => item.name === track.funder);
              const portalUrl = track.portalUrl || portal?.url || "";
              return (
                <article className="impact-idea-card" key={track.id}>
                  <div className="impact-card-top">
                    <span className="impact-category">{track.stage}</span>
                    <span className="impact-scope">{track.funder || "Bailleur à choisir"}</span>
                  </div>
                  <h3>{track.title}</h3>
                  {track.notes && <p>{track.notes}</p>}
                  <p className="impact-hint">
                    {track.deadline ? `Échéance : ${formatDate(track.deadline)} · ` : ""}
                    {linked ? `Fiche projet : ${linked.title}` : "Fiche libre"}
                  </p>
                  <h4>Avant de déposer</h4>
                  <ul className="impact-watch-checklist">
                    {HUMAN_PRE_SUBMISSION_CHECKS.map((check) => (
                      <li key={check}>
                        <label>
                          <input
                            type="checkbox"
                            checked={track.checklist.includes(check)}
                            onChange={(event) => onUpdate(track.id, {
                              checklist: event.target.checked
                                ? [...track.checklist, check]
                                : track.checklist.filter((item) => item !== check),
                            })}
                          />{" "}{check}
                        </label>
                      </li>
                    ))}
                  </ul>
                  <div className="impact-actions">
                    {nextStage && (
                      <button
                        type="button"
                        className="button button-primary"
                        onClick={() => onUpdate(track.id, {
                          stage: nextStage,
                          submittedAt: nextStage === "Soumis sur le portail" ? new Date().toISOString().slice(0, 10) : track.submittedAt,
                        })}
                      >
                        <Send size={14} /> Passer à « {nextStage} »
                      </button>
                    )}
                    {linked && (
                      <button
                        type="button"
                        className="button button-outline"
                        disabled={downloadingId === track.id}
                        onClick={() => void downloadTrackProject(track)}
                      >
                        <FileDown size={14} /> Télécharger le dossier finalisé
                      </button>
                    )}
                    {portalUrl && (
                      <a className="button button-outline" href={portalUrl} target="_blank" rel="noopener noreferrer">
                        Portail officiel <ExternalLink size={14} />
                      </a>
                    )}
                    <button type="button" className="button button-outline delete-action" onClick={() => onRemove(track.id)}>
                      <Trash2 size={14} /> Retirer
                    </button>
                  </div>
                  {track.stage === "Soumis sur le portail" && (
                    <Field label="Référence de dépôt (facultatif)">
                      <input
                        value={track.reference}
                        onChange={(event) => onUpdate(track.id, { reference: event.target.value })}
                        placeholder="Numéro de dossier ou lien de confirmation"
                      />
                    </Field>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
