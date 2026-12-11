import { type DiaryEntry } from "@/types/entry";
import { formatDuration } from "@/lib/duration";

export const WEEKDAY_SHORT = ["Mo", "Di", "Mi", "Do", "Fr"];

// Dauer-Auswahl in 15-Minuten-Schritten, 0 bis 10 Std - deckt den ueblichen
// Bereich ab, ohne die Liste unhandlich lang zu machen.
export const DURATION_OPTIONS = Array.from({ length: 41 }, (_, i) => {
  const minutes = i * 15;
  const hours = minutes / 60;
  return { hours, label: minutes === 0 ? "0 Min" : formatDuration(hours) };
});

export type DayType = "betrieb" | "berufsschule" | "urlaub" | "krank";

// Lokale Sicht auf einen Eintrag: zusaetzlich ein stabiler React-Key, damit eine
// Zeile beim Wechsel von Entwurf (negative Temp-Id) zu gespeichertem Datensatz
// (echte Id) nicht neu aufgebaut wird (sonst schliesst sich z.B. ein offenes Dropdown).
export type DayEntry = DiaryEntry & { _key?: string };

export const DAY_TYPE_LABELS: Record<DayType, string> = {
  betrieb: "Betrieb",
  berufsschule: "Berufsschule",
  urlaub: "Urlaub",
  krank: "Krank",
};

export function dayTypeFor(entries: DiaryEntry[]): DayType {
  if (entries.some((e) => e["Workflow-Status"] === "urlaub")) return "urlaub";
  if (entries.some((e) => e["Workflow-Status"] === "krank")) return "krank";
  if (entries.some((e) => e["Workflow-Status"] === "berufsschule")) return "berufsschule";
  return "betrieb";
}
