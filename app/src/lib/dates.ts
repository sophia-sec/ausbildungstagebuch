export function nearestQuarterHour(hours: number): number {
  return Math.round((hours * 60) / 15) / 4;
}

export function roundQuarterH(h: number): number {
  return Math.round(h * 4) / 4;
}

export function isoDate(d: Date): string {
  // Gleicher Grund wie in lib/weekly.ts: kein toISOString(), sonst
  // verschiebt sich das Datum in Zeitzonen vor UTC um einen Tag.
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function addDays(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00`);
  d.setDate(d.getDate() + days);
  return isoDate(d);
}

export function fmtDayFull(iso: string): string {
  return new Date(`${iso}T00:00:00`).toLocaleDateString("de-DE", {
    weekday: "long",
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
}

export function fmtDayShort(iso: string): string {
  return new Date(`${iso}T00:00:00`).toLocaleDateString("de-DE", {
    day: "2-digit",
    month: "short",
  });
}
