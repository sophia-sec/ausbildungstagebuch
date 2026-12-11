import type { DiaryEntry } from "@/types/entry";
import { DEFAULT_REGION, addDaysIso, feiertag, type Region } from "@/lib/holidays";

/**
 * Lueckenpruefung fuer das Berichtsheft: welche Werktage (Mo-Fr, ohne
 * gesetzliche Feiertage des konfigurierten Bundeslands) sind noch nicht (vollstaendig) erfasst?
 * Rein clientseitig nutzbar (keine Server-Imports), wird von Tagesansicht
 * und Wochenuebersicht gemeinsam verwendet, damit beide dasselbe anzeigen.
 */

const ABSENCE_STATUSES = ["urlaub", "krank", "berufsschule"];

export { feiertag };

function toIso(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/** Mo-Fr und kein gesetzlicher Feiertag im Bundesland. */
export function isWorkday(iso: string, region: Region = DEFAULT_REGION): boolean {
  const dow = new Date(`${iso}T00:00:00`).getDay();
  return dow !== 0 && dow !== 6 && !feiertag(iso, region);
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
  region: Region = DEFAULT_REGION,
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
    if (!isWorkday(d, region)) continue;
    const status = dayStatus(byDate.get(d) ?? []);
    if (status !== "ok") out.push({ date: d, status });
  }
  return out;
}
