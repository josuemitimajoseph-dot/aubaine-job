import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import {
  ArrowRight,
  BadgeCheck,
  CalendarClock,
  CalendarPlus,
  CheckCircle2,
  CircleAlert,
  ClipboardList,
  Compass,
  Download,
  FileText,
  GitCompareArrows,
  Lightbulb,
  ListTodo,
  MessageSquareText,
  Radar,
  Send,
  ShieldCheck,
  Sparkles,
  Target,
  UserRound,
  X,
  type LucideIcon,
} from "lucide-react";
import { PageHeading } from "../components/ui";
import { useI18n } from "../lib/i18n";
import {
  MAX_COMPARISON_ITEMS,
  buildDailyBriefing,
  buildInterviewQuestions,
  buildOpportunityComparison,
  buildOpportunityRadar,
  evaluateInterviewAnswer,
  latestAttemptFor,
  loadCopilotStore,
  recordInterviewAttempt,
  saveCopilotStore,
  sumOpportunityFactors,
  toggleComparisonSelection,
  type BriefingItem,
  type BriefingKind,
  type CopilotStore,
  type InterviewAttempt,
  type InterviewEvaluation,
  type InterviewQuestion,
  type InterviewStar,
  type OpportunityAssessment,
  type OpportunityFactor,
  type OpportunityFactorKey,
} from "../lib/career-copilot";
import { buildActionPlanHtml, buildCopilotCalendarEvents, buildCopilotIcs } from "../lib/copilot-export";
import { downloadBlob } from "../lib/report";
import type {
  AppSection,
  ApplicationRecord,
  ApplicationStatus,
  CvAdaptation,
  CvDocument,
  MasterProfile,
} from "../types";
import "./career-copilot.css";

