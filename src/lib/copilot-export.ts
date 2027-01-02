/**
 * Exports locaux du Copilote carrière :
 * - calendrier iCalendar (.ics) des dates limites et relances planifiées ;
 * - plan d'action HTML imprimable (briefing + radar).
 *
 * Aucune donnée n'est envoyée à un service externe : les fichiers sont construits
 * dans le navigateur à partir des dossiers réels de la personne.
 */
import type { ApplicationStatus } from "../types";
import {
  buildDailyBriefing,
  buildOpportunityRadar,
  type BriefingInput,
  type BriefingItem,
  type CopilotLocale,
  type OpportunityAction,
  type OpportunityAssessment,
  type OpportunityBand,
  type OpportunityFactorKey,
} from "./career-copilot";
import { offerDeadlineIso, offerExpiryInfo } from "./offer-expiry";

export type CalendarEventKind = "deadline" | "follow_up";

export interface CopilotCalendarEvent {
  uid: string;
  kind: CalendarEventKind;
  applicationId: string;
  /** Date locale AAAA-MM-JJ (événement journée entière). */
  date: string;
  summary: string;
  description: string;
}

export interface CopilotCalendarContext {
  now?: number;
  today?: string;
  locale?: CopilotLocale;
}

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const INACTIVE_STATUSES = new Set<ApplicationStatus>(["rejected", "closed", "offer_received"]);

function pick(locale: CopilotLocale, fr: string, en: string): string {
  return locale === "en" ? en : fr;
}

function validIsoDate(value: string): string | null {
  const raw = String(value ?? "").trim().slice(0, 10);
  const match = raw.match(ISO_DATE);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year
    || check.getUTCMonth() !== month - 1
    || check.getUTCDate() !== day
  ) {
    return null;
  }
  return raw;
}

/**
 * Événements à importer dans un agenda : dates limites (lues dans les notes du dossier)
 * et relances planifiées, uniquement pour les dossiers actifs et à venir.
 * Aucune date n'est inventée : seules les dates réellement saisies sont reprises.
 */
export function buildCopilotCalendarEvents(
  applications: BriefingInput["applications"],
  context: CopilotCalendarContext = {},
): CopilotCalendarEvent[] {
  const nowMs = context.now ?? Date.now();
  const today = context.today ?? new Date(nowMs).toLocaleDateString("sv-SE");
  const locale = context.locale ?? "fr";
  const events: CopilotCalendarEvent[] = [];

  for (const app of applications) {
    if (INACTIVE_STATUSES.has(app.status)) continue;
    const role = app.role.trim() || pick(locale, "Poste", "Role");
    const company = app.company.trim() || pick(locale, "Entreprise", "Company");

    const expiry = offerExpiryInfo(app, nowMs);
    if (!expiry.expired && expiry.deadline !== null && !app.matchFactors?.disqualified) {
      const date = validIsoDate(offerDeadlineIso(app));
      if (date && date >= today) {
        events.push({
          uid: `aubaine-job-${app.id}-deadline@aubaine-job`,
          kind: "deadline",
          applicationId: app.id,
          date,
          summary: pick(locale, `Date limite — ${role} · ${company}`, `Deadline — ${role} · ${company}`),
          description: pick(
            locale,
            `Date limite de l’offre « ${role} » chez ${company}, saisie dans les notes du dossier. Vérifiez-la sur l’annonce d’origine.`,
            `Deadline for the “${role}” role at ${company}, recorded in the application notes. Check it against the original advert.`,
          ),
        });
      }
    }

    const followUp = validIsoDate(app.followUpAt);
    if (followUp && followUp >= today) {
      events.push({
        uid: `aubaine-job-${app.id}-followup@aubaine-job`,
        kind: "follow_up",
        applicationId: app.id,
        date: followUp,
        summary: pick(locale, `Relance — ${role} · ${company}`, `Follow-up — ${role} · ${company}`),
        description: pick(
          locale,
          `Relance prévue pour la candidature « ${role} » chez ${company}. À envoyer vous-même depuis votre boîte e-mail.`,
          `Planned follow-up for the “${role}” application at ${company}. Send it yourself from your own e-mail inbox.`,
        ),
      });
    }
  }

  return events.sort(
    (a, b) => a.date.localeCompare(b.date) || a.summary.localeCompare(b.summary, locale) || a.uid.localeCompare(b.uid),
  );
}

