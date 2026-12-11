import { NextResponse, type NextRequest } from "next/server";
import { getWeekRange } from "@/lib/weekly";
import type { DiaryEntryInput } from "@/types/entry";

/**
 * Eingabepruefung fuer die API-Routen. Alles, was vom Browser kommt, wird
 * hier auf Typ, Format und Laenge geprueft, bevor es an NocoDB geht - es
 * werden nur bekannte Felder weitergereicht (keine beliebigen Spalten).
 */

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export function isIsoDate(value: unknown): value is string {
  if (typeof value !== "string" || !ISO_DATE.test(value)) return false;
  // Rueckwaerts pruefen, damit z.B. "2026-02-31" nicht still zum 3. Maerz wird.
  const [y, m, day] = value.split("-").map(Number);
  const d = new Date(y, m - 1, day);
  return d.getFullYear() === y && d.getMonth() === m - 1 && d.getDate() === day;
}

/**
 * Montag der Woche aus ?date=YYYY-MM-DD (ohne Parameter: aktuelle Woche).
 * null bei ungueltigem Datum.
 */
export function weekMondayFromRequest(req: NextRequest): string | null {
  const dateParam = req.nextUrl.searchParams.get("date");
  if (dateParam === null) return getWeekRange(new Date()).monday;
  if (!isIsoDate(dateParam)) return null;
  return getWeekRange(new Date(`${dateParam}T00:00:00`)).monday;
}

export function badRequest(message = "Ungültige Anfrage."): NextResponse {
  return NextResponse.json({ error: message }, { status: 400 });
}

/**
 * Fehler mit einer Meldung, die bewusst fuer den Browser gedacht ist (z.B.
 * "Spalte fehlt, bitte in NocoDB anlegen"). Alle anderen Fehler koennen
 * interne Adressen, Tokens-Fehlermeldungen oder NocoDB-Antworten enthalten
 * und werden deshalb nur serverseitig geloggt.
 */
export class PublicError extends Error {}

/** Loggt den vollen Fehler serverseitig, gibt dem Browser nur die Meldung (ohne Interna). */
export function serverError(err: unknown): NextResponse {
  console.error(err);
  const message =
    err instanceof PublicError
      ? err.message
      : "Interner Fehler – Details stehen im Server-Log (docker compose logs app).";
  return NextResponse.json({ error: message }, { status: 500 });
}

export const MAX_TEXT = 2000;
export const WORKFLOW_STATUSES = [
  "neu",
  "generiert",
  "wartet_auf_prüfung",
  "freigegeben",
  "überarbeitet",
  "urlaub",
  "krank",
  "berufsschule",
] as const;

type EntryResult = { ok: true; value: Partial<DiaryEntryInput> } | { ok: false; error: string };

/**
 * Prueft die Felder eines Tagebuch-Eintrags. Unbekannte Felder werden
 * verworfen. Fehlende Felder bleiben weg (fuer PATCH).
 */
export function parseEntryFields(body: unknown): EntryResult {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { ok: false, error: "Ungültige Anfrage." };
  }
  const b = body as Record<string, unknown>;
  const out: Partial<DiaryEntryInput> = {};

  if ("Datum" in b) {
    if (!isIsoDate(b.Datum)) return { ok: false, error: "Ungültiges Datum (erwartet JJJJ-MM-TT)." };
    out.Datum = b.Datum;
  }
  for (const key of ["Stichpunkte", "Finale Version"] as const) {
    if (key in b) {
      if (typeof b[key] !== "string") return { ok: false, error: `Feld '${key}' muss Text sein.` };
      const text = b[key] as string;
      if (text.length > MAX_TEXT) {
        return { ok: false, error: `Feld '${key}' ist zu lang (max. ${MAX_TEXT} Zeichen).` };
      }
      out[key] = text;
    }
  }
  if ("Workflow-Status" in b) {
    const status = b["Workflow-Status"];
    if (typeof status !== "string" || !(WORKFLOW_STATUSES as readonly string[]).includes(status)) {
      return { ok: false, error: "Ungültiger Workflow-Status." };
    }
    out["Workflow-Status"] = status;
  }
  if ("Häkchen" in b) {
    if (typeof b.Häkchen !== "boolean")
      return { ok: false, error: "Feld 'Häkchen' muss true/false sein." };
    out.Häkchen = b.Häkchen;
  }
  if ("Stunden" in b) {
    const h = b.Stunden;
    if (typeof h !== "number" || !Number.isFinite(h) || h < 0 || h > 24) {
      return { ok: false, error: "Stunden müssen zwischen 0 und 24 liegen." };
    }
    out.Stunden = Math.round(h * 100) / 100;
  }
  if ("Reihenfolge" in b) {
    const r = b.Reihenfolge;
    if (r !== null && (!Number.isInteger(r) || (r as number) < 0)) {
      return { ok: false, error: "Ungültige Reihenfolge." };
    }
    out.Reihenfolge = r as number | null;
  }
  return { ok: true, value: out };
}

/** Kurzer Text (Profilfelder): getrimmt, max. `max` Zeichen; sonst null. */
export function shortText(value: unknown, max = 200): string | null {
  if (typeof value !== "string") return null;
  const t = value.trim();
  return t.length <= max ? t : null;
}
