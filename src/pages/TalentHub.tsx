import { useState } from "react";
import {
  ArrowRight,
  Award,
  BadgeCheck,
  BarChart3,
  BriefcaseBusiness,
  Building2,
  CalendarClock,
  Check,
  CheckCircle2,
  Clock,
  Compass,
  FileBadge,
  Fingerprint,
  Globe2,
  GraduationCap,
  LockKeyhole,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  Rocket,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Star,
  Timer,
  TrendingUp,
  UserCheck,
  UserRoundCheck,
  Users,
  Wallet,
} from "lucide-react";
import type { AppSection } from "../types";
import { formatMoney, formatPlanPrice, USD_CDF_RATE, type Currency } from "../lib/pricing";
import "./aubaine-talent.css";

type ModuleId = "onboarding" | "time" | "team" | "payroll" | "selfservice" | "marketplace";

const MODULES: Array<{
  id: ModuleId;
  label: string;
  icon: typeof Clock;
  title: string;
  description: string;
  bullets: string[];
  metric: { label: string; value: string };
}> = [
  {
    id: "onboarding",
    label: "Intégration",
    icon: Rocket,
    title: "Une nouvelle recrue opérationnelle en jours, pas en semaines",
    description:
      "Parcours d’intégration personnalisables, documents signés en ligne, accès par rôle et rappels automatiques. Chaque étape est visible par la personne et par son manager.",
    bullets: ["Checklists par poste et par site", "Signature électronique des contrats", "Rappels USSD pour les équipes sans smartphone"],
    metric: { label: "Délai d’intégration", value: "−62 %" },
  },
  {
    id: "time",
    label: "Temps & présence",
    icon: Clock,
    title: "Le pointage qui fonctionne aussi hors connexion",
    description:
      "Pointage mobile, biométrie compatible, import de feuilles de temps et correction encadrée. Les heures supplémentaires et absences remontent directement dans la paie.",
    bullets: ["Pointage mobile et biométrique", "Mode hors ligne puis synchronisation", "Règles d’heures supplémentaires par pays"],
    metric: { label: "Temps de traitement paie", value: "−45 %" },
  },
  {
    id: "team",
    label: "Gestion d’équipe",
    icon: Users,
    title: "Une vue claire des effectifs, des congés et des responsabilités",
    description:
      "Organigramme, équipes multi-sites, délégations et validations à plusieurs niveaux. Les managers voient ce qu’ils doivent décider, rien de plus.",
    bullets: ["Organigramme vivant", "Demandes de congé et validation mobile", "Permissions par site et par rôle"],
    metric: { label: "Demandes traitées à temps", value: "94 %" },
  },
  {
    id: "payroll",
    label: "Paie & rapports",
    icon: BarChart3,
    title: "La paie vérifiable, pas la paie mystérieuse",
    description:
      "Calculs paramétrables, contrôle des écarts avant validation, bulletins PDF et exports comptables. Chaque montant est traçable jusqu’à sa règle.",
    bullets: ["Contrôle des écarts avant paiement", "Bulletins PDF et exports comptables", "Journal d’audit de chaque modification"],
    metric: { label: "Erreurs de paie", value: "−78 %" },
  },
  {
    id: "selfservice",
    label: "Libre-service",
    icon: Smartphone,
    title: "L’employé agit seul, sans appeler les RH",
    description:
      "Chaque personne consulte ses bulletins, pose ses congés, met à jour ses informations et reçoit ses notifications. L’USSD couvre les zones à faible connectivité.",
    bullets: ["Bulletins et attestations accessibles", "Congés et avances en libre-service", "Parcours USSD pour les zones rurales"],
    metric: { label: "Sollicitations RH évitées", value: "−57 %" },
  },
  {
    id: "marketplace",
    label: "Marketplace talents",
    icon: Globe2,
    title: "Recruter sur des profils vérifiés, pas sur des promesses",
    description:
      "Publiez une offre, recevez des candidats réellement correspondants et débloquez un profil seulement quand vous êtes prêt. Les talents gardent le contrôle de leurs coordonnées.",
    bullets: ["Matching par compétences et mobilité", "Badge de profil vérifié facultatif", "Déverrouillage payant, jamais de vente de données"],
    metric: { label: "Candidats pertinents", value: "3×" },
  },
];

const RECRUITER_PLANS = [
  {
    name: "Communauté",
    priceUsd: 0,
    period: "/mois",
    description: "Associations, coopératives, écoles et structures de jeunesse.",
    features: [
      "1 offre d’emploi / mois",
      "10 candidats correspondants / mois",
      "+ 2 déverrouillages offerts",
      "Support WhatsApp prioritaire",
      "Validation sous 48 h",
    ],
    highlight: false,
    community: true,
  },
  {
    name: "À l’usage",
    priceUsd: 4.9,
    period: "paiement unique",
    description: "Pour un besoin ponctuel, sans abonnement.",
    features: [
      "1 offre en ligne 30 jours",
      "5 candidats correspondants",
      "+ 2 déverrouillages offerts",
      "Déverrouillage supplémentaire à prix réduit",
      "Boîte de réception et filtrage de base",
    ],
    highlight: false,
  },
  {
    name: "Recruteur Essentiel",
    priceUsd: 14.9,
    period: "/mois",
    description: "Pour un recruteur qui teste le marché local.",
    features: [
      "5 offres d’emploi / mois",
      "25 candidats correspondants / mois",
      "+ 5 déverrouillages offerts",
      "Déverrouillage supplémentaire à prix réduit",
      "Boîte de réception des candidatures",
    ],
    highlight: false,
  },
  {
    name: "Recruteur Pro",
    priceUsd: 34.9,
    period: "/mois",
    description: "Pour une équipe qui recrute en continu.",
    features: [
      "15 offres d’emploi / mois",
      "75 candidats correspondants / mois",
      "+ 12 déverrouillages offerts",
      "Recherches enregistrées",
      "Mise en avant prioritaire",
    ],
    highlight: true,
  },
];