/* -------------------------------------------------------------------------- */
/*  iCalendar (RFC 5545)                                                       */
/* -------------------------------------------------------------------------- */

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\r?\n/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;");
}

/** Replie une ligne de contenu à 75 octets maximum (continuation par un espace). */
function foldIcsLine(line: string): string {
  const encoder = new TextEncoder();
  const parts: string[] = [];
  let current = "";
  let currentBytes = 0;
  for (const char of line) {
    const bytes = encoder.encode(char).length;
    if (current.length > 0 && currentBytes + bytes > 75) {
      parts.push(current);
      current = ` ${char}`;
      currentBytes = 1 + bytes;
    } else {
      current += char;
      currentBytes += bytes;
    }
  }
  parts.push(current);
  return parts.join("\r\n");
}

function compactDate(isoDate: string): string {
  return isoDate.replaceAll("-", "");
}

function nextCompactDate(isoDate: string): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  const next = new Date(Date.UTC(year, month - 1, day + 1));
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${next.getUTCFullYear()}${pad(next.getUTCMonth() + 1)}${pad(next.getUTCDate())}`;
}

function utcStamp(nowMs: number): string {
  const date = new Date(nowMs);
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}T${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}Z`;
}

/** Construit un calendrier iCalendar importable (Google Agenda, Outlook, Apple). */
export function buildCopilotIcs(
  events: CopilotCalendarEvent[],
  options: { now?: number; locale?: CopilotLocale; calendarName?: string } = {},
): string {
  const nowMs = options.now ?? Date.now();
  const locale = options.locale ?? "fr";
  const stamp = utcStamp(nowMs);
  const calendarName = options.calendarName
    ?? pick(locale, "AUBAINE JOB — Échéances et relances", "AUBAINE JOB — Deadlines and follow-ups");

  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Aubaine Service Pro//AUBAINE JOB//FR",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${escapeIcsText(calendarName)}`,
  ];

  for (const event of events) {
    lines.push(
      "BEGIN:VEVENT",
      `UID:${event.uid}`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${compactDate(event.date)}`,
      `DTEND;VALUE=DATE:${nextCompactDate(event.date)}`,
      `SUMMARY:${escapeIcsText(event.summary)}`,
      `DESCRIPTION:${escapeIcsText(event.description)}`,
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      `DESCRIPTION:${escapeIcsText(event.summary)}`,
      "TRIGGER:-P1D",
      "END:VALARM",
      "END:VEVENT",
    );
  }

  lines.push("END:VCALENDAR");
  return `${lines.map(foldIcsLine).join("\r\n")}\r\n`;
}

/* -------------------------------------------------------------------------- */
/*  Plan d'action HTML                                                         */
/* -------------------------------------------------------------------------- */

export interface ActionPlanInput extends BriefingInput {
  locale?: CopilotLocale;
}

interface ExportLabels {
  htmlLang: string;
  docTitle: string;
  heading: string;
  established: (date: string) => string;
  briefingTitle: string;
  briefingEmpty: string;
  radarTitle: string;
  radarEmpty: string;
  priority: string;
  impact: (value: number) => string;
  headers: { role: string; company: string; index: string; band: string; next: string; factors: string };
  disclaimer: string;
  footer: string;
  fieldLabels: Record<string, string>;
  bands: Record<OpportunityBand, string>;
  actions: Record<OpportunityAction, string>;
  factors: Record<OpportunityFactorKey, string>;
}

const PLAN_LABELS: Record<CopilotLocale, ExportLabels> = {
  fr: {
    htmlLang: "fr",
    docTitle: "Plan d’action — AUBAINE JOB",
    heading: "Plan d’action du jour",
    established: (date) => `Établi le ${date}`,
    briefingTitle: "1. Actions prioritaires",
    briefingEmpty: "Aucune action urgente pour l’instant.",
    radarTitle: "2. Radar d’opportunités (indice indicatif)",
    radarEmpty: "Aucun dossier à classer.",
    priority: "Priorité",
    impact: (value) => `impact ${value}/40`,
    headers: {
      role: "Poste",
      company: "Entreprise",
      index: "Indice",
      band: "Priorité",
      next: "Prochaine étape",
      factors: "Facteurs",
    },
    disclaimer:
      "Indice indicatif calculé localement à partir de vos dossiers : ce n’est ni une probabilité de réponse ni une garantie de recrutement. Aucun message n’est envoyé automatiquement.",
    footer: "Document généré par AUBAINE JOB dans votre navigateur — données conservées sur cet appareil.",
    fieldLabels: {
      fullName: "nom",
      headline: "titre professionnel",
      skills: "compétences",
      experience: "expériences",
      education: "formation",
      contact: "e-mail ou téléphone",
    },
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
    factors: {
      fit: "Adéquation",
      timing: "Délai",
      dossier: "Dossier",
      channel: "Canal",
      status: "Étape",
    },
  },
  en: {
    htmlLang: "en",
    docTitle: "Action plan — AUBAINE JOB",
    heading: "Daily action plan",
    established: (date) => `Generated on ${date}`,
    briefingTitle: "1. Priority actions",
    briefingEmpty: "Nothing urgent right now.",
    radarTitle: "2. Opportunity radar (indicative index)",
    radarEmpty: "No application to rank.",
    priority: "Priority",
    impact: (value) => `impact ${value}/40`,
    headers: {
      role: "Role",
      company: "Company",
      index: "Index",
      band: "Priority",
      next: "Next step",
      factors: "Factors",
    },
    disclaimer:
      "Indicative index calculated locally from your records: it is neither a reply probability nor a hiring guarantee. No message is sent automatically.",
    footer: "Document generated by AUBAINE JOB in your browser — data stays on this device.",
    fieldLabels: {
      fullName: "name",
      headline: "professional headline",
      skills: "skills",
      experience: "experience",
      education: "education",
      contact: "e-mail or phone",
    },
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
    factors: {
      fit: "Fit",
      timing: "Timing",
      dossier: "Application",
      channel: "Channel",
      status: "Stage",
    },
  },
};

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function priorityLevel(priority: number): "critical" | "high" | "medium" | "low" {
  if (priority >= 95) return "critical";
  if (priority >= 80) return "high";
  if (priority >= 60) return "medium";
  return "low";
}

function briefingExportText(item: BriefingItem, locale: CopilotLocale, labels: ExportLabels): { title: string; detail: string } {
  const role = String(item.params.role ?? "");
  const company = String(item.params.company ?? "");
  const en = locale === "en";
  switch (item.kind) {
    case "deadline": {
      const daysLeft = Number(item.params.daysLeft ?? 0);
      return {
        title: en
          ? `${role} · ${company}: closes ${daysLeft === 0 ? "today" : `in ${daysLeft} d`}`
          : `${role} · ${company} : clôture ${daysLeft === 0 ? "aujourd’hui" : `dans ${daysLeft} j`}`,
        detail: en
          ? "Finish your application before the deadline and check the submission."
          : "Finalisez votre dossier avant la date limite et vérifiez le dépôt.",
      };
    }
    case "interview":
      return {
        title: en ? `Interview: ${role} at ${company}` : `Entretien : ${role} chez ${company}`,
        detail: en
          ? "Prepare your pitch and practise with the STAR simulator."
          : "Préparez votre pitch et entraînez-vous avec le simulateur STAR.",
      };
    case "follow_up":
      return {
        title: en ? `Follow up with ${company} — ${role}` : `Relancer ${company} — ${role}`,
        detail: en
          ? "The planned follow-up is due. Send it yourself from your inbox."
          : "La relance prévue est due. Envoyez-la vous-même depuis votre boîte e-mail.",
      };
    case "follow_up_schedule":
      return {
        title: en ? `Schedule a follow-up — ${role} · ${company}` : `Programmer une relance — ${role} · ${company}`,
        detail: en
          ? "Application declared as sent without a follow-up date."
          : "Candidature déclarée envoyée sans date de relance.",
      };
    case "quick_apply":
      return {
        title: en ? `Priority opportunity: ${role} at ${company}` : `Opportunité prioritaire : ${role} chez ${company}`,
        detail: en
          ? `Opportunity index ${Number(item.params.index ?? 0)}/100: move on to preparation.`
          : `Indice d’opportunité ${Number(item.params.index ?? 0)}/100 : passez à la préparation.`,
      };
    case "finish_draft":
      return {
        title: en ? `Finish ${role} at ${company}` : `Finaliser ${role} chez ${company}`,
        detail: en
          ? "Your application is ready: review it and apply yourself on the employer’s website."
          : "Votre dossier est prêt : relisez-le et postulez vous-même sur le site de l’employeur.",
      };
    case "cv":
      return {
        title: en ? "Add your main CV" : "Ajouter votre CV principal",
        detail: en
          ? "The main CV is used to tailor each application."
          : "Le CV principal sert à adapter chaque candidature et à compléter le profil.",
      };
    case "profile": {
      const count = Number(item.params.count ?? 0);
      const fields = Array.isArray(item.params.fields) ? item.params.fields : [];
      const labelsText = fields.map((field) => labels.fieldLabels[field] ?? field).join(", ");
      return {
        title: en ? `Complete your master profile (${count})` : `Compléter le profil maître (${count})`,
        detail: en ? `Missing key fields: ${labelsText}.` : `Champs clés manquants : ${labelsText}.`,
      };
    }
    case "first_offer":
      return {
        title: en ? "Add your first job" : "Ajouter votre première offre",
        detail: en
          ? "Paste an advert, import a link or start a search to begin tracking."
          : "Collez une annonce, importez un lien ou lancez une recherche pour démarrer le suivi.",
      };
    case "expired": {
      const count = Number(item.params.count ?? 0);
      return {
        title: en
          ? `Clean up ${count} expired job${count > 1 ? "s" : ""}`
          : `Nettoyer ${count} offre${count > 1 ? "s" : ""} expirée${count > 1 ? "s" : ""}`,
        detail: en
          ? "These adverts can no longer go through. Archive them to keep your tracking reliable."
          : "Ces annonces ne peuvent plus aboutir. Archivez-les pour garder un suivi fiable.",
      };
    }
  }
}

function factorSummary(assessment: OpportunityAssessment, labels: ExportLabels): string {
  return assessment.factors
    .map((factor) => `${labels.factors[factor.key]} ${factor.points}/${factor.max}`)
    .join(" · ");
}

/** Construit un plan d'action HTML autonome et imprimable (briefing + radar). */
export function buildActionPlanHtml(input: ActionPlanInput): string {
  const locale = input.locale ?? "fr";
  const labels = PLAN_LABELS[locale];
  const nowMs = input.now ?? Date.now();
  const today = input.today ?? new Date(nowMs).toLocaleDateString("sv-SE");
  const briefing = buildDailyBriefing(input);
  const radar = buildOpportunityRadar(input.applications, input).slice(0, 10);
  const priorityLabels = locale === "en"
    ? { critical: "Critical", high: "High", medium: "Medium", low: "Low" }
    : { critical: "Critique", high: "Haute", medium: "Moyenne", low: "Basse" };

  const briefingHtml = briefing.length
    ? `<ol class="plan-list">${briefing.map((item) => {
        const text = briefingExportText(item, locale, labels);
        const level = priorityLevel(item.priority);
        return `<li><p class="plan-meta"><span class="plan-tag">${priorityLabels[level]}</span> ${escapeHtml(labels.impact(item.impact))}</p><h3>${escapeHtml(text.title)}</h3><p>${escapeHtml(text.detail)}</p></li>`;
      }).join("")}</ol>`
    : `<p class="plan-empty">${escapeHtml(labels.briefingEmpty)}</p>`;

  const radarHtml = radar.length
    ? `<div class="plan-table-wrap"><table><thead><tr>
        <th scope="col">${escapeHtml(labels.headers.role)}</th>
        <th scope="col">${escapeHtml(labels.headers.company)}</th>
        <th scope="col">${escapeHtml(labels.headers.index)}</th>
        <th scope="col">${escapeHtml(labels.headers.band)}</th>
        <th scope="col">${escapeHtml(labels.headers.next)}</th>
        <th scope="col">${escapeHtml(labels.headers.factors)}</th>
      </tr></thead><tbody>${radar.map((item) => `<tr>
        <td>${escapeHtml(item.role || "—")}</td>
        <td>${escapeHtml(item.company || "—")}</td>
        <td><strong>${item.index}/100</strong></td>
        <td>${escapeHtml(labels.bands[item.band])}</td>
        <td>${escapeHtml(labels.actions[item.action])}</td>
        <td>${escapeHtml(factorSummary(item, labels))}</td>
      </tr>`).join("")}</tbody></table></div>`
    : `<p class="plan-empty">${escapeHtml(labels.radarEmpty)}</p>`;

  return `<!doctype html>
<html lang="${labels.htmlLang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(labels.docTitle)}</title>
<style>
  :root { color-scheme: light; }
  * { box-sizing: border-box; }
  body { margin: 0; padding: 32px 20px; color: #15283a; background: #f3f6f8; font: 15px/1.55 Arial, Helvetica, sans-serif; }
  main { max-width: 960px; margin: 0 auto; padding: 28px; border: 1px solid #dbe4ea; border-radius: 12px; background: #fff; }
  h1 { margin: 0 0 4px; color: #12263a; font-size: 24px; }
  .plan-date { margin: 0 0 22px; color: #4d6273; font-size: 13px; }
  h2 { margin: 26px 0 10px; color: #12263a; font-size: 17px; border-bottom: 1px solid #e1e9ee; padding-bottom: 6px; }
  .plan-list { margin: 0; padding-left: 20px; display: grid; gap: 12px; }
  .plan-list li { padding: 10px 12px; border: 1px solid #e1e9ee; border-radius: 8px; background: #fafcfd; }
  .plan-list h3 { margin: 3px 0; font-size: 15px; }
  .plan-list p { margin: 3px 0; color: #40566a; font-size: 13px; }
  .plan-meta { color: #4d6273; font-size: 12px; }
  .plan-tag { display: inline-block; padding: 2px 8px; border-radius: 999px; background: #e8f1f8; color: #274d6b; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; }
  .plan-empty { color: #4d6273; font-style: italic; }
  .plan-table-wrap { overflow-x: auto; }
  table { width: 100%; border-collapse: collapse; font-size: 13px; }
  th, td { padding: 8px 10px; border-bottom: 1px solid #dfe7ec; text-align: left; vertical-align: top; }
  th { background: #eef3f6; color: #213a4f; font-size: 12px; text-transform: uppercase; letter-spacing: 0.04em; }
  .plan-disclaimer { margin: 22px 0 0; padding: 10px 12px; border-left: 3px solid #23665a; background: #f2f8f6; color: #2f4a44; font-size: 12.5px; }
  .plan-footer { margin: 12px 0 0; color: #5a6e7d; font-size: 12px; }
  @media print { body { padding: 0; background: #fff; } main { max-width: none; border: 0; } }
</style>
</head>
<body>
<main>
  <h1>${escapeHtml(labels.heading)}</h1>
  <p class="plan-date">${escapeHtml(labels.established(today))}</p>
  <h2>${escapeHtml(labels.briefingTitle)}</h2>
  ${briefingHtml}
  <h2>${escapeHtml(labels.radarTitle)}</h2>
  ${radarHtml}
  <p class="plan-disclaimer">${escapeHtml(labels.disclaimer)}</p>
  <p class="plan-footer">${escapeHtml(labels.footer)}</p>
</main>
</body>
</html>`;
}
