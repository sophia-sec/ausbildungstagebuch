import type { DiaryEntry, DiaryEntryInput } from "@/types/entry";
import { getNocoConfig, ncHeaders, ncFetch, listTables, getTableColumns } from "@/lib/nocodbClient";
import { PublicError } from "@/lib/validate";

/**
 * Server-seitiger NocoDB-Client (NocoDB REST API v2) fuer die
 * Tagebuch-Eintraege. Wird NUR in API-Routen importiert, nie in
 * Client-Komponenten - dadurch bleibt NC_API_TOKEN auf dem Server.
 */

// Nur die Spalten, die die App wirklich aktiv nutzt. "Stichpunkte" und
// "Häkchen" existieren in vielen bestehenden Tabellen noch (aus der
// urspruenglichen Handeingabe/dem Python-Skript), werden aber von der
// aktuellen Oberflaeche nicht mehr bearbeitet - deshalb hier nicht mehr
// hart verlangt, damit die Tabellenerkennung nicht unnoetig zerbrechlich ist.
const WORKFLOW_STATUS_OPTIONS = [
  "neu",
  "generiert",
  "wartet_auf_prüfung",
  "freigegeben",
  "überarbeitet",
  "urlaub",
  "krank",
  "berufsschule",
];

const REQUIRED_COLUMNS = ["Datum", "Finale Version", "Workflow-Status"] as const;

// Einfacher In-Memory-Cache fuer die aufgeloeste Tabellen-ID (pro Serverprozess).
let cachedTableId: string | null = null;
let stundenColumnEnsured = false;
let reihenfolgeColumnEnsured = false;
let reihenfolgeAvailable = false;

/**
 * Findet die Tabelle in TAGEBUCH_BASE_ID, deren Spalten REQUIRED_COLUMNS
 * enthaelt, und legt sie in einer frischen Base automatisch an.
 */
async function findTableId(): Promise<string> {
  if (cachedTableId) return cachedTableId;

  const config = getNocoConfig();
  const tables = await listTables(config);

  for (const table of tables) {
    const columns = await getTableColumns(config, table.id);
    const columnTitles = new Set(columns.map((c) => c.title));
    const hasAllRequired = REQUIRED_COLUMNS.every((col) => columnTitles.has(col));
    if (hasAllRequired) {
      cachedTableId = table.id;
      return table.id;
    }
  }

  // Frische NocoDB-Base: Tabelle automatisch anlegen.
  const res = await ncFetch(`${config.baseUrl}/api/v2/meta/bases/${config.baseId}/tables`, {
    method: "POST",
    headers: ncHeaders(config.apiToken),
    body: JSON.stringify({
      table_name: "Tagebuch",
      title: "Tagebuch",
      columns: [
        { title: "Datum", uidt: "Date" },
        { title: "Stichpunkte", uidt: "LongText" },
        { title: "Finale Version", uidt: "LongText" },
        {
          title: "Workflow-Status",
          uidt: "SingleSelect",
          colOptions: { options: WORKFLOW_STATUS_OPTIONS.map((title) => ({ title })) },
        },
        { title: "Häkchen", uidt: "Checkbox" },
        { title: "Stunden", uidt: "Decimal" },
        { title: "Reihenfolge", uidt: "Number" },
      ],
    }),
  });
  const created = (await res.json()) as { id: string };
  cachedTableId = created.id;
  return created.id;
}

/**
 * Legt die Spalte "Stunden" in der Tagebuch-Tabelle an, falls sie noch nicht
 * existiert (z.B. bei bestehenden, aelteren Tabellen).
 */
async function ensureStundenColumn(tableId: string): Promise<void> {
  if (stundenColumnEnsured) return;

  const config = getNocoConfig();
  const columns = await getTableColumns(config, tableId);

  if (columns.some((c) => c.title === "Stunden")) {
    stundenColumnEnsured = true;
    return;
  }

  try {
    await ncFetch(`${config.baseUrl}/api/v2/meta/tables/${tableId}/columns`, {
      method: "POST",
      headers: ncHeaders(config.apiToken),
      body: JSON.stringify({
        title: "Stunden",
        uidt: "Decimal",
        column_name: "Stunden",
      }),
    });
    stundenColumnEnsured = true;
  } catch (err) {
    console.error("Spalte 'Stunden' konnte nicht angelegt werden:", err);
    throw new PublicError(
      "Konnte die Spalte 'Stunden' nicht automatisch in NocoDB anlegen. " +
        "Bitte manuell in NocoDB eine Zahlen-Spalte namens 'Stunden' zur Tagebuch-Tabelle hinzufuegen.",
    );
  }
}