const HRMS_TIERS = [
  { name: "Petites organisations", price: 9, team: "1 à 10 employés", note: "Startups, petites équipes, bureaux locaux" },
  { name: "Medium", price: 24, team: "11 à 30 employés", note: "Organisations en croissance, petites structures multi-équipes", highlight: true },
  { name: "Medium Plus", price: 39, team: "31 à 50 employés", note: "Opérations multi-équipes" },
  { name: "Grandes entités", price: 69, team: "51 à 100 employés", note: "Entreprises et déploiements à grande échelle" },
  { name: "Entreprise", price: 119, team: "101 à 200 employés", note: "Grandes organisations" },
  { name: "Entreprise Pro", price: 199, team: "201 à 400 employés", note: "Structures multi-sites" },
  { name: "Entreprise Scale", price: 349, team: "401 à 800 employés", note: "Opérations régionales" },
  { name: "Entreprise Elite", price: 599, team: "801 à 1600 employés", note: "Très grands effectifs" },
];

const HRMS_QUOTAS = [
  { plan: "Petites organisations", ads: 1, unlocks: 3, extraAdUsd: 3, extraUnlockUsd: 1 },
  { plan: "Medium", ads: 3, unlocks: 8, extraAdUsd: 2.5, extraUnlockUsd: 1 },
  { plan: "Medium Plus", ads: 5, unlocks: 12, extraAdUsd: 2, extraUnlockUsd: 1 },
  { plan: "Grandes entités", ads: 8, unlocks: 20, extraAdUsd: 1.5, extraUnlockUsd: 0.8 },
  { plan: "Entreprise", ads: 15, unlocks: 30, extraAdUsd: 1, extraUnlockUsd: 0.5 },
  { plan: "Entreprise Pro", ads: 30, unlocks: 45, extraAdUsd: 0.8, extraUnlockUsd: 0.4 },
  { plan: "Entreprise Scale", ads: 60, unlocks: 60, extraAdUsd: 0.5, extraUnlockUsd: 0.3 },
  { plan: "Entreprise Elite", ads: 120, unlocks: 80, extraAdUsd: 0.3, extraUnlockUsd: 0.2 },
];

const TESTIMONIALS = [
  {
    quote:
      "La visibilité des talents à travers l’Afrique est un enjeu énorme. Ce volet de vérification peut vraiment transformer le recrutement transfrontalier.",
    name: "Eylon Etshtein",
    role: "Entrepreneur IA, PDG et cofondateur",
    initials: "EE",
  },
  {
    quote:
      "Intégrer l’USSD dès le départ, plutôt que l’adapter après coup, montre une compréhension claire des réalités du travail africain.",
    name: "Shelley Majors, MBA, SPHR",
    role: "Experte RH et marché du travail",
    initials: "SM",
  },
  {
    quote:
      "Le processus était simple et direct. J’ai obtenu mon CV professionnel en dix minutes, avec un rendu vraiment propre.",
    name: "Abelard Haringanji",
    role: "Talent accompagné par Aubaine Talent",
    initials: "AH",
  },
];

const FAQ = [
  {
    q: "Qu’est-ce qu’Aubaine Talent ?",
    a: "Une plateforme de gestion du capital humain pensée pour l’Afrique : elle aide les organisations à piloter présences, congés, paie et dossiers du personnel, et aide les talents à être vus, vérifiés et mis en relation avec de vraies opportunités.",
  },
  {
    q: "Que couvre Aubaine Talent SIRH ?",
    a: "L’intégration des recrues, le suivi du temps et des présences, la gestion d’équipe multi-sites, la paie et les rapports, le libre-service employé, les permissions par rôle et les exports comptables.",
  },
  {
    q: "Puis-je utiliser Aubaine Talent sans smartphone ni internet ?",
    a: "Oui, le parcours USSD et le pointage hors ligne couvrent les équipes à faible connectivité. Les données se synchronisent dès qu’une connexion revient.",
  },
  {
    q: "La marketplace est-elle gratuite pour les talents ?",
    a: "Le profil et le générateur de CV restent gratuits. Le badge de profil vérifié est facultatif et payant ; il ne conditionne pas l’accès aux opportunités.",
  },
  {
    q: "Pourquoi les tarifs sont-ils plus bas en RDC ?",
    a: "Les prix sont alignés sur le pouvoir d’achat local. JOB reste gratuit pour les talents, les recruteurs paient en francs congolais ou en dollars, et les associations, écoles et coopératives accèdent à une formule communauté gratuite. Les organisations internationales peuvent choisir les formules standard.",
  },
  {
    q: "Comment payer depuis la RDC ?",
    a: "Par mobile money (M-Pesa, Orange Money, Airtel Money), virement bancaire ou carte. La facture affiche le montant en CDF et son équivalent en USD au taux du jour, sans frais caché.",
  },
  {
    q: "Comment les données des candidats sont-elles protégées ?",
    a: "Les coordonnées ne sont révélées qu’après un déverrouillage explicite. Les données individuelles ne sont jamais revendues. Les accès sont limités par rôle et journalisés.",
  },
  {
    q: "Comment démarrer ?",
    a: "Choisissez une formule SIRH ou un compte recruteur, puis planifiez une démonstration. L’équipe AUBAINE vous accompagne pour la reprise des effectifs et la configuration.",
  },
];

