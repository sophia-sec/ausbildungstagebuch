import { createEntry, deleteEntry, listEntries, updateEntry } from "@/lib/nocodb";
import { getProfile } from "@/lib/profile";
import { getWeekRange } from "@/lib/weekly";
import { getWebUntisConfig, WebUntisError, WebUntisSession, type Lesson } from "@/lib/webuntis";
import type { DiaryEntry } from "@/types/entry";

/**
 * Gleicht Berufsschultage aus WebUntis mit dem Tagebuch ab:
 * - Leerer Tag mit Unterricht      -> Eintrag "Berufsschule: ..." wird angelegt.
 * - Unterricht geaendert/entfallen -> automatisch angelegter Eintrag wird angepasst.
 * - Ganzer Tag entfallen           -> automatisch angelegter Eintrag wird geloescht
 *                                     (Tag erscheint wieder als offen).
 * - Von Hand bearbeitete Eintraege und Tage mit eigenen Eintraegen werden NIE angefasst.
 *
 * Automatisch angelegte Eintraege tragen in "Stichpunkte" die Markierung
 * "webuntis:<pruefsumme>". Stimmt die Pruefsumme nicht mehr mit Text+Dauer
 * ueberein, wurde der Eintrag von Hand geaendert und gehoert ab dann dir.
 */

const MARKER = "webuntis:";

// Kuerzel -> lesbarer Name (aus dem frueheren Import-Skript). Ergaenzbar per
// WEBUNTIS_FAECHER="kuerzel=Name;kuerzel2=Name 2" in der .env.
const DEFAULT_SUBJECTS: Record<string, string> = {
  fs01: "Fachstufe 1",
  fs02: "Fachstufe 2",
  "fs02-1": "Fachstufe 2",
  "fs02-2u": "Fachstufe 2 (Übung)",
  fs03: "Fachstufe 3",
  fs04: "Fachstufe 4",
  fs04u: "Fachstufe 4 (Übung)",
  fs05: "Fachstufe 5",
  dd: "Deutsch",
  dwiso: "Wirtschafts- und Sozialkunde",
  deng: "Englisch",
};

function subjectMap(): Record<string, string> {
  const map = { ...DEFAULT_SUBJECTS };
  for (const pair of (process.env.WEBUNTIS_FAECHER ?? "").split(";")) {
    const [code, ...rest] = pair.split("=");
    if (code?.trim() && rest.length) map[code.trim().toLowerCase()] = rest.join("=").trim();
  }
  return map;
}

function subjectName(s: { name: string; longname: string }, map: Record<string, string>): string {
  return map[s.name.toLowerCase()] || s.longname || s.name;
}

function joinAnd(items: string[]): string {
  return items.length <= 1
    ? (items[0] ?? "")
    : `${items.slice(0, -1).join(", ")} und ${items.at(-1)}`;
}

/** Unterrichtszeit in Stunden (ueberlappende Bloecke nur einmal gezaehlt), auf 15 Min gerundet. */
function lessonHours(lessons: Lesson[]): number {
  const sorted = [...lessons].sort((a, b) => a.start - b.start);
  let total = 0;
  let curStart = -1;
  let curEnd = -1;
  for (const l of sorted) {
    if (l.start > curEnd) {
      if (curEnd > curStart) total += curEnd - curStart;
      curStart = l.start;
      curEnd = l.end;
    } else {
      curEnd = Math.max(curEnd, l.end);
    }
  }
  if (curEnd > curStart) total += curEnd - curStart;
  return Math.round((total / 60) * 4) / 4;
}

interface DayPlan {
  text: string;
  hours: number;
}

