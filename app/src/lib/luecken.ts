import type { DiaryEntry } from "@/types/entry";

/**
 * Lueckenpruefung fuer das Berichtsheft: welche Werktage (Mo-Fr, ohne
 * gesetzliche Feiertage in Brandenburg) sind noch nicht (vollstaendig) erfasst?
 * Rein clientseitig nutzbar (keine Server-Imports), wird von Tagesansicht
 * und Wochenuebersicht gemeinsam verwendet, damit beide dasselbe anzeigen.
 */

const ABSENCE_STATUSES = ["urlaub", "krank", "berufsschule"];

function toIso(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function addDaysIso(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00`);
  d.setDate(d.getDate() + days);
  return toIso(d);
}

/** Ostersonntag (Gauss'sche Osterformel, gregorianisch). */
function easterSunday(year: number): string {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

const holidayCache = new Map<number, Map<string, string>>();

/** Gesetzliche Feiertage in Brandenburg eines Jahres (Datum -> Name). */
function holidaysOf(year: number): Map<string, string> {
  const cached = holidayCache.get(year);
  if (cached) return cached;
  const easter = easterSunday(year);
  const map = new Map<string, string>([
    [`${year}-01-01`, "Neujahr"],
    [addDaysIso(easter, -2), "Karfreitag"],
    [easter, "Ostersonntag"], // Brandenburg
    [addDaysIso(easter, 1), "Ostermontag"],
    [`${year}-05-01`, "Tag der Arbeit"],
    [addDaysIso(easter, 39), "Christi Himmelfahrt"],
    [addDaysIso(easter, 49), "Pfingstsonntag"], // Brandenburg
    [addDaysIso(easter, 50), "Pfingstmontag"],
    [`${year}-10-03`, "Tag der Deutschen Einheit"],
    [`${year}-10-31`, "Reformationstag"], // Brandenburg
    [`${year}-12-25`, "1. Weihnachtstag"],
    [`${year}-12-26`, "2. Weihnachtstag"],
  ]);
  holidayCache.set(year, map);
  return map;
}

/** Name des Feiertags (Brandenburg) an diesem Datum, sonst null. */
export function feiertag(iso: string): string | null {
  const year = Number(iso.slice(0, 4));
  if (!Number.isInteger(year)) return null;
  return holidaysOf(year).get(iso) ?? null;
}

/** Mo-Fr und kein Feiertag in Brandenburg. */
export function isWorkday(iso: string): boolean {
  const dow = new Date(`${iso}T00:00:00`).getDay();
  return dow !== 0 && dow !== 6 && !feiertag(iso);
}

export type DayStatus = "fehlt" | "ohneDauer" | "ok";

/** Erfassungsstand eines einzelnen Tages anhand seiner Eintraege. */
export function dayStatus(dayEntries: DiaryEntry[]): DayStatus {
  const filled = dayEntries.filter(
    (e) =>
      (e["Finale Version"] ?? "").trim() !== "" || ABSENCE_STATUSES.includes(e["Workflow-Status"]),
  );
  if (filled.length === 0) return "fehlt";
  if (filled.some((e) => ABSENCE_STATUSES.includes(e["Workflow-Status"]))) return "ok";
  // Landesspezifischer Feiertag, von Hand als Taetigkeit "Feiertag ..." eingetragen.
  if (filled.some((e) => /^feiertag\b/i.test((e["Finale Version"] ?? "").trim()))) return "ok";
  return filled.every((e) => (e.Stunden || 0) > 0) ? "ok" : "ohneDauer";
}

export interface OpenDay {
  date: string;
  status: Exclude<DayStatus, "ok">;
}

/**
 * Alle offenen Werktage von `start` (Ausbildungsbeginn, sonst erster
 * Eintrag) bis einschliesslich `until` (Standard: gestern - der heutige Tag
 * ist ja noch nicht vorbei). Aelteste zuerst.
 */
export function openDays(
  entries: DiaryEntry[],
  ausbildungsbeginn?: string | null,
  until: string = addDaysIso(toIso(new Date()), -1),
): OpenDay[] {
  const valid = entries.filter((e) => /^\d{4}-\d{2}-\d{2}$/.test(e.Datum));
  const byDate = new Map<string, DiaryEntry[]>();
  for (const e of valid) byDate.set(e.Datum, [...(byDate.get(e.Datum) ?? []), e]);

  let start =
    ausbildungsbeginn && /^\d{4}-\d{2}-\d{2}$/.test(ausbildungsbeginn)
      ? ausbildungsbeginn
      : valid.reduce<string | null>(
          (min, e) => (min === null || e.Datum < min ? e.Datum : min),
          null,
        );
  if (!start) return [];
  // Schutz gegen Tippfehler im Beginn (z.B. Jahr 1900): max. 4 Jahre zurueck.
  const floor = addDaysIso(until, -4 * 366);
  if (start < floor) start = floor;

  const out: OpenDay[] = [];
  for (let d = start; d <= until; d = addDaysIso(d, 1)) {
    if (!isWorkday(d)) continue;
    const status = dayStatus(byDate.get(d) ?? []);
    if (status !== "ok") out.push({ date: d, status });
  }
  return out;
}
