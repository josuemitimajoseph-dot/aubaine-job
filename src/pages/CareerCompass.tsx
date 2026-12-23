import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  BadgeCheck,
  BriefcaseBusiness,
  CheckCircle2,
  Compass,
  Download,
  Gauge,
  Lightbulb,
  MapPin,
  Sparkles,
  Target,
  TrendingUp,
  Wallet,
} from "lucide-react";
import type { AppSection, MasterProfile, SearchPreferences } from "../types";
import "./aubaine-talent.css";

type Level = "junior" | "confirme" | "senior" | "lead";
type CompassMarket = "rdc" | "afrique" | "monde" | "remote";

interface CompassForm {
  targetRole: string;
  sector: string;
  city: string;
  level: Level;
  currentSalary: string;
  targetSalary: string;
  familyId: string;
  market: CompassMarket;
}

const COMPASS_MARKETS: Array<{
  id: CompassMarket;
  label: string;
  multiplier: number;
  language: string;
  remote: string;
}> = [
  { id: "rdc", label: "RDC", multiplier: 1, language: "Français + une langue locale", remote: "20 %" },
  { id: "afrique", label: "Afrique", multiplier: 1.15, language: "Français ou anglais", remote: "28 %" },
  { id: "monde", label: "Monde", multiplier: 2.6, language: "Anglais professionnel", remote: "45 %" },
  { id: "remote", label: "Télétravail", multiplier: 1.8, language: "Anglais + français", remote: "100 %" },
];

interface RoleFamily {
  id: string;
  label: string;
  keywords: string[];
  skills: string[];
  market: Record<Level, [number, number]>;
  demand: string;
  competition: string;
  mobility: string;
}

const LEVEL_LABELS: Record<Level, string> = {
  junior: "Junior · 0 à 2 ans",
  confirme: "Confirmé · 3 à 5 ans",
  senior: "Senior · 6 à 9 ans",
  lead: "Lead / Manager · 10 ans et +",
};

