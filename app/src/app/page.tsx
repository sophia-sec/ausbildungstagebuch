"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { signOut, useSession } from "next-auth/react";
import {
  Archive,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Download,
  Eye,
  FileCheck2,
  FileText,
  GraduationCap,
  LogOut,
  Plus,
  Settings,
  Sparkles,
  Trash2,
  UploadCloud,
  UserRound,
} from "lucide-react";
import type { DiaryEntry, DiaryEntryInput } from "@/types/entry";
import type { Profile } from "@/lib/profile";
import { FISI_BAUSTEINE, sanitizeBausteine } from "@/lib/textbausteine";
import {
  Copy as CopyIcon,
  BookmarkPlus as BookmarkPlusIcon,
  History as HistoryIcon,
  Library as LibraryIcon,
  X as CloseIcon,
} from "lucide-react";
import { ChevronUp as MoveUpIcon, ChevronDown as MoveDownIcon } from "lucide-react";
import { getWeekRange, isoWeekNumber, type WeekRange } from "@/lib/weekly";
import { formatDuration } from "@/lib/duration";
import { dayStatus, feiertag, isWorkday, openDays, type OpenDay } from "@/lib/luecken";
import type { WeeklyReview } from "@/lib/weeklyReview";

const navItems = [
  { id: "today", label: "Tagesansicht", icon: CalendarDays },
  { id: "weeks", label: "Wochenübersicht", icon: Archive },
  { id: "settings", label: "Einstellungen", icon: Settings },
] as const;

type ViewId = (typeof navItems)[number]["id"];

const WEEKDAY_SHORT = ["Mo", "Di", "Mi", "Do", "Fr"];

// Dauer-Auswahl in 15-Minuten-Schritten, 0 bis 10 Std - deckt den ueblichen
// Bereich ab, ohne die Liste unhandlich lang zu machen.
const DURATION_OPTIONS = Array.from({ length: 41 }, (_, i) => {
  const minutes = i * 15;
  const hours = minutes / 60;
  return { hours, label: minutes === 0 ? "0 Min" : formatDuration(hours) };
});

function nearestQuarterHour(hours: number): number {
  return Math.round((hours * 60) / 15) / 4;
}

function roundQuarterH(h: number): number {
  return Math.round(h * 4) / 4;
}