/**
 * Legt die Spalte "Reihenfolge" (Zahl) an, falls sie fehlt. Bewusst NICHT
 * fatal: Schlaegt das Anlegen fehl, laeuft die App normal weiter (Sortierung
 * dann nach Id) und nur das Umsortieren meldet einen Fehler.
 */
async function ensureReihenfolgeColumn(tableId: string): Promise<void> {
  if (reihenfolgeColumnEnsured) return;

  const config = getNocoConfig();
  try {
    const columns = await getTableColumns(config, tableId);
    if (columns.some((c) => c.title === "Reihenfolge")) {
      reihenfolgeAvailable = true;
    } else {
      await ncFetch(`${config.baseUrl}/api/v2/meta/tables/${tableId}/columns`, {
        method: "POST",
        headers: ncHeaders(config.apiToken),
        body: JSON.stringify({
          title: "Reihenfolge",
          uidt: "Number",
          column_name: "Reihenfolge",
        }),
      });
      reihenfolgeAvailable = true;
    }
  } catch (err) {
    reihenfolgeAvailable = false;
    console.error(
      "Konnte die Spalte 'Reihenfolge' nicht anlegen (bitte in NocoDB manuell eine Zahlen-Spalte 'Reihenfolge' hinzufuegen):",
      err,
    );
  }
  reihenfolgeColumnEnsured = true;
}

/** Ohne vorhandene Spalte darf "Reihenfolge" nicht an NocoDB gesendet werden. */
function stripOrderIfUnavailable<T extends { Reihenfolge?: unknown }>(input: T): T {
  if (reihenfolgeAvailable) return input;
  const { Reihenfolge: _ignored, ...rest } = input;
  return rest as T;
}

/**
 * Wird vom Startup-Schema-Check (instrumentation.ts) einmal beim Server-
 * start aufgerufen, damit die Tagebuch-Tabelle garantiert bereit ist, bevor
 * die erste echte Anfrage reinkommt (statt erst bei der ersten Anfrage
 * "lazy" zu pruefen).
 */
export async function ensureTagebuchSchemaReady(): Promise<void> {
  const tableId = await findTableId();
  await ensureStundenColumn(tableId);
  await ensureReihenfolgeColumn(tableId);
}

interface NcRecord extends DiaryEntryInput {
  Id: number;
}

function normalizeDatum(value: string): string {
  // NocoDB liefert Datumswerte je nach Spalten-/Server-Konfiguration mal als
  // reines "YYYY-MM-DD", mal mit Zeit-/Zeitzonenanteil (z.B.
  // "2026-09-05T00:00:00.000Z") zurueck. Die Oberflaeche vergleicht Daten
  // per exaktem String-Vergleich (Tagesansicht) - deshalb hier immer hart
  // auf die ersten 10 Zeichen normalisieren.
  return (value ?? "").toString().slice(0, 10);
}

function toDiaryEntry(record: NcRecord): DiaryEntry {
  const { Id, ...rest } = record;
  const stundenNum = Number(rest.Stunden);
  return {
    id: Id,
    ...rest,
    Datum: normalizeDatum(rest.Datum),
    Stunden: Number.isFinite(stundenNum) ? stundenNum : 0,
  };
}

/** Eintraege ohne Reihenfolge-Wert (aeltere/neue) kommen nach den nummerierten. */
function orderKey(e: DiaryEntry): number {
  return typeof e.Reihenfolge === "number" && Number.isFinite(e.Reihenfolge)
    ? e.Reihenfolge
    : Number.MAX_SAFE_INTEGER;
}

