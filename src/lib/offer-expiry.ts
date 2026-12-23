import type { ApplicationRecord } from "../types";

const MONTHS_FR: Record<string, number> = {
  janvier: 1,
  fevrier: 2,
  février: 2,
  mars: 3,
  avril: 4,
  mai: 5,
  juin: 6,
  juillet: 7,
  aout: 8,
  août: 8,
  septembre: 9,
  octobre: 10,
  novembre: 11,
  decembre: 12,
  décembre: 12,
};

const MONTHS_EN: Record<string, number> = {
  january: 1,
  february: 2,
  march: 3,
  april: 4,
  may: 5,
  june: 6,
  july: 7,
  august: 8,
  september: 9,
  october: 10,
  november: 11,
  december: 12,
};

const DEADLINE_LINE = /^\s*(?:échéance annoncée|echeance annoncee|échéance|echeance|date limite|clôture|cloture|closing date)\s*:\s*(.+)\s*$/i;

function buildDate(year: number, month: number, day: number): number | null {
  if (!Number.isFinite(year) || !Number.isFinite(month) || !Number.isFinite(day)) return null;
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const date = new Date(year, month - 1, day, 23, 59, 59, 999);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return null;
  return date.getTime();
}

/** Convertit une date de clôture lisible en horodatage de fin de journée locale. */
export function parseOfferDeadline(value: string): number | null {
  const raw = value.trim();
  if (!raw) return null;

  const iso = raw.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T\s].*)?$/);
  if (iso) return buildDate(Number(iso[1]), Number(iso[2]), Number(iso[3]));

  const numeric = raw.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  if (numeric) return buildDate(Number(numeric[3]), Number(numeric[2]), Number(numeric[1]));

  const fr = raw.match(/^(\d{1,2})(?:er)?\s+([a-zéûôà]+)\s+(\d{4})$/i);
  if (fr) {
    const month = MONTHS_FR[fr[2].toLocaleLowerCase("fr")];
    if (month) return buildDate(Number(fr[3]), month, Number(fr[1]));
  }

  const en = raw.match(/^([a-z]+)\s+(\d{1,2}),?\s+(\d{4})$/i);
  if (en) {
    const month = MONTHS_EN[en[1].toLocaleLowerCase("en")];
    if (month) return buildDate(Number(en[3]), month, Number(en[2]));
  }

  // Dernier recours : une date ISO noyée dans un texte court (« clôture le 2026-12-31 »).
  const embedded = raw.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (embedded) return buildDate(Number(embedded[1]), Number(embedded[2]), Number(embedded[3]));

  return null;
}

/** Retrouve la date limite enregistrée dans les notes d'un dossier. */
export function extractDeadlineFromNotes(notes: string): number | null {
  for (const line of notes.split(/\r?\n/)) {
    const match = line.match(DEADLINE_LINE);
    if (!match) continue;
    const parsed = parseOfferDeadline(match[1]);
    if (parsed) return parsed;
  }
  return null;
}

export function offerDeadline(record: Pick<ApplicationRecord, "notes">): number | null {
  return extractDeadlineFromNotes(record.notes);
}

/** Version ISO courte utilisable dans un champ date. */
export function offerDeadlineIso(record: Pick<ApplicationRecord, "notes">): string {
  const deadline = extractDeadlineFromNotes(record.notes);
  if (deadline === null) return "";
  const date = new Date(deadline);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export interface OfferExpiryInfo {
  expired: boolean;
  deadline: number | null;
  daysLeft: number | null;
}

/** Une offre est expirée à partir du lendemain de sa date limite. */
export function offerExpiryInfo(
  record: Pick<ApplicationRecord, "notes">,
  now: number = Date.now(),
): OfferExpiryInfo {
  const deadline = extractDeadlineFromNotes(record.notes);
  if (deadline === null) return { expired: false, deadline: null, daysLeft: null };
  const endOfToday = new Date(now);
  endOfToday.setHours(23, 59, 59, 999);
  const daysLeft = Math.ceil((deadline - endOfToday.getTime()) / 86_400_000);
  return { expired: deadline < startOfDay(now), deadline, daysLeft };
}

function startOfDay(value: number): number {
  const date = new Date(value);
  date.setHours(0, 0, 0, 0);
  return date.getTime();
}

/** Garde une seule ligne « Échéance : AAAA-MM-JJ » dans les notes. */
export function writeDeadlineToNotes(notes: string, isoDate: string): string {
  const kept = notes
    .split(/\r?\n/)
    .filter((line) => !DEADLINE_LINE.test(line))
    .join("\n")
    .trim();
  if (!isoDate) return kept;
  const marker = `Échéance : ${isoDate}`;
  return kept ? `${marker}\n${kept}` : marker;
}

/** Liste les dossiers dont la date limite est dépassée. */
export function expiredApplications(
  applications: ApplicationRecord[],
  now: number = Date.now(),
): ApplicationRecord[] {
  return applications.filter((record) => offerExpiryInfo(record, now).expired);
}