function isoDate(d: Date): string {
  // Gleicher Grund wie in lib/weekly.ts: kein toISOString(), sonst
  // verschiebt sich das Datum in Zeitzonen vor UTC um einen Tag.
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function addDays(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00`);
  d.setDate(d.getDate() + days);
  return isoDate(d);
}

function fmtDayFull(iso: string): string {
  return new Date(`${iso}T00:00:00`).toLocaleDateString("de-DE", {
    weekday: "long",
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
}

function fmtDayShort(iso: string): string {
  return new Date(`${iso}T00:00:00`).toLocaleDateString("de-DE", {
    day: "2-digit",
    month: "short",
  });
}

type DayType = "betrieb" | "berufsschule" | "urlaub" | "krank";

// Lokale Sicht auf einen Eintrag: zusaetzlich ein stabiler React-Key, damit eine
// Zeile beim Wechsel von Entwurf (negative Temp-Id) zu gespeichertem Datensatz
// (echte Id) nicht neu aufgebaut wird (sonst schliesst sich z.B. ein offenes Dropdown).
type DayEntry = DiaryEntry & { _key?: string };

const DAY_TYPE_LABELS: Record<DayType, string> = {
  betrieb: "Betrieb",
  berufsschule: "Berufsschule",
  urlaub: "Urlaub",
  krank: "Krank",
};

function dayTypeFor(entries: DiaryEntry[]): DayType {
  if (entries.some((e) => e["Workflow-Status"] === "urlaub")) return "urlaub";
  if (entries.some((e) => e["Workflow-Status"] === "krank")) return "krank";
  if (entries.some((e) => e["Workflow-Status"] === "berufsschule")) return "berufsschule";
  return "betrieb";
}

/* ------------------------------------------------------------------ */
/* Chrome: Logo, Sidebar, MobileNav, PageHeader                        */
/* ------------------------------------------------------------------ */

function Logo({ name }: { name?: string }) {
  const initial = name?.trim().charAt(0).toUpperCase();
  return (
    <div className="flex items-center gap-3">
      <div className="flex size-10 items-center justify-center rounded-xl bg-[#234f45] text-[15px] font-semibold text-white shadow-sm">
        {initial || <GraduationCap className="size-5" strokeWidth={2.2} />}
      </div>
      <div>
        <p className="text-[15px] font-semibold tracking-[-0.02em] text-[#173b34]">
          {name ? name : "Ausbildungsnachweis"}
        </p>
        <p className="text-[11px] text-[#7c918c]">Ausbildungsnachweis</p>
      </div>
    </div>
  );
}

function Sidebar({
  active,
  onNavigate,
  name,
  isOwner,
}: {
  active: ViewId;
  onNavigate: (id: ViewId) => void;
  name?: string;
  isOwner: boolean;
}) {
  return (
    <aside className="hidden w-[252px] shrink-0 flex-col border-r border-[#e3ebe7] bg-[#f8fbfa] px-5 py-6 lg:flex">
      <Logo name={name} />
      {!isOwner && (
        <div className="mt-4 flex items-center gap-2 rounded-lg bg-[#fff6df] px-3 py-2 text-[10px] font-semibold text-[#a3703c]">
          <Eye className="size-3.5" />
          Nur-Lese-Zugriff
        </div>
      )}
      <div className="mt-10">
        <p className="mb-3 px-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#9aada8]">
          Bereich
        </p>
        <nav className="flex flex-col gap-1.5">
          {navItems.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => onNavigate(id)}
              className={`flex items-center gap-3 rounded-xl px-3 py-3 text-left text-[13px] font-medium transition-colors ${
                active === id
                  ? "bg-[#e4f1ed] text-[#1e5549]"
                  : "text-[#71827e] hover:bg-[#eef5f2] hover:text-[#234f45]"
              }`}
            >
              <Icon className="size-[17px]" strokeWidth={1.8} />
              {label}
            </button>
          ))}
        </nav>
      </div>
      <div className="mt-auto flex flex-col gap-3">
        <button
          onClick={() => signOut({ callbackUrl: "/login" })}
          className="flex items-center gap-2 rounded-xl px-3 py-2.5 text-left text-[12px] font-medium text-[#8a9b97] transition-colors hover:bg-[#eef5f2] hover:text-[#234f45]"
        >
          <LogOut className="size-4" strokeWidth={1.8} />
          Abmelden
        </button>
      </div>
    </aside>
  );
}

function MobileNav({ active, onNavigate }: { active: ViewId; onNavigate: (id: ViewId) => void }) {
  return (
    <nav className="fixed inset-x-0 bottom-0 z-20 flex border-t border-[#e3ebe7] bg-white/95 px-2 py-2 backdrop-blur lg:hidden">
      {navItems.map(({ id, label, icon: Icon }) => (
        <button
          key={id}
          onClick={() => onNavigate(id)}
          className={`flex flex-1 flex-col items-center gap-1 rounded-lg py-2 text-[10px] font-medium ${
            active === id ? "text-[#267260]" : "text-[#92a19d]"
          }`}
        >
          <Icon className="size-[18px]" />
          {label}
        </button>
      ))}
    </nav>
  );
}

function PageHeader({
  eyebrow,
  title,
  description,
  saved,
}: {
  eyebrow: string;
  title: string;
  description: string;
  saved?: boolean;
}) {
  return (
    <header className="mb-7 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.15em] text-[#579183]">
          {eyebrow}
        </p>
        <h1 className="text-[28px] font-semibold tracking-[-0.04em] text-[#173b34] sm:text-[32px]">
          {title}
        </h1>
        <p className="mt-1 text-[13px] text-[#81918d]">{description}</p>
      </div>
      {saved !== undefined && (
        <div className="flex items-center gap-2 text-[12px] text-[#7d908a]">
          <div className={`size-2 rounded-full ${saved ? "bg-[#72b9a4]" : "bg-[#e0b25a]"}`} />
          {saved ? "Alles gespeichert" : "Speichert …"}
        </div>
      )}
    </header>
  );
}

/* ------------------------------------------------------------------ */
/* Tagesansicht                                                        */
/* ------------------------------------------------------------------ */

// Auswahl-Panel fuer Textbausteine (vorgefertigte FiSi-Bausteine + eigene).
function BausteinPanel({
  custom,
  onPick,
  onDeleteCustom,
  onClose,
}: {
  custom: string[];
  onPick: (text: string) => void;
  onDeleteCustom: (text: string) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const [cat, setCat] = useState("Alle");
  const q = query.trim().toLowerCase();
  const match = (t: string) => !q || t.toLowerCase().includes(q);
  const customShown = cat === "Alle" || cat === "Eigene" ? custom.filter(match) : [];
  const groups = FISI_BAUSTEINE.filter((g) => cat === "Alle" || g.kategorie === cat)
    .map((g) => ({ kategorie: g.kategorie, items: g.items.filter(match) }))
    .filter((g) => g.items.length > 0);
  const chips = [
    "Alle",
    ...(custom.length > 0 ? ["Eigene"] : []),
    ...FISI_BAUSTEINE.map((g) => g.kategorie),
  ];

  return (
    <div className="mt-3 w-full basis-full rounded-xl border border-[#dfeae5] bg-[#fbfdfc] p-3">
      <div className="flex items-center gap-2">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Textbaustein suchen …"
          className="h-9 flex-1 rounded-lg border border-[#e4ece9] bg-white px-3 text-[12px] text-[#31554c] outline-none focus:border-[#75ae9f]"
        />
        <button
          aria-label="Textbausteine schließen"
          onClick={onClose}
          className="flex size-9 items-center justify-center rounded-lg text-[#9fb5ae] hover:bg-[#e8f4f0] hover:text-[#2d7769]"
        >
          <CloseIcon className="size-4" />
        </button>
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {chips.map((c) => (
          <button
            key={c}
            onClick={() => setCat(c)}
            className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
              cat === c
                ? "bg-[#234f45] text-white"
                : "bg-[#edf3f0] text-[#5f7e75] hover:bg-[#e2efe9]"
            }`}
          >
            {c}
          </button>
        ))}
      </div>
      <div className="mt-3 max-h-72 overflow-y-auto pr-1">
        {customShown.length > 0 && (
          <div className="mb-3">
            <p className="mb-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#9aaaA5]">
              Eigene
            </p>
            {customShown.map((t) => (
              <div key={t} className="flex items-start gap-1">
                <button
                  onClick={() => onPick(t)}
                  className="flex-1 rounded-lg px-2.5 py-1.5 text-left text-[12px] text-[#31554c] hover:bg-[#edf7f3]"
                >
                  {t}
                </button>
                <button
                  aria-label="Eigenen Textbaustein löschen"
                  title="Löschen"
                  onClick={() => onDeleteCustom(t)}
                  className="flex size-7 shrink-0 items-center justify-center rounded-lg text-[#b4c0bc] hover:bg-[#fff2f1] hover:text-[#c47770]"
                >
                  <CloseIcon className="size-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
        {groups.map((g) => (
          <div key={g.kategorie} className="mb-3">
            <p className="mb-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#9aaaA5]">
              {g.kategorie}
            </p>
            {g.items.map((t) => (
              <button
                key={t}
                onClick={() => onPick(t)}
                className="block w-full rounded-lg px-2.5 py-1.5 text-left text-[12px] text-[#31554c] hover:bg-[#edf7f3]"
              >
                {t}
              </button>
            ))}
          </div>
        ))}
        {customShown.length === 0 && groups.length === 0 && (
          <p className="text-[12px] text-[#93a19d]">Kein Textbaustein gefunden.</p>
        )}
      </div>
      <p className="mt-2 text-[10px] text-[#a0ada9]">
        Ein Klick legt eine neue Tätigkeit an. Bitte den Text an das anpassen, was du wirklich
        gemacht hast.
      </p>
    </div>
  );
}

// Immer sichtbare Leiste: wie viele Werktage seit Ausbildungsbeginn noch
// offen sind - mit EINEM Klick zum naechsten offenen Tag.
function OpenDaysBar({
  open,
  selectedDate,
  onOpen,
}: {
  open: OpenDay[];
  selectedDate: string;
  onOpen: (date: string) => void;
}) {
  if (open.length === 0) {
    return (
      <div className="mb-5 flex items-center gap-2 rounded-xl border border-[#d5ebe2] bg-[#f0f9f5] px-4 py-2.5 text-[12px] font-medium text-[#3f8f7a]">
        <Check className="size-4" /> Lückenlos: alle Werktage bis gestern sind erfasst.
      </div>
    );
  }
  const missing = open.filter((d) => d.status === "fehlt").length;
  const noHours = open.length - missing;
  const next = open.find((d) => d.date !== selectedDate);
  const parts = [
    missing > 0 ? `${missing} ohne Eintrag` : null,
    noHours > 0 ? `${noHours} ohne Dauer` : null,
  ].filter(Boolean);

  return (
    <div className="mb-5 flex flex-col gap-2 rounded-xl border border-[#f0d9c2] bg-[#fffaf3] px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-[12px] text-[#a3703c]">
        <strong className="font-semibold">
          {open.length} offene{open.length === 1 ? "r" : ""} Werktag{open.length === 1 ? "" : "e"}
        </strong>{" "}
        bis gestern ({parts.join(", ")})
      </p>
      {next ? (
        <button
          onClick={() => onOpen(next.date)}
          className="flex items-center justify-center gap-1.5 rounded-lg bg-[#c18b34] px-3 py-2 text-[12px] font-semibold text-white transition hover:bg-[#a87628]"
        >
          Nächsten offenen Tag öffnen: {fmtDayShort(next.date)}
          <ChevronRight className="size-4" />
        </button>
      ) : (
        <span className="text-[11px] text-[#a38a6d]">Das ist der letzte offene Tag.</span>
      )}
    </div>
  );
}

function DayView({
  profile,
  initialDate,
  isOwner,
}: {
  profile: Profile | null;
  initialDate?: string | null;
  isOwner: boolean;
}) {
  const [refDate, setRefDate] = useState(initialDate ?? isoDate(new Date()));
  const [entries, setEntriesState] = useState<DayEntry[] | null>(null);
  const [saved, setSaved] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Der Ref ist die synchron aktuelle "Wahrheit" ueber die Eintraege. Wichtig:
  // React fuehrt State-Updater-Funktionen NICHT garantiert sofort aus - wer sich
  // darauf verlaesst, dass ein Wert aus einem Updater gleich danach verfuegbar
  // ist, verliert Speichervorgaenge (genau das war der Fehler bei der zweiten
  // Zeile). Deshalb wird hier erst der Ref gesetzt, dann der State.
  const entriesRef = useRef<DayEntry[] | null>(null);
  // Laufende Anlage-Vorgaenge (Entwurfs-Id -> Promise auf die echte Id) und die
  // Zuordnung Entwurfs-Id -> echte Id, damit schnelle Folge-Aenderungen (z.B.
  // Text und danach sofort Dauer) nicht zu Doppelanlagen oder Datenverlust fuehren.
  const creatingRef = useRef<Map<number, Promise<number | null>>>(new Map());
  const draftToRealRef = useRef<Map<number, number>>(new Map());

  function updateEntries(fn: (cur: DayEntry[]) => DayEntry[]) {
    const next = fn(entriesRef.current ?? []);
    entriesRef.current = next;
    setEntriesState(next);
  }

  const week = useMemo<WeekRange>(() => getWeekRange(new Date(`${refDate}T00:00:00`)), [refDate]);
  const weekDays = useMemo(
    () => WEEKDAY_SHORT.map((short, i) => ({ short, date: addDays(week.monday, i) })),
    [week],
  );
  const [selectedDate, setSelectedDate] = useState(refDate);

  // Sprung von aussen (z.B. "fehlende Tage"-Panel in der Wochenübersicht):
  // Woche + ausgewaehlten Tag auf das Zieldatum setzen.
  useEffect(() => {
    if (initialDate) {
      setRefDate(initialDate);
      setSelectedDate(initialDate);
    }
  }, [initialDate]);

  async function loadAll() {
    setError(null);
    try {
      const res = await fetch("/api/entries");
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Fehler beim Laden.");
      const list = data.entries as DayEntry[];
      entriesRef.current = list;
      setEntriesState(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unbekannter Fehler.");
    }
  }

  useEffect(() => {
    loadAll();
  }, []);

  const dayEntries = useMemo(
    () => (entries ?? []).filter((e) => e.Datum === selectedDate),
    [entries, selectedDate],
  );

  const weekEntries = useMemo(
    () => (entries ?? []).filter((e) => e.Datum >= week.monday && e.Datum <= week.sunday),
    [entries, week],
  );
  const target = profile?.wochenstunden ?? 38.5;
  // Urlaub/Krank/Berufsschule ohne eigene Stundenangabe zaehlen fuer den
  // Fortschritt als volles Tagessoll, sonst wird die Woche nie "fertig".
  const weekHours = weekDays.reduce((sum, { date }) => {
    const list = weekEntries.filter((e) => e.Datum === date);
    const hours = list.reduce((s, e) => s + (e.Stunden || 0), 0);
    const absent = list.some((e) =>
      ["urlaub", "krank", "berufsschule"].includes(e["Workflow-Status"]),
    );
    const holiday = list.length === 0 && !!feiertag(date);
    return sum + (hours === 0 && (absent || holiday) ? roundQuarterH(target / 5) : hours);
  }, 0);
  const percent = Math.min(100, Math.round((weekHours / target) * 100));
  const remaining = Math.max(0, Math.round((target - weekHours) * 10) / 10);

  const [dayType, setDayType] = useState<DayType>("betrieb");
  const [rangeStart, setRangeStart] = useState(selectedDate);
  const [rangeEnd, setRangeEnd] = useState(selectedDate);
  const [fach, setFach] = useState("");
  const [blocking, setBlocking] = useState(false);
  const [blockResult, setBlockResult] = useState<string | null>(null);

  // Beim Wechsel des Tages: Auswahl + Zeitraum-Felder auf den (aus den
  // Eintraegen abgeleiteten) Ist-Zustand dieses Tages zuruecksetzen. Bewusst
  // NICHT von dayEntries abhaengig, sonst wuerde jede Speicherung waehrend
  // der Bearbeitung die manuelle Auswahl wieder ueberschreiben.
  useEffect(() => {
    setDayType(dayTypeFor(dayEntries));
    setRangeStart(selectedDate);
    setRangeEnd(selectedDate);
    setFach("");
    setBlockResult(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedDate]);

  // Legt fuer jeden Tag im gewaehlten Zeitraum (falls noch kein Eintrag
  // existiert) automatisch einen Eintrag mit dem gewaehlten Status an -
  // "blockiert" den Bereich als Urlaub/Krank/Berufsschule, ohne dass man
  // jeden Tag einzeln anlegen muss. Bestehende Eintraege bleiben unberuehrt.
  async function applyDayTypeToRange() {
    if (dayType === "betrieb") return;

    const start = rangeStart <= rangeEnd ? rangeStart : rangeEnd;
    const end = rangeStart <= rangeEnd ? rangeEnd : rangeStart;

    const dates: string[] = [];
    let cursor = start;
    while (cursor <= end && dates.length < 60) {
      dates.push(cursor);
      cursor = addDays(cursor, 1);
    }

    setBlocking(true);
    setError(null);
    setBlockResult(null);
    let created = 0;
    let skipped = 0;
    let failed = 0;

    // Bei Berufsschule steht das Fach vorne im Text, z.B. "Mathematik – Berufsschule".
    const trimmedFach = fach.trim();
    const label =
      dayType === "berufsschule" && trimmedFach
        ? `${trimmedFach} – ${DAY_TYPE_LABELS[dayType]}`
        : DAY_TYPE_LABELS[dayType];

    try {
      for (const date of dates) {
        const onDay = (entriesRef.current ?? []).filter((e) => e.Datum === date);
        // Nur automatisch aus WebUntis angelegte Eintraege duerfen ersetzt werden
        // (z.B. krank an einem Schultag) - eigene Eintraege bleiben unberuehrt.
        const onlyAuto =
          onDay.length > 0 && onDay.every((e) => (e.Stichpunkte ?? "").startsWith("webuntis:"));
        if (onDay.length > 0 && !onlyAuto) {
          skipped += 1;
          continue; // bestehende Eintraege an dem Tag nicht ueberschreiben
        }
        for (const auto of onlyAuto ? onDay : []) {
          await fetch(`/api/entries/${auto.id}`, { method: "DELETE" });
          updateEntries((cur) => cur.filter((e) => e.id !== auto.id));
        }

        const res = await fetch("/api/entries", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            Datum: date,
            Stichpunkte: trimmedFach,
            "Finale Version": label,
            "Workflow-Status": dayType,
            Häkchen: false,
            Stunden: 0,
          } satisfies DiaryEntryInput),
        });
        if (res.ok) {
          const data = await res.json();
          updateEntries((cur) => [...cur, data.entry as DayEntry]);
          created += 1;
        } else {
          failed += 1;
          const data = await res.json().catch(() => ({}));
          console.error("Fehler beim Anlegen fuer", date, data);
        }
      }

      const parts: string[] = [];
      if (created > 0) parts.push(`${created} Tag(e) als "${label}" eingetragen`);
      if (skipped > 0) parts.push(`${skipped} Tag(e) übersprungen (bereits Einträge vorhanden)`);
      if (failed > 0) parts.push(`${failed} Tag(e) fehlgeschlagen (siehe Konsole)`);
      setBlockResult(parts.length > 0 ? parts.join(", ") + "." : "Kein Tag im Zeitraum gefunden.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Fehler beim Markieren des Zeitraums.");
    } finally {
      setBlocking(false);
    }
  }

  // Neue Zeilen (durch "Tätigkeit hinzufügen") bekommen erst eine negative
  // Temp-Id und existieren NUR lokal im Browser - ohne Text in "Finale
  // Version" wuerde NocoDB die Anlage sonst ablehnen (Pflichtfeld). Erst wenn
  // ein Tätigkeitstext vorhanden ist und das Feld verlassen wird, wird der
  // Datensatz wirklich angelegt.
  // Neue Taetigkeiten bekommen als Dauer gleich den Rest bis zum Tagessoll
  // vorgeschlagen - bei nur einer Taetigkeit am Tag ist damit nichts mehr zu tun.
  function remainingForDay(): number {
    const sum = (entriesRef.current ?? [])
      .filter((e) => e.Datum === selectedDate)
      .reduce((s, e) => s + (e.Stunden || 0), 0);
    return Math.min(10, Math.max(0, nearestQuarterHour(dayTarget - sum)));
  }

  function addEntry() {
    const draft: DayEntry = {
      id: -Date.now(),
      _key: `draft-${Date.now()}`,
      Datum: selectedDate,
      Stichpunkte: "",
      "Finale Version": "",
      "Workflow-Status": "neu",
      Häkchen: false,
      Stunden: remainingForDay(),
    };
    updateEntries((cur) => [...cur, draft]);
  }

  // Reihenfolge der Taetigkeiten eines Tages aendern (Hoch/Runter-Pfeile).
  // Die Reihenfolge wird nur ueber die Spalte "Reihenfolge" gespeichert, Text
  // und Stunden bleiben unberuehrt. Mehrere schnelle Klicks werden nacheinander
  // gesendet (Kette), damit der letzte Stand gewinnt.
  const reorderChainRef = useRef<Promise<void>>(Promise.resolve());

  function moveEntry(rawId: number, dir: -1 | 1) {
    if (!isOwner) return;
    const id = resolveId(rawId);
    const cur = entriesRef.current ?? [];
    const idxs: number[] = [];
    cur.forEach((e, i) => {
      if (e.Datum === selectedDate) idxs.push(i);
    });
    const pos = idxs.findIndex((i) => cur[i].id === id);
    const tpos = pos + dir;
    if (pos < 0 || tpos < 0 || tpos >= idxs.length) return;
    // Noch nicht gespeicherte Entwuerfe (negative Id) nicht verschieben.
    if (cur[idxs[pos]].id < 0 || cur[idxs[tpos]].id < 0) return;

    updateEntries((list) => {
      const next = [...list];
      const a = idxs[pos];
      const b = idxs[tpos];
      [next[a], next[b]] = [next[b], next[a]];
      let n = 0;
      return next.map((e) =>
        e.Datum === selectedDate && e.id >= 0 ? { ...e, Reihenfolge: ++n } : e,
      );
    });

    const ids = (entriesRef.current ?? [])
      .filter((e) => e.Datum === selectedDate && e.id >= 0)
      .map((e) => e.id);

    setSaved(false);
    reorderChainRef.current = reorderChainRef.current.then(async () => {
      try {
        const res = await fetch("/api/entries/reorder", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ids }),
        });
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          throw new Error(data.error ?? "Reihenfolge konnte nicht gespeichert werden.");
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : "Unbekannter Fehler.");
        await loadAll();
      } finally {
        setSaved(true);
      }
    });
  }

  // --- Textbausteine, Duplizieren, "Vom letzten Arbeitstag" ------------------
  const [showBausteine, setShowBausteine] = useState(false);
  const [customBausteine, setCustomBausteine] = useState<string[]>([]);
  const [bausteineNote, setBausteineNote] = useState<string | null>(null);
  const draftSeqRef = useRef(0);

  useEffect(() => {
    fetch("/api/bausteine")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d && Array.isArray(d.bausteine)) setCustomBausteine(d.bausteine as string[]);
      })
      .catch(() => {});
  }, []);

  function flash(msg: string) {
    setBausteineNote(msg);
    setTimeout(() => setBausteineNote(null), 3500);
  }

  // Neuer, noch nicht gespeicherter Eintrag (Entwurf) mit Text und Dauer.
  function newDraft(text: string, hours: number): DayEntry {
    // Streng steigend: auch mehrere Entwuerfe im selben Moment bekommen verschiedene Ids.
    const stamp = Math.max(Date.now() * 1000, draftSeqRef.current + 1);
    draftSeqRef.current = stamp;
    return {
      id: -stamp,
      _key: `draft-${stamp}`,
      Datum: selectedDate,
      Stichpunkte: "",
      "Finale Version": text,
      "Workflow-Status": "neu",
      Häkchen: false,
      Stunden: hours,
    };
  }

  // Speichert Entwuerfe sofort, nacheinander (damit die Reihenfolge erhalten bleibt).
  async function saveDrafts(drafts: DayEntry[]) {
    for (const d of drafts) {
      await persist(d.id, { "Finale Version": d["Finale Version"], Stunden: d.Stunden });
    }
  }

  // Schickt die aktuelle Reihenfolge des gewaehlten Tages an den Server.
  function syncOrder() {
    const ids = (entriesRef.current ?? [])
      .filter((e) => e.Datum === selectedDate && e.id >= 0)
      .map((e) => e.id);
    if (ids.length < 2) return;
    reorderChainRef.current = reorderChainRef.current.then(async () => {
      try {
        const res = await fetch("/api/entries/reorder", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ids }),
        });
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          throw new Error(data.error ?? "Reihenfolge konnte nicht gespeichert werden.");
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : "Unbekannter Fehler.");
      }
    });
  }

  function pickBaustein(text: string) {
    if (!isOwner) return;
    const draft = newDraft(text, remainingForDay());
    updateEntries((cur) => [...cur, draft]);
    flash("Tätigkeit angelegt – Text und Dauer bitte anpassen.");
    void saveDrafts([draft]);
  }

  async function duplicateEntry(rawId: number) {
    if (!isOwner) return;
    const src = currentEntry(resolveId(rawId));
    if (!src || !src["Finale Version"].trim()) return;
    const draft = newDraft(src["Finale Version"], src.Stunden || 0);
    // Direkt hinter dem Original einfuegen.
    updateEntries((cur) => {
      const next = [...cur];
      const i = next.findIndex((e) => e.id === src.id);
      next.splice(i < 0 ? next.length : i + 1, 0, draft);
      return next;
    });
    await saveDrafts([draft]);
    syncOrder();
  }

  async function copyFromPreviousDay() {
    if (!isOwner) return;
    const all = entriesRef.current ?? [];
    const statusDays = ["urlaub", "krank", "berufsschule"];
    let cursor = addDays(selectedDate, -1);
    let source: DayEntry[] = [];
    for (let i = 0; i < 21 && source.length === 0; i++) {
      const dow = new Date(`${cursor}T00:00:00`).getDay();
      if (dow !== 0 && dow !== 6) {
        source = all.filter(
          (e) =>
            e.Datum === cursor &&
            !statusDays.includes(e["Workflow-Status"]) &&
            (e["Finale Version"] ?? "").trim() !== "",
        );
      }
      if (source.length === 0) cursor = addDays(cursor, -1);
    }
    if (source.length === 0) {
      setError("Kein früherer Arbeitstag mit Tätigkeiten gefunden.");
      return;
    }
    if (
      dayEntries.length > 0 &&
      !window.confirm(
        "Dieser Tag hat schon Einträge. Die Tätigkeiten vom letzten Arbeitstag trotzdem ergänzen?",
      )
    ) {
      return;
    }
    const drafts = source.map((e) => newDraft(e["Finale Version"], e.Stunden || 0));
    updateEntries((cur) => [...cur, ...drafts]);
    flash(`${drafts.length} Tätigkeit(en) vom ${fmtDayShort(cursor)} übernommen.`);
    await saveDrafts(drafts);
  }

  async function persistBausteine(next: string[]) {
    const clean = sanitizeBausteine(next);
    setCustomBausteine(clean);
    try {
      const res = await fetch("/api/bausteine", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bausteine: clean }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error ?? "Textbausteine konnten nicht gespeichert werden.");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unbekannter Fehler.");
    }
  }

  function saveAsBaustein(text: string) {
    const t = text.replace(/\s+/g, " ").trim();
    if (!t) return;
    if (customBausteine.includes(t)) {
      flash("Steht schon in deinen Textbausteinen.");
      return;
    }
    void persistBausteine([...customBausteine, t]);
    flash("Als Textbaustein gespeichert.");
  }

  function deleteBaustein(text: string) {
    void persistBausteine(customBausteine.filter((t) => t !== text));
  }

  // Entwurfs-Id -> echte Id (falls der Entwurf inzwischen angelegt wurde).
  function resolveId(id: number): number {
    return draftToRealRef.current.get(id) ?? id;
  }

  function currentEntry(id: number): DayEntry | undefined {
    return entriesRef.current?.find((e) => e.id === id);
  }

  // Nur lokal aendern (sofort sichtbar), noch nichts an NocoDB senden.
  function setLocal(rawId: number, patch: Partial<DiaryEntryInput>) {
    const id = resolveId(rawId);
    updateEntries((cur) => cur.map((e) => (e.id === id ? { ...e, ...patch } : e)));
  }

  async function patchRemote(id: number, fields: Partial<DiaryEntryInput>) {
    setSaved(false);
    try {
      const res = await fetch(`/api/entries/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(fields),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error ?? "Speichern fehlgeschlagen.");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unbekannter Fehler.");
    } finally {
      setSaved(true);
    }
  }

  async function createRemote(draft: DayEntry): Promise<number | null> {
    const draftId = draft.id;
    setSaved(false);
    try {
      const { id: _id, _key: _k, ...input } = draft;
      const res = await fetch("/api/entries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input satisfies DiaryEntryInput),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Anlegen fehlgeschlagen.");
      const created = data.entry as DiaryEntry;

      draftToRealRef.current.set(draftId, created.id);
      // Entwurf durch den echten Datensatz ersetzen - dabei die zwischenzeitlich
      // lokal geaenderten Werte und den stabilen Key behalten.
      updateEntries((cur) =>
        cur.map((e) => {
          if (e.id !== draftId) return e;
          const { id: _i, ...localFields } = e;
          return { ...created, ...localFields, id: created.id };
        }),
      );
      return created.id;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unbekannter Fehler.");
      return null;
    } finally {
      creatingRef.current.delete(draftId);
      setSaved(true);
    }
  }

  // Sendet geaenderte Felder an NocoDB. Fuer Entwuerfe: legt den Datensatz an,
  // sobald ein Text da ist; laeuft die Anlage schon, wird abgewartet und danach
  // nachgezogen (statt doppelt anzulegen).
  async function persist(rawId: number, fields: Partial<DiaryEntryInput>) {
    if (!isOwner) return;
    const id = resolveId(rawId);

    if (id >= 0) {
      await patchRemote(id, fields);
      return;
    }

    const inflight = creatingRef.current.get(id);
    if (inflight) {
      const realId = await inflight;
      if (realId !== null) await patchRemote(realId, fields);
      return;
    }

    const draft = currentEntry(id);
    if (!draft || !draft["Finale Version"].trim()) return; // noch kein Text -> nichts anzulegen

    const promise = createRemote(draft);
    creatingRef.current.set(id, promise);
    await promise;
  }

  async function removeEntry(rawId: number) {
    const id = resolveId(rawId);
    const inflight = creatingRef.current.get(id);
    updateEntries((cur) => cur.filter((e) => e.id !== id));

    try {
      if (inflight) {
        // Anlage laeuft noch -> danach den gerade angelegten Datensatz wieder loeschen.
        const realId = await inflight;
        if (realId !== null) {
          updateEntries((cur) => cur.filter((e) => e.id !== realId));
          await fetch(`/api/entries/${realId}`, { method: "DELETE" });
        }
        return;
      }
      if (id < 0) return; // Entwurf, existiert nirgends in NocoDB - nichts zu loeschen.
      await fetch(`/api/entries/${id}`, { method: "DELETE" });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Löschen fehlgeschlagen.");
    }
  }

  async function improveText(rawId: number, text: string) {
    if (!text.trim()) return;
    try {
      const res = await fetch("/api/entries/improve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "KI-Verbesserung nicht verfügbar.");
      setLocal(rawId, { "Finale Version": data.text });
      await persist(rawId, { "Finale Version": data.text });
    } catch (err) {
      setError(err instanceof Error ? err.message : "KI-Verbesserung fehlgeschlagen.");
    }
  }

  const todayTotal = dayEntries.reduce((s, e) => s + (e.Stunden || 0), 0);

  // --- Stundenpruefung: Tagessoll = Wochenstunden / 5, auf 15 Minuten gerundet ---
  const roundQuarter = (h: number) => Math.round(h * 4) / 4;
  const fmtH = (h: number) => String(Math.round(h * 100) / 100).replace(".", ",");
  const dayTarget = roundQuarter((profile?.wochenstunden ?? 38.5) / 5);

  function dayCheck(date: string): { dot: string; title: string; hint: string; tone: string } {
    const list = (entries ?? []).filter((e) => e.Datum === date);
    const neutral = "text-[#93a19d]";
    const holiday = feiertag(date);
    if (list.length === 0 && holiday) {
      return {
        dot: "bg-[#c9d6d2]",
        title: `Feiertag: ${holiday}`,
        hint: `Feiertag: ${holiday} – nichts einzutragen`,
        tone: neutral,
      };
    }
    if (list.length === 0) {
      return {
        dot: "bg-transparent",
        title: "Noch keine Einträge",
        hint: `Tagessoll ${fmtH(dayTarget)} Std`,
        tone: neutral,
      };
    }
    const other = list.find(
      (e) =>
        ["urlaub", "krank", "berufsschule"].includes(e["Workflow-Status"]) ||
        /^feiertag\b/i.test((e["Finale Version"] ?? "").trim()),
    );
    if (other) {
      return {
        dot: "bg-[#9bb0a9]",
        title: other["Finale Version"] || other["Workflow-Status"],
        hint: "",
        tone: neutral,
      };
    }
    const sum = list.reduce((s, e) => s + (e.Stunden || 0), 0);
    const missing = list.filter((e) => !(e.Stunden > 0)).length;
    if (missing > 0) {
      const t = `${missing} ${missing === 1 ? "Tätigkeit" : "Tätigkeiten"} ohne Dauer`;
      return { dot: "bg-amber-400", title: t, hint: t, tone: "text-[#b7791f]" };
    }
    const diff = Math.round((dayTarget - sum) * 100) / 100;
    if (diff === 0) {
      return {
        dot: "bg-emerald-400",
        title: `Tagessoll erreicht (${fmtH(dayTarget)} Std)`,
        hint: `Tagessoll erreicht (${fmtH(dayTarget)} Std)`,
        tone: "text-[#3f8f7a]",
      };
    }
    if (diff > 0) {
      const t = `Noch ${fmtH(diff)} Std bis Tagessoll (${fmtH(dayTarget)} Std)`;
      return { dot: "bg-amber-400", title: t, hint: t, tone: "text-[#b7791f]" };
    }
    const t = `${fmtH(-diff)} Std über Tagessoll (${fmtH(dayTarget)} Std)`;
    return { dot: "bg-rose-400", title: t, hint: t, tone: "text-[#c0564b]" };
  }
  const todayCheck = dayCheck(selectedDate);
  const open = useMemo(
    () => openDays(entries ?? [], profile?.ausbildungsbeginn),
    [entries, profile?.ausbildungsbeginn],
  );
  const todayDow = new Date(`${selectedDate}T00:00:00`).getDay();
  const showTodayHint =
    dayType === "betrieb" && todayDow >= 1 && todayDow <= 5 && todayCheck.hint !== "";

  return (
    <>
      <PageHeader
        eyebrow={fmtDayFull(selectedDate)}
        title="Tagesansicht"
        description="Halte fest, was du heute gelernt und gemacht hast."
        saved={saved}
      />

      {isOwner && entries !== null && (
        <OpenDaysBar
          open={open}
          selectedDate={selectedDate}
          onOpen={(date) => {
            setRefDate(date);
            setSelectedDate(date);
          }}
        />
      )}

      <section className="mb-5 rounded-2xl border border-[#dfeae5] bg-white p-3 shadow-[0_8px_28px_rgba(30,74,62,0.035)] sm:p-4">
        <div className="flex items-center justify-between gap-3">
          <button
            aria-label="Vorherige Woche"
            onClick={() => setRefDate(addDays(week.monday, -7))}
            className="flex size-9 items-center justify-center rounded-lg text-[#6e9188] hover:bg-[#edf7f3]"
          >
            <ChevronLeft className="size-4" />
          </button>
          <div className="flex min-w-0 flex-1 gap-1.5 overflow-x-auto sm:justify-center">
            {weekDays.map((day) => (
              <button
                key={day.date}
                onClick={() => setSelectedDate(day.date)}
                className={`min-w-[72px] rounded-xl px-3 py-2 text-center transition ${
                  selectedDate === day.date
                    ? "bg-[#234f45] text-white shadow-sm"
                    : "text-[#718b84] hover:bg-[#eef7f3]"
                }`}
              >
                <span className="block text-[10px] font-semibold uppercase tracking-[0.1em]">
                  {day.short}
                </span>
                <span className="mt-1 block text-[12px] font-medium">{fmtDayShort(day.date)}</span>
                <span
                  aria-hidden
                  title={dayCheck(day.date).title}
                  className={`mx-auto mt-1 block size-1.5 rounded-full ${dayCheck(day.date).dot}`}
                />
              </button>
            ))}
          </div>
          <button
            aria-label="Nächste Woche"
            onClick={() => setRefDate(addDays(week.monday, 7))}
            className="flex size-9 items-center justify-center rounded-lg text-[#6e9188] hover:bg-[#edf7f3]"
          >
            <ChevronRight className="size-4" />
          </button>
        </div>
        <p className="mt-2 text-center text-[10px] text-[#99aaa5]">
          KW {isoWeekNumber(new Date(`${week.monday}T00:00:00`))} · Klicke einen Tag, um den Eintrag
          zu bearbeiten
        </p>
      </section>

      <section className="mb-5 grid gap-3 lg:grid-cols-[1.2fr_1fr_1fr]">
        <div className="rounded-2xl border border-[#dfeae5] bg-[#eef8f4] p-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#6b9a8e]">
                Dein Ausbildungsprofil
              </p>
              <p className="mt-1 text-[13px] font-semibold text-[#315b50]">
                {profile?.traineeName || "Noch kein Name hinterlegt"} · {profile?.traineeBeruf}
              </p>
            </div>
            <UserRound className="size-5 text-[#579183]" />
          </div>
          <p className="mt-2 text-[11px] text-[#78908a]">{profile?.companyName || "—"}</p>
        </div>
        <div className="rounded-2xl border border-[#dfeae5] bg-white p-4">
          <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#9aaaA5]">
            Heute erfasst als
          </p>
          <div className="relative mt-2">
            <select
              value={dayType}
              onChange={(e) => setDayType(e.target.value as DayType)}
              disabled={!isOwner}
              className="h-9 w-full appearance-none rounded-lg border border-[#dfeae5] bg-[#f7fbf9] px-3 pr-8 text-[12px] font-semibold text-[#39796b] outline-none focus:border-[#75ae9f] disabled:opacity-70"
            >
              <option value="betrieb">Betrieb</option>
              <option value="berufsschule">Berufsschule</option>
              <option value="urlaub">Urlaub</option>
              <option value="krank">Krank</option>
            </select>
            <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 size-3.5 -translate-y-1/2 text-[#9aaea8]" />
          </div>
        </div>
        <div className="rounded-2xl border border-[#dfeae5] bg-white p-4">
          <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#9aaaA5]">
            Gesamt heute
          </p>
          <p className="mt-2 text-[14px] font-semibold text-[#315b50]">
            {formatDuration(todayTotal) || "0 Min"}
          </p>
          {showTodayHint && (
            <p className={`mt-1 text-[11px] font-medium ${todayCheck.tone}`}>{todayCheck.hint}</p>
          )}
        </div>
      </section>

      {isOwner && dayType !== "betrieb" && (
        <section className="mb-5 rounded-2xl border border-[#dfeae5] bg-[#fbfdfc] p-4">
          <p className="text-[12px] font-semibold text-[#31554c]">
            Zeitraum als „
            {dayType === "berufsschule" && fach.trim()
              ? `${fach.trim()} – Berufsschule`
              : DAY_TYPE_LABELS[dayType]}
            “ eintragen
          </p>
          <p className="mt-1 text-[11px] text-[#8a9d97]">
            Legt für jeden Tag im Zeitraum automatisch einen Eintrag an – bestehende Einträge an
            diesen Tagen werden nicht überschrieben.
          </p>
          <div className="mt-3 flex flex-wrap items-end gap-3">
            {dayType === "berufsschule" && (
              <label className="flex flex-col gap-1 text-[10px] font-medium text-[#8a9d97]">
                Fach
                <input
                  type="text"
                  value={fach}
                  onChange={(e) => setFach(e.target.value)}
                  placeholder="z. B. Mathematik"
                  className="h-9 w-40 rounded-lg border border-[#e4ece9] bg-white px-2.5 text-[12px] text-[#31554c] outline-none focus:border-[#75ae9f]"
                />
              </label>
            )}
            <label className="flex flex-col gap-1 text-[10px] font-medium text-[#8a9d97]">
              Von
              <input
                type="date"
                value={rangeStart}
                onChange={(e) => setRangeStart(e.target.value)}
                className="h-9 rounded-lg border border-[#e4ece9] bg-white px-2.5 text-[12px] text-[#31554c] outline-none focus:border-[#75ae9f]"
              />
            </label>
            <label className="flex flex-col gap-1 text-[10px] font-medium text-[#8a9d97]">
              Bis
              <input
                type="date"
                value={rangeEnd}
                onChange={(e) => setRangeEnd(e.target.value)}
                className="h-9 rounded-lg border border-[#e4ece9] bg-white px-2.5 text-[12px] text-[#31554c] outline-none focus:border-[#75ae9f]"
              />
            </label>
            <button
              onClick={applyDayTypeToRange}
              disabled={blocking}
              className="h-9 rounded-lg bg-[#28594d] px-4 text-[12px] font-semibold text-white transition hover:bg-[#1d493e] disabled:opacity-60"
            >
              {blocking ? "Trägt ein …" : "Für Zeitraum übernehmen"}
            </button>
          </div>
          {blockResult && <p className="mt-2.5 text-[11px] text-[#5c7c74]">{blockResult}</p>}
        </section>
      )}

      {error && (
        <div className="mb-5 rounded-xl border border-[#f0d3ce] bg-[#fdf3f1] px-4 py-3 text-[12px] text-[#a3493c]">
          {error}
        </div>
      )}

      <div className="mb-6 grid gap-4 md:grid-cols-[1fr_290px]">
        <section className="rounded-2xl border border-[#dfeae5] bg-white p-5 shadow-[0_8px_28px_rgba(30,74,62,0.045)] sm:p-6">
          <div className="mb-6 flex items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <CalendarDays className="size-[17px] text-[#4c8e80]" />
                <h2 className="text-[15px] font-semibold text-[#244a41]">
                  {fmtDayFull(selectedDate)}
                </h2>
              </div>
            </div>
            <span className="rounded-full bg-[#edf7f3] px-3 py-1.5 text-[11px] font-semibold text-[#438676]">
              {dayEntries.length} {dayEntries.length === 1 ? "Eintrag" : "Einträge"}
            </span>
          </div>

          <div className="hidden grid-cols-[1fr_150px_176px] gap-3 border-b border-[#edf1ef] px-1 pb-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#9aaaA5] sm:grid">
            <span>Tätigkeit</span>
            <span>Dauer</span>
            <span />
          </div>

          <div className="flex flex-col gap-3 pt-3">
            {entries === null && <p className="text-[12px] text-[#93a19d]">Lädt …</p>}
            {entries !== null && dayEntries.length === 0 && (
              <p className="text-[12px] text-[#93a19d]">
                Noch keine Einträge für diesen Tag – leg unten den ersten an.
              </p>
            )}
            {dayEntries.map((entry, index) => (
              <div
                key={entry._key ?? entry.id}
                className="group grid gap-2 rounded-xl border border-[#e6eeeb] bg-[#fcfefd] p-3 sm:grid-cols-[1fr_150px_176px] sm:items-center sm:gap-3 sm:border-0 sm:bg-transparent sm:p-1"
              >
                <div className="relative">
                  <label className="mb-1 block text-[10px] font-medium text-[#a0ada9] sm:sr-only">
                    Tätigkeit {index + 1}
                  </label>
                  {(entry.Stichpunkte ?? "").startsWith("webuntis:") && (
                    <span
                      title="Automatisch aus WebUntis – passt sich bei Ausfall an, solange du den Eintrag nicht änderst."
                      className="pointer-events-none absolute right-2 top-1/2 hidden -translate-y-1/2 rounded bg-[#eef5f2] px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-[#6b9a8e] sm:block"
                    >
                      WebUntis
                    </span>
                  )}
                  <input
                    value={entry["Finale Version"]}
                    onChange={(e) => setLocal(entry.id, { "Finale Version": e.target.value })}
                    onBlur={(e) => persist(entry.id, { "Finale Version": e.target.value })}
                    placeholder="Was hast du heute gemacht?"
                    readOnly={!isOwner}
                    className={`h-11 w-full rounded-lg border border-[#e4ece9] bg-white px-3 ${(entry.Stichpunkte ?? "").startsWith("webuntis:") ? "sm:pr-20" : ""}text-[13px] text-[#31554c] outline-none transition read-only:bg-[#f7fbf9] read-only:text-[#5c7c74] focus:border-[#75ae9f] focus:ring-2 focus:ring-[#dcedE8]`}
                  />
                </div>
                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <Clock3 className="pointer-events-none absolute left-3 top-1/2 z-10 size-4 -translate-y-1/2 text-[#9aaea8]" />
                    <select
                      value={nearestQuarterHour(entry.Stunden)}
                      onChange={(e) => {
                        const hours = parseFloat(e.target.value);
                        setLocal(entry.id, { Stunden: hours });
                        persist(entry.id, { Stunden: hours });
                      }}
                      disabled={!isOwner}
                      className="h-11 w-full appearance-none rounded-lg border border-[#e4ece9] bg-white pl-9 pr-2 text-[12px] text-[#31554c] outline-none transition focus:border-[#75ae9f] focus:ring-2 focus:ring-[#dcedE8] disabled:bg-[#f7fbf9]"
                    >
                      {DURATION_OPTIONS.map((opt) => (
                        <option key={opt.hours} value={opt.hours}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  {isOwner && (
                    <button
                      aria-label="Text mit KI verbessern"
                      onClick={() => improveText(entry.id, entry["Finale Version"])}
                      className="flex size-10 shrink-0 items-center justify-center rounded-lg text-[#65a495] transition hover:bg-[#e8f4f0] hover:text-[#2d7769]"
                    >
                      <Sparkles className="size-[17px]" />
                    </button>
                  )}
                </div>
                {isOwner && (
                  <div className="flex items-center justify-self-end">
                    <button
                      aria-label="Tätigkeit duplizieren"
                      title="Duplizieren"
                      disabled={entry.id < 0 || !entry["Finale Version"].trim()}
                      onClick={() => duplicateEntry(entry.id)}
                      className="flex size-8 items-center justify-center rounded-lg text-[#9fb5ae] transition hover:bg-[#e8f4f0] hover:text-[#2d7769] disabled:cursor-default disabled:opacity-30 disabled:hover:bg-transparent"
                    >
                      <CopyIcon className="size-[15px]" />
                    </button>
                    <button
                      aria-label="Als Textbaustein speichern"
                      title="Als Textbaustein speichern"
                      disabled={!entry["Finale Version"].trim()}
                      onClick={() => saveAsBaustein(entry["Finale Version"])}
                      className="flex size-8 items-center justify-center rounded-lg text-[#9fb5ae] transition hover:bg-[#e8f4f0] hover:text-[#2d7769] disabled:cursor-default disabled:opacity-30 disabled:hover:bg-transparent"
                    >
                      <BookmarkPlusIcon className="size-[15px]" />
                    </button>
                    {dayEntries.length > 1 && (
                      <>
                        <button
                          aria-label="Tätigkeit nach oben"
                          title="Nach oben"
                          disabled={index === 0 || entry.id < 0 || dayEntries[index - 1].id < 0}
                          onClick={() => moveEntry(entry.id, -1)}
                          className="flex size-8 items-center justify-center rounded-lg text-[#9fb5ae] transition hover:bg-[#e8f4f0] hover:text-[#2d7769] disabled:cursor-default disabled:opacity-30 disabled:hover:bg-transparent"
                        >
                          <MoveUpIcon className="size-[16px]" />
                        </button>
                        <button
                          aria-label="Tätigkeit nach unten"
                          title="Nach unten"
                          disabled={
                            index === dayEntries.length - 1 ||
                            entry.id < 0 ||
                            dayEntries[index + 1].id < 0
                          }
                          onClick={() => moveEntry(entry.id, 1)}
                          className="flex size-8 items-center justify-center rounded-lg text-[#9fb5ae] transition hover:bg-[#e8f4f0] hover:text-[#2d7769] disabled:cursor-default disabled:opacity-30 disabled:hover:bg-transparent"
                        >
                          <MoveDownIcon className="size-[16px]" />
                        </button>
                      </>
                    )}
                    <button
                      aria-label="Tätigkeit entfernen"
                      onClick={() => removeEntry(entry.id)}
                      className="flex size-10 items-center justify-center justify-self-end rounded-lg text-[#b4c0bc] transition hover:bg-[#fff2f1] hover:text-[#c47770]"
                    >
                      <Trash2 className="size-[16px]" />
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>

          {isOwner && (
            <div className="mt-5 flex flex-wrap items-center gap-1 border-t border-[#edf1ef] pt-4">
              <button
                onClick={addEntry}
                className="flex items-center gap-2 rounded-lg px-2 py-2 text-[12px] font-semibold text-[#4c8e80] transition hover:bg-[#edf7f3]"
              >
                <Plus className="size-4" /> Tätigkeit hinzufügen
              </button>
              <button
                onClick={() => setShowBausteine((v) => !v)}
                className="flex items-center gap-2 rounded-lg px-2 py-2 text-[12px] font-semibold text-[#4c8e80] transition hover:bg-[#edf7f3]"
              >
                <LibraryIcon className="size-4" /> Textbausteine
              </button>
              <button
                onClick={copyFromPreviousDay}
                className="flex items-center gap-2 rounded-lg px-2 py-2 text-[12px] font-semibold text-[#4c8e80] transition hover:bg-[#edf7f3]"
              >
                <HistoryIcon className="size-4" /> Vom letzten Arbeitstag übernehmen
              </button>
              {bausteineNote && (
                <span className="px-2 text-[11px] text-[#5c7c74]">{bausteineNote}</span>
              )}
              {showBausteine && (
                <BausteinPanel
                  custom={customBausteine}
                  onPick={pickBaustein}
                  onDeleteCustom={deleteBaustein}
                  onClose={() => setShowBausteine(false)}
                />
              )}
            </div>
          )}
        </section>

        <section className="relative overflow-hidden rounded-2xl bg-[#234f45] p-6 text-white shadow-[0_10px_28px_rgba(35,79,69,0.16)]">
          <div className="absolute -right-10 -top-12 size-44 rounded-full border-[20px] border-white/5" />
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#acd4c8]">
            Wochenfortschritt
          </p>
          <div className="mt-5 flex items-center gap-5">
            <div
              className="relative flex size-[106px] shrink-0 items-center justify-center rounded-full"
              style={{
                background: `conic-gradient(#82c7b4 0deg ${percent * 3.6}deg, rgba(255,255,255,0.12) ${percent * 3.6}deg 360deg)`,
              }}
            >
              <div className="flex size-[82px] flex-col items-center justify-center rounded-full bg-[#234f45]">
                <span className="text-[20px] font-semibold">
                  {weekHours.toLocaleString("de-DE", { maximumFractionDigits: 1 })}
                </span>
                <span className="text-[10px] text-[#acd4c8]">von {target} Std</span>
              </div>
            </div>
            <div>
              <p className="text-[12px] leading-5 text-[#c6dfd8]">
                {remaining === 0 ? "Wochenziel erreicht!" : "Fast geschafft!"}
              </p>
              <p className="mt-1 text-[11px] leading-4 text-[#9fc9bd]">
                {remaining === 0
                  ? "Alle Stunden für diese Woche erfasst."
                  : `Noch ${remaining} Stunden bis zum Wochenziel.`}
              </p>
            </div>
          </div>
          <div className="mt-6 flex items-center justify-between border-t border-white/10 pt-4 text-[11px] text-[#acd4c8]">
            <span>{percent} % erfasst</span>
            <span>KW {isoWeekNumber(new Date(`${week.monday}T00:00:00`))}</span>
          </div>
        </section>
      </div>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Offene Tage (Luecken seit Ausbildungsbeginn)                        */
/* ------------------------------------------------------------------ */

function GapsPanel({
  open,
  onJumpToDay,
}: {
  open: OpenDay[];
  onJumpToDay: (date: string) => void;
}) {
  if (open.length === 0) return null;

  const shown = open.slice(0, 40);
  const hiddenCount = open.length - shown.length;

  return (
    <section className="mb-5 rounded-2xl border border-[#f0d9c2] bg-[#fffaf3] p-4">
      <p className="text-[12px] font-semibold text-[#a3703c]">
        {open.length} offene{open.length === 1 ? "r" : ""} Werktag{open.length === 1 ? "" : "e"} bis
        gestern
      </p>
      <p className="mt-1 text-[11px] text-[#a38a6d]">
        Werktage (Mo–Fr, ohne Feiertage in Brandenburg) ohne Eintrag oder mit Tätigkeiten ohne
        Dauer. Zum Nachtragen anklicken.
      </p>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {shown.map((d) => (
          <button
            key={d.date}
            onClick={() => onJumpToDay(d.date)}
            title={d.status === "fehlt" ? "Kein Eintrag" : "Tätigkeit ohne Dauer"}
            className={`rounded-full border px-2.5 py-1 text-[11px] font-medium hover:bg-[#fdf3ea] ${
              d.status === "fehlt"
                ? "border-[#f0d9c2] bg-white text-[#a3703c]"
                : "border-dashed border-[#e3c9a6] bg-[#fffdf9] text-[#b38a57]"
            }`}
          >
            {fmtDayShort(d.date)}
            {d.status === "ohneDauer" ? " · Dauer" : ""}
          </button>
        ))}
      </div>
      {hiddenCount > 0 && (
        <p className="mt-2 text-[10px] text-[#b3987a]">
          + {hiddenCount} weitere offene Tage – nach dem Nachtragen erscheinen sie hier.
        </p>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Wochenübersicht                                                     */
/* ------------------------------------------------------------------ */

interface WeekSummary {
  monday: string;
  weekNumber: number;
  hours: number;
  /** Erfasste / zu erfassende Werktage (bis heute). */
  daysDone: number;
  daysDue: number;
}

const REVIEW_BADGE: Record<string, { label: string; cls: string }> = {
  freigegeben: { label: "freigegeben", cls: "bg-[#e9f5f0] text-[#4b907e]" },
  abgelehnt: { label: "überarbeiten", cls: "bg-[#fdf0ee] text-[#b4574a]" },
};

function WeeksView({
  onJumpToDay,
  isOwner,
  isReader,
  profile,
}: {
  onJumpToDay: (date: string) => void;
  isOwner: boolean;
  isReader: boolean;
  profile: Profile | null;
}) {
  const [entries, setEntries] = useState<DiaryEntry[] | null>(null);
  const [signed, setSigned] = useState<Set<string> | null>(null);
  const [reviews, setReviews] = useState<Map<string, WeeklyReview>>(new Map());
  const [uploadingWeek, setUploadingWeek] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    setError(null);
    try {
      const res = await fetch("/api/entries");
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Fehler beim Laden.");
      setEntries(data.entries as DiaryEntry[]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unbekannter Fehler.");
    }
    try {
      const res = await fetch("/api/weekly/status");
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Status konnte nicht geladen werden.");
      setSigned(new Set(data.signed as string[]));
      setReviews(new Map((data.reviews as WeeklyReview[]).map((r) => [r.week, r])));
    } catch {
      setSigned(new Set()); // Status unbekannt -> alles als "offen" zeigen, kein harter Fehler
    }
  }

  useEffect(() => {
    load();
  }, []);

  const open = useMemo(
    () => openDays(entries ?? [], profile?.ausbildungsbeginn),
    [entries, profile?.ausbildungsbeginn],
  );

  // ALLE Wochen vom Ausbildungsbeginn (bzw. ersten Eintrag) bis heute - auch
  // komplett leere, sonst fallen vergessene Wochen gar nicht auf.
  const weeks = useMemo<WeekSummary[]>(() => {
    if (!entries) return [];
    const valid = entries.filter((e) => /^\d{4}-\d{2}-\d{2}$/.test(e.Datum));
    const beginn = profile?.ausbildungsbeginn;
    const first =
      beginn && /^\d{4}-\d{2}-\d{2}$/.test(beginn)
        ? beginn
        : valid.reduce<string | null>((m, e) => (m === null || e.Datum < m ? e.Datum : m), null);
    if (!first) return [];

    const today = isoDate(new Date());
    const byDate = new Map<string, DiaryEntry[]>();
    for (const e of valid) byDate.set(e.Datum, [...(byDate.get(e.Datum) ?? []), e]);

    const out: WeekSummary[] = [];
    let monday = getWeekRange(new Date(`${today}T00:00:00`)).monday;
    const firstMonday = getWeekRange(new Date(`${first}T00:00:00`)).monday;
    while (monday >= firstMonday && out.length < 160) {
      let hours = 0;
      let daysDone = 0;
      let daysDue = 0;
      for (let i = 0; i < 5; i++) {
        const d = addDays(monday, i);
        const list = byDate.get(d) ?? [];
        hours += list.reduce((s, e) => s + (e.Stunden || 0), 0);
        if (d > today || d < first || !isWorkday(d)) continue;
        daysDue += 1;
        if (dayStatus(list) === "ok") daysDone += 1;
      }
      out.push({
        monday,
        weekNumber: isoWeekNumber(new Date(`${monday}T00:00:00`)),
        hours,
        daysDone,
        daysDue,
      });
      monday = addDays(monday, -7);
    }
    return out;
  }, [entries, profile?.ausbildungsbeginn]);

  async function handleUpload(monday: string, file: File) {
    setUploadingWeek(monday);
    setError(null);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch(`/api/weekly/signed?date=${monday}`, {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Upload fehlgeschlagen.");
      setSigned((cur) => new Set([...(cur ?? []), monday]));
      if (data.review) setReviews((cur) => new Map(cur).set(monday, data.review as WeeklyReview));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unbekannter Fehler beim Upload.");
    } finally {
      setUploadingWeek(null);
    }
  }

  // Ausbilder/in (READER_EMAILS): Woche freigeben oder mit Feedback zurueckgeben.
  async function review(monday: string, action: "approve" | "reject") {
    let feedback = "";
    if (action === "reject") {
      feedback = window.prompt("Was soll überarbeitet werden?")?.trim() ?? "";
      if (!feedback) return;
    }
    setError(null);
    try {
      const res = await fetch(`/api/weekly/review?date=${monday}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, feedback }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Freigabe fehlgeschlagen.");
      setReviews((cur) => new Map(cur).set(monday, data.review as WeeklyReview));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unbekannter Fehler.");
    }
  }

  return (
    <>
      <PageHeader
        eyebrow="Dein Verlauf"
        title="Wochenübersicht"
        description="Alle Wochen seit Ausbildungsbeginn – Lücken, Unterschriften und Freigaben auf einen Blick."
      />

      {error && (
        <div className="mb-5 rounded-xl border border-[#f0d3ce] bg-[#fdf3f1] px-4 py-3 text-[12px] text-[#a3493c]">
          {error}
        </div>
      )}

      {isOwner && entries && <GapsPanel open={open} onJumpToDay={onJumpToDay} />}

      <section className="rounded-2xl border border-[#dfeae5] bg-white shadow-[0_8px_28px_rgba(30,74,62,0.045)]">
        <div className="flex flex-col gap-3 border-b border-[#edf1ef] p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <div>
            <h2 className="text-[15px] font-semibold text-[#244a41]">Berichtshefte</h2>
            <p className="mt-1 text-[12px] text-[#91a09c]">
              {profile?.ausbildungsbeginn
                ? "Seit Ausbildungsbeginn"
                : "Seit deinem ersten Eintrag – Ausbildungsbeginn in den Einstellungen eintragen, damit nichts fehlt"}
            </p>
          </div>
        </div>
        <div className="divide-y divide-[#edf1ef]">
          {entries === null && <p className="px-6 py-6 text-[12px] text-[#93a19d]">Lädt …</p>}
          {entries !== null && weeks.length === 0 && (
            <p className="px-6 py-6 text-[12px] text-[#93a19d]">
              Noch keine Wochen mit Einträgen vorhanden.
            </p>
          )}
          {weeks.map((week) => {
            const isSigned = signed?.has(week.monday) ?? false;
            const rev = reviews.get(week.monday);
            const badge = rev ? REVIEW_BADGE[rev.status] : undefined;
            const complete = week.daysDone === week.daysDue;
            return (
              <div key={week.monday} className="flex flex-col gap-3 px-5 py-4 sm:px-6">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <div
                      className={`flex size-9 shrink-0 items-center justify-center rounded-lg ${
                        isSigned ? "bg-[#e9f5f0] text-[#4b9783]" : "bg-[#fff6df] text-[#c18b34]"
                      }`}
                    >
                      <FileText className="size-[17px]" />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-[13px] font-medium text-[#365b52]">
                        KW {week.weekNumber} · {fmtDayShort(week.monday)} –{" "}
                        {fmtDayShort(addDays(week.monday, 4))}
                      </p>
                      <p className="mt-1 text-[11px] text-[#99a6a2]">
                        {formatDuration(week.hours) || "0 Min"}
                        {week.daysDue > 0 && (
                          <>
                            {" · "}
                            {complete ? (
                              <span className="text-[#3f8f7a]">alle Tage erfasst</span>
                            ) : isOwner ? (
                              <button
                                onClick={() => {
                                  const gap = open.find(
                                    (d) =>
                                      d.date >= week.monday && d.date <= addDays(week.monday, 4),
                                  );
                                  onJumpToDay(gap?.date ?? week.monday);
                                }}
                                className="font-medium text-[#b7791f] underline decoration-dotted underline-offset-2"
                              >
                                {week.daysDone}/{week.daysDue} Tage erfasst – nachtragen
                              </button>
                            ) : (
                              <span className="text-[#b7791f]">
                                {week.daysDone}/{week.daysDue} Tage erfasst
                              </span>
                            )}
                          </>
                        )}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 sm:justify-end">
                    {badge && (
                      <span
                        className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${badge.cls}`}
                      >
                        {badge.label}
                      </span>
                    )}
                    <span
                      className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${
                        isSigned ? "bg-[#e9f5f0] text-[#4b907e]" : "bg-[#fff6df] text-[#b6802c]"
                      }`}
                    >
                      {signed === null
                        ? "prüft …"
                        : isSigned
                          ? "unterschrieben"
                          : "nicht unterschrieben"}
                    </span>
                    <a
                      href={`/api/weekly/pdf?date=${week.monday}`}
                      download
                      className="rounded-lg p-2 text-[#91a39d] hover:bg-[#eff6f3] hover:text-[#39796b]"
                      aria-label="PDF herunterladen"
                      title="PDF herunterladen"
                    >
                      <Download className="size-[16px]" />
                    </a>
                    {isSigned && (
                      <a
                        href={`/api/weekly/signed?date=${week.monday}&download=1`}
                        className="rounded-lg p-2 text-[#91a39d] hover:bg-[#eff6f3] hover:text-[#39796b]"
                        aria-label="Unterschriebene Version herunterladen"
                        title="Unterschriebene Version herunterladen"
                      >
                        <FileCheck2 className="size-[16px]" />
                      </a>
                    )}
                    {isReader && (
                      <>
                        <button
                          onClick={() => review(week.monday, "approve")}
                          className="rounded-lg border border-[#cfe5dc] px-2.5 py-1.5 text-[11px] font-semibold text-[#3f8f7a] hover:bg-[#eef8f4]"
                        >
                          Freigeben
                        </button>
                        <button
                          onClick={() => review(week.monday, "reject")}
                          className="rounded-lg border border-[#f0d3ce] px-2.5 py-1.5 text-[11px] font-semibold text-[#b4574a] hover:bg-[#fdf3f1]"
                        >
                          Zurückgeben
                        </button>
                      </>
                    )}
                    {isOwner && (
                      <label
                        className="flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-dashed border-[#9bc3b7] bg-[#f4faf7] px-2.5 py-2 text-[11px] font-semibold text-[#4e8c7d] hover:bg-[#e9f5f0]"
                        aria-label="Unterschriebene Version hochladen"
                      >
                        <UploadCloud className="size-4" />
                        {uploadingWeek === week.monday ? "…" : "Upload"}
                        <input
                          type="file"
                          accept="application/pdf"
                          className="hidden"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) handleUpload(week.monday, file);
                            e.target.value = "";
                          }}
                        />
                      </label>
                    )}
                  </div>
                </div>
                {rev?.status === "abgelehnt" && rev.feedback && (
                  <p className="rounded-lg bg-[#fdf3f1] px-3 py-2 text-[11px] text-[#a3493c]">
                    <strong className="font-semibold">Feedback:</strong> {rev.feedback}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {isOwner && (
        <div className="mt-5 flex gap-3 rounded-xl border border-[#e4ebe8] bg-[#f8fbfa] p-4 text-[11px] text-[#84938f]">
          <UploadCloud className="mt-0.5 size-4 shrink-0 text-[#72a99b]" />
          <p>
            <strong className="font-semibold text-[#54756d]">Unterschriebene Version?</strong> Lad
            die PDF-Datei über „Upload“ hoch. Sie wird der jeweiligen Woche zugeordnet und die Woche
            als freigegeben markiert.
          </p>
        </div>
      )}
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Einstellungen                                                       */
/* ------------------------------------------------------------------ */

interface SyncStatus {
  configured: boolean;
  running: boolean;
  lastRun: string | null;
  lastSuccess: string | null;
  error: string | null;
  summary: string | null;
}

function fmtTime(iso: string | null): string {
  return iso
    ? new Date(iso).toLocaleString("de-DE", {
        day: "2-digit",
        month: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "noch nie";
}

// Berufsschultage aus WebUntis: Status des automatischen Abgleichs + Sofort-Knopf.
function WebUntisCard() {
  const [status, setStatus] = useState<SyncStatus | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch("/api/schule/sync")
      .then((r) => r.json())
      .then((d) => setStatus(d.status ?? null))
      .catch(() => setStatus(null));
  }, []);

  async function runNow() {
    setBusy(true);
    try {
      const res = await fetch("/api/schule/sync", { method: "POST" });
      const data = await res.json();
      setStatus(data.status ?? null);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-2xl border border-[#e2ebe7] bg-white p-5">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-[13px] font-semibold text-[#365b52]">Berufsschule (WebUntis)</h3>
        {status?.configured && (
          <button
            onClick={runNow}
            disabled={busy || status.running}
            className="rounded-lg border border-[#dcebe5] px-3 py-1.5 text-[11px] font-semibold text-[#39796b] hover:bg-[#f4f9f7] disabled:opacity-60"
          >
            {busy || status.running ? "Gleicht ab …" : "Jetzt abgleichen"}
          </button>
        )}
      </div>
      {status === null && <p className="mt-3 text-[11px] text-[#93a19d]">Lädt …</p>}
      {status && !status.configured && (
        <p className="mt-3 text-[11px] leading-4 text-[#93a19d]">
          Nicht eingerichtet. WEBUNTIS_SERVER, WEBUNTIS_SCHULE, WEBUNTIS_BENUTZER und
          WEBUNTIS_PASSWORT in der .env eintragen und neu starten – danach werden leere Schultage
          automatisch befüllt.
        </p>
      )}
      {status?.configured && (
        <div className="mt-3 flex flex-col gap-1.5 text-[11px] leading-4">
          <p className="text-[#93a19d]">
            Leere Schultage werden automatisch eingetragen und bei Ausfall angepasst. Einträge, die
            du selbst änderst, bleiben unangetastet.
          </p>
          <p className="text-[#365b52]">Letzter Erfolg: {fmtTime(status.lastSuccess)}</p>
          {status.summary && <p className="text-[#5c7c74]">{status.summary}</p>}
          {status.error && <p className="text-[#a3493c]">{status.error}</p>}
        </div>
      )}
    </div>
  );
}

function SettingsView({
  profile,
  onSaved,
  isOwner,
}: {
  profile: Profile | null;
  onSaved: (p: Profile) => void;
  isOwner: boolean;
}) {
  const [form, setForm] = useState<Profile | null>(profile);
  const [saving, setSaving] = useState(false);
  const [savedFlag, setSavedFlag] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [healthChecks, setHealthChecks] = useState<
    { id: string; label: string; ok: boolean; detail?: string }[] | null
  >(null);
  const [checking, setChecking] = useState(false);

  useEffect(() => setForm(profile), [profile]);

  async function runHealthCheck() {
    setChecking(true);
    try {
      const res = await fetch("/api/health/nocodb");
      const data = await res.json();
      setHealthChecks(data.checks ?? []);
    } catch {
      setHealthChecks([
        { id: "network", label: "Anfrage an die App", ok: false, detail: "Netzwerkfehler." },
      ]);
    } finally {
      setChecking(false);
    }
  }

  async function handleSave() {
    if (!form) return;
    setSaving(true);
    setSavedFlag(false);
    setSaveError(null);
    try {
      const res = await fetch("/api/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Speichern fehlgeschlagen.");
      onSaved(data.profile as Profile);
      setSavedFlag(true);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Speichern fehlgeschlagen.");
    } finally {
      setSaving(false);
    }
  }

  if (!form) {
    return (
      <>
        <PageHeader
          eyebrow="Dein Profil"
          title="Einstellungen"
          description="Passe dein Ausbildungstagebuch an deine Ausbildung an."
        />
        <p className="text-[12px] text-[#93a19d]">Lädt …</p>
      </>
    );
  }

  return (
    <>
      <PageHeader
        eyebrow="Dein Profil"
        title="Einstellungen"
        description="Passe dein Ausbildungstagebuch an deine Ausbildung an."
      />

      <div className="grid gap-5 lg:grid-cols-[1fr_290px]">
        <section className="rounded-2xl border border-[#dfeae5] bg-white p-5 shadow-[0_8px_28px_rgba(30,74,62,0.045)] sm:p-6">
          <div className="flex items-center gap-3 border-b border-[#edf1ef] pb-5">
            <div className="flex size-10 items-center justify-center rounded-xl bg-[#e9f5f0] text-[#438b7b]">
              <UserRound className="size-[18px]" />
            </div>
            <div>
              <h2 className="text-[15px] font-semibold text-[#244a41]">Persönliche Angaben</h2>
              <p className="mt-1 text-[12px] text-[#95a49f]">
                Diese Angaben erscheinen auf deinem Berichtsheft.
              </p>
            </div>
          </div>

          <div className="grid gap-5 pt-6 sm:grid-cols-2">
            <label className="flex flex-col gap-2 text-[11px] font-semibold text-[#638078] sm:col-span-2">
              Vollständiger Name
              <input
                value={form.traineeName}
                onChange={(e) => setForm({ ...form, traineeName: e.target.value })}
                disabled={!isOwner}
                className="h-11 rounded-lg border border-[#e2ebe7] px-3 text-[13px] font-normal text-[#31554c] outline-none focus:border-[#75ae9f] focus:ring-2 focus:ring-[#dcedE8] disabled:bg-[#f7fbf9]"
              />
            </label>
            <label className="flex flex-col gap-2 text-[11px] font-semibold text-[#638078] sm:col-span-2">
              Ausbildungsbetrieb
              <input
                value={form.companyName}
                onChange={(e) => setForm({ ...form, companyName: e.target.value })}
                disabled={!isOwner}
                className="h-11 rounded-lg border border-[#e2ebe7] px-3 text-[13px] font-normal text-[#31554c] outline-none focus:border-[#75ae9f] focus:ring-2 focus:ring-[#dcedE8] disabled:bg-[#f7fbf9]"
              />
            </label>
            <label className="flex flex-col gap-2 text-[11px] font-semibold text-[#638078]">
              Ausbildungsberuf
              <input
                value={form.traineeBeruf}
                onChange={(e) => setForm({ ...form, traineeBeruf: e.target.value })}
                disabled={!isOwner}
                className="h-11 rounded-lg border border-[#e2ebe7] px-3 text-[13px] font-normal text-[#31554c] outline-none focus:border-[#75ae9f] focus:ring-2 focus:ring-[#dcedE8] disabled:bg-[#f7fbf9]"
              />
            </label>
            <label className="flex flex-col gap-2 text-[11px] font-semibold text-[#638078]">
              Ausbildungsjahr
              <div className="relative">
                <select
                  value={form.ausbildungsjahr}
                  onChange={(e) => setForm({ ...form, ausbildungsjahr: e.target.value })}
                  disabled={!isOwner}
                  className="h-11 w-full appearance-none rounded-lg border border-[#e2ebe7] bg-white px-3 text-[13px] font-normal text-[#31554c] outline-none focus:border-[#75ae9f] disabled:bg-[#f7fbf9]"
                >
                  <option value="1">1. Ausbildungsjahr</option>
                  <option value="2">2. Ausbildungsjahr</option>
                  <option value="3">3. Ausbildungsjahr</option>
                  <option value="4">4. Ausbildungsjahr</option>
                </select>
                <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-[#91a39d]" />
              </div>
            </label>
            <label className="flex flex-col gap-2 text-[11px] font-semibold text-[#638078]">
              <span>
                Ausbildungsbeginn{" "}
                <span className="font-normal text-[#93a19d]">
                  (ab hier wird auf Lücken geprüft)
                </span>
              </span>
              <input
                type="date"
                value={form.ausbildungsbeginn ?? ""}
                onChange={(e) => setForm({ ...form, ausbildungsbeginn: e.target.value })}
                disabled={!isOwner}
                className="h-11 rounded-lg border border-[#e2ebe7] px-3 text-[13px] font-normal text-[#31554c] outline-none focus:border-[#75ae9f] focus:ring-2 focus:ring-[#dcedE8] disabled:bg-[#f7fbf9]"
              />
            </label>
          </div>

          <div className="mt-7 border-t border-[#edf1ef] pt-6">
            <h3 className="text-[13px] font-semibold text-[#31584e]">Wochenstunden</h3>
            <p className="mt-1 text-[12px] text-[#93a19d]">
              Deine regelmäßige Arbeitszeit pro Woche
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              {[38.5, 40, 35].map((value) => (
                <button
                  key={value}
                  onClick={() => setForm({ ...form, wochenstunden: value })}
                  disabled={!isOwner}
                  className={`rounded-lg border px-4 py-2 text-[12px] font-semibold disabled:opacity-60 ${
                    form.wochenstunden === value
                      ? "border-[#67a997] bg-[#eaf5f1] text-[#347466]"
                      : "border-[#e1ebe7] text-[#82938d] hover:bg-[#f4f9f7]"
                  }`}
                >
                  {value.toLocaleString("de-DE")} Std
                </button>
              ))}
              <label className="flex items-center gap-2">
                <input
                  type="number"
                  step={0.5}
                  min={1}
                  value={form.wochenstunden}
                  onChange={(e) =>
                    setForm({ ...form, wochenstunden: parseFloat(e.target.value) || 0 })
                  }
                  disabled={!isOwner}
                  className="h-9 w-24 rounded-lg border border-[#e1ebe7] px-3 text-[12px] text-[#31554c] outline-none focus:border-[#75ae9f] disabled:bg-[#f7fbf9]"
                />
                <span className="text-[11px] text-[#94a39e]">individuell</span>
              </label>
            </div>
          </div>

          {isOwner && (
            <div className="mt-7 flex items-center justify-end gap-3 border-t border-[#edf1ef] pt-5">
              {savedFlag && <span className="text-[11px] text-[#569282]">Gespeichert ✓</span>}
              {saveError && <span className="text-[11px] text-[#a3493c]">{saveError}</span>}
              <button
                onClick={handleSave}
                disabled={saving}
                className="rounded-lg bg-[#28594d] px-5 py-2.5 text-[12px] font-semibold text-white transition hover:bg-[#1d493e] disabled:opacity-60"
              >
                {saving ? "Speichert …" : "Änderungen speichern"}
              </button>
            </div>
          )}
        </section>

        <aside className="flex h-fit flex-col gap-4">
          <div className="rounded-2xl border border-[#e2ebe7] bg-[#f7fbf9] p-5">
            <div className="mb-4 flex size-9 items-center justify-center rounded-lg bg-white text-[#4b8c7d]">
              <Settings className="size-[17px]" />
            </div>
            <h3 className="text-[13px] font-semibold text-[#365b52]">Deine Daten</h3>
            <p className="mt-2 text-[12px] leading-5 text-[#84958f]">
              Deine Einstellungen werden in NocoDB gespeichert und für deine nächsten Berichtshefte
              verwendet.
            </p>
            <div className="mt-5 flex items-center gap-2 text-[11px] font-medium text-[#569282]">
              <Check className="size-4" /> Sicher gespeichert
            </div>
          </div>

          {isOwner && <WebUntisCard />}

          {isOwner && (
            <div className="rounded-2xl border border-[#e2ebe7] bg-white p-5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[13px] font-semibold text-[#365b52]">NocoDB-Status</h3>
                <button
                  onClick={runHealthCheck}
                  disabled={checking}
                  className="rounded-lg border border-[#dcebe5] px-3 py-1.5 text-[11px] font-semibold text-[#39796b] hover:bg-[#f4f9f7] disabled:opacity-60"
                >
                  {checking ? "Prüft …" : "Prüfen"}
                </button>
              </div>
              {healthChecks === null && (
                <p className="mt-3 text-[11px] text-[#93a19d]">
                  Prüft Verbindung, Tagebuch- und Einstellungen-Tabelle in NocoDB.
                </p>
              )}
              {healthChecks !== null && (
                <ul className="mt-3 flex flex-col gap-2.5">
                  {healthChecks.map((c) => (
                    <li key={c.id} className="flex items-start gap-2">
                      <span
                        className={`mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full text-[9px] font-bold ${
                          c.ok ? "bg-[#e6f3ee] text-[#39796b]" : "bg-[#fdf3f1] text-[#a3493c]"
                        }`}
                      >
                        {c.ok ? "✓" : "!"}
                      </span>
                      <div>
                        <p className="text-[11px] font-medium text-[#365b52]">{c.label}</p>
                        {c.detail && (
                          <p className="mt-0.5 text-[10px] leading-4 text-[#93a19d]">{c.detail}</p>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </aside>
      </div>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Page                                                                 */
/* ------------------------------------------------------------------ */

export default function Page() {
  const [active, setActive] = useState<ViewId>("today");
  const [profile, setProfile] = useState<Profile | null>(null);
  const [jumpToDate, setJumpToDate] = useState<string | null>(null);
  const { data: session } = useSession();
  const isOwner = session?.user?.isOwner ?? false;
  const isReader = session?.user?.isReader ?? false;

  useEffect(() => {
    fetch("/api/profile")
      .then((res) => res.json())
      .then((data) => setProfile(data.profile))
      .catch(() => setProfile(null));
  }, []);

  function handleJumpToDay(date: string) {
    setJumpToDate(date);
    setActive("today");
  }

  const view = useMemo(() => {
    if (active === "weeks")
      return (
        <WeeksView
          onJumpToDay={handleJumpToDay}
          isOwner={isOwner}
          isReader={isReader}
          profile={profile}
        />
      );
    if (active === "settings")
      return <SettingsView profile={profile} onSaved={setProfile} isOwner={isOwner} />;
    return <DayView profile={profile} initialDate={jumpToDate} isOwner={isOwner} />;
  }, [active, profile, jumpToDate, isOwner, isReader]);

  return (
    <div className="min-h-screen bg-[#f5f9f7] text-[#173b34]">
      <div className="flex min-h-screen">
        <Sidebar
          active={active}
          onNavigate={setActive}
          name={profile?.traineeName}
          isOwner={isOwner}
        />
        <main className="min-w-0 flex-1">
          <div className="border-b border-[#e3ebe7] bg-white/85 px-5 py-4 backdrop-blur lg:hidden">
            <Logo name={profile?.traineeName} />
          </div>
          <div className="mx-auto max-w-[1120px] px-5 py-8 pb-24 sm:px-8 lg:px-12 lg:py-12 lg:pb-12">
            {view}
          </div>
        </main>
      </div>
      <MobileNav active={active} onNavigate={setActive} />
    </div>
  );
}