export async function listEntries(): Promise<DiaryEntry[]> {
  const config = getNocoConfig();
  const tableId = await findTableId();
  await ensureStundenColumn(tableId);
  await ensureReihenfolgeColumn(tableId);
  const headers = ncHeaders(config.apiToken);

  const records: NcRecord[] = [];
  let offset = 0;
  const limit = 100;

  // Pagination, analog zu fetch_all_records() im Python-Skript.
  while (true) {
    const url = `${config.baseUrl}/api/v2/tables/${tableId}/records?limit=${limit}&offset=${offset}`;
    const res = await ncFetch(url, { headers });
    const data = (await res.json()) as { list: NcRecord[] };
    records.push(...data.list);
    if (data.list.length < limit) break;
    offset += limit;
  }

  // Neueste Tage zuerst; innerhalb eines Tages nach Reihenfolge, dann nach Id.
  return records
    .map(toDiaryEntry)
    .sort((a, b) => b.Datum.localeCompare(a.Datum) || orderKey(a) - orderKey(b) || a.id - b.id);
}

export async function createEntry(input: DiaryEntryInput): Promise<DiaryEntry> {
  const config = getNocoConfig();
  const tableId = await findTableId();
  await ensureStundenColumn(tableId);
  await ensureReihenfolgeColumn(tableId);
  const headers = ncHeaders(config.apiToken);

  const res = await ncFetch(`${config.baseUrl}/api/v2/tables/${tableId}/records`, {
    method: "POST",
    headers,
    body: JSON.stringify(stripOrderIfUnavailable(input)),
  });
  const created = (await res.json()) as NcRecord;
  return toDiaryEntry(created);
}

export async function updateEntry(
  id: number,
  input: Partial<DiaryEntryInput>,
): Promise<DiaryEntry> {
  const config = getNocoConfig();
  const tableId = await findTableId();
  await ensureReihenfolgeColumn(tableId);
  const headers = ncHeaders(config.apiToken);

  // NocoDB v2: Update-Endpunkt ist derselbe /records-Pfad, die Record-Id
  // steht im Body (Feld "Id"), nicht in der URL.
  const res = await ncFetch(`${config.baseUrl}/api/v2/tables/${tableId}/records`, {
    method: "PATCH",
    headers,
    body: JSON.stringify({ Id: id, ...stripOrderIfUnavailable(input) }),
  });
  const updated = (await res.json()) as NcRecord;
  return toDiaryEntry(updated);
}

/**
 * Speichert die Reihenfolge der Taetigkeiten EINES Tages. `ids` ist die
 * gewuenschte Reihenfolge; weitere Eintraege desselben Tages, die nicht in
 * `ids` stehen, werden dahinter einsortiert. Es werden nur die Werte in der
 * Spalte "Reihenfolge" geschrieben - Text, Stunden, Stichpunkte, KI-Eintrag
 * und Feedback bleiben unberuehrt.
 */
export async function reorderEntries(ids: number[]): Promise<void> {
  const tableId = await findTableId();
  await ensureReihenfolgeColumn(tableId);
  if (!reihenfolgeAvailable) {
    throw new PublicError(
      "Die Spalte 'Reihenfolge' fehlt und konnte nicht automatisch angelegt werden. " +
        "Bitte in NocoDB eine Zahlen-Spalte namens 'Reihenfolge' zur Tagebuch-Tabelle hinzufuegen.",
    );
  }

  const all = await listEntries();
  const byId = new Map(all.map((e) => [e.id, e]));

  const dates = new Set<string>();
  for (const id of ids) {
    const entry = byId.get(id);
    if (!entry) throw new PublicError(`Eintrag ${id} nicht gefunden.`);
    dates.add(entry.Datum);
  }
  if (dates.size !== 1) throw new PublicError("Alle Eintraege muessen zum selben Tag gehoeren.");

  const date = [...dates][0];
  const wanted = new Set(ids);
  const rest = all.filter((e) => e.Datum === date && !wanted.has(e.id)).map((e) => e.id);
  const finalOrder = [...ids, ...rest];

  for (let i = 0; i < finalOrder.length; i++) {
    const id = finalOrder[i];
    if (byId.get(id)?.Reihenfolge === i + 1) continue; // schon korrekt
    await updateEntry(id, { Reihenfolge: i + 1 });
  }
}

export async function deleteEntry(id: number): Promise<void> {
  const config = getNocoConfig();
  const tableId = await findTableId();
  const headers = ncHeaders(config.apiToken);

  await ncFetch(`${config.baseUrl}/api/v2/tables/${tableId}/records`, {
    method: "DELETE",
    headers,
    body: JSON.stringify({ Id: id }),
  });
}
