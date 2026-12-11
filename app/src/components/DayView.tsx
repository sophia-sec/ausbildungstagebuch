"use client";

import { AutoTextarea } from "@/components/AutoTextarea";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  CalendarDays,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Plus,
  Sparkles,
  Trash2,
  UserRound,
  Copy as CopyIcon,
  BookmarkPlus as BookmarkPlusIcon,
  History as HistoryIcon,
  Library as LibraryIcon,
  ChevronUp as MoveUpIcon,
  ChevronDown as MoveDownIcon,
} from "lucide-react";
import { type DiaryEntry, type DiaryEntryInput } from "@/types/entry";
import { type Profile } from "@/lib/profile";
import { sanitizeBausteine } from "@/lib/textbausteine";
import { getWeekRange, isoWeekNumber, type WeekRange } from "@/lib/weekly";
import { formatDuration } from "@/lib/duration";
import { feiertag, openDays, type OpenDay } from "@/lib/luecken";
import {
  nearestQuarterHour,
  roundQuarterH,
  isoDate,
  addDays,
  fmtDayFull,
  fmtDayShort,
} from "@/lib/dates";
import {
  WEEKDAY_SHORT,
  DURATION_OPTIONS,
  DayType,
  DayEntry,
  DAY_TYPE_LABELS,
  dayTypeFor,
} from "@/components/shared";
import { PageHeader } from "@/components/Chrome";
import { BausteinPanel } from "@/components/BausteinPanel";

export function OpenDaysBar({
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
      <div className="mb-5 flex items-center gap-2 rounded-xl border border-line-d5ebe2 bg-surf-f0f9f5 px-4 py-2.5 text-[13px] font-medium text-ink-3f8f7a">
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
    <div className="mb-5 flex flex-col gap-2 rounded-xl border border-line-f0d9c2 bg-surf-fffaf3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-[13px] text-ink-a3703c">
        <strong className="font-semibold">
          {open.length} offene{open.length === 1 ? "r" : ""} Werktag{open.length === 1 ? "" : "e"}
        </strong>{" "}
        bis gestern ({parts.join(", ")})
      </p>
      {next ? (
        <button
          onClick={() => onOpen(next.date)}
          className="flex items-center justify-center gap-1.5 rounded-lg bg-surf-c18b34 px-3 py-2 text-[13px] font-semibold text-white transition hover:bg-surf-a87628"
        >
          Nächsten offenen Tag öffnen: {fmtDayShort(next.date)}
          <ChevronRight className="size-4" />
        </button>
      ) : (
        <span className="text-xs text-ink-a38a6d">Das ist der letzte offene Tag.</span>
      )}
    </div>
  );
}