function planDay(lessons: Lesson[], map: Record<string, string>): DayPlan | null {
  const held = lessons.filter((l) => !l.cancelled).sort((a, b) => a.start - b.start);
  if (held.length === 0) return null;
  const names = (ls: Lesson[]) => [
    ...new Set(ls.flatMap((l) => l.subjects.map((s) => subjectName(s, map))).filter(Boolean)),
  ];

  // Fach -> Themen (Lehrstoff) in Stundenreihenfolge, ohne Dopplungen.
  const topics = new Map<string, string[]>();
  for (const l of held) {
    for (const name of names([l])) {
      const list = topics.get(name) ?? [];
      if (l.topic && !list.includes(l.topic)) list.push(l.topic);
      topics.set(name, list);
    }
  }
  const heldNames = [...topics.keys()];
  const parts = heldNames.map((n) =>
    topics.get(n)!.length ? `${n} (${topics.get(n)!.join("; ")})` : n,
  );
  const dropped = names(lessons.filter((l) => l.cancelled)).filter((n) => !heldNames.includes(n));
  let text =
    `Berufsschule: ${parts.length ? joinAnd(parts) : "Unterricht"}` +
    (dropped.length ? ` (entfallen: ${joinAnd(dropped)})` : "");
  if (text.length > 1900) text = `${text.slice(0, 1897).trimEnd()} …`; // Feldgrenze 2000 Zeichen
  return { text, hours: lessonHours(held) };
}

/**
 * Pruefsumme ueber Text+Dauer (FNV-1a, zweimal 32 Bit). Dient nur dazu, eine
 * Aenderung von Hand zu erkennen - keine Sicherheitsfunktion. Bewusst ohne
 * Node-"crypto", weil instrumentation.ts auch fuer die Edge-Laufzeit gebaut wird.
 */
function signature(text: string, hours: number): string {
  const input = `${text}|${hours}`;
  let a = 0x811c9dc5;
  let b = 0x01000193 ^ input.length;
  for (let i = 0; i < input.length; i++) {
    const c = input.charCodeAt(i);
    a = Math.imul(a ^ c, 0x01000193) >>> 0;
    b = Math.imul(b ^ c, 0x5bd1e995) >>> 0;
  }
  return a.toString(16).padStart(8, "0") + b.toString(16).padStart(8, "0");
}

/** Automatisch angelegt UND seitdem nicht von Hand geaendert? */
function isUntouchedAuto(e: DiaryEntry): boolean {
  const s = e.Stichpunkte ?? "";
  return (
    s.startsWith(MARKER) &&
    s.slice(MARKER.length) === signature(e["Finale Version"], e.Stunden || 0)
  );
}