const COPY = {
  fr: {
    title: "Copilote carrière",
    description:
      "Votre cockpit de candidature : briefing priorisé, radar d’opportunités et simulateur d’entretien. Les analyses sont locales et rien n’est envoyé sans vous.",
    tabsAria: "Sections du copilote carrière",
    tabs: { briefing: "Briefing du jour", radar: "Radar d’opportunités", simulator: "Simulateur d’entretien" },
    stats: {
      active: "Dossiers actifs",
      activeHint: "Offres et candidatures en cours",
      top: "Meilleur indice",
      topHint: "Indice indicatif, pas une probabilité",
      attempts: "Analyses d’entretien",
      attemptsHint: "Enregistrées sur cet appareil",
    },
    status: {
      discovered: "Offre découverte",
      analyzed: "Offre analysée",
      prepared: "Candidature préparée",
      awaiting_approval: "En attente de validation",
      submitted: "Candidature envoyée",
      confirmation_unverified: "Confirmation à vérifier",
      follow_up: "Relance prévue",
      interview: "Entretien obtenu",
      rejected: "Refus reçu",
      offer_received: "Offre reçue",
      closed: "Clôturée",
    },
    briefing: {
      kicker: "AUJOURD’HUI",
      title: "Ce qui compte maintenant",
      intro:
        "Actions classées selon vos dossiers réels : délais, relances, dossiers prêts et profil. Chaque bouton vous mène au bon endroit ; aucun message n’est envoyé automatiquement.",
      count: (n: number) => `${n} action${n > 1 ? "s" : ""} prioritaire${n > 1 ? "s" : ""}`,
      emptyTitle: "Rien d’urgent pour l’instant",
      emptyText: "Ajoutez ou mettez à jour une offre pour recevoir un briefing utile.",
      priorityLabel: { critical: "Critique", high: "Haute", medium: "Moyenne", low: "Basse" },
      impact: (n: number) => `Impact ${n}/40`,
      deadlineTitle: (role: string, company: string, days: number) =>
        `${role} · ${company} : clôture ${days === 0 ? "aujourd’hui" : `dans ${days} j`}`,
      deadlineDetailToApply: "Finalisez votre dossier et postulez avant la date limite.",
      deadlineDetailApplied: "Vérifiez que votre candidature est bien déposée avant la date limite.",
      openPreparation: "Préparer ma candidature",
      openDossier: "Ouvrir le dossier",
      interviewTitle: (role: string, company: string) => `Entretien : ${role} chez ${company}`,
      interviewDetail: "Préparez votre pitch et entraînez-vous avec le simulateur sur cette offre.",
      openSimulator: "Simuler l’entretien",
      followUpTitle: (role: string, company: string) => `Relancer ${company} — ${role}`,
      followUpDetail: "La relance prévue est arrivée à échéance. Envoyez-la vous-même depuis votre boîte e-mail.",
      openApplication: "Voir la candidature",
      quickApplyTitle: (role: string, company: string) => `Opportunité prioritaire : ${role} chez ${company}`,
      quickApplyDetail: (index: number) => `Indice d’opportunité ${index}/100 : dossier solide, passez à la préparation.`,
      finishDraftTitle: (role: string, company: string) => `Finaliser ${role} chez ${company}`,
      finishDraftDetail: "Votre dossier est prêt : relisez-le et postulez vous-même sur le site de l’employeur.",
      cvTitle: "Ajouter votre CV principal",
      cvDetail: "Le CV principal sert à adapter chaque candidature et à compléter le profil.",
      cvAction: "Ajouter un CV",
      profileTitle: (count: number) => `Compléter le profil maître (${count})`,
      profileDetail: (fields: string) => `Champs clés manquants : ${fields}.`,
      profileAction: "Compléter le profil",
      scheduleTitle: (role: string, company: string) => `Programmer une relance — ${role} · ${company}`,
      scheduleDetail: (role: string) => `Candidature déclarée envoyée pour « ${role} » sans date de relance.`,
      scheduleAction: "Planifier la relance",
      firstOfferTitle: "Ajouter votre première offre",
      firstOfferDetail: "Collez une annonce, importez un lien ou lancez une recherche pour démarrer le suivi.",
      firstOfferAction: "Rechercher une offre",
      expiredTitle: (count: number) => `Nettoyer ${count} offre${count > 1 ? "s" : ""} expirée${count > 1 ? "s" : ""}`,
      expiredDetail: "Ces annonces ne peuvent plus aboutir. Archivez-les pour garder un suivi fiable.",
      expiredAction: "Nettoyer",
      fieldLabels: {
        fullName: "nom",
        headline: "titre professionnel",
        skills: "compétences",
        experience: "expériences",
        education: "formation",
        contact: "e-mail ou téléphone",
      },
    },
    radar: {
      kicker: "PRIORISATION LOCALE",
      title: "Où concentrer votre énergie",
      intro:
        "Chaque dossier reçoit un indice d’opportunité à partir de cinq facteurs observables. Utilisez-le pour décider quoi préparer, relancer ou archiver.",
      disclaimer:
        "Indice indicatif calculé dans votre navigateur à partir de vos données. Ce n’est ni une probabilité de réponse ni une garantie de recrutement.",
      emptyTitle: "Aucun dossier à classer",
      emptyText: "Ajoutez une offre dans Mes candidatures pour afficher le radar.",
      indexAria: "Indice d’opportunité",
      nextLabel: "Prochaine étape",
      bands: {
        priority: "Priorité haute",
        complete: "À compléter",
        watch: "À vérifier",
        low: "Faible priorité",
        archive: "À archiver / actualiser",
      },
      actions: {
        apply: "Postuler maintenant",
        complete_dossier: "Compléter le dossier",
        follow_up: "Relancer",
        schedule_follow_up: "Planifier une relance",
        prepare_interview: "Préparer l’entretien",
        verify: "Vérifier la réception",
        review_offer: "Examiner l’offre reçue",
        archive: "Archiver ou actualiser",
      },
      factorLabels: { fit: "Adéquation", timing: "Délai", dossier: "Dossier", channel: "Canal", status: "Étape" },
      factorDetail: {
        fit_scored: (score: number) => `Score d’adéquation ${score}/100`,
        fit_unrated: "Offre non évaluée",
        fit_disqualified: "Critère éliminatoire signalé",
        deadline_days: (days: number) => (days === 0 ? "Clôture aujourd’hui" : `Clôture dans ${days} j`),
        deadline_expired: "Date limite dépassée",
        published_age: (days: number) => `Publiée il y a ${days} j`,
        timing_unknown: "Date de publication inconnue",
        dossier_count: (checks: number) => `${checks}/5 éléments prêts`,
        channel_email: "Contact e-mail direct",
        channel_contact: "Contact renseigné",
        channel_url: "Lien de l’offre seulement",
        channel_none: "Aucun canal renseigné",
      },
      weightsTitle: "Comment l’indice est calculé",
      weightsIntro: "Cinq facteurs observables, additionnés puis plafonnés à 100. Le détail des points est affiché sur chaque dossier.",
      weights: {
        fit: "Adéquation : score d’adéquation de l’offre ramené sur 30 (12 si l’offre n’est pas évaluée, 0 si un critère éliminatoire est signalé).",
        timing: "Délai : urgence de la date limite (20 si elle tombe sous 2 jours) ou fraîcheur de la publication.",
        dossier: "Dossier : 5 éléments prêts (CV principal, adaptation, lettre, contact ou lien, description) à 5 points chacun.",
        channel: "Canal : e-mail direct 15, autre contact 12, lien de l’offre seul 9, aucun canal 3.",
        status: "Étape : avancement du suivi, de la découverte (4) à l’entretien ou l’offre reçue (10).",
      },
      sumPrefix: "Somme des 5 facteurs",
      compareTitle: "Comparer 2 à 3 offres",
      compareIntro: "Cochez « Comparer » sur 2 ou 3 dossiers du radar pour les examiner côte à côte.",
      comparePick: "Comparer",
      compareAria: (role: string, company: string) => `Comparer ${role} · ${company}`,
      compareMaxHint: "Trois offres au maximum.",
      compareEmpty: "Sélectionnez au moins 2 offres pour afficher le tableau comparatif.",
      compareClear: "Tout effacer",
      compareCaption: "Comparaison des offres sélectionnées",
      compareCriteria: "Critère",
      compareIndex: "Indice d’opportunité",
      compareStatus: "Statut",
      compareNext: "Prochaine étape",
      bestLabel: "meilleur score",
      compareNote: "Comparaison fondée sur les mêmes 5 facteurs. Indice indicatif, ni probabilité ni garantie.",
    },
    exports: {
      groupAria: "Exporter depuis le copilote",
      plan: "Plan d’action (HTML)",
      ics: (count: number) => `Agenda (.ics · ${count})`,
      icsEmptyHint: "Aucune date limite ni relance à venir à exporter.",
      note: "Fichiers générés dans votre navigateur ; aucune donnée n’est envoyée.",
      planDone: "Plan d’action téléchargé.",
      icsDone: (count: number) => `Agenda téléchargé (${count} événement${count > 1 ? "s" : ""}).`,
    },
    simulator: {
      kicker: "ENTRAÎNEMENT",
      title: "Entraînez-vous avant le vrai entretien",
      intro:
        "Choisissez une offre : le simulateur construit des questions à partir de l’annonce et des questions déjà préparées, puis analyse votre réponse avec la méthode STAR. Analyse locale et instantanée.",
      selectLabel: "Offre à préparer",
      offerSummary: (count: number, score: number | null) =>
        `${count} question${count > 1 ? "s" : ""}${score === null ? "" : ` · adéquation ${score}/100`}`,
      emptyTitle: "Aucune offre à préparer",
      emptyText: "Ajoutez d’abord une offre dans Mes candidatures pour lancer une simulation.",
      emptyAction: "Ajouter une offre",
      answerLabel: "Votre réponse",
      answerPlaceholder: "Racontez une situation réelle…",
      analyze: "Analyser ma réponse",
      analyzeAgain: "Réanalyser",
      errorShort: "Écrivez au moins 20 caractères pour obtenir un retour utile.",
      savedNotice: "Analyse enregistrée sur cet appareil",
      resultTitle: "Retour du coach",
      globalScore: "Score indicatif",
      dimensions: { structure: "Structure STAR", evidence: "Preuves", alignment: "Lien avec l’offre", clarity: "Clarté" },
      starTitle: "Méthode STAR",
      starLabels: { situation: "Situation", task: "Tâche", action: "Action", result: "Résultat" },
      starDone: "présent",
      starMissing: "absent",
      strengthsTitle: "Points forts",
      improvementsTitle: "Axes de progrès",
      noImprovement: "Aucun axe majeur détecté. Continuez à vous entraîner avec une autre offre.",
      keywordsUsedTitle: "Mots-clés de l’offre réutilisés",
      keywordsMissingTitle: "Mots-clés de l’offre absents",
      none: "Aucun",
      followUpTitle: "Question de relance",
      followUp: {
        example: "Donnez un exemple réel : que s’est-il passé, qu’avez-vous fait précisément et quel a été le résultat ?",
        result: "Quel a été le résultat concret ? Si possible, ajoutez un chiffre, un délai ou un indicateur vérifiable.",
        numbers: "Pouvez-vous chiffrer l’impact ? Pourcentage, nombre de personnes, délai gagné, budget…",
        action: "Qu’avez-vous fait personnellement ? Utilisez « j’ai… » pour clarifier votre contribution.",
        keywords: (term?: string) =>
          term
            ? `Reliez votre exemple à un mot-clé de l’offre resté absent, par exemple « ${term} ».`
            : "Reliez votre exemple aux compétences citées dans l’offre.",
        next_example: "Préparez un deuxième exemple, différent, sur une autre compétence clé de l’offre.",
      },
      strengthLabels: {
        star_strong: "Récit structuré avec la méthode STAR.",
        quantified: "Contribution personnelle appuyée par des chiffres.",
        aligned: "Votre réponse reprend les compétences clés de l’offre.",
        ownership: "Votre rôle personnel est clairement énoncé.",
        clear: "Réponse claire et de longueur adaptée.",
        started: "Vous avez commencé à structurer une réponse.",
      },
      improvementLabels: {
        add_situation: "Posez le contexte en une phrase : où, quand, avec qui.",
        add_task: "Précisez l’objectif ou votre responsabilité.",
        add_action: "Décrivez les actions que vous avez menées personnellement.",
        add_result: "Terminez par le résultat obtenu.",
        add_numbers: "Ajoutez un chiffre vérifiable pour appuyer le résultat.",
        add_keywords: "Réutilisez les termes de l’offre qui correspondent à votre expérience réelle.",
        too_short: "Développez votre réponse : visez 80 à 180 mots.",
        too_long: "Raccourcissez : gardez l’essentiel et un seul exemple.",
        ai_tics: "Retirez les formules artificielles ou superflues pour parler naturellement.",
        filler: "Réduisez les mots de remplissage (en fait, du coup, voilà…).",
        long_sentences: "Faites des phrases plus courtes.",
        example: "Utilisez un exemple réel de votre expérience.",
      },
      categories: {
        motivation: "Motivation",
        behavioral: "Comportemental",
        technical: "Technique",
        situational: "Mise en situation",
        closing: "Questions à poser",
      },
      source: { adaptation: "Question préparée pour cette offre", generated: "Générée depuis l’offre" },
      note: "Analyse locale, sans envoi de votre réponse à un service externe. Les conseils ne prédisent pas votre recrutement et n’inventent aucun fait : n’utilisez que des exemples réels.",
    },
  },
  en: {
    title: "Career copilot",
    description:
      "Your application cockpit: prioritised daily briefing, opportunity radar and interview simulator. Analysis runs locally and nothing is sent without you.",
    tabsAria: "Career copilot sections",
    tabs: { briefing: "Daily briefing", radar: "Opportunity radar", simulator: "Interview simulator" },
    stats: {
      active: "Active applications",
      activeHint: "Open jobs and applications",
      top: "Best index",
      topHint: "Indicative index, not a probability",
      attempts: "Interview analyses",
      attemptsHint: "Saved on this device",
    },
    status: {
      discovered: "Job discovered",
      analyzed: "Job analysed",
      prepared: "Application prepared",
      awaiting_approval: "Awaiting approval",
      submitted: "Application submitted",
      confirmation_unverified: "Confirmation to verify",
      follow_up: "Follow-up planned",
      interview: "Interview secured",
      rejected: "Rejected",
      offer_received: "Offer received",
      closed: "Closed",
    },
    briefing: {
      kicker: "TODAY",
      title: "What matters now",
      intro:
        "Actions ranked from your real records: deadlines, follow-ups, ready applications and profile. Each button takes you to the right place; no message is sent automatically.",
      count: (n: number) => `${n} priority action${n > 1 ? "s" : ""}`,
      emptyTitle: "Nothing urgent right now",
      emptyText: "Add or update a job to get a useful briefing.",
      priorityLabel: { critical: "Critical", high: "High", medium: "Medium", low: "Low" },
      impact: (n: number) => `Impact ${n}/40`,
      deadlineTitle: (role: string, company: string, days: number) =>
        `${role} · ${company}: closes ${days === 0 ? "today" : `in ${days} d`}`,
      deadlineDetailToApply: "Finish your application and apply before the deadline.",
      deadlineDetailApplied: "Check that your application was properly submitted before the deadline.",
      openPreparation: "Prepare my application",
      openDossier: "Open record",
      interviewTitle: (role: string, company: string) => `Interview: ${role} at ${company}`,
      interviewDetail: "Prepare your pitch and practise with the simulator for this job.",
      openSimulator: "Practise interview",
      followUpTitle: (role: string, company: string) => `Follow up with ${company} — ${role}`,
      followUpDetail: "Your planned follow-up is due. Send it yourself from your own e-mail inbox.",
      openApplication: "View application",
      quickApplyTitle: (role: string, company: string) => `Priority opportunity: ${role} at ${company}`,
      quickApplyDetail: (index: number) => `Opportunity index ${index}/100: strong record, move on to preparation.`,
      finishDraftTitle: (role: string, company: string) => `Finish ${role} at ${company}`,
      finishDraftDetail: "Your application is ready: review it and apply yourself on the employer's website.",
      cvTitle: "Add your main CV",
      cvDetail: "Your main CV is used to tailor each application and complete your profile.",
      cvAction: "Add a CV",
      profileTitle: (count: number) => `Complete your master profile (${count})`,
      profileDetail: (fields: string) => `Missing key fields: ${fields}.`,
      profileAction: "Complete profile",
      scheduleTitle: (role: string, company: string) => `Schedule a follow-up — ${role} · ${company}`,
      scheduleDetail: (role: string) => `Application declared as sent for “${role}” with no follow-up date.`,
      scheduleAction: "Plan follow-up",
      firstOfferTitle: "Add your first job",
      firstOfferDetail: "Paste a job advert, import a link or start a search to begin tracking.",
      firstOfferAction: "Search for a job",
      expiredTitle: (count: number) => `Clean up ${count} expired job${count > 1 ? "s" : ""}`,
      expiredDetail: "These adverts can no longer go through. Archive them to keep your tracking reliable.",
      expiredAction: "Clean up",
      fieldLabels: {
        fullName: "name",
        headline: "professional headline",
        skills: "skills",
        experience: "experience",
        education: "education",
        contact: "e-mail or phone",
      },
    },
    radar: {
      kicker: "LOCAL PRIORITISATION",
      title: "Where to focus your energy",
      intro:
        "Each record receives an opportunity index from five observable factors. Use it to decide what to prepare, follow up or archive.",
      disclaimer:
        "Indicative index calculated in your browser from your own data. It is neither a reply probability nor a hiring guarantee.",
      emptyTitle: "No record to rank",
      emptyText: "Add a job in My applications to display the radar.",
      indexAria: "Opportunity index",
      nextLabel: "Next step",
      bands: {
        priority: "High priority",
        complete: "To complete",
        watch: "To review",
        low: "Low priority",
        archive: "To archive / update",
      },
      actions: {
        apply: "Apply now",
        complete_dossier: "Complete application",
        follow_up: "Follow up",
        schedule_follow_up: "Schedule a follow-up",
        prepare_interview: "Prepare interview",
        verify: "Verify receipt",
        review_offer: "Review received offer",
        archive: "Archive or update",
      },
      factorLabels: { fit: "Fit", timing: "Timing", dossier: "Application", channel: "Channel", status: "Stage" },
      factorDetail: {
        fit_scored: (score: number) => `Match score ${score}/100`,
        fit_unrated: "Job not assessed",
        fit_disqualified: "Knock-out criterion flagged",
        deadline_days: (days: number) => (days === 0 ? "Closes today" : `Closes in ${days} d`),
        deadline_expired: "Deadline passed",
        published_age: (days: number) => `Published ${days} d ago`,
        timing_unknown: "Publication date unknown",
        dossier_count: (checks: number) => `${checks}/5 items ready`,
        channel_email: "Direct e-mail contact",
        channel_contact: "Contact provided",
        channel_url: "Job link only",
        channel_none: "No channel provided",
      },
      weightsTitle: "How the index is calculated",
      weightsIntro: "Five observable factors, added together and capped at 100. Each record shows its own points breakdown.",
      weights: {
        fit: "Fit: the job match score scaled to 30 (12 when the job is not assessed, 0 when a knock-out criterion is flagged).",
        timing: "Timing: deadline urgency (20 when it falls within 2 days) or how fresh the publication is.",
        dossier: "Application: 5 ready items (main CV, tailored version, cover letter, contact or link, description) worth 5 points each.",
        channel: "Channel: direct e-mail 15, other contact 12, job link only 9, no channel 3.",
        status: "Stage: tracking progress, from discovery (4) to interview or offer received (10).",
      },
      sumPrefix: "Sum of the 5 factors",
      compareTitle: "Compare 2 to 3 jobs",
      compareIntro: "Tick “Compare” on 2 or 3 records in the radar to examine them side by side.",
      comparePick: "Compare",
      compareAria: (role: string, company: string) => `Compare ${role} · ${company}`,
      compareMaxHint: "Up to three jobs.",
      compareEmpty: "Select at least 2 jobs to display the comparison table.",
      compareClear: "Clear all",
      compareCaption: "Comparison of selected jobs",
      compareCriteria: "Criterion",
      compareIndex: "Opportunity index",
      compareStatus: "Status",
      compareNext: "Next step",
      bestLabel: "best score",
      compareNote: "Comparison based on the same 5 factors. Indicative index, neither a probability nor a guarantee.",
    },
    exports: {
      groupAria: "Export from the copilot",
      plan: "Action plan (HTML)",
      ics: (count: number) => `Calendar (.ics · ${count})`,
      icsEmptyHint: "No upcoming deadline or follow-up to export.",
      note: "Files generated in your browser; no data is sent.",
      planDone: "Action plan downloaded.",
      icsDone: (count: number) => `Calendar downloaded (${count} event${count > 1 ? "s" : ""}).`,
    },
    simulator: {
      kicker: "PRACTICE",
      title: "Practise before the real interview",
      intro:
        "Pick a job: the simulator builds questions from the advert and your prepared questions, then analyses your answer with the STAR method. Local, instant analysis.",
      selectLabel: "Job to prepare",
      offerSummary: (count: number, score: number | null) =>
        `${count} question${count > 1 ? "s" : ""}${score === null ? "" : ` · match ${score}/100`}`,
      emptyTitle: "No job to prepare",
      emptyText: "First add a job in My applications to start a simulation.",
      emptyAction: "Add a job",
      answerLabel: "Your answer",
      answerPlaceholder: "Describe a real situation…",
      analyze: "Analyse my answer",
      analyzeAgain: "Analyse again",
      errorShort: "Write at least 20 characters to get useful feedback.",
      savedNotice: "Analysis saved on this device",
      resultTitle: "Coach feedback",
      globalScore: "Indicative score",
      dimensions: { structure: "STAR structure", evidence: "Evidence", alignment: "Link to the job", clarity: "Clarity" },
      starTitle: "STAR method",
      starLabels: { situation: "Situation", task: "Task", action: "Action", result: "Result" },
      starDone: "present",
      starMissing: "missing",
      strengthsTitle: "Strengths",
      improvementsTitle: "Areas to improve",
      noImprovement: "No major area flagged. Keep practising with another job.",
      keywordsUsedTitle: "Job keywords reused",
      keywordsMissingTitle: "Job keywords missing",
      none: "None",
      followUpTitle: "Follow-up question",
      followUp: {
        example: "Give a real example: what happened, what exactly did you do and what was the outcome?",
        result: "What was the concrete outcome? If possible, add a number, a timeframe or a verifiable indicator.",
        numbers: "Can you quantify the impact? Percentage, number of people, time saved, budget…",
        action: "What did you personally do? Use “I” to clarify your contribution.",
        keywords: (term?: string) =>
          term
            ? `Link your example to a missing job keyword, for example “${term}”.`
            : "Link your example to the skills mentioned in the job advert.",
        next_example: "Prepare a second, different example about another key skill in the job.",
      },
      strengthLabels: {
        star_strong: "Structured narrative using the STAR method.",
        quantified: "Personal contribution backed by figures.",
        aligned: "Your answer reuses the job's key skills.",
        ownership: "Your personal role is clearly stated.",
        clear: "Clear answer with a suitable length.",
        started: "You have started to structure an answer.",
      },
      improvementLabels: {
        add_situation: "Set the context in one sentence: where, when, with whom.",
        add_task: "Clarify the objective or your responsibility.",
        add_action: "Describe the actions you personally took.",
        add_result: "End with the outcome you achieved.",
        add_numbers: "Add a verifiable figure to support the outcome.",
        add_keywords: "Reuse the job terms that match your real experience.",
        too_short: "Expand your answer: aim for 80 to 180 words.",
        too_long: "Shorten it: keep the essentials and one single example.",
        ai_tics: "Remove artificial or empty phrases so you sound natural.",
        filler: "Reduce filler words (actually, basically, you know…).",
        long_sentences: "Use shorter sentences.",
        example: "Use a real example from your experience.",
      },
      categories: {
        motivation: "Motivation",
        behavioral: "Behavioural",
        technical: "Technical",
        situational: "Situational",
        closing: "Questions to ask",
      },
      source: { adaptation: "Question prepared for this job", generated: "Generated from the job advert" },
      note: "Local analysis: your answer is not sent to an external service. The advice does not predict hiring and invents no facts: only use real examples.",
    },
  },
};