export function DayView({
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
    const holiday = list.length === 0 && !!feiertag(date, profile?.bundesland);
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
    const neutral = "text-ink-93a19d";
    const holiday = feiertag(date, profile?.bundesland);
    if (list.length === 0 && holiday) {
      return {
        dot: "bg-surf-c9d6d2",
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
        dot: "bg-surf-9bb0a9",
        title: other["Finale Version"] || other["Workflow-Status"],
        hint: "",
        tone: neutral,
      };
    }
    const sum = list.reduce((s, e) => s + (e.Stunden || 0), 0);
    const missing = list.filter((e) => !(e.Stunden > 0)).length;
    if (missing > 0) {
      const t = `${missing} ${missing === 1 ? "Tätigkeit" : "Tätigkeiten"} ohne Dauer`;
      return { dot: "bg-amber-400", title: t, hint: t, tone: "text-ink-b7791f" };
    }
    const diff = Math.round((dayTarget - sum) * 100) / 100;
    if (diff === 0) {
      return {
        dot: "bg-emerald-400",
        title: `Tagessoll erreicht (${fmtH(dayTarget)} Std)`,
        hint: `Tagessoll erreicht (${fmtH(dayTarget)} Std)`,
        tone: "text-ink-3f8f7a",
      };
    }
    if (diff > 0) {
      const t = `Noch ${fmtH(diff)} Std bis Tagessoll (${fmtH(dayTarget)} Std)`;
      return { dot: "bg-amber-400", title: t, hint: t, tone: "text-ink-b7791f" };
    }
    const t = `${fmtH(-diff)} Std über Tagessoll (${fmtH(dayTarget)} Std)`;
    return { dot: "bg-rose-400", title: t, hint: t, tone: "text-ink-c0564b" };
  }
  const todayCheck = dayCheck(selectedDate);
  const open = useMemo(
    () => openDays(entries ?? [], profile?.ausbildungsbeginn, undefined, profile?.bundesland),
    [entries, profile?.ausbildungsbeginn, profile?.bundesland],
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

      <section className="mb-5 rounded-2xl border border-line-dfeae5 bg-surf-ffffff p-3 shadow-[0_8px_28px_rgba(30,74,62,0.035)] sm:p-4">
        <div className="flex items-center justify-between gap-3">
          <button
            aria-label="Vorherige Woche"
            onClick={() => setRefDate(addDays(week.monday, -7))}
            className="flex size-9 items-center justify-center rounded-lg text-ink-6e9188 hover:bg-surf-edf7f3"
          >
            <ChevronLeft className="size-4" />
          </button>
          <div className="grid min-w-0 flex-1 grid-cols-5 gap-1 sm:flex sm:justify-center sm:gap-1.5">
            {weekDays.map((day) => (
              <button
                key={day.date}
                onClick={() => setSelectedDate(day.date)}
                aria-label={`${day.short} ${fmtDayShort(day.date)}`}
                aria-pressed={selectedDate === day.date}
                className={`rounded-xl px-1 py-2 text-center transition sm:min-w-[72px] sm:px-3 ${
                  selectedDate === day.date
                    ? "bg-surf-234f45 text-white shadow-sm"
                    : "text-ink-718b84 hover:bg-surf-eef7f3"
                }`}
              >
                <span className="block text-xs font-semibold uppercase tracking-[0.1em]">
                  {day.short}
                </span>
                <span className="mt-1 block text-xs font-medium sm:text-[13px]">
                  <span className="sm:hidden">{`${day.date.slice(8, 10)}.${day.date.slice(5, 7)}.`}</span>
                  <span className="hidden sm:inline">{fmtDayShort(day.date)}</span>
                </span>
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
            className="flex size-9 items-center justify-center rounded-lg text-ink-6e9188 hover:bg-surf-edf7f3"
          >
            <ChevronRight className="size-4" />
          </button>
        </div>
        <p className="mt-2 text-center text-xs text-ink-99aaa5">
          KW {isoWeekNumber(new Date(`${week.monday}T00:00:00`))} · Klicke einen Tag, um den Eintrag
          zu bearbeiten
        </p>
      </section>

      <section className="mb-5 grid gap-3 lg:grid-cols-[1.2fr_1fr_1fr]">
        <div className="rounded-2xl border border-line-dfeae5 bg-surf-eef8f4 p-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-ink-6b9a8e">
                Dein Ausbildungsprofil
              </p>
              <p className="mt-1 text-[13px] font-semibold text-ink-315b50">
                {profile?.traineeName || "Noch kein Name hinterlegt"} · {profile?.traineeBeruf}
              </p>
            </div>
            <UserRound className="size-5 text-ink-579183" />
          </div>
          <p className="mt-2 text-xs text-ink-78908a">{profile?.companyName || "—"}</p>
        </div>
        <div className="rounded-2xl border border-line-dfeae5 bg-surf-ffffff p-4">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-ink-9aaaa5">
            Heute erfasst als
          </p>
          <div className="relative mt-2">
            <select
              value={dayType}
              onChange={(e) => setDayType(e.target.value as DayType)}
              disabled={!isOwner}
              className="h-9 w-full appearance-none rounded-lg border border-line-dfeae5 bg-surf-f7fbf9 px-3 pr-8 text-[13px] font-semibold text-ink-39796b outline-none focus:border-line-75ae9f disabled:opacity-70"
            >
              <option value="betrieb">Betrieb</option>
              <option value="berufsschule">Berufsschule</option>
              <option value="urlaub">Urlaub</option>
              <option value="krank">Krank</option>
            </select>
            <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 size-3.5 -translate-y-1/2 text-ink-9aaea8" />
          </div>
        </div>
        <div className="rounded-2xl border border-line-dfeae5 bg-surf-ffffff p-4">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-ink-9aaaa5">
            Gesamt heute
          </p>
          <p className="mt-2 text-[14px] font-semibold text-ink-315b50">
            {formatDuration(todayTotal) || "0 Min"}
          </p>
          {showTodayHint && (
            <p className={`mt-1 text-xs font-medium ${todayCheck.tone}`}>{todayCheck.hint}</p>
          )}
        </div>
      </section>

      {isOwner && dayType !== "betrieb" && (
        <section className="mb-5 rounded-2xl border border-line-dfeae5 bg-surf-fbfdfc p-4">
          <p className="text-[13px] font-semibold text-ink-31554c">
            Zeitraum als „
            {dayType === "berufsschule" && fach.trim()
              ? `${fach.trim()} – Berufsschule`
              : DAY_TYPE_LABELS[dayType]}
            “ eintragen
          </p>
          <p className="mt-1 text-xs text-ink-8a9d97">
            Legt für jeden Tag im Zeitraum automatisch einen Eintrag an – bestehende Einträge an
            diesen Tagen werden nicht überschrieben.
          </p>
          <div className="mt-3 flex flex-wrap items-end gap-3">
            {dayType === "berufsschule" && (
              <label className="flex flex-col gap-1 text-xs font-medium text-ink-8a9d97">
                Fach
                <input
                  type="text"
                  value={fach}
                  onChange={(e) => setFach(e.target.value)}
                  placeholder="z. B. Mathematik"
                  className="h-9 w-40 rounded-lg border border-line-e4ece9 bg-surf-ffffff px-2.5 text-[13px] text-ink-31554c outline-none focus:border-line-75ae9f"
                />
              </label>
            )}
            <label className="flex flex-col gap-1 text-xs font-medium text-ink-8a9d97">
              Von
              <input
                type="date"
                value={rangeStart}
                onChange={(e) => setRangeStart(e.target.value)}
                className="h-9 rounded-lg border border-line-e4ece9 bg-surf-ffffff px-2.5 text-[13px] text-ink-31554c outline-none focus:border-line-75ae9f"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs font-medium text-ink-8a9d97">
              Bis
              <input
                type="date"
                value={rangeEnd}
                onChange={(e) => setRangeEnd(e.target.value)}
                className="h-9 rounded-lg border border-line-e4ece9 bg-surf-ffffff px-2.5 text-[13px] text-ink-31554c outline-none focus:border-line-75ae9f"
              />
            </label>
            <button
              onClick={applyDayTypeToRange}
              disabled={blocking}
              className="h-9 rounded-lg bg-surf-28594d px-4 text-[13px] font-semibold text-white transition hover:bg-surf-1d493e disabled:opacity-60"
            >
              {blocking ? "Trägt ein …" : "Für Zeitraum übernehmen"}
            </button>
          </div>
          {blockResult && <p className="mt-2.5 text-xs text-ink-5c7c74">{blockResult}</p>}
        </section>
      )}

      {error && (
        <div className="mb-5 rounded-xl border border-line-f0d3ce bg-surf-fdf3f1 px-4 py-3 text-[13px] text-ink-a3493c">
          {error}
        </div>
      )}

      <div className="mb-6 grid gap-4 md:grid-cols-[1fr_290px]">
        <section className="rounded-2xl border border-line-dfeae5 bg-surf-ffffff p-5 shadow-[0_8px_28px_rgba(30,74,62,0.045)] sm:p-6">
          <div className="mb-6 flex items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <CalendarDays className="size-[17px] text-ink-4c8e80" />
                <h2 className="text-[15px] font-semibold text-ink-244a41">
                  {fmtDayFull(selectedDate)}
                </h2>
              </div>
            </div>
            <span className="rounded-full bg-surf-edf7f3 px-3 py-1.5 text-xs font-semibold text-ink-438676">
              {dayEntries.length} {dayEntries.length === 1 ? "Eintrag" : "Einträge"}
            </span>
          </div>

          <div className="hidden grid-cols-[1fr_190px_176px] gap-3 border-b border-line-edf1ef px-1 pb-2 text-xs font-semibold uppercase tracking-[0.12em] text-ink-9aaaa5 sm:grid">
            <span>Tätigkeit</span>
            <span>Dauer</span>
            <span />
          </div>

          <div className="flex flex-col gap-3 pt-3">
            {entries === null && <p className="text-[13px] text-ink-93a19d">Lädt …</p>}
            {entries !== null && dayEntries.length === 0 && (
              <p className="text-[13px] text-ink-93a19d">
                Noch keine Einträge für diesen Tag – leg unten den ersten an.
              </p>
            )}
            {dayEntries.map((entry, index) => (
              <div
                key={entry._key ?? entry.id}
                className="group grid gap-2 rounded-xl border border-line-e6eeeb bg-surf-fcfefd p-3 sm:grid-cols-[1fr_190px_176px] sm:items-start sm:gap-3 sm:border-0 sm:bg-transparent sm:p-1"
              >
                <div className="relative">
                  <label className="mb-1 block text-xs font-medium text-ink-a0ada9 sm:sr-only">
                    Tätigkeit {index + 1}
                  </label>
                  {(entry.Stichpunkte ?? "").startsWith("webuntis:") && (
                    <span
                      title="Automatisch aus WebUntis – passt sich bei Ausfall an, solange du den Eintrag nicht änderst."
                      className="pointer-events-none absolute right-2 top-1/2 hidden -translate-y-1/2 rounded bg-surf-eef5f2 px-1.5 py-0.5 text-xs font-semibold uppercase tracking-wide text-ink-6b9a8e sm:block"
                    >
                      WebUntis
                    </span>
                  )}
                  <AutoTextarea
                    value={entry["Finale Version"]}
                    onChange={(e) => setLocal(entry.id, { "Finale Version": e.target.value })}
                    onBlur={(e) => persist(entry.id, { "Finale Version": e.target.value })}
                    placeholder="Was hast du heute gemacht?"
                    readOnly={!isOwner}
                    className={`block min-h-11 w-full resize-none overflow-hidden rounded-lg border border-line-e4ece9 bg-surf-ffffff px-3 py-[10px] leading-6 ${(entry.Stichpunkte ?? "").startsWith("webuntis:") ? "sm:pr-20" : ""} text-[13px] text-ink-31554c outline-none transition read-only:bg-surf-f7fbf9 read-only:text-ink-5c7c74 focus:border-line-75ae9f focus:ring-2 focus:ring-line-dcede8`}
                  />
                </div>
                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <Clock3 className="pointer-events-none absolute left-3 top-1/2 z-10 size-4 -translate-y-1/2 text-ink-9aaea8" />
                    <select
                      value={nearestQuarterHour(entry.Stunden)}
                      onChange={(e) => {
                        const hours = parseFloat(e.target.value);
                        setLocal(entry.id, { Stunden: hours });
                        persist(entry.id, { Stunden: hours });
                      }}
                      disabled={!isOwner}
                      className="h-11 w-full appearance-none rounded-lg border border-line-e4ece9 bg-surf-ffffff pl-9 pr-2 text-[13px] text-ink-31554c outline-none transition focus:border-line-75ae9f focus:ring-2 focus:ring-line-dcede8 disabled:bg-surf-f7fbf9"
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
                      className="flex size-10 shrink-0 items-center justify-center rounded-lg text-ink-65a495 transition hover:bg-surf-e8f4f0 hover:text-ink-2d7769"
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
                      className="flex size-10 items-center justify-center rounded-lg text-ink-9fb5ae transition hover:bg-surf-e8f4f0 hover:text-ink-2d7769 disabled:cursor-default disabled:opacity-30 disabled:hover:bg-transparent sm:size-8"
                    >
                      <CopyIcon className="size-[15px]" />
                    </button>
                    <button
                      aria-label="Als Textbaustein speichern"
                      title="Als Textbaustein speichern"
                      disabled={!entry["Finale Version"].trim()}
                      onClick={() => saveAsBaustein(entry["Finale Version"])}
                      className="flex size-10 items-center justify-center rounded-lg text-ink-9fb5ae transition hover:bg-surf-e8f4f0 hover:text-ink-2d7769 disabled:cursor-default disabled:opacity-30 disabled:hover:bg-transparent sm:size-8"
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
                          className="flex size-10 items-center justify-center rounded-lg text-ink-9fb5ae transition hover:bg-surf-e8f4f0 hover:text-ink-2d7769 disabled:cursor-default disabled:opacity-30 disabled:hover:bg-transparent sm:size-8"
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
                          className="flex size-10 items-center justify-center rounded-lg text-ink-9fb5ae transition hover:bg-surf-e8f4f0 hover:text-ink-2d7769 disabled:cursor-default disabled:opacity-30 disabled:hover:bg-transparent sm:size-8"
                        >
                          <MoveDownIcon className="size-[16px]" />
                        </button>
                      </>
                    )}
                    <button
                      aria-label="Tätigkeit entfernen"
                      onClick={() => removeEntry(entry.id)}
                      className="flex size-10 items-center justify-center justify-self-end rounded-lg text-ink-b4c0bc transition hover:bg-surf-fff2f1 hover:text-ink-c47770"
                    >
                      <Trash2 className="size-[16px]" />
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>

          {isOwner && (
            <div className="mt-5 flex flex-wrap items-center gap-1 border-t border-line-edf1ef pt-4">
              <button
                onClick={addEntry}
                className="flex items-center gap-2 rounded-lg px-2 py-2 text-[13px] font-semibold text-ink-4c8e80 transition hover:bg-surf-edf7f3"
              >
                <Plus className="size-4" /> Tätigkeit hinzufügen
              </button>
              <button
                onClick={() => setShowBausteine((v) => !v)}
                className="flex items-center gap-2 rounded-lg px-2 py-2 text-[13px] font-semibold text-ink-4c8e80 transition hover:bg-surf-edf7f3"
              >
                <LibraryIcon className="size-4" /> Textbausteine
              </button>
              <button
                onClick={copyFromPreviousDay}
                className="flex items-center gap-2 rounded-lg px-2 py-2 text-[13px] font-semibold text-ink-4c8e80 transition hover:bg-surf-edf7f3"
              >
                <HistoryIcon className="size-4" /> Vom letzten Arbeitstag übernehmen
              </button>
              {bausteineNote && (
                <span className="px-2 text-xs text-ink-5c7c74">{bausteineNote}</span>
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

        <section className="relative self-start overflow-hidden rounded-2xl bg-surf-234f45 p-6 text-white shadow-[0_10px_28px_rgba(35,79,69,0.16)]">
          <div className="absolute -right-10 -top-12 size-44 rounded-full border-[20px] border-white/5" />
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-ink-acd4c8">
            Wochenfortschritt
          </p>
          <div className="mt-5 flex items-center gap-5">
            <div
              className="relative flex size-[106px] shrink-0 items-center justify-center rounded-full"
              style={{
                background: `conic-gradient(#82c7b4 0deg ${percent * 3.6}deg, rgba(255,255,255,0.12) ${percent * 3.6}deg 360deg)`,
              }}
            >
              <div className="flex size-[82px] flex-col items-center justify-center rounded-full bg-surf-234f45">
                <span className="text-[20px] font-semibold">
                  {weekHours.toLocaleString("de-DE", { maximumFractionDigits: 1 })}
                </span>
                <span className="text-xs text-ink-acd4c8">von {target} Std</span>
              </div>
            </div>
            <div>
              <p className="text-[13px] leading-5 text-ink-c6dfd8">
                {remaining === 0 ? "Wochenziel erreicht!" : "Fast geschafft!"}
              </p>
              <p className="mt-1 text-xs leading-4 text-ink-9fc9bd">
                {remaining === 0
                  ? "Alle Stunden für diese Woche erfasst."
                  : `Noch ${remaining} Stunden bis zum Wochenziel.`}
              </p>
            </div>
          </div>
          <div className="mt-6 flex items-center justify-between border-t border-white/10 pt-4 text-xs text-ink-acd4c8">
            <span>{percent} % erfasst</span>
            <span>KW {isoWeekNumber(new Date(`${week.monday}T00:00:00`))}</span>
          </div>
        </section>
      </div>
    </>
  );
}