const FAMILIES: RoleFamily[] = [
  {
    id: "data",
    label: "Data & analyse",
    keywords: ["data", "donnée", "donnee", "analyste", "analytics", "bi", "statistic", "reporting"],
    skills: ["SQL", "Excel avancé", "Power BI", "Python", "Data storytelling", "Gouvernance des données"],
    market: { junior: [350, 650], confirme: [650, 1200], senior: [1200, 2200], lead: [2200, 3800] },
    demand: "Très élevée",
    competition: "Modérée",
    mobility: "Hybride fréquent",
  },
  {
    id: "informatique",
    label: "Informatique & digital",
    keywords: ["informatique", "développeur", "developpeur", "web", "logiciel", "réseau", "reseau", "système", "systeme", "devops", "cyber"],
    skills: ["Git", "API REST", "SQL", "Cloud", "Tests automatisés", "Sécurité applicative"],
    market: { junior: [400, 750], confirme: [750, 1400], senior: [1400, 2600], lead: [2600, 4500] },
    demand: "Très élevée",
    competition: "Modérée",
    mobility: "Télétravail possible",
  },
  {
    id: "finance",
    label: "Finance & comptabilité",
    keywords: ["finance", "comptab", "audit", "fiscal", "contrôle", "controle", "trésorerie", "tresorerie"],
    skills: ["Comptabilité SYSCOHADA", "Excel avancé", "Analyse financière", "Fiscalité", "Contrôle interne", "Reporting IFRS"],
    market: { junior: [300, 600], confirme: [600, 1100], senior: [1100, 2000], lead: [2000, 3500] },
    demand: "Élevée",
    competition: "Élevée",
    mobility: "Présentiel dominant",
  },
  {
    id: "rh",
    label: "Ressources humaines",
    keywords: ["rh", "ressources humaines", "recrut", "talent", "paie", "formation", "people"],
    skills: ["Recrutement structuré", "Droit du travail", "Paie", "SIRH", "Entretiens", "Marque employeur"],
    market: { junior: [300, 600], confirme: [600, 1100], senior: [1100, 1900], lead: [1900, 3200] },
    demand: "Élevée",
    competition: "Élevée",
    mobility: "Hybride fréquent",
  },
  {
    id: "vente",
    label: "Commercial & vente",
    keywords: ["commercial", "vente", "business developer", "account", "client", "b2b", "b2c"],
    skills: ["Prospection", "Négociation", "CRM", "Closing", "Relation client", "Reporting commercial"],
    market: { junior: [250, 550], confirme: [550, 1000], senior: [1000, 1800], lead: [1800, 3200] },
    demand: "Très élevée",
    competition: "Élevée",
    mobility: "Terrain + hybride",
  },
  {
    id: "marketing",
    label: "Marketing & communication",
    keywords: ["marketing", "communication", "digital", "social media", "contenu", "community", "seo"],
    skills: ["Stratégie de contenu", "SEO", "Réseaux sociaux", "Analytics", "Branding", "Gestion de campagne"],
    market: { junior: [250, 520], confirme: [520, 950], senior: [950, 1700], lead: [1700, 3000] },
    demand: "Élevée",
    competition: "Très élevée",
    mobility: "Hybride fréquent",
  },
  {
    id: "logistique",
    label: "Logistique & achats",
    keywords: ["logistique", "achat", "supply", "transport", "approvision", "stock", "entrepôt", "entrepot"],
    skills: ["Gestion des stocks", "Sourcing fournisseurs", "Transport & douane", "Excel", "Supply planning", "Négociation achat"],
    market: { junior: [300, 600], confirme: [600, 1050], senior: [1050, 1800], lead: [1800, 3000] },
    demand: "Élevée",
    competition: "Modérée",
    mobility: "Présentiel / terrain",
  },
  {
    id: "sante",
    label: "Santé & social",
    keywords: ["santé", "sante", "infirmier", "médecin", "medecin", "pharmac", "soignant", "social", "clinique"],
    skills: ["Protocoles de soin", "Dossier patient", "Hygiène & sécurité", "Communication de soin", "Éthique", "Gestion des urgences"],
    market: { junior: [250, 500], confirme: [500, 900], senior: [900, 1500], lead: [1500, 2600] },
    demand: "Très élevée",
    competition: "Faible",
    mobility: "Présentiel",
  },
  {
    id: "education",
    label: "Éducation & formation",
    keywords: ["professeur", "enseignant", "formation", "pédagog", "pedagog", "école", "ecole", "tuteur"],
    skills: ["Ingénierie pédagogique", "Animation de groupe", "Évaluation", "Outils numériques", "Construction de programme", "Gestion de classe"],
    market: { junior: [220, 450], confirme: [450, 800], senior: [800, 1400], lead: [1400, 2400] },
    demand: "Élevée",
    competition: "Modérée",
    mobility: "Présentiel / en ligne",
  },
  {
    id: "ingenierie",
    label: "Ingénierie & technique",
    keywords: ["ingénieur", "ingenieur", "technique", "mécanique", "mecanique", "électrique", "electrique", "bâtiment", "batiment", "chantier", "industriel"],
    skills: ["Gestion de projet technique", "AutoCAD / CAO", "Normes de sécurité", "Planification", "Contrôle qualité", "Maintenance"],
    market: { junior: [350, 700], confirme: [700, 1300], senior: [1300, 2400], lead: [2400, 4200] },
    demand: "Très élevée",
    competition: "Modérée",
    mobility: "Terrain / chantier",
  },
  {
    id: "juridique",
    label: "Juridique & conformité",
    keywords: ["juriste", "avocat", "juridique", "conformité", "conformite", "compliance", "droit"],
    skills: ["Rédaction juridique", "Droit des affaires", "Conformité", "Veille réglementaire", "Négociation de contrats", "Gestion du risque"],
    market: { junior: [350, 700], confirme: [700, 1300], senior: [1300, 2300], lead: [2300, 4000] },
    demand: "Modérée",
    competition: "Élevée",
    mobility: "Présentiel / hybride",
  },
  {
    id: "gestion",
    label: "Gestion & administration",
    keywords: ["assistant", "administration", "gestion", "secrétaire", "secretaire", "office", "coordination", "projet"],
    skills: ["Organisation & priorisation", "Excel", "Rédaction professionnelle", "Gestion documentaire", "Coordination", "Communication"],
    market: { junior: [220, 450], confirme: [450, 850], senior: [850, 1500], lead: [1500, 2600] },
    demand: "Élevée",
    competition: "Élevée",
    mobility: "Présentiel / hybride",
  },
];

const STORAGE_KEY = "aubaine_job_career_compass";