type Copy = (typeof COPY)["fr"] | (typeof COPY)["en"];
type CopilotTab = "briefing" | "radar" | "simulator";
type PriorityLevel = "critical" | "high" | "medium" | "low";

const TABS: { id: CopilotTab; icon: LucideIcon }[] = [
  { id: "briefing", icon: ListTodo },
  { id: "radar", icon: Radar },
  { id: "simulator", icon: MessageSquareText },
];

const FACTOR_ORDER: OpportunityFactorKey[] = ["fit", "timing", "dossier", "channel", "status"];
const FACTOR_MAX: Record<OpportunityFactorKey, number> = {
  fit: 30,
  timing: 20,
  dossier: 25,
  channel: 15,
  status: 10,
};

function factorPoints(item: OpportunityAssessment, key: OpportunityFactorKey): number {
  return item.factors.find((factor) => factor.key === key)?.points ?? 0;
}

const BRIEFING_ICONS: Record<BriefingKind, LucideIcon> = {
  deadline: CalendarClock,
  interview: MessageSquareText,
  follow_up: Send,
  cv: FileText,
  quick_apply: Target,
  finish_draft: ClipboardList,
  profile: UserRound,
  follow_up_schedule: CalendarClock,
  first_offer: Compass,
  expired: CircleAlert,
};

