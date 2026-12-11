"use client";

import { useEffect, useState } from "react";
import { Check, ChevronDown, Settings, UserRound } from "lucide-react";
import { REGIONS, type Region } from "@/lib/holidays";
import { type Profile } from "@/lib/profile";
import { PageHeader } from "@/components/Chrome";

/* ------------------------------------------------------------------ */
/* Einstellungen                                                       */
/* ------------------------------------------------------------------ */

export interface SyncStatus {
  configured: boolean;
  running: boolean;
  lastRun: string | null;
  lastSuccess: string | null;
  error: string | null;
  summary: string | null;
}

export function fmtTime(iso: string | null): string {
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
export function WebUntisCard() {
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
    <div className="rounded-2xl border border-line-e2ebe7 bg-surf-ffffff p-5">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-[13px] font-semibold text-ink-365b52">Berufsschule (WebUntis)</h3>
        {status?.configured && (
          <button
            onClick={runNow}
            disabled={busy || status.running}
            className="rounded-lg border border-line-dcebe5 px-3 py-1.5 text-xs font-semibold text-ink-39796b hover:bg-surf-f4f9f7 disabled:opacity-60"
          >
            {busy || status.running ? "Gleicht ab …" : "Jetzt abgleichen"}
          </button>
        )}
      </div>
      {status === null && <p className="mt-3 text-xs text-ink-93a19d">Lädt …</p>}
      {status && !status.configured && (
        <p className="mt-3 text-xs leading-4 text-ink-93a19d">
          Nicht eingerichtet. WEBUNTIS_SERVER, WEBUNTIS_SCHULE, WEBUNTIS_BENUTZER und
          WEBUNTIS_PASSWORT in der .env eintragen und neu starten – danach werden leere Schultage
          automatisch befüllt.
        </p>
      )}
      {status?.configured && (
        <div className="mt-3 flex flex-col gap-1.5 text-xs leading-4">
          <p className="text-ink-93a19d">
            Leere Schultage werden automatisch eingetragen und bei Ausfall angepasst. Einträge, die
            du selbst änderst, bleiben unangetastet.
          </p>
          <p className="text-ink-365b52">Letzter Erfolg: {fmtTime(status.lastSuccess)}</p>
          {status.summary && <p className="text-ink-5c7c74">{status.summary}</p>}
          {status.error && <p className="text-ink-a3493c">{status.error}</p>}
        </div>
      )}
    </div>
  );
}