const MARKETS = [
  {
    id: "rdc",
    label: "RDC",
    demand: "Forte",
    salary: "250 – 1 800 $",
    remote: "20 %",
    languages: "Français + lingala, swahili, kikongo ou tshiluba",
    note: "Kinshasa, Lubumbashi, Goma, Bukavu, Matadi et Kisangani concentrent la demande. Les PME, banques, ONG, santé et logistique recrutent le plus.",
    sectors: ["Banque & finance", "Santé", "Logistique", "ONG", "Commerce", "Tech"],
  },
  {
    id: "afrique",
    label: "Afrique",
    demand: "Très forte",
    salary: "400 – 2 600 $",
    remote: "28 %",
    languages: "Français ou anglais selon le pays",
    note: "Les organisations régionales et les groupes panafricains valorisent les profils bilingues et la capacité à travailler sur plusieurs sites.",
    sectors: ["Télécoms", "Agro-industrie", "Mines", "Fintech", "Santé", "Éducation"],
  },
  {
    id: "monde",
    label: "Monde",
    demand: "Sélective",
    salary: "900 – 5 500 $",
    remote: "45 %",
    languages: "Anglais professionnel indispensable",
    note: "Les employeurs internationaux recrutent sur preuves vérifiées, anglais et expérience documentée. La relocalisation peut inclure la famille proche.",
    sectors: ["Tech", "ONG internationales", "Finance", "Santé", "Ingénierie", "Conseil"],
  },
  {
    id: "remote",
    label: "Télétravail",
    demand: "Croissante",
    salary: "500 – 3 200 $",
    remote: "100 %",
    languages: "Anglais + français recommandés",
    note: "Le télétravail ouvre les marchés sans quitter la RDC. Il exige une connexion stable, des livrables clairs et un cadre de paiement vérifié.",
    sectors: ["Support client", "Développement", "Design", "Marketing", "Data", "Rédaction"],
  },
] as const;

type MarketId = (typeof MARKETS)[number]["id"];

const PATHWAYS: Array<{
  title: string;
  icon: typeof Compass;
  text: string;
  action: string;
  target: "compass" | "contact";
}> = [
  {
    title: "Emplois vérifiés en RDC",
    icon: MapPin,
    text: "Des offres réelles, des employeurs identifiés et un suivi de candidature qui ne vous laisse pas sans réponse.",
    action: "Analyser mon profil",
    target: "compass",
  },
  {
    title: "Télétravail international",
    icon: Globe2,
    text: "Travailler pour une équipe à l’étranger sans quitter votre ville, avec des attentes et un paiement clarifiés.",
    action: "Préparer ma candidature",
    target: "compass",
  },
  {
    title: "Mobilité & relocalisation",
    icon: Compass,
    text: "Permis de travail, accompagnement en immigration et installation de la famille proche, encadrés par des partenaires.",
    action: "Parler à un conseiller",
    target: "contact",
  },
  {
    title: "Formation & reconversion",
    icon: GraduationCap,
    text: "Combler les compétences qui manquent avec un parcours court, certifiant et relié aux besoins réels des employeurs.",
    action: "Voir mes écarts",
    target: "compass",
  },
  {
    title: "Mentorat & recommandation",
    icon: Users,
    text: "Être guidé par un professionnel, obtenir une recommandation vérifiable et entrer dans un réseau qui recommande.",
    action: "Rejoindre la communauté",
    target: "contact",
  },
  {
    title: "Missions & entrepreneuriat",
    icon: Rocket,
    text: "Transformer une compétence en mission facturable, avec un cadre clair et des clients qui paient.",
    action: "Explorer mes options",
    target: "compass",
  },
];

const IMPACT_PILLARS = [
  {
    title: "Jeunesse & premier emploi",
    text: "Un parcours dédié aux profils sans expérience : preuves de projet, stage, apprentissage et CV qui montre le potentiel.",
    tag: "Priorité",
  },
  {
    title: "Femmes & reprise de carrière",
    text: "Des filtres honnêtes sur la flexibilité, le temps partiel et les pauses de parcours, sans pénaliser la compétence.",
    tag: "Inclusion",
  },
  {
    title: "Rural & faible connectivité",
    text: "Pointage hors ligne, parcours USSD et alertes légères pour que l’opportunité n’exige pas un smartphone haut de gamme.",
    tag: "Accessibilité",
  },
  {
    title: "Diaspora & communauté mondiale",
    text: "Vérification transfrontalière, équivalence des diplômes et mise en relation avec les employeurs de la diaspora.",
    tag: "Mobilité",
  },
];