/** Lokales Datum (Container-Zeitzone Europe/Berlin), nicht UTC. */
function isoOf(d: Date): string {
  const p = (x: number) => String(x).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function addDays(iso: string, n: number): string {
  const d = new Date(`${iso}T00:00:00`);
  d.setDate(d.getDate() + n);
  return isoOf(d);
}

export interface SyncStatus {
  configured: boolean;
  running: boolean;
  lastRun: string | null;
  lastSuccess: string | null;
  error: string | null;
  summary: string | null;
}

const status: SyncStatus = {
  configured: false,
  running: false,
  lastRun: null,
  lastSuccess: null,
  error: null,
  summary: null,
};

export function getSyncStatus(): SyncStatus {
  return { ...status, configured: getWebUntisConfig() !== null };
}

let inflight: Promise<SyncStatus> | null = null;

/** Startet einen Abgleich (laeuft schon einer, wird auf diesen gewartet). */
export function runSchoolSync(): Promise<SyncStatus> {
  inflight ??= doSync().finally(() => {
    inflight = null;
  });
  return inflight;
}

async function doSync(): Promise<SyncStatus> {
  const config = getWebUntisConfig();
  if (!config) {
    status.error =
      "WebUntis ist nicht konfiguriert (WEBUNTIS_SERVER/SCHULE/BENUTZER/PASSWORT in .env).";
    return getSyncStatus();
  }

  status.running = true;
  status.lastRun = new Date().toISOString();
  const session = new WebUntisSession(config);
  const weekErrors: string[] = [];

  try {
    const profile = await getProfile();
    const today = isoOf(new Date());
    const daysBack = Math.min(400, Math.max(7, Number(process.env.WEBUNTIS_TAGE_ZURUECK) || 42));
    let from = addDays(today, -daysBack);
    if (/^\d{4}-\d{2}-\d{2}$/.test(profile.ausbildungsbeginn) && profile.ausbildungsbeginn > from) {
      from = profile.ausbildungsbeginn;
    }

    await session.login();

    // Wochenweise abrufen: ein Fehler (z.B. Woche ausserhalb des Schuljahres)
    // betrifft dann nur diese Woche - deren Tage werden nicht angefasst.
    const lessonsByDate = new Map<string, Lesson[]>();
    const fetchedDates = new Set<string>();
    for (
      let monday = getWeekRange(new Date(`${from}T00:00:00`)).monday;
      monday <= today;
      monday = addDays(monday, 7)
    ) {
      const friday = addDays(monday, 4);
      try {
        const lessons = await session.timetable(monday, friday);
        for (let d = monday; d <= friday; d = addDays(d, 1)) fetchedDates.add(d);
        for (const l of lessons)
          lessonsByDate.set(l.date, [...(lessonsByDate.get(l.date) ?? []), l]);
      } catch (err) {
        weekErrors.push(`${monday}: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
    if (fetchedDates.size === 0)
      throw new WebUntisError(weekErrors[0] ?? "WebUntis lieferte keine Daten.");

    // Lehrstoff nur fuer den abgeglichenen Zeitraum holen (abschaltbar per WEBUNTIS_INHALTE=aus).
    let topicNote = "";
    if (!/^(aus|0|false|nein)$/i.test(process.env.WEBUNTIS_INHALTE?.trim() ?? "")) {
      const inRange = [...lessonsByDate.entries()]
        .filter(([d]) => d >= from && d <= today)
        .flatMap(([, ls]) => ls);
      const found = await session.addTopics(inRange);
      topicNote =
        found === null
          ? " Unterrichtsinhalte: von der Schule nicht freigegeben."
          : ` Unterrichtsinhalte: ${found} Stunde(n) mit Thema.`;
    }

    const map = subjectMap();
    const entries = await listEntries();
    const byDate = new Map<string, DiaryEntry[]>();
    for (const e of entries) byDate.set(e.Datum, [...(byDate.get(e.Datum) ?? []), e]);

    // Sicherheitsnetz: liefert WebUntis im ganzen Zeitraum gar keinen
    // Unterricht (Stoerung, falsches Konto), wird NICHTS geloescht.
    const anyLessons = lessonsByDate.size > 0;
    let created = 0;
    let updated = 0;
    let removed = 0;

    for (const date of [...fetchedDates].sort()) {
      if (date < from || date > today) continue;
      const plan = planDay(lessonsByDate.get(date) ?? [], map);
      const dayEntries = byDate.get(date) ?? [];
      const autos = dayEntries.filter((e) => (e.Stichpunkte ?? "").startsWith(MARKER));
      const own = dayEntries.filter((e) => !(e.Stichpunkte ?? "").startsWith(MARKER));

      if (autos.length === 0) {
        // Nur komplett leere Tage befuellen - eigene Eintraege haben Vorrang.
        if (plan && own.length === 0) {
          await createEntry({
            Datum: date,
            Stichpunkte: MARKER + signature(plan.text, plan.hours),
            "Finale Version": plan.text,
            "Workflow-Status": "berufsschule",
            Häkchen: false,
            Stunden: plan.hours,
          });
          created += 1;
        }
        continue;
      }

      for (const auto of autos.filter(isUntouchedAuto)) {
        if (!plan || own.length > 0) {
          // Unterricht entfallen, oder du hast den Tag inzwischen selbst befuellt.
          if (!plan && !anyLessons) continue;
          await deleteEntry(auto.id);
          removed += 1;
        } else if (auto["Finale Version"] !== plan.text || (auto.Stunden || 0) !== plan.hours) {
          await updateEntry(auto.id, {
            "Finale Version": plan.text,
            Stunden: plan.hours,
            Stichpunkte: MARKER + signature(plan.text, plan.hours),
          });
          updated += 1;
        }
      }
    }

    status.lastSuccess = new Date().toISOString();
    status.error = weekErrors.length
      ? `Einzelne Wochen übersprungen: ${weekErrors.join(" · ")}`
      : null;
    status.summary =
      `${created} angelegt, ${updated} angepasst, ${removed} entfernt` +
      ` (Zeitraum ${from} bis ${today}).` +
      topicNote;
    console.log(`[webuntis] Abgleich OK: ${status.summary}`);
  } catch (err) {
    status.error =
      err instanceof WebUntisError
        ? err.message
        : "Abgleich fehlgeschlagen – Details im Server-Log.";
    console.error("[webuntis] Abgleich fehlgeschlagen:", err);
  } finally {
    await session.logout();
    status.running = false;
  }
  return getSyncStatus();
}