function normalize(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9+#. ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function parseList(value: string): string[] {
  return value
    .split(/[,;\n•|/]/)
    .map((entry) => entry.trim())
    .filter(Boolean);
}

function formatUsd(value: number): string {
  return new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 }).format(value);
}

function resolveFamily(role: string, familyId: string): RoleFamily {
  if (familyId !== "auto") {
    return FAMILIES.find((family) => family.id === familyId) ?? FAMILIES[FAMILIES.length - 1];
  }
  const haystack = normalize(role);
  return (
    FAMILIES.find((family) => family.keywords.some((keyword) => haystack.includes(normalize(keyword)))) ??
    FAMILIES[FAMILIES.length - 1]
  );
}

function loadForm(preferences: SearchPreferences): CompassForm {
  const fallback: CompassForm = {
    targetRole: parseList(preferences.targetTitles)[0] ?? "",
    sector: parseList(preferences.sectors)[0] ?? "",
    city: parseList(preferences.locations)[0] ?? "",
    level: "confirme",
    currentSalary: "",
    targetSalary: "",
    familyId: "auto",
    market: "rdc",
  };
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const saved = JSON.parse(raw) as Partial<CompassForm>;
    return { ...fallback, ...saved };
  } catch {
    return fallback;
  }
}

export function CareerCompassPage({
  profile,
  preferences,
  applicationCount,
  onSavePreferences,
  onNavigate,
}: {
  profile: MasterProfile;
  preferences: SearchPreferences;
  applicationCount: number;
  onSavePreferences: (next: SearchPreferences) => void | Promise<void>;
  onNavigate: (section: AppSection) => void;
}) {
  const [form, setForm] = useState<CompassForm>(() => loadForm(preferences));
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(form));
    } catch {
      /* stockage indisponible : la boussole reste utilisable */
    }
  }, [form]);

  const family = useMemo(() => resolveFamily(form.targetRole, form.familyId), [form.targetRole, form.familyId]);

  const coverage = useMemo(() => {
    const owned = [...parseList(profile.skills), ...parseList(profile.certifications), ...parseList(profile.otherQualifications)];
    const has = (skill: string) => {
      const needle = normalize(skill);
      return owned.some((entry) => {
        const candidate = normalize(entry);
        return candidate === needle || candidate.includes(needle) || needle.includes(candidate);
      });
    };
    const missing = family.skills.filter((skill) => !has(skill));
    return { missing, covered: family.skills.length - missing.length };
  }, [family, profile.skills, profile.certifications, profile.otherQualifications]);

  const profileFields = [
    profile.fullName,
    profile.headline,
    profile.summary,
    profile.experience,
    profile.education,
    profile.skills,
    profile.languages,
    profile.achievements,
    profile.phone,
    profile.city,
  ];
  const profileScore = Math.round((profileFields.filter((value) => value.trim().length > 0).length / profileFields.length) * 100);
  const skillScore = Math.round((coverage.covered / family.skills.length) * 100);
  const activityScore = Math.min(100, applicationCount * 9);
  const target = Number(form.targetSalary.replace(/[^\d.]/g, ""));
  const activeMarket = COMPASS_MARKETS.find((entry) => entry.id === form.market) ?? COMPASS_MARKETS[0];
  const baseRange = family.market[form.level];
  const marketRange: [number, number] = [
    Math.round(baseRange[0] * activeMarket.multiplier),
    Math.round(baseRange[1] * activeMarket.multiplier),
  ];
  const marketScore = target > 0 ? (target <= marketRange[1] ? 100 : 60) : 55;
  const readiness = Math.round(profileScore * 0.25 + skillScore * 0.45 + marketScore * 0.15 + activityScore * 0.15);

  const verdict =
    readiness >= 80
      ? { tone: "fort", title: "Vous êtes prêt·e à candidater", text: "Votre profil, vos compétences et votre activité sont alignés. Passez à la négociation et à la visibilité." }
      : readiness >= 55
        ? { tone: "moyen", title: "Base solide, quelques preuves à ajouter", text: "Comblez les compétences manquantes et rendez vos résultats visibles avant de viser les meilleurs postes." }
        : { tone: "faible", title: "Construisez d’abord les fondations", text: "Un profil complet et trois compétences prouvées changent déjà votre attractivité. Suivez le plan 90 jours." };

  const firstGaps = coverage.missing.slice(0, 3);
  const nextAction = profileScore < 70
    ? { label: "Compléter mon profil maître", section: "profile" as AppSection, detail: "Les recruteurs lisent d’abord la preuve, pas les intentions." }
    : firstGaps.length > 0
      ? { label: "Voir quelles compétences ajouter", section: "profile" as AppSection, detail: `Priorité : ${firstGaps.join(", ")}.` }
      : { label: "Lancer ma recherche ciblée", section: "search" as AppSection, detail: "Votre profil est prêt : allez chercher les offres qui correspondent." };

  const plan = [
    {
      window: "J1 – J30",
      title: "Fondations",
      tasks: [
        profile.summary.trim() ? "Réécrire le résumé avec un résultat chiffré par expérience." : "Rédiger un résumé de 4 lignes orienté résultat.",
        firstGaps.length > 0 ? `Prouver ou acquérir : ${firstGaps.join(", ")}.` : "Documenter une réalisation chiffrée par compétence clé.",
        "Créer une version de CV dédiée à ce poste cible.",
      ],
    },
    {
      window: "J31 – J60",
      title: "Visibilité",
      tasks: [
        `Envoyer ${applicationCount < 5 ? "8" : "10"} candidatures réellement alignées, pas 100 génériques.`,
        "Contacter 3 recruteurs ou managers avec un message de 5 lignes.",
        "Mettre à jour le profil Aubaine Talent et demander une recommandation.",
      ],
    },
    {
      window: "J61 – J90",
      title: "Négociation",
      tasks: [
        "Préparer 6 réponses d’entretien avec la méthode situation → action → résultat.",
        `Ancrer la négociation dans la fourchette ${formatUsd(marketRange[0])} – ${formatUsd(marketRange[1])} USD/mois.`,
        "Relancer chaque piste sous 7 jours et consigner la prochaine action.",
      ],
    },
  ];

  const alignSearch = async () => {
    await onSavePreferences({
      ...preferences,
      targetTitles: form.targetRole || preferences.targetTitles,
      sectors: form.sector || preferences.sectors,
      locations: form.city || preferences.locations,
    });
    setSaved(true);
    window.setTimeout(() => setSaved(false), 3200);
  };

  const exportPlan = () => {
    const text = [
      "AUBAINE JOB — BOUSSOLE DE CARRIÈRE",
      `Poste cible : ${form.targetRole || "(non renseigné)"}`,
      `Famille de métier : ${family.label}`,
      `Niveau : ${LEVEL_LABELS[form.level]}`,
      `Marché visé : ${activeMarket.label}`,
      `Score de préparation : ${readiness}/100`,
      "",
      `Compétences couvertes : ${coverage.covered}/${family.skills.length}`,
      coverage.missing.length ? `À renforcer : ${coverage.missing.join(", ")}` : "Toutes les compétences clés sont couvertes.",
      "",
      `Fourchette indicative : ${formatUsd(marketRange[0])} – ${formatUsd(marketRange[1])} USD/mois`,
      "",
      "PLAN 90 JOURS",
      ...plan.flatMap((phase) => [`${phase.window} — ${phase.title}`, ...phase.tasks.map((task) => `  • ${task}`), ""]),
      "Document généré par AUBAINE JOB. Les fourchettes sont indicatives et à confirmer localement.",
    ].join("\n");
    const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "boussole-carriere-aubaine-job.txt";
    anchor.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="cc-page">
      <div className="page-heading">
        <div>
          <div className="pa-kicker"><Compass size={14} /> INNOVATION AUBAINE JOB</div>
          <h1>Boussole de carrière</h1>
          <p>
            Ne cherchez plus au hasard : mesurez votre préparation réelle, voyez les compétences qui manquent,
            situez votre salaire et obtenez un plan de 90 jours relié à vos candidatures.
          </p>
        </div>
        <button className="button button-outline" onClick={exportPlan}><Download size={16} /> Exporter le plan</button>
      </div>

      <div className="cc-layout">
        <section className="cc-form-card" aria-labelledby="cc-form-title">
          <div className="cc-card-head">
            <span className="cc-card-icon"><Target size={18} /></span>
            <div><h2 id="cc-form-title">Votre cible professionnelle</h2><p>Plus la cible est précise, plus le diagnostic est utile.</p></div>
          </div>
          <div className="cc-fields">
            <label className="cc-field cc-span-2">
              <span>Poste visé</span>
              <input
                value={form.targetRole}
                onChange={(event) => setForm({ ...form, targetRole: event.target.value })}
                placeholder="Ex. Analyste data, Chargé RH, Chef de projet…"
              />
            </label>
            <label className="cc-field">
              <span>Secteur</span>
              <input value={form.sector} onChange={(event) => setForm({ ...form, sector: event.target.value })} placeholder="Banque, ONG, tech…" />
            </label>
            <label className="cc-field">
              <span>Ville / pays</span>
              <input value={form.city} onChange={(event) => setForm({ ...form, city: event.target.value })} placeholder="Kinshasa, Goma…" />
            </label>
            <label className="cc-field">
              <span>Niveau d’expérience</span>
              <select value={form.level} onChange={(event) => setForm({ ...form, level: event.target.value as Level })}>
                {(Object.keys(LEVEL_LABELS) as Level[]).map((level) => (
                  <option key={level} value={level}>{LEVEL_LABELS[level]}</option>
                ))}
              </select>
            </label>
            <label className="cc-field">
              <span>Famille de métier</span>
              <select value={form.familyId} onChange={(event) => setForm({ ...form, familyId: event.target.value })}>
                <option value="auto">Détection automatique</option>
                {FAMILIES.map((entry) => <option key={entry.id} value={entry.id}>{entry.label}</option>)}
              </select>
            </label>
            <label className="cc-field">
              <span>Marché visé</span>
              <select value={form.market} onChange={(event) => setForm({ ...form, market: event.target.value as CompassMarket })}>
                {COMPASS_MARKETS.map((entry) => <option key={entry.id} value={entry.id}>{entry.label}</option>)}
              </select>
            </label>
            <label className="cc-field">
              <span>Salaire actuel (USD/mois)</span>
              <input inputMode="numeric" value={form.currentSalary} onChange={(event) => setForm({ ...form, currentSalary: event.target.value })} placeholder="600" />
            </label>
            <label className="cc-field">
              <span>Salaire visé (USD/mois)</span>
              <input inputMode="numeric" value={form.targetSalary} onChange={(event) => setForm({ ...form, targetSalary: event.target.value })} placeholder="900" />
            </label>
          </div>
          <div className="cc-form-footer">
            <span><MapPin size={14} /> {family.label} · {form.city || "zone à préciser"}</span>
            <button className="button button-primary" onClick={() => void alignSearch()}>
              {saved ? <CheckCircle2 size={16} /> : <TrendingUp size={16} />} {saved ? "Recherche alignée" : "Aligner ma recherche"}
            </button>
          </div>
        </section>

        <aside className={`cc-score-card cc-tone-${verdict.tone}`} aria-label="Score de préparation">
          <div className="cc-score-top">
            <div>
              <span className="cc-score-eyebrow"><Gauge size={14} /> SCORE DE PRÉPARATION</span>
              <h2>{verdict.title}</h2>
              <p>{verdict.text}</p>
            </div>
            <div className="cc-gauge" style={{ background: `conic-gradient(#ae4a35 ${readiness * 3.6}deg, #e9eef2 0deg)` }}>
              <div className="cc-gauge-inner"><strong>{readiness}</strong><span>/100</span></div>
            </div>
          </div>
          <div className="cc-bars">
            <ScoreBar label="Profil" value={profileScore} />
            <ScoreBar label="Compétences" value={skillScore} />
            <ScoreBar label="Marché" value={marketScore} />
            <ScoreBar label="Activité" value={activityScore} />
          </div>
          <div className="cc-next">
            <Lightbulb size={17} />
            <div><strong>Prochaine action</strong><span>{nextAction.detail}</span></div>
            <button className="cc-next-button" onClick={() => onNavigate(nextAction.section)}>
              {nextAction.label} <ArrowRight size={14} />
            </button>
          </div>
        </aside>
      </div>

      <section className="cc-bench" aria-labelledby="cc-bench-title">
        <div className="cc-section-head">
          <div><span className="pa-kicker"><Wallet size={14} /> REPÈRES DE MARCHÉ</span><h2 id="cc-bench-title">Situez votre salaire, sans inventer les chiffres</h2></div>
          <span className="cc-disclaimer">Fourchettes indicatives en USD/mois · à confirmer localement</span>
        </div>
        <div className="cc-bench-grid">
          <div className="cc-bench-main">
            <span>Famille {family.label} · {LEVEL_LABELS[form.level].split(" · ")[0]} · {activeMarket.label}</span>
            <strong>{formatUsd(marketRange[0])} – {formatUsd(marketRange[1])} <small>USD / mois</small></strong>
            <div className="cc-range-track" aria-hidden="true"><span style={{ left: `${Math.min(88, Math.max(4, target > 0 ? ((target - marketRange[0]) / Math.max(1, marketRange[1] - marketRange[0])) * 80 + 6 : 30))}%` }} /></div>
            <p>
              {target === 0
                ? "Renseignez un salaire visé pour comparer votre ambition au marché."
                : target > marketRange[1]
                  ? "Votre cible dépasse le haut de la fourchette : préparez des preuves chiffrées et un plan de montée en responsabilité."
                  : target < marketRange[0]
                    ? "Votre cible est sous la fourchette : vous avez une marge de négociation à documenter."
                    : "Votre cible est dans la fourchette : appuyez-la sur des résultats mesurables."}
            </p>
          </div>
          <div className="cc-bench-metric"><TrendingUp size={17} /><span>Demande</span><strong>{family.demand}</strong></div>
          <div className="cc-bench-metric"><BriefcaseBusiness size={17} /><span>Concurrence</span><strong>{family.competition}</strong></div>
          <div className="cc-bench-metric"><MapPin size={17} /><span>Langues utiles</span><strong>{activeMarket.language}</strong></div>
          <div className="cc-bench-metric"><Sparkles size={17} /><span>Télétravail</span><strong>{activeMarket.remote}</strong></div>
        </div>
      </section>

      <section className="cc-gaps" aria-labelledby="cc-gaps-title">
        <div className="cc-section-head">
          <div><span className="pa-kicker"><BadgeCheck size={14} /> PASSEPORT DE COMPÉTENCES</span><h2 id="cc-gaps-title">Ce que le marché attend, ce que vous pouvez prouver</h2></div>
          <span className="cc-count">{coverage.covered}/{family.skills.length} couvertes</span>
        </div>
        <div className="cc-skill-grid">
          {family.skills.map((skill) => {
            const owned = !coverage.missing.includes(skill);
            return (
              <div key={skill} className={`cc-skill ${owned ? "cc-skill-owned" : "cc-skill-missing"}`}>
                {owned ? <CheckCircle2 size={16} /> : <Target size={16} />}
                <span>{skill}</span>
                <em>{owned ? "Prouvée" : "À renforcer"}</em>
              </div>
            );
          })}
        </div>
        {coverage.missing.length > 0 ? (
          <p className="cc-gap-note">
            Les compétences « à renforcer » ne sont pas des échecs : ce sont vos prochains arguments d’entretien.
            Ajoutez une preuve concrète (projet, certification, résultat) dans votre profil maître.
          </p>
        ) : (
          <p className="cc-gap-note">Toutes les compétences clés sont couvertes. Passez à la preuve chiffrée et à la visibilité.</p>
        )}
      </section>

      <section className="cc-plan" aria-labelledby="cc-plan-title">
        <div className="cc-section-head">
          <div><span className="pa-kicker"><Compass size={14} /> PLAN 90 JOURS</span><h2 id="cc-plan-title">Un cap, trois phases, des actions vérifiables</h2></div>
          <button className="button button-outline" onClick={exportPlan}><Download size={15} /> Télécharger</button>
        </div>
        <div className="cc-plan-grid">
          {plan.map((phase, index) => (
            <article key={phase.window} className="cc-phase">
              <div className="cc-phase-head"><span>{phase.window}</span><strong>{String(index + 1).padStart(2, "0")}</strong></div>
              <h3>{phase.title}</h3>
              <ul>{phase.tasks.map((task) => <li key={task}>{task}</li>)}</ul>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}

function ScoreBar({ label, value }: { label: string; value: number }) {
  return (
    <div className="cc-bar">
      <span>{label}</span>
      <div><i style={{ width: `${Math.max(3, Math.min(100, value))}%` }} /></div>
      <strong>{value}%</strong>
    </div>
  );
}