const ARTICLES = [
  {
    date: "10 février 2026",
    title: "Le problème de l’emploi en Afrique n’est pas le talent — c’est la visibilité",
    excerpt: "Des diplômés compétents restent invisibles faute de preuves accessibles. La vérification change la donne.",
  },
  {
    date: "15 janvier 2026",
    title: "Pourquoi la transformation numérique des RH n’est plus facultative",
    excerpt: "Paie manuelle, feuilles dispersées, décisions à l’aveugle : le coût caché de l’immobilisme.",
  },
  {
    date: "5 décembre 2025",
    title: "L’inclusion dès la conception : pourquoi l’USSD compte pour l’avenir du travail",
    excerpt: "Concevoir pour le smartphone uniquement exclut une partie de la main-d’œuvre. L’USSD remet tout le monde dans le jeu.",
  },
];

export function TalentHubPage({ onNavigate }: { onNavigate: (section: AppSection) => void }) {
  const [activeModule, setActiveModule] = useState<ModuleId>("onboarding");
  const [market, setMarket] = useState<MarketId>("rdc");
  const [currency, setCurrency] = useState<Currency>("CDF");
  const currentModule = MODULES.find((entry) => entry.id === activeModule) ?? MODULES[0];
  const activeMarket = MARKETS.find((entry) => entry.id === market) ?? MARKETS[0];
  const ModuleIcon = currentModule.icon;
  const whatsapp = "https://wa.me/243851306600";

  return (
    <div className="pa-page">
      <section className="pa-hero">
        <div className="pa-hero-copy">
          <span className="pa-eyebrow"><Sparkles size={14} /> AUBAINE TALENT · SIRH & MARKETPLACE</span>
          <h1>Les RH ont enfin<br />un cerveau.</h1>
          <p>
            Présences, congés, paie, dossiers du personnel et recrutement vérifié dans un seul espace.
            Zéro papier par défaut, mobile et USSD inclus, pensé pour les réalités du terrain africain.
          </p>
          <div className="pa-actions">
            <button className="button button-light" onClick={() => onNavigate("compass")}>
              Analyser ma carrière <ArrowRight size={16} />
            </button>
            <a className="button pa-button-ghost" href={whatsapp} target="_blank" rel="noreferrer">
              <MessageCircle size={16} /> Parler à un conseiller
            </a>
          </div>
          <div className="pa-chips">
            <span><Check size={13} /> Zéro papier</span>
            <span><Check size={13} /> Mobile & USSD</span>
            <span><Check size={13} /> Multi-sites</span>
            <span><Check size={13} /> Données protégées</span>
          </div>
        </div>

        <div className="pa-live" aria-label="Aperçu de démonstration du tableau de bord RH">
          <div className="pa-live-head">
            <div><span className="pa-live-dot" /> Aperçu de démonstration</div>
            <span>Siège · Kivu, RDC</span>
          </div>
          <div className="pa-live-stats">
            <div><strong>50</strong><span>Présents</span></div>
            <div><strong>10</strong><span>En retard</span></div>
            <div><strong>6</strong><span>En congé</span></div>
          </div>
          <div className="pa-live-list">
            {[
              { initials: "DU", name: "Diane U.", team: "RH", time: "08:17" },
              { initials: "EM", name: "Eric M.", team: "IT", time: "08:14" },
              { initials: "GI", name: "Grace I.", team: "Ventes", time: "08:12" },
              { initials: "JK", name: "Jean-Paul K.", team: "Logistique", time: "08:11" },
            ].map((row) => (
              <div key={row.initials} className="pa-live-row">
                <span className="pa-avatar">{row.initials}</span>
                <div><strong>{row.name}</strong><span>{row.team}</span></div>
                <em>{row.time}</em>
              </div>
            ))}
          </div>
          <div className="pa-ai">
            <Sparkles size={15} />
            <p><strong>Analyse IA.</strong> Jean-Paul K. s’est connecté en retard deux jours de suite. Voulez-vous lui envoyer un rappel ?</p>
          </div>
        </div>
      </section>

      <section className="pa-section">
        <div className="pa-section-head">
          <div><span className="pa-kicker"><Building2 size={14} /> UNE SUITE, PAS DES OUTILS DISPERSÉS</span><h2>Simplifiez vos processus RH</h2></div>
          <p>Chaque module fonctionne seul, et tous partagent la même donnée. Plus de double saisie, plus de tableur parallèle.</p>
        </div>
        <div className="pa-tabs" role="tablist" aria-label="Modules Aubaine Talent">
          {MODULES.map((entry) => {
            const Icon = entry.icon;
            return (
              <button
                key={entry.id}
                role="tab"
                aria-selected={activeModule === entry.id}
                className={`pa-tab ${activeModule === entry.id ? "pa-tab-active" : ""}`}
                onClick={() => setActiveModule(entry.id)}
              >
                <Icon size={16} /> {entry.label}
              </button>
            );
          })}
        </div>
        <div className="pa-module">
          <div className="pa-module-copy">
            <span className="pa-module-icon"><ModuleIcon size={22} /></span>
            <h3>{currentModule.title}</h3>
            <p>{currentModule.description}</p>
            <ul>{currentModule.bullets.map((bullet) => <li key={bullet}><CheckCircle2 size={15} /> {bullet}</li>)}</ul>
            <div className="pa-module-metric"><span>{currentModule.metric.label}</span><strong>{currentModule.metric.value}</strong></div>
          </div>
          <div className="pa-module-visual" aria-hidden="true">
            <div className="pa-mock-head"><span /><span /><span /></div>
            <div className="pa-mock-row pa-mock-row-strong"><span>Modules actifs</span><strong>5 / 5</strong></div>
            <div className="pa-mock-row"><span>Collaborateurs suivis</span><strong>1 248</strong></div>
            <div className="pa-mock-row"><span>Sites connectés</span><strong>12</strong></div>
            <div className="pa-mock-bars">
              {[68, 84, 52, 92, 74, 88].map((height, index) => (
                <span key={index} style={{ height: `${height}%` }} />
              ))}
            </div>
            <div className="pa-mock-foot"><LockKeyhole size={13} /> Journal d’audit activé · rôles par site</div>
          </div>
        </div>
      </section>

      <section className="pa-section">
        <div className="pa-section-head">
          <div><span className="pa-kicker"><ShieldCheck size={14} /> POURQUOI AUBAINE TALENT</span><h2>Les RH devraient être simples, efficaces et valorisantes</h2></div>
          <p>Nous ne vendons pas un logiciel de plus : nous retirons du travail inutile et rendons les décisions vérifiables.</p>
        </div>
        <div className="pa-grid-4">
          {[
            { icon: Timer, title: "Efficacité et automatisation", text: "Réduisez le travail manuel et gagnez du temps grâce à des processus automatisés." },
            { icon: BadgeCheck, title: "Exactitude et conformité", text: "Éliminez les erreurs de paie et assurez votre conformité aux obligations légales." },
            { icon: UserCheck, title: "Expérience collaborateur", text: "Gardez votre équipe engagée et informée grâce à des outils de communication fluides." },
            { icon: TrendingUp, title: "Évolutivité", text: "De la petite équipe au groupe multi-sites, la même plateforme grandit avec vous." },
          ].map((reason) => {
            const Icon = reason.icon;
            return (
              <article key={reason.title} className="pa-reason">
                <span><Icon size={20} /></span>
                <h3>{reason.title}</h3>
                <p>{reason.text}</p>
              </article>
            );
          })}
        </div>

        <div className="pa-plus">
          <div className="pa-plus-head">
            <span className="pa-kicker"><Sparkles size={14} /> LE PLUS AUBAINE</span>
            <h3>Ce qu’un SIRH classique ne relie pas</h3>
            <p>La différence n’est pas dans une case à cocher : elle est dans le lien entre la personne qui cherche, celle qui recrute et la preuve qui rassure les deux.</p>
          </div>
          <div className="pa-plus-grid">
            <article className="pa-plus-card">
              <span><Compass size={19} /></span>
              <h4>Une boussole reliée au recrutement</h4>
              <p>Le talent mesure ses écarts de compétences et son salaire ; l’entreprise reçoit des candidats qui savent pourquoi ils postulent.</p>
            </article>
            <article className="pa-plus-card">
              <span><LockKeyhole size={19} /></span>
              <h4>Double accord, zéro spam</h4>
              <p>Le talent décide qui voit ses coordonnées. L’entreprise ne débloque que les profils qu’elle utilise vraiment. Aucune candidature n’est envoyée sans accord.</p>
            </article>
            <article className="pa-plus-card">
              <span><Globe2 size={19} /></span>
              <h4>Un écosystème, pas un silo</h4>
              <p>JOB pour la carrière, SCHOOL pour la formation, Service Pro pour les services, Kivu pour la santé : un même standard de confiance.</p>
            </article>
          </div>
        </div>
      </section>

      <section className="pa-section">
        <div className="pa-section-head">
          <div><span className="pa-kicker"><Globe2 size={14} /> OPPORTUNITÉS SANS FRONTIÈRES</span><h2>Un chemin concret, de la RDC au monde</h2></div>
          <p>Choisissez votre marché : les repères, les langues et les secteurs changent. La méthode reste la même : preuve, accompagnement, accord.</p>
        </div>

        <div className="pa-tabs pa-market-tabs" role="tablist" aria-label="Marchés de l’emploi">
          {MARKETS.map((entry) => (
            <button
              key={entry.id}
              role="tab"
              aria-selected={market === entry.id}
              className={`pa-tab ${market === entry.id ? "pa-tab-active" : ""}`}
              onClick={() => setMarket(entry.id)}
            >
              {entry.label}
            </button>
          ))}
        </div>

        <div className="pa-market">
          <div className="pa-market-main">
            <span>Marché sélectionné</span>
            <h3>{activeMarket.label}</h3>
            <p>{activeMarket.note}</p>
            <div className="pa-market-sectors">
              {activeMarket.sectors.map((sector) => <span key={sector}>{sector}</span>)}
            </div>
          </div>
          <div className="pa-market-metrics">
            <div><TrendingUp size={16} /><span>Demande</span><strong>{activeMarket.demand}</strong></div>
            <div><Wallet size={16} /><span>Salaire indicatif</span><strong>{activeMarket.salary}</strong></div>
            <div><Globe2 size={16} /><span>Télétravail</span><strong>{activeMarket.remote}</strong></div>
            <div className="pa-market-lang"><MessageCircle size={16} /><span>Langues utiles</span><strong>{activeMarket.languages}</strong></div>
          </div>
        </div>
        <p className="pa-market-disclaimer">
          Fourchettes et parts de télétravail indicatives, à confirmer par métier, expérience et employeur. Elles servent à décider,
          pas à promettre un salaire.
        </p>

        <div className="pa-pathways">
          {PATHWAYS.map((pathway) => {
            const Icon = pathway.icon;
            return (
              <article key={pathway.title} className="pa-pathway">
                <span className="pa-pathway-icon"><Icon size={18} /></span>
                <h3>{pathway.title}</h3>
                <p>{pathway.text}</p>
                {pathway.target === "compass" ? (
                  <button className="pa-pathway-action" onClick={() => onNavigate("compass")}>
                    {pathway.action} <ArrowRight size={14} />
                  </button>
                ) : (
                  <a className="pa-pathway-action" href={whatsapp} target="_blank" rel="noreferrer">
                    {pathway.action} <ArrowRight size={14} />
                  </a>
                )}
              </article>
            );
          })}
        </div>
      </section>

      <section className="pa-section">
        <div className="pa-section-head">
          <div><span className="pa-kicker"><Users size={14} /> NOTRE ENGAGEMENT</span><h2>Maximiser les chances, sans laisser personne de côté</h2></div>
          <p>Quatre priorités pour que l’opportunité ne dépende pas du code postal, du genre, de la connexion ou du passeport.</p>
        </div>
        <div className="pa-impact">
          {IMPACT_PILLARS.map((pillar) => (
            <article key={pillar.title} className="pa-impact-card">
              <span>{pillar.tag}</span>
              <h3>{pillar.title}</h3>
              <p>{pillar.text}</p>
            </article>
          ))}
        </div>
        <div className="pa-community">
          <div>
            <span className="pa-community-icon"><Sparkles size={19} /></span>
            <h3>La communauté AUBAINE</h3>
            <p>Un réseau de talents, de mentors et d’employeurs qui se recommandent. Entrez avec un profil vérifiable, pas avec un discours.</p>
          </div>
          <div className="pa-community-actions">
            <button className="button button-primary" onClick={() => onNavigate("compass")}>Construire mon parcours <ArrowRight size={15} /></button>
            <a className="button button-outline" href={whatsapp} target="_blank" rel="noreferrer">Rejoindre la communauté</a>
          </div>
        </div>
      </section>

      <section className="pa-section">
        <div className="pa-section-head">
          <div><span className="pa-kicker"><BriefcaseBusiness size={14} /> MARKETPLACE DES TALENTS</span><h2>Recruter sur la preuve, pas sur le hasard</h2></div>
          <div className="pa-pricing-tools">
            <p>Tarifs réduits pour la RDC, payables en francs congolais ou en dollars. Les talents ne paient jamais pour postuler.</p>
            <div className="pa-currency" role="group" aria-label="Devise d’affichage des tarifs">
              <button type="button" className={currency === "CDF" ? "pa-currency-active" : ""} onClick={() => setCurrency("CDF")}>CDF</button>
              <button type="button" className={currency === "USD" ? "pa-currency-active" : ""} onClick={() => setCurrency("USD")}>USD</button>
            </div>
          </div>
        </div>
        <div className="pa-pricing-note">
          <span><Wallet size={14} /> 1 $ ≈ {USD_CDF_RATE.toLocaleString("fr-FR")} CDF, taux indicatif</span>
          <span><Smartphone size={14} /> M-Pesa · Orange Money · Airtel Money · virement · carte</span>
          <span><ShieldCheck size={14} /> Aucun frais caché, résiliable à tout moment</span>
        </div>
        <div className="pa-plans pa-plans-4">
          {RECRUITER_PLANS.map((plan) => (
            <article key={plan.name} className={`pa-plan ${plan.highlight ? "pa-plan-featured" : ""} ${plan.community ? "pa-plan-community" : ""}`}>
              {plan.highlight && <span className="pa-plan-tag">LE PLUS POPULAIRE</span>}
              {plan.community && <span className="pa-plan-tag pa-plan-tag-community">TARIF COMMUNAUTÉ</span>}
              <h3>{plan.name}</h3>
              <p className="pa-plan-description">{plan.description}</p>
              <div className="pa-price"><strong>{formatPlanPrice(plan.priceUsd, currency)}</strong><span>{plan.community ? "sur validation" : plan.period}</span></div>
              <ul>{plan.features.map((feature) => <li key={feature}><Check size={14} /> {feature}</li>)}</ul>
              <a className="button button-primary" href={whatsapp} target="_blank" rel="noreferrer">{plan.community ? "Demander l’accès" : "Commencer"} <ArrowRight size={15} /></a>
            </article>
          ))}
        </div>
        <div className="pa-split">
          <div className="pa-info-card">
            <Wallet size={20} />
            <h3>Déverrouillage de profil</h3>
            <div className="pa-price pa-price-small"><strong>{formatMoney(1.9, currency)}</strong><span>/ profil</span></div>
            <p>Coordonnées complètes et CV du candidat. {formatMoney(1.5, currency)} par déverrouillage avec Essentiel ou Pro. Vous ne payez que lorsque vous ouvrez un profil.</p>
          </div>
          <div className="pa-info-card">
            <Award size={20} />
            <h3>Services de placement</h3>
            <p><strong>3 %</strong> par embauche réussie pour les organisations africaines, <strong>6 %</strong> pour les organisations internationales.</p>
            <p className="pa-muted">Vivier de talents, base salariale et conditions confirmées dans le contrat. Activé après signature.</p>
          </div>
        </div>
      </section>

      <section className="pa-section">
        <div className="pa-section-head">
          <div><span className="pa-kicker"><Building2 size={14} /> TARIFS SIRH</span><h2>Une formule par taille d’organisation</h2></div>
          <p>Installation offerte, aucun frais caché, support premium mensuel, mises à jour mensuelles. Tarifs réduits et affichés en {currency === "CDF" ? "francs congolais" : "dollars"}.</p>
        </div>
        <div className="pa-tiers">
          {HRMS_TIERS.map((tier) => (
            <article key={tier.name} className={`pa-tier ${tier.highlight ? "pa-tier-featured" : ""}`}>
              {tier.highlight && <span className="pa-plan-tag">LE PLUS POPULAIRE</span>}
              <h3>{tier.name}</h3>
              <p className="pa-tier-team">{tier.team}</p>
              <div className="pa-price"><strong>{formatMoney(tier.price, currency)}</strong><span>/mois</span></div>
              <p className="pa-tier-note">{tier.note}</p>
              <ul>
                <li><Check size={13} /> Configuration personnalisée</li>
                <li><Check size={13} /> Support premium mensuel</li>
                <li><Check size={13} /> Mises à jour gratuites</li>
              </ul>
              <a className="button button-outline" href={whatsapp} target="_blank" rel="noreferrer">Choisir</a>
            </article>
          ))}
        </div>
        <div className="pa-contract">
          <div>
            <h3><Building2 size={18} /> Administrations, ONG et institutions internationales</h3>
            <p>Déploiement sous contrat, accompagnement à la conformité, déploiements régionaux multi-pays, intégration et formation dédiées.</p>
          </div>
          <a className="button button-primary" href={whatsapp} target="_blank" rel="noreferrer">Contacter l’équipe commerciale <ArrowRight size={15} /></a>
        </div>
      </section>

      <section className="pa-section">
        <div className="pa-section-head">
          <div><span className="pa-kicker"><Globe2 size={14} /> QUOTAS INCLUS</span><h2>La marketplace comprise dans chaque formule SIRH</h2></div>
          <p>Chaque formule inclut un quota mensuel d’annonces et de déverrouillages. Au-delà, les tarifs de dépassement s’appliquent.</p>
        </div>
        <div className="pa-table-wrap">
          <table className="pa-table">
            <thead>
              <tr><th>Formule SIRH</th><th>Annonces / mois</th><th>Déverrouillages / mois</th><th>Annonce supplémentaire</th><th>Déverrouillage supplémentaire</th></tr>
            </thead>
            <tbody>
              {HRMS_QUOTAS.map((row) => (
                <tr key={row.plan}><td>{row.plan}</td><td>{row.ads}</td><td>{row.unlocks}</td><td>{formatMoney(row.extraAdUsd, currency)}</td><td>{formatMoney(row.extraUnlockUsd, currency)}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="pa-section">
        <div className="pa-section-head">
          <div><span className="pa-kicker"><UserRoundCheck size={14} /> POUR LES TALENTS</span><h2>Votre profil et votre CV restent gratuits, pour toujours</h2></div>
          <p>Tous les talents ont les mêmes opportunités. Le badge vérifié est facultatif et ne conditionne rien.</p>
        </div>
        <div className="pa-plans pa-plans-talent">
          <article className="pa-plan">
            <GraduationCap size={22} />
            <h3>Profil & CV</h3>
            <div className="pa-price"><strong>Gratuit</strong><span>toujours</span></div>
            <ul>
              <li><Check size={14} /> Profil visible sur la marketplace</li>
              <li><Check size={14} /> Générateur de CV professionnel</li>
              <li><Check size={14} /> Candidatures et alertes</li>
            </ul>
            <a className="button button-primary" href={whatsapp} target="_blank" rel="noreferrer">Créer mon profil <ArrowRight size={15} /></a>
          </article>
          <article className="pa-plan pa-plan-featured">
            <span className="pa-plan-tag">FACULTATIF</span>
            <Fingerprint size={22} />
            <h3>Badge Profil vérifié</h3>
            <div className="pa-price"><strong>{formatMoney(2.9, currency)}</strong><span>paiement unique</span></div>
            <ul>
              <li><Check size={14} /> Identité vérifiée par pièce officielle</li>
              <li><Check size={14} /> Diplômes certifiés par un notaire local</li>
              <li><Check size={14} /> Expérience confirmée auprès des employeurs</li>
              <li><Check size={14} /> Nouvelle vérification gratuite après correction</li>
            </ul>
            <a className="button button-primary" href={whatsapp} target="_blank" rel="noreferrer">Faire vérifier mon profil</a>
          </article>
          <article className="pa-plan">
            <FileBadge size={22} />
            <h3>Document supplémentaire</h3>
            <div className="pa-price"><strong>{formatMoney(0.9, currency)}</strong><span>/ demande</span></div>
            <ul>
              <li><Check size={14} /> Pour les profils déjà vérifiés</li>
              <li><Check size={14} /> Nouveaux diplômes et certificats</li>
              <li><Check size={14} /> Les documents déjà validés restent inchangés</li>
            </ul>
            <a className="button button-outline" href={whatsapp} target="_blank" rel="noreferrer">Demander une vérification</a>
          </article>
        </div>
        <div className="pa-relocation">
          <div className="pa-relocation-icon"><Globe2 size={24} /></div>
          <div>
            <h3>Programme Travail & Relocalisation en famille</h3>
            <p>Placement professionnel, traitement du permis de travail et accompagnement en immigration pour les professionnels qualifiés et leur famille proche.</p>
          </div>
          <a className="button button-outline" href={whatsapp} target="_blank" rel="noreferrer">Contacter le service commercial <ArrowRight size={15} /></a>
        </div>
      </section>

      <section className="pa-section">
        <div className="pa-section-head">
          <div><span className="pa-kicker"><BarChart3 size={14} /> ENTREPRISES, ADMINISTRATIONS & ANALYSES</span><h2>Décider avec des données, pas des intuitions</h2></div>
          <p>Notre équipe cadre ces prestations avec vous. Les données individuelles des candidats ne sont jamais vendues.</p>
        </div>
        <div className="pa-split">
          <div className="pa-info-card">
            <BarChart3 size={20} />
            <h3>Rapport de marché ponctuel</h3>
            <div className="pa-price pa-price-small"><strong>à partir de {formatMoney(490, currency)}</strong></div>
            <p>Écarts de compétences, salaires de référence et tensions de recrutement sur votre marché.</p>
          </div>
          <div className="pa-info-card">
            <TrendingUp size={20} />
            <h3>Abonnement annuel aux analyses</h3>
            <div className="pa-price pa-price-small"><strong>à partir de {formatMoney(1900, currency)} / an</strong></div>
            <p>Pour les administrations, ONG et équipes de planification des effectifs en entreprise.</p>
          </div>
        </div>
      </section>

      <section className="pa-section">
        <div className="pa-section-head">
          <div><span className="pa-kicker"><Star size={14} /> TÉMOIGNAGES</span><h2>Des expériences réelles, pas des promesses</h2></div>
        </div>
        <div className="pa-quotes">
          {TESTIMONIALS.map((quote) => (
            <blockquote key={quote.name} className="pa-quote">
              <div className="pa-stars" role="img" aria-label="4,5 sur 5">{Array.from({ length: 5 }).map((_, index) => <Star key={index} size={13} fill="currentColor" />)}</div>
              <p>« {quote.quote} »</p>
              <footer><span className="pa-avatar">{quote.initials}</span><div><strong>{quote.name}</strong><span>{quote.role}</span></div></footer>
            </blockquote>
          ))}
        </div>
      </section>

      <section className="pa-section">
        <div className="pa-section-head">
          <div><span className="pa-kicker"><CalendarClock size={14} /> QUESTIONS FRÉQUENTES</span><h2>Ce que les équipes demandent avant de démarrer</h2></div>
        </div>
        <div className="pa-faq">
          {FAQ.map((entry) => (
            <details key={entry.q} className="pa-faq-item">
              <summary>{entry.q}<span>+</span></summary>
              <p>{entry.a}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="pa-section">
        <div className="pa-section-head">
          <div><span className="pa-kicker"><FileBadge size={14} /> RESSOURCES</span><h2>Nos derniers articles</h2></div>
          <p>Analyses, récits et réflexions issus de notre parcours.</p>
        </div>
        <div className="pa-articles">
          {ARTICLES.map((article) => (
            <article key={article.title} className="pa-article">
              <span>{article.date}</span>
              <h3>{article.title}</h3>
              <p>{article.excerpt}</p>
              <span className="pa-article-link">Lire la suite <ArrowRight size={14} /></span>
            </article>
          ))}
        </div>
      </section>

      <section className="pa-contact">
        <div className="pa-contact-copy">
          <span className="pa-kicker"><Sparkles size={14} /> PARLONS DE VOTRE PROJET</span>
          <h2>Un accompagnement humain, des outils concrets</h2>
          <p>Décrivez votre organisation et vos priorités : effectifs, paie, présences, recrutement ou mobilité. Nous revenons vers vous avec une proposition claire.</p>
          <div className="pa-contact-links">
            <a href="https://wa.me/243851306600" target="_blank" rel="noreferrer"><MessageCircle size={17} /> WhatsApp +243 851 306 600</a>
            <a href="https://wa.me/243899858093" target="_blank" rel="noreferrer"><MessageCircle size={17} /> WhatsApp +243 899 858 093</a>
            <a href="mailto:josuemitimajoseph@gmail.com"><Mail size={17} /> josuemitimajoseph@gmail.com</a>
            <a href="tel:+243851306600"><Phone size={17} /> +243 851 306 600</a>
          </div>
          <div className="pa-contact-meta">
            <span><MapPin size={14} /> Déploiements en RDC et en Afrique</span>
            <span><LockKeyhole size={14} /> Vos données restent privées</span>
          </div>
        </div>
        <div className="pa-contact-card">
          <h3>Parlons maintenant</h3>
          <p>Réponse par WhatsApp ou e-mail. Aucun engagement, aucune candidature envoyée sans votre accord.</p>
          <a className="button button-primary" href={whatsapp} target="_blank" rel="noreferrer"><MessageCircle size={16} /> Ouvrir WhatsApp</a>
          <a className="button button-outline" href="mailto:josuemitimajoseph@gmail.com?subject=Aubaine%20Talent%20-%20Demande%20de%20d%C3%A9monstration"><Mail size={16} /> Demander une démonstration</a>
          <p className="pa-muted">Tarifs affichés en francs congolais ou en dollars, à confirmer dans votre contrat. Démonstration de produit : les chiffres affichés ne sont pas des données clientes.</p>
        </div>
      </section>
    </div>
  );
}
