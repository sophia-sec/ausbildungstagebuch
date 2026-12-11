"use client";

import { useEffect, useMemo, useState } from "react";
import { Download, FileCheck2, FileText, UploadCloud } from "lucide-react";
import { type DiaryEntry } from "@/types/entry";
import { type Profile } from "@/lib/profile";
import { getWeekRange, isoWeekNumber } from "@/lib/weekly";
import { formatDuration } from "@/lib/duration";
import { dayStatus, isWorkday, openDays } from "@/lib/luecken";
import { type WeeklyReview } from "@/lib/weeklyReview";
import { isoDate, addDays, fmtDayShort } from "@/lib/dates";
import { PageHeader } from "@/components/Chrome";
import { GapsPanel } from "@/components/GapsPanel";

/* ------------------------------------------------------------------ */
/* Wochenübersicht                                                     */
/* ------------------------------------------------------------------ */

export interface WeekSummary {
  monday: string;
  weekNumber: number;
  hours: number;
  /** Erfasste / zu erfassende Werktage (bis heute). */
  daysDone: number;
  daysDue: number;
}

export const REVIEW_BADGE: Record<string, { label: string; cls: string }> = {
  freigegeben: { label: "freigegeben", cls: "bg-surf-e9f5f0 text-ink-4b907e" },
  abgelehnt: { label: "überarbeiten", cls: "bg-surf-fdf0ee text-ink-b4574a" },
};

export function WeeksView({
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
    () => openDays(entries ?? [], profile?.ausbildungsbeginn, undefined, profile?.bundesland),
    [entries, profile?.ausbildungsbeginn, profile?.bundesland],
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
        if (d > today || d < first || !isWorkday(d, profile?.bundesland)) continue;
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
  }, [entries, profile?.ausbildungsbeginn, profile?.bundesland]);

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
        <div className="mb-5 rounded-xl border border-line-f0d3ce bg-surf-fdf3f1 px-4 py-3 text-[13px] text-ink-a3493c">
          {error}
        </div>
      )}

      {isOwner && entries && <GapsPanel open={open} onJumpToDay={onJumpToDay} />}

      <section className="rounded-2xl border border-line-dfeae5 bg-surf-ffffff shadow-[0_8px_28px_rgba(30,74,62,0.045)]">
        <div className="flex flex-col gap-3 border-b border-line-edf1ef p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <div>
            <h2 className="text-[15px] font-semibold text-ink-244a41">Berichtshefte</h2>
            <p className="mt-1 text-[13px] text-ink-91a09c">
              {profile?.ausbildungsbeginn
                ? "Seit Ausbildungsbeginn"
                : "Seit deinem ersten Eintrag – Ausbildungsbeginn in den Einstellungen eintragen, damit nichts fehlt"}
            </p>
          </div>
        </div>
        <div className="divide-y divide-line-edf1ef">
          {entries === null && <p className="px-6 py-6 text-[13px] text-ink-93a19d">Lädt …</p>}
          {entries !== null && weeks.length === 0 && (
            <p className="px-6 py-6 text-[13px] text-ink-93a19d">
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
                        isSigned
                          ? "bg-surf-e9f5f0 text-ink-4b9783"
                          : "bg-surf-fff6df text-ink-c18b34"
                      }`}
                    >
                      <FileText className="size-[17px]" />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-[13px] font-medium text-ink-365b52">
                        KW {week.weekNumber} · {fmtDayShort(week.monday)} –{" "}
                        {fmtDayShort(addDays(week.monday, 4))}
                      </p>
                      <p className="mt-1 text-xs text-ink-99a6a2">
                        {formatDuration(week.hours) || "0 Min"}
                        {week.daysDue > 0 && (
                          <>
                            {" · "}
                            {complete ? (
                              <span className="text-ink-3f8f7a">alle Tage erfasst</span>
                            ) : isOwner ? (
                              <button
                                onClick={() => {
                                  const gap = open.find(
                                    (d) =>
                                      d.date >= week.monday && d.date <= addDays(week.monday, 4),
                                  );
                                  onJumpToDay(gap?.date ?? week.monday);
                                }}
                                className="font-medium text-ink-b7791f underline decoration-dotted underline-offset-2"
                              >
                                {week.daysDone}/{week.daysDue} Tage erfasst – nachtragen
                              </button>
                            ) : (
                              <span className="text-ink-b7791f">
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
                        className={`rounded-full px-2.5 py-1 text-xs font-semibold ${badge.cls}`}
                      >
                        {badge.label}
                      </span>
                    )}
                    <span
                      className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                        isSigned
                          ? "bg-surf-e9f5f0 text-ink-4b907e"
                          : "bg-surf-fff6df text-ink-b6802c"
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
                      className="rounded-lg p-2 text-ink-91a39d hover:bg-surf-eff6f3 hover:text-ink-39796b"
                      aria-label="PDF herunterladen"
                      title="PDF herunterladen"
                    >
                      <Download className="size-[16px]" />
                    </a>
                    {isSigned && (
                      <a
                        href={`/api/weekly/signed?date=${week.monday}&download=1`}
                        className="rounded-lg p-2 text-ink-91a39d hover:bg-surf-eff6f3 hover:text-ink-39796b"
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
                          className="rounded-lg border border-line-cfe5dc px-2.5 py-1.5 text-xs font-semibold text-ink-3f8f7a hover:bg-surf-eef8f4"
                        >
                          Freigeben
                        </button>
                        <button
                          onClick={() => review(week.monday, "reject")}
                          className="rounded-lg border border-line-f0d3ce px-2.5 py-1.5 text-xs font-semibold text-ink-b4574a hover:bg-surf-fdf3f1"
                        >
                          Zurückgeben
                        </button>
                      </>
                    )}
                    {isOwner && (
                      <label
                        className="flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-dashed border-line-9bc3b7 bg-surf-f4faf7 px-2.5 py-2 text-xs font-semibold text-ink-4e8c7d hover:bg-surf-e9f5f0"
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
                  <p className="rounded-lg bg-surf-fdf3f1 px-3 py-2 text-xs text-ink-a3493c">
                    <strong className="font-semibold">Feedback:</strong> {rev.feedback}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {isOwner && (
        <div className="mt-5 flex gap-3 rounded-xl border border-line-e4ebe8 bg-surf-f8fbfa p-4 text-xs text-ink-84938f">
          <UploadCloud className="mt-0.5 size-4 shrink-0 text-ink-72a99b" />
          <p>
            <strong className="font-semibold text-ink-54756d">Unterschriebene Version?</strong> Lad
            die PDF-Datei über „Upload“ hoch. Sie wird der jeweiligen Woche zugeordnet und die Woche
            als freigegeben markiert.
          </p>
        </div>
      )}
    </>
  );
}