function priorityLevel(priority: number): PriorityLevel {
  if (priority >= 95) return "critical";
  if (priority >= 80) return "high";
  if (priority >= 60) return "medium";
  return "low";
}

function briefingText(item: BriefingItem, c: Copy): { title: string; detail: string; action: string } {
  const role = String(item.params.role ?? "");
  const company = String(item.params.company ?? "");
  const b = c.briefing;
  switch (item.kind) {
    case "deadline": {
      const daysLeft = Number(item.params.daysLeft ?? 0);
      return {
        title: b.deadlineTitle(role, company, daysLeft),
        detail: item.target === "applications" ? b.deadlineDetailApplied : b.deadlineDetailToApply,
        action: item.target === "applications" ? b.openDossier : b.openPreparation,
      };
    }
    case "interview":
      return { title: b.interviewTitle(role, company), detail: b.interviewDetail, action: b.openSimulator };
    case "follow_up":
      return { title: b.followUpTitle(role, company), detail: b.followUpDetail, action: b.openApplication };
    case "quick_apply": {
      const index = Number(item.params.index ?? 0);
      return { title: b.quickApplyTitle(role, company), detail: b.quickApplyDetail(index), action: b.openPreparation };
    }
    case "finish_draft":
      return { title: b.finishDraftTitle(role, company), detail: b.finishDraftDetail, action: b.openDossier };
    case "cv":
      return { title: b.cvTitle, detail: b.cvDetail, action: b.cvAction };
    case "profile": {
      const count = Number(item.params.count ?? 0);
      const fields = Array.isArray(item.params.fields) ? item.params.fields : [];
      const labels = fields.map((field) => b.fieldLabels[field as keyof typeof b.fieldLabels] ?? field).join(", ");
      return { title: b.profileTitle(count), detail: b.profileDetail(labels), action: b.profileAction };
    }
    case "follow_up_schedule":
      return { title: b.scheduleTitle(role, company), detail: b.scheduleDetail(role), action: b.scheduleAction };
    case "first_offer":
      return { title: b.firstOfferTitle, detail: b.firstOfferDetail, action: b.firstOfferAction };
    case "expired": {
      const count = Number(item.params.count ?? 0);
      return { title: b.expiredTitle(count), detail: b.expiredDetail, action: b.expiredAction };
    }
  }
}