export function SettingsView({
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
        <p className="text-[13px] text-ink-93a19d">Lädt …</p>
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
        <section className="rounded-2xl border border-line-dfeae5 bg-surf-ffffff p-5 shadow-[0_8px_28px_rgba(30,74,62,0.045)] sm:p-6">
          <div className="flex items-center gap-3 border-b border-line-edf1ef pb-5">
            <div className="flex size-10 items-center justify-center rounded-xl bg-surf-e9f5f0 text-ink-438b7b">
              <UserRound className="size-[18px]" />
            </div>
            <div>
              <h2 className="text-[15px] font-semibold text-ink-244a41">Persönliche Angaben</h2>
              <p className="mt-1 text-[13px] text-ink-95a49f">
                Diese Angaben erscheinen auf deinem Berichtsheft.
              </p>
            </div>
          </div>

          <div className="grid gap-5 pt-6 sm:grid-cols-2">
            <label className="flex flex-col gap-2 text-xs font-semibold text-ink-638078 sm:col-span-2">
              Vollständiger Name
              <input
                value={form.traineeName}
                onChange={(e) => setForm({ ...form, traineeName: e.target.value })}
                disabled={!isOwner}
                className="h-11 rounded-lg border border-line-e2ebe7 px-3 text-[13px] font-normal text-ink-31554c outline-none focus:border-line-75ae9f focus:ring-2 focus:ring-line-dcede8 disabled:bg-surf-f7fbf9"
              />
            </label>
            <label className="flex flex-col gap-2 text-xs font-semibold text-ink-638078 sm:col-span-2">
              Ausbildungsbetrieb
              <input
                value={form.companyName}
                onChange={(e) => setForm({ ...form, companyName: e.target.value })}
                disabled={!isOwner}
                className="h-11 rounded-lg border border-line-e2ebe7 px-3 text-[13px] font-normal text-ink-31554c outline-none focus:border-line-75ae9f focus:ring-2 focus:ring-line-dcede8 disabled:bg-surf-f7fbf9"
              />
            </label>
            <label className="flex flex-col gap-2 text-xs font-semibold text-ink-638078">
              Ausbildungsberuf
              <input
                value={form.traineeBeruf}
                onChange={(e) => setForm({ ...form, traineeBeruf: e.target.value })}
                disabled={!isOwner}
                className="h-11 rounded-lg border border-line-e2ebe7 px-3 text-[13px] font-normal text-ink-31554c outline-none focus:border-line-75ae9f focus:ring-2 focus:ring-line-dcede8 disabled:bg-surf-f7fbf9"
              />
            </label>
            <label className="flex flex-col gap-2 text-xs font-semibold text-ink-638078">
              Ausbildungsjahr
              <div className="relative">
                <select
                  value={form.ausbildungsjahr}
                  onChange={(e) => setForm({ ...form, ausbildungsjahr: e.target.value })}
                  disabled={!isOwner}
                  className="h-11 w-full appearance-none rounded-lg border border-line-e2ebe7 bg-surf-ffffff px-3 text-[13px] font-normal text-ink-31554c outline-none focus:border-line-75ae9f disabled:bg-surf-f7fbf9"
                >
                  <option value="1">1. Ausbildungsjahr</option>
                  <option value="2">2. Ausbildungsjahr</option>
                  <option value="3">3. Ausbildungsjahr</option>
                  <option value="4">4. Ausbildungsjahr</option>
                </select>
                <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-ink-91a39d" />
              </div>
            </label>
            <label className="flex flex-col gap-2 text-xs font-semibold text-ink-638078">
              <span>
                Ausbildungsbeginn{" "}
                <span className="font-normal text-ink-93a19d">
                  (ab hier wird auf Lücken geprüft)
                </span>
              </span>
              <input
                type="date"
                value={form.ausbildungsbeginn ?? ""}
                onChange={(e) => setForm({ ...form, ausbildungsbeginn: e.target.value })}
                disabled={!isOwner}
                className="h-11 rounded-lg border border-line-e2ebe7 px-3 text-[13px] font-normal text-ink-31554c outline-none focus:border-line-75ae9f focus:ring-2 focus:ring-line-dcede8 disabled:bg-surf-f7fbf9"
              />
            </label>
            <label className="flex flex-col gap-2 text-xs font-semibold text-ink-638078">
              <span>
                Bundesland{" "}
                <span className="font-normal text-ink-93a19d">
                  (für Feiertage und Lückenprüfung)
                </span>
              </span>
              <div className="relative">
                <select
                  value={form.bundesland}
                  onChange={(e) => setForm({ ...form, bundesland: e.target.value as Region })}
                  disabled={!isOwner}
                  className="h-11 w-full appearance-none rounded-lg border border-line-e2ebe7 bg-surf-ffffff px-3 text-[13px] font-normal text-ink-31554c outline-none focus:border-line-75ae9f disabled:bg-surf-f7fbf9"
                >
                  {Object.entries(REGIONS).map(([code, name]) => (
                    <option key={code} value={code}>
                      {name}
                    </option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-ink-91a39d" />
              </div>
            </label>
          </div>

          <div className="mt-7 border-t border-line-edf1ef pt-6">
            <h3 className="text-[13px] font-semibold text-ink-31584e">Wochenstunden</h3>
            <p className="mt-1 text-[13px] text-ink-93a19d">
              Deine regelmäßige Arbeitszeit pro Woche
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              {[38.5, 40, 35].map((value) => (
                <button
                  key={value}
                  onClick={() => setForm({ ...form, wochenstunden: value })}
                  disabled={!isOwner}
                  className={`rounded-lg border px-4 py-2 text-[13px] font-semibold disabled:opacity-60 ${
                    form.wochenstunden === value
                      ? "border-line-67a997 bg-surf-eaf5f1 text-ink-347466"
                      : "border-line-e1ebe7 text-ink-82938d hover:bg-surf-f4f9f7"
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
                  className="h-9 w-24 rounded-lg border border-line-e1ebe7 px-3 text-[13px] text-ink-31554c outline-none focus:border-line-75ae9f disabled:bg-surf-f7fbf9"
                />
                <span className="text-xs text-ink-94a39e">individuell</span>
              </label>
            </div>
          </div>

          {isOwner && (
            <div className="mt-7 flex items-center justify-end gap-3 border-t border-line-edf1ef pt-5">
              {savedFlag && <span className="text-xs text-ink-569282">Gespeichert ✓</span>}
              {saveError && <span className="text-xs text-ink-a3493c">{saveError}</span>}
              <button
                onClick={handleSave}
                disabled={saving}
                className="rounded-lg bg-surf-28594d px-5 py-2.5 text-[13px] font-semibold text-white transition hover:bg-surf-1d493e disabled:opacity-60"
              >
                {saving ? "Speichert …" : "Änderungen speichern"}
              </button>
            </div>
          )}
        </section>

        <aside className="flex h-fit flex-col gap-4">
          <div className="rounded-2xl border border-line-e2ebe7 bg-surf-f7fbf9 p-5">
            <div className="mb-4 flex size-9 items-center justify-center rounded-lg bg-surf-ffffff text-ink-4b8c7d">
              <Settings className="size-[17px]" />
            </div>
            <h3 className="text-[13px] font-semibold text-ink-365b52">Deine Daten</h3>
            <p className="mt-2 text-[13px] leading-5 text-ink-84958f">
              Deine Einstellungen werden in NocoDB gespeichert und für deine nächsten Berichtshefte
              verwendet.
            </p>
            <div className="mt-5 flex items-center gap-2 text-xs font-medium text-ink-569282">
              <Check className="size-4" /> Sicher gespeichert
            </div>
          </div>

          {isOwner && <WebUntisCard />}

          {isOwner && (
            <div className="rounded-2xl border border-line-e2ebe7 bg-surf-ffffff p-5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[13px] font-semibold text-ink-365b52">NocoDB-Status</h3>
                <button
                  onClick={runHealthCheck}
                  disabled={checking}
                  className="rounded-lg border border-line-dcebe5 px-3 py-1.5 text-xs font-semibold text-ink-39796b hover:bg-surf-f4f9f7 disabled:opacity-60"
                >
                  {checking ? "Prüft …" : "Prüfen"}
                </button>
              </div>
              {healthChecks === null && (
                <p className="mt-3 text-xs text-ink-93a19d">
                  Prüft Verbindung, Tagebuch- und Einstellungen-Tabelle in NocoDB.
                </p>
              )}
              {healthChecks !== null && (
                <ul className="mt-3 flex flex-col gap-2.5">
                  {healthChecks.map((c) => (
                    <li key={c.id} className="flex items-start gap-2">
                      <span
                        className={`mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                          c.ok ? "bg-surf-e6f3ee text-ink-39796b" : "bg-surf-fdf3f1 text-ink-a3493c"
                        }`}
                      >
                        {c.ok ? "✓" : "!"}
                      </span>
                      <div>
                        <p className="text-xs font-medium text-ink-365b52">{c.label}</p>
                        {c.detail && (
                          <p className="mt-0.5 text-xs leading-4 text-ink-93a19d">{c.detail}</p>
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
