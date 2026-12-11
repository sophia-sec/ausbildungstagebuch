import type { DiaryEntry } from "@/types/entry";

export interface WeekRange {
  monday: string; // ISO yyyy-mm-dd
  sunday: string; // ISO yyyy-mm-dd
}

function toIso(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function getWeekRange(date: Date): WeekRange {
  const day = date.getDay();
  const diffToMonday = day === 0 ? -6 : 1 - day;

  const monday = new Date(date);
  monday.setHours(0, 0, 0, 0);
  monday.setDate(monday.getDate() + diffToMonday);

  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);

  return { monday: toIso(monday), sunday: toIso(sunday) };
}

export function isoWeekNumber(date: Date): number {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}

/**
 * Laufende Nummer des Ausbildungsnachweises: die Woche, in der der
 * Ausbildungsbeginn liegt, ist Nr. 1. Ohne (gueltiges) Beginn-Datum oder
 * bei einer Woche VOR dem Beginn gibt es keine Nummer (null).
 */
export function nachweisNummer(
  week: WeekRange,
  ausbildungsbeginn: string | null | undefined,
): number | null {
  if (!ausbildungsbeginn || !/^\d{4}-\d{2}-\d{2}$/.test(ausbildungsbeginn)) return null;
  const start = new Date(`${ausbildungsbeginn}T00:00:00`);
  if (Number.isNaN(start.getTime())) return null;

  const [sy, sm, sd] = getWeekRange(start).monday.split("-").map(Number);
  const [wy, wm, wd] = week.monday.split("-").map(Number);
  const weeks = Math.round((Date.UTC(wy, wm - 1, wd) - Date.UTC(sy, sm - 1, sd)) / (7 * 86400000));
  return weeks < 0 ? null : weeks + 1;
}

export function fmtDateDe(iso: string): string {
  return new Date(`${iso}T00:00:00`).toLocaleDateString("de-DE", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

const WEEKDAY_LABELS = ["Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag"] as const;

export function weekdayBuckets(week: WeekRange): { label: string; dates: string[] }[] {
  const monday = new Date(`${week.monday}T00:00:00`);
  const buckets: { label: string; dates: string[] }[] = WEEKDAY_LABELS.map((label, i) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    return { label, dates: [toIso(d)] };
  });

  // Nur Mo-Fr: eine Samstag/Sonntag-Zeile gibt es bewusst nicht mehr im Nachweis.
  return buckets;
}

export interface WeekStats {
  totalHours: number;
  urlaubTage: number;
  krankTage: number;
}

export function computeWeekStats(entries: DiaryEntry[]): WeekStats {
  let totalHours = 0;
  // Fehltage als Tage zaehlen, nicht als Eintraege (zwei Eintraege am selben
  // Urlaubstag sind trotzdem nur ein Fehltag).
  const urlaub = new Set<string>();
  const krank = new Set<string>();

  for (const e of entries) {
    totalHours += e.Stunden || 0;
    if (e["Workflow-Status"] === "urlaub") urlaub.add(e.Datum);
    if (e["Workflow-Status"] === "krank") krank.add(e.Datum);
  }

  return { totalHours, urlaubTage: urlaub.size, krankTage: krank.size };
}

/** Freitag der Woche (ISO yyyy-mm-dd) - Ende der Arbeitswoche Mo-Fr. */
export function fridayOf(week: WeekRange): string {
  const d = new Date(`${week.monday}T00:00:00`);
  d.setDate(d.getDate() + 4);
  return toIso(d);
}

/** Eintraege der Arbeitswoche (Montag bis Freitag). */
export function entriesForWeek(entries: DiaryEntry[], week: WeekRange): DiaryEntry[] {
  const friday = fridayOf(week);
  return entries.filter((e) => e.Datum >= week.monday && e.Datum <= friday);
}