function factorDetail(factor: OpportunityFactor, c: Copy): string {
  const d = c.radar.factorDetail;
  const value = factor.detailValue;
  switch (factor.detailCode) {
    case "fit_scored":
      return d.fit_scored(Number(value ?? 0));
    case "fit_unrated":
      return d.fit_unrated;
    case "fit_disqualified":
      return d.fit_disqualified;
    case "deadline_days":
      return d.deadline_days(Number(value ?? 0));
    case "deadline_expired":
      return d.deadline_expired;
    case "published_age":
      return d.published_age(Number(value ?? 0));
    case "timing_unknown":
      return d.timing_unknown;
    case "dossier_complete":
    case "dossier_partial":
      return d.dossier_count(Number(value ?? 0));
    case "channel_email":
      return d.channel_email;
    case "channel_contact":
      return d.channel_contact;
    case "channel_url":
      return d.channel_url;
    case "channel_none":
      return d.channel_none;
    case "status_current":
      return c.status[String(value) as ApplicationStatus] ?? String(value ?? "");
    default:
      return "";
  }
}

function followUpText(code: string, c: Copy, keyword?: string): string {
  const f = c.simulator.followUp as unknown as Record<string, (term?: string) => string>;
  return (f[code] ?? f.next_example)(keyword);
}

function EvaluationPanel({ evaluation, c }: { evaluation: InterviewEvaluation; c: Copy }) {
  const s = c.simulator;
  const dimensionKeys: Array<keyof InterviewEvaluation["dimensions"]> = ["structure", "evidence", "alignment", "clarity"];
  const starKeys: Array<keyof InterviewStar> = ["situation", "task", "action", "result"];
  const strengthLabels = s.strengthLabels as unknown as Record<string, string>;
  const improvementLabels = s.improvementLabels as unknown as Record<string, string>;
  return (
    <div className="cp-eval" role="region" aria-label={s.resultTitle}>
      <div className="cp-eval-head">
        <div>
          <span className="cp-kicker"><Sparkles size={14} /> {s.resultTitle}</span>
          <h4>{s.globalScore}</h4>
        </div>
        <div className="cp-eval-score" role="img" aria-label={`${s.globalScore} : ${evaluation.score}/100`}>
          <strong>{evaluation.score}</strong><span>/100</span>
        </div>
      </div>

      <div className="cp-eval-grid">
        {dimensionKeys.map((key) => {
          const value = evaluation.dimensions[key];
          return (
            <div className="cp-dim" key={key}>
              <div className="cp-dim-top"><span>{s.dimensions[key]}</span><strong>{value}/25</strong></div>
              <div className="cp-meter" aria-hidden="true"><span style={{ width: `${(value / 25) * 100}%` }} /></div>
            </div>
          );
        })}
      </div>

      <div className="cp-eval-block">
        <h5>{s.starTitle}</h5>
        <ul className="cp-star-list">
          {starKeys.map((key) => {
            const done = evaluation.star[key];
            return (
              <li key={key} className={done ? "cp-star-on" : "cp-star-off"}>
                {done ? <CheckCircle2 size={16} aria-hidden="true" /> : <CircleAlert size={16} aria-hidden="true" />}
                <span>{s.starLabels[key]}</span>
                <span className="cp-sr"> — {done ? s.starDone : s.starMissing}</span>
              </li>
            );
          })}
        </ul>
      </div>

      <div className="cp-eval-columns">
        <div className="cp-eval-block">
          <h5>{s.strengthsTitle}</h5>
          {evaluation.strengths.length ? (
            <ul className="cp-feedback cp-positive">
              {evaluation.strengths.map((code) => <li key={code}>{strengthLabels[code] ?? code}</li>)}
            </ul>
          ) : <p className="cp-muted">{s.none}</p>}
        </div>
        <div className="cp-eval-block">
          <h5>{s.improvementsTitle}</h5>
          {evaluation.improvements.length ? (
            <ul className="cp-feedback cp-improve">
              {evaluation.improvements.map((code) => <li key={code}>{improvementLabels[code] ?? code}</li>)}
            </ul>
          ) : <p className="cp-muted">{s.noImprovement}</p>}
        </div>
      </div>

      <div className="cp-eval-columns">
        <div className="cp-eval-block">
          <h5>{s.keywordsUsedTitle}</h5>
          {evaluation.keywordsUsed.length ? (
            <ul className="cp-chips">
              {evaluation.keywordsUsed.map((term) => <li key={term} className="cp-chip cp-chip-used">{term}</li>)}
            </ul>
          ) : <p className="cp-muted">{s.none}</p>}
        </div>
        <div className="cp-eval-block">
          <h5>{s.keywordsMissingTitle}</h5>
          {evaluation.keywordsMissing.length ? (
            <ul className="cp-chips">
              {evaluation.keywordsMissing.map((term) => <li key={term} className="cp-chip cp-chip-missing">{term}</li>)}
            </ul>
          ) : <p className="cp-muted">{s.none}</p>}
        </div>
      </div>

      <p className="cp-followup"><strong>{s.followUpTitle} :</strong> {followUpText(evaluation.followUp, c, evaluation.keywordsMissing[0])}</p>
    </div>
  );
}

