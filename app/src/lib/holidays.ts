/**
 * Gesetzliche Feiertage je Bundesland. Rein funktional und ohne Server-Imports,
 * damit Oberfläche, PDF-Erzeugung und Tests dieselbe Logik nutzen.
 *
 * Nicht abgebildet sind Feiertage, die nur in einzelnen Gemeinden gelten
 * (z. B. Mariä Himmelfahrt in Bayern, Fronleichnam in Teilen von Sachsen/Thüringen).
 */

export const REGIONS = {
  BW: "Baden-Württemberg",
  BY: "Bayern",
  BE: "Berlin",
  BB: "Brandenburg",
  HB: "Bremen",
  HH: "Hamburg",
  HE: "Hessen",
  MV: "Mecklenburg-Vorpommern",
  NI: "Niedersachsen",
  NW: "Nordrhein-Westfalen",
  RP: "Rheinland-Pfalz",
  SL: "Saarland",
  SN: "Sachsen",
  ST: "Sachsen-Anhalt",
  SH: "Schleswig-Holstein",
  TH: "Thüringen",
} as const;

export type Region = keyof typeof REGIONS;

/** Voreinstellung, wenn weder Einstellungen noch HOLIDAY_STATE ein Bundesland festlegen. */
export const DEFAULT_REGION: Region = "BB";

export function isRegion(value: unknown): value is Region {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(REGIONS, value);
}

/** Normalisiert Eingaben wie "bb" oder " NW " zu einem gültigen Kürzel (sonst Fallback). */
export function parseRegion(value: unknown, fallback: Region = DEFAULT_REGION): Region {
  const code = typeof value === "string" ? value.trim().toUpperCase() : "";
  return isRegion(code) ? code : fallback;
}

function toIso(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function addDaysIso(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00`);
  d.setDate(d.getDate() + days);
  return toIso(d);
}

/** Ostersonntag (Gauß'sche Osterformel, gregorianisch). */
export function easterSunday(year: number): string {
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

/** Buß- und Bettag: der Mittwoch vor dem 23. November. */
function bussUndBettag(year: number): string {
  const nov23 = new Date(year, 10, 23);
  const back = (nov23.getDay() - 3 + 7) % 7 || 7;
  return addDaysIso(toIso(nov23), -back);
}

const cache = new Map<string, Map<string, string>>();

/** Alle gesetzlichen Feiertage eines Jahres im Bundesland (Datum -> Name). */
export function holidaysOf(year: number, region: Region = DEFAULT_REGION): Map<string, string> {
  const key = `${year}-${region}`;
  const cached = cache.get(key);
  if (cached) return cached;

  const easter = easterSunday(year);
  const map = new Map<string, string>([
    [`${year}-01-01`, "Neujahr"],
    [addDaysIso(easter, -2), "Karfreitag"],
    [addDaysIso(easter, 1), "Ostermontag"],
    [`${year}-05-01`, "Tag der Arbeit"],
    [addDaysIso(easter, 39), "Christi Himmelfahrt"],
    [addDaysIso(easter, 50), "Pfingstmontag"],
    [`${year}-10-03`, "Tag der Deutschen Einheit"],
    [`${year}-12-25`, "1. Weihnachtstag"],
    [`${year}-12-26`, "2. Weihnachtstag"],
  ]);

  const add = (iso: string, name: string, regions: Region[]) => {
    if (regions.includes(region)) map.set(iso, name);
  };
  add(easter, "Ostersonntag", ["BB"]);
  add(addDaysIso(easter, 49), "Pfingstsonntag", ["BB"]);
  add(`${year}-01-06`, "Heilige Drei Könige", ["BW", "BY", "ST"]);
  if (year >= 2019) add(`${year}-03-08`, "Internationaler Frauentag", ["BE"]);
  if (year >= 2023) add(`${year}-03-08`, "Internationaler Frauentag", ["MV"]);
  add(addDaysIso(easter, 60), "Fronleichnam", ["BW", "BY", "HE", "NW", "RP", "SL"]);
  add(`${year}-08-15`, "Mariä Himmelfahrt", ["SL"]);
  if (year >= 2019) add(`${year}-09-20`, "Weltkindertag", ["TH"]);
  add(`${year}-10-31`, "Reformationstag", ["BB", "MV", "SN", "ST", "TH"]);
  if (year >= 2018) add(`${year}-10-31`, "Reformationstag", ["HB", "HH", "NI", "SH"]);
  add(`${year}-11-01`, "Allerheiligen", ["BW", "BY", "NW", "RP", "SL"]);
  add(bussUndBettag(year), "Buß- und Bettag", ["SN"]);

  cache.set(key, map);
  return map;
}

/** Name des Feiertags an diesem Datum (YYYY-MM-DD) im Bundesland, sonst null. */
export function feiertag(iso: string, region: Region = DEFAULT_REGION): string | null {
  const year = Number(iso.slice(0, 4));
  if (!Number.isInteger(year)) return null;
  return holidaysOf(year, region).get(iso) ?? null;
}