export function CareerCopilotPage({
  applications,
  profile,
  cvDocuments,
  cvAdaptations,
  ownerKey,
  onNavigate,
}: {
  applications: ApplicationRecord[];
  profile: MasterProfile;
  cvDocuments: CvDocument[];
  cvAdaptations: CvAdaptation[];
  ownerKey: string;
  onNavigate: (section: AppSection) => void;
}) {
  const { locale } = useI18n();
  const c = COPY[locale];
  const [now] = useState(() => Date.now());
  const today = useMemo(() => new Date(now).toLocaleDateString("sv-SE"), [now]);
  const [tab, setTab] = useState<CopilotTab>("briefing");
  const tabRefs = useRef<Partial<Record<CopilotTab, HTMLButtonElement | null>>>({});
  const [store, setStore] = useState<CopilotStore>(() => loadCopilotStore(ownerKey));
  const [selectedId, setSelectedId] = useState(() => {
    const favorite = applications.find((item) => item.status === "interview")
      ?? applications.find((item) => item.status !== "rejected" && item.status !== "closed")
      ?? applications[0];
    return favorite?.id ?? "";
  });
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [evaluations, setEvaluations] = useState<Record<string, InterviewEvaluation>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [exportStatus, setExportStatus] = useState("");

  useEffect(() => {
    setStore(loadCopilotStore(ownerKey));
  }, [ownerKey]);

  useEffect(() => {
    setCompareIds((previous) => {
      const next = previous.filter((id) => applications.some((item) => item.id === id));
      return next.length === previous.length ? previous : next;
    });
  }, [applications]);

  const briefing = useMemo(
    () => buildDailyBriefing({ applications, profile, cvDocuments, cvAdaptations, now, today }),
    [applications, profile, cvDocuments, cvAdaptations, now, today],
  );
  const radar = useMemo(
    () => buildOpportunityRadar(applications, { cvDocuments, cvAdaptations, now, today }),
    [applications, cvDocuments, cvAdaptations, now, today],
  );
  const calendarEvents = useMemo(
    () => buildCopilotCalendarEvents(applications, { now, today, locale }),
    [applications, now, today, locale],
  );
  const comparison = useMemo(
    () => buildOpportunityComparison(applications, { cvDocuments, cvAdaptations, now, today }, compareIds),
    [applications, cvDocuments, cvAdaptations, now, today, compareIds],
  );
  const selectedApp = applications.find((item) => item.id === selectedId) ?? applications[0] ?? null;
  const questions = useMemo(
    () => selectedApp
      ? buildInterviewQuestions(selectedApp, {
          profile,
          adaptation: cvAdaptations.find((item) => item.applicationId === selectedApp.id) ?? null,
          locale,
        })
      : [],
    [selectedApp, profile, cvAdaptations, locale],
  );

  const activeCount = applications.filter((item) => !["closed", "rejected"].includes(item.status)).length;
  const topIndex = radar[0]?.index ?? 0;
  const compareActive = comparison.length >= 2;
  const bestIndex = compareActive ? Math.max(...comparison.map((item) => item.index)) : 0;
  const bestPointsByFactor = Object.fromEntries(
    FACTOR_ORDER.map((key) => [
      key,
      compareActive ? Math.max(...comparison.map((item) => factorPoints(item, key))) : 0,
    ]),
  ) as Record<OpportunityFactorKey, number>;

  // Navigation clavier des onglets conforme au motif ARIA « tabs » (flèches, Début, Fin).
  const handleTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    let nextIndex: number | null = null;
    if (event.key === "ArrowRight") nextIndex = (index + 1) % TABS.length;
    else if (event.key === "ArrowLeft") nextIndex = (index - 1 + TABS.length) % TABS.length;
    else if (event.key === "Home") nextIndex = 0;
    else if (event.key === "End") nextIndex = TABS.length - 1;
    if (nextIndex === null) return;
    event.preventDefault();
    const nextTab = TABS[nextIndex].id;
    setTab(nextTab);
    tabRefs.current[nextTab]?.focus();
  };

  const goToBriefingTarget = (item: BriefingItem) => {
    if (item.target === "simulator") {
      if (item.applicationId && applications.some((app) => app.id === item.applicationId)) {
        setSelectedId(item.applicationId);
      }
      setTab("simulator");
      return;
    }
    onNavigate(item.target);
  };

  const handleRadarAction = (item: OpportunityAssessment) => {
    if (item.action === "prepare_interview") {
      setSelectedId(item.applicationId);
      setTab("simulator");
      return;
    }
    if (item.action === "apply" || item.action === "complete_dossier") {
      onNavigate("preparation");
      return;
    }
    onNavigate("applications");
  };

  const handleExportPlan = () => {
    const html = buildActionPlanHtml({ applications, profile, cvDocuments, cvAdaptations, now, today, locale });
    downloadBlob(new Blob([html], { type: "text/html;charset=utf-8" }), `aubaine-job-action-plan-${today}.html`);
    setExportStatus(c.exports.planDone);
  };

  const handleExportIcs = () => {
    if (calendarEvents.length === 0) return;
    const ics = buildCopilotIcs(calendarEvents, { now, locale });
    downloadBlob(new Blob([ics], { type: "text/calendar;charset=utf-8" }), `aubaine-job-calendar-${today}.ics`);
    setExportStatus(c.exports.icsDone(calendarEvents.length));
  };

  const toggleCompare = (applicationId: string) => {
    setCompareIds((previous) => toggleComparisonSelection(previous, applicationId));
  };

  const updateAnswer = (key: string, value: string) => {
    setAnswers((previous) => ({ ...previous, [key]: value }));
    setErrors((previous) => {
      if (!previous[key]) return previous;
      const next = { ...previous };
      delete next[key];
      return next;
    });
  };

  const analyze = (question: InterviewQuestion) => {
    if (!selectedApp) return;
    const key = `${selectedApp.id}:${question.id}`;
    const savedAttempt = latestAttemptFor(store, selectedApp.id, question.id);
    const answer = (answers[key] ?? savedAttempt?.answer ?? "").trim();
    if (answer.length < 20) {
      setErrors((previous) => ({ ...previous, [key]: c.simulator.errorShort }));
      return;
    }
    setErrors((previous) => {
      if (!previous[key]) return previous;
      const next = { ...previous };
      delete next[key];
      return next;
    });
    const evaluation = evaluateInterviewAnswer(answer, selectedApp, profile);
    setEvaluations((previous) => ({ ...previous, [key]: evaluation }));
    const attempt: InterviewAttempt = {
      id: crypto.randomUUID(),
      applicationId: selectedApp.id,
      questionId: question.id,
      question: question.prompt,
      answer,
      evaluation,
      createdAt: new Date().toISOString(),
    };
    setStore((previous) => {
      const next = recordInterviewAttempt(previous, attempt);
      saveCopilotStore(ownerKey, next);
      return next;
    });
  };

  return (
    <div className="cp-page">
      <PageHeading title={c.title} description={c.description} />

      <section className="cp-stats" aria-label={c.title}>
        <div className="cp-stat">
          <span className="cp-stat-icon"><ClipboardList size={18} /></span>
          <div><span>{c.stats.active}</span><strong>{activeCount}</strong><small>{c.stats.activeHint}</small></div>
        </div>
        <div className="cp-stat">
          <span className="cp-stat-icon"><Target size={18} /></span>
          <div><span>{c.stats.top}</span><strong>{topIndex}<small>/100</small></strong><small>{c.stats.topHint}</small></div>
        </div>
        <div className="cp-stat">
          <span className="cp-stat-icon"><BadgeCheck size={18} /></span>
          <div><span>{c.stats.attempts}</span><strong>{store.attempts.length}</strong><small>{c.stats.attemptsHint}</small></div>
        </div>
      </section>

      <div className="cp-tabs" role="tablist" aria-label={c.tabsAria}>
        {TABS.map(({ id, icon: Icon }, index) => (
          <button
            key={id}
            ref={(node) => {
              tabRefs.current[id] = node;
            }}
            type="button"
            role="tab"
            id={`cp-tab-${id}`}
            aria-controls={`cp-panel-${id}`}
            aria-selected={tab === id}
            tabIndex={tab === id ? 0 : -1}
            className={`cp-tab ${tab === id ? "cp-tab-active" : ""}`}
            onClick={() => setTab(id)}
            onKeyDown={(event) => handleTabKeyDown(event, index)}
          >
            <Icon size={16} aria-hidden="true" />
            {c.tabs[id]}
          </button>
        ))}
      </div>

      {/* ------------------------------ Briefing ------------------------------ */}
      <section
        className="cp-panel"
        id="cp-panel-briefing"
        role="tabpanel"
        aria-labelledby="cp-tab-briefing"
        tabIndex={0}
        hidden={tab !== "briefing"}
      >
        <div className="cp-panel-head">
          <div>
            <span className="cp-kicker"><ListTodo size={14} /> {c.briefing.kicker}</span>
            <h2>{c.briefing.title}</h2>
            <p>{c.briefing.intro}</p>
          </div>
          <span className="cp-count">{c.briefing.count(briefing.length)}</span>
        </div>
        <div className="cp-export-bar" role="group" aria-label={c.exports.groupAria}>
          <button type="button" className="button button-outline" onClick={handleExportPlan}>
            <Download size={15} aria-hidden="true" /> {c.exports.plan}
          </button>
          <button
            type="button"
            className="button button-outline"
            onClick={handleExportIcs}
            disabled={calendarEvents.length === 0}
            title={calendarEvents.length === 0 ? c.exports.icsEmptyHint : undefined}
          >
            <CalendarPlus size={15} aria-hidden="true" /> {c.exports.ics(calendarEvents.length)}
          </button>
          <span className="cp-export-note">
            {calendarEvents.length === 0 ? c.exports.icsEmptyHint : c.exports.note}
          </span>
          <span className="cp-saved cp-export-status" role="status">{exportStatus}</span>
        </div>
        {briefing.length === 0 ? (
          <div className="cp-empty">
            <ListTodo size={22} aria-hidden="true" />
            <h3>{c.briefing.emptyTitle}</h3>
            <p>{c.briefing.emptyText}</p>
          </div>
        ) : (
          <ol className="cp-briefing-list">
            {briefing.map((item) => {
              const text = briefingText(item, c);
              const Icon = BRIEFING_ICONS[item.kind];
              const level = priorityLevel(item.priority);
              return (
                <li key={item.id} className="cp-brief-card">
                  <span className={`cp-brief-icon cp-priority-${level}`} aria-hidden="true"><Icon size={18} /></span>
                  <div className="cp-brief-copy">
                    <div className="cp-brief-meta">
                      <span className={`cp-priority cp-priority-${level}`}>{c.briefing.priorityLabel[level]}</span>
                      <span>{c.briefing.impact(item.impact)}</span>
                    </div>
                    <h3>{text.title}</h3>
                    <p>{text.detail}</p>
                  </div>
                  <button type="button" className="button button-outline cp-brief-action" onClick={() => goToBriefingTarget(item)}>
                    {text.action} <ArrowRight size={15} aria-hidden="true" />
                  </button>
                </li>
              );
            })}
          </ol>
        )}
      </section>

      {/* ------------------------------- Radar -------------------------------- */}
      <section
        className="cp-panel"
        id="cp-panel-radar"
        role="tabpanel"
        aria-labelledby="cp-tab-radar"
        tabIndex={0}
        hidden={tab !== "radar"}
      >
        <div className="cp-panel-head">
          <div>
            <span className="cp-kicker"><Radar size={14} /> {c.radar.kicker}</span>
            <h2>{c.radar.title}</h2>
            <p>{c.radar.intro}</p>
          </div>
        </div>
        <p className="cp-disclaimer"><ShieldCheck size={15} aria-hidden="true" /> {c.radar.disclaimer}</p>
        <section className="cp-weights" aria-labelledby="cp-weights-title">
          <div className="cp-weights-head">
            <h3 id="cp-weights-title">{c.radar.weightsTitle}</h3>
            <p>{c.radar.weightsIntro}</p>
          </div>
          <ul className="cp-weights-list">
            {FACTOR_ORDER.map((key) => (
              <li key={key}>
                <span className="cp-weight-top">
                  <strong>{c.radar.factorLabels[key]}</strong>
                  <span className="cp-weight-max">{FACTOR_MAX[key]} pts</span>
                </span>
                <span className="cp-weight-rule">{c.radar.weights[key]}</span>
              </li>
            ))}
          </ul>
        </section>
        {radar.length === 0 ? (
          <div className="cp-empty">
            <Radar size={22} aria-hidden="true" />
            <h3>{c.radar.emptyTitle}</h3>
            <p>{c.radar.emptyText}</p>
          </div>
        ) : (
          <ul className="cp-radar-list">
            {radar.map((item) => (
              <li key={item.applicationId} className="cp-radar-card">
                <div className="cp-radar-top">
                  <div className="cp-radar-title">
                    <h3>{item.role || "—"} · {item.company || "—"}</h3>
                    <p>{c.status[item.status]}</p>
                  </div>
                  <div className="cp-score" role="img" aria-label={`${c.radar.indexAria} : ${item.index}/100`}>
                    <strong>{item.index}</strong><span>/100</span>
                  </div>
                </div>
                <div className="cp-meter" aria-hidden="true"><span style={{ width: `${item.index}%` }} /></div>
                <div className="cp-radar-meta">
                  <span className={`cp-band cp-band-${item.band}`}>{c.radar.bands[item.band]}</span>
                  <span className="cp-next">{c.radar.nextLabel} : <strong>{c.radar.actions[item.action]}</strong></span>
                </div>
                <ul className="cp-factors">
                  {item.factors.map((factor) => (
                    <li key={factor.key}>
                      <span className="cp-factor-name">{c.radar.factorLabels[factor.key]}</span>
                      <span className="cp-factor-points">{factor.points}/{factor.max}</span>
                      <span className="cp-factor-detail">{factorDetail(factor, c)}</span>
                    </li>
                  ))}
                </ul>
                <p className="cp-factor-sum">
                  {c.radar.sumPrefix} : {FACTOR_ORDER.map((key) => factorPoints(item, key)).join(" + ")} ={" "}
                  {sumOpportunityFactors(item.factors)}/100
                </p>
                <div className="cp-radar-actions">
                  <label
                    className={`cp-compare-toggle ${
                      !compareIds.includes(item.applicationId) && compareIds.length >= MAX_COMPARISON_ITEMS
                        ? "cp-compare-disabled"
                        : ""
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={compareIds.includes(item.applicationId)}
                      disabled={!compareIds.includes(item.applicationId) && compareIds.length >= MAX_COMPARISON_ITEMS}
                      onChange={() => toggleCompare(item.applicationId)}
                      aria-label={c.radar.compareAria(item.role || "—", item.company || "—")}
                    />
                    <span>{c.radar.comparePick}</span>
                  </label>
                  <button type="button" className="button button-outline" onClick={() => handleRadarAction(item)}>
                    {c.radar.actions[item.action]} <ArrowRight size={15} aria-hidden="true" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
        {radar.length > 1 && (
          <section className="cp-compare" aria-labelledby="cp-compare-title">
            <div className="cp-compare-head">
              <div>
                <h3 id="cp-compare-title">
                  <GitCompareArrows size={16} aria-hidden="true" /> {c.radar.compareTitle}
                </h3>
                <p>{compareActive ? c.radar.compareNote : c.radar.compareEmpty}</p>
                {compareIds.length >= MAX_COMPARISON_ITEMS && (
                  <p className="cp-compare-max">{c.radar.compareMaxHint}</p>
                )}
              </div>
              {compareIds.length > 0 && (
                <button type="button" className="button button-outline cp-compare-clear" onClick={() => setCompareIds([])}>
                  <X size={14} aria-hidden="true" /> {c.radar.compareClear}
                </button>
              )}
            </div>
            {compareActive && (
              <div className="cp-compare-wrap" role="region" aria-label={c.radar.compareCaption} tabIndex={0}>
                <table className="cp-compare-table">
                  <caption className="cp-sr">{c.radar.compareCaption}</caption>
                  <thead>
                    <tr>
                      <th scope="col">{c.radar.compareCriteria}</th>
                      {comparison.map((item) => (
                        <th scope="col" key={item.applicationId}>
                          <span className="cp-compare-offer">{item.role || "—"}</span>
                          <span className="cp-compare-company">{item.company || "—"}</span>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <th scope="row">{c.radar.compareIndex}</th>
                      {comparison.map((item) => {
                        const best = bestIndex > 0 && item.index === bestIndex;
                        return (
                          <td key={item.applicationId} className={best ? "cp-compare-best" : undefined}>
                            <strong>{item.index}/100</strong>
                            {best && <span className="cp-sr"> ({c.radar.bestLabel})</span>}
                          </td>
                        );
                      })}
                    </tr>
                    {FACTOR_ORDER.map((key) => {
                      const bestPoints = bestPointsByFactor[key];
                      return (
                        <tr key={key}>
                          <th scope="row">{c.radar.factorLabels[key]}</th>
                          {comparison.map((item) => {
                            const points = factorPoints(item, key);
                            const best = points > 0 && points === bestPoints;
                            return (
                              <td key={item.applicationId} className={best ? "cp-compare-best" : undefined}>
                                {points}/{FACTOR_MAX[key]}
                                {best && <span className="cp-sr"> ({c.radar.bestLabel})</span>}
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })}
                    <tr>
                      <th scope="row">{c.radar.compareStatus}</th>
                      {comparison.map((item) => (
                        <td key={item.applicationId}>{c.status[item.status]}</td>
                      ))}
                    </tr>
                    <tr>
                      <th scope="row">{c.radar.compareNext}</th>
                      {comparison.map((item) => (
                        <td key={item.applicationId}>{c.radar.actions[item.action]}</td>
                      ))}
                    </tr>
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}
      </section>

      {/* ----------------------------- Simulateur ----------------------------- */}
      <section
        className="cp-panel"
        id="cp-panel-simulator"
        role="tabpanel"
        aria-labelledby="cp-tab-simulator"
        tabIndex={0}
        hidden={tab !== "simulator"}
      >
        <div className="cp-panel-head">
          <div>
            <span className="cp-kicker"><MessageSquareText size={14} /> {c.simulator.kicker}</span>
            <h2>{c.simulator.title}</h2>
            <p>{c.simulator.intro}</p>
          </div>
        </div>

        {!selectedApp ? (
          <div className="cp-empty">
            <MessageSquareText size={22} aria-hidden="true" />
            <h3>{c.simulator.emptyTitle}</h3>
            <p>{c.simulator.emptyText}</p>
            <button type="button" className="button button-primary" onClick={() => onNavigate("applications")}>
              {c.simulator.emptyAction} <ArrowRight size={15} aria-hidden="true" />
            </button>
          </div>
        ) : (
          <>
            <div className="cp-sim-toolbar">
              <label htmlFor="cp-offer-select">{c.simulator.selectLabel}</label>
              <select id="cp-offer-select" value={selectedApp.id} onChange={(event) => setSelectedId(event.target.value)}>
                {applications.map((item) => (
                  <option key={item.id} value={item.id}>{item.role || "—"} · {item.company || "—"}</option>
                ))}
              </select>
              <p className="cp-sim-summary">{c.simulator.offerSummary(questions.length, selectedApp.matchScore)}</p>
            </div>

            <p className="cp-disclaimer"><ShieldCheck size={15} aria-hidden="true" /> {c.simulator.note}</p>

            <div className="cp-questions">
              {questions.map((question, index) => {
                const key = `${selectedApp.id}:${question.id}`;
                const savedAttempt = latestAttemptFor(store, selectedApp.id, question.id);
                const answer = answers[key] ?? savedAttempt?.answer ?? "";
                const evaluation = evaluations[key] ?? savedAttempt?.evaluation ?? null;
                const error = errors[key];
                return (
                  <article className="cp-question" key={question.id}>
                    <div className="cp-question-head">
                      <span className="cp-q-index" aria-hidden="true">{index + 1}</span>
                      <div>
                        <div className="cp-q-meta">
                          <span className={`cp-q-cat cp-q-cat-${question.category}`}>{c.simulator.categories[question.category]}</span>
                          <span className="cp-q-source">{c.simulator.source[question.source]}</span>
                        </div>
                        <h3>{question.prompt}</h3>
                      </div>
                    </div>
                    <p className="cp-q-hint"><Lightbulb size={14} aria-hidden="true" /> {question.hint}</p>
                    <label className="cp-answer-label" htmlFor={`cp-answer-${question.id}`}>{c.simulator.answerLabel}</label>
                    <textarea
                      id={`cp-answer-${question.id}`}
                      className="cp-answer"
                      rows={5}
                      value={answer}
                      placeholder={c.simulator.answerPlaceholder}
                      onChange={(event) => updateAnswer(key, event.target.value)}
                      aria-describedby={error ? `cp-error-${question.id}` : undefined}
                    />
                    {error && <p className="cp-error" id={`cp-error-${question.id}`} role="alert">{error}</p>}
                    <div className="cp-question-actions">
                      <button type="button" className="button button-primary" onClick={() => analyze(question)}>
                        <Sparkles size={15} aria-hidden="true" /> {evaluation ? c.simulator.analyzeAgain : c.simulator.analyze}
                      </button>
                      {savedAttempt && <span className="cp-saved"><CheckCircle2 size={14} aria-hidden="true" /> {c.simulator.savedNotice}</span>}
                    </div>
                    {evaluation && <EvaluationPanel evaluation={evaluation} c={c} />}
                  </article>
                );
              })}
            </div>
          </>
        )}
      </section>
    </div>
  );
}
