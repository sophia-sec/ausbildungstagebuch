import { getNocoConfig, listTables, getTableColumns, type NocoTableRef } from "@/lib/nocodbClient";
import { listEntries } from "@/lib/nocodb";

export interface HealthCheck {
  id: string;
  label: string;
  ok: boolean;
  detail?: string;
}

const TAGEBUCH_REQUIRED = ["Datum", "Finale Version", "Workflow-Status"];
const SETTINGS_REQUIRED = ["Name", "Beruf", "Betrieb", "Ausbildungsjahr", "Wochenstunden"];

export async function checkNocoDbHealth(): Promise<HealthCheck[]> {
  const checks: HealthCheck[] = [];

  let config;
  try {
    config = getNocoConfig();
    checks.push({ id: "env", label: "Umgebungsvariablen gesetzt", ok: true });
  } catch (err) {
    checks.push({
      id: "env",
      label: "Umgebungsvariablen gesetzt",
      ok: false,
      detail: err instanceof Error ? err.message : String(err),
    });
    return checks;
  }

  let tables: NocoTableRef[];
  try {
    tables = await listTables(config);
    checks.push({
      id: "connect",
      label: "Verbindung zu NocoDB",
      ok: true,
      detail: `${tables.length} Tabelle(n) in der Base gefunden.`,
    });
  } catch (err) {
    checks.push({
      id: "connect",
      label: "Verbindung zu NocoDB",
      ok: false,
      detail: err instanceof Error ? err.message : String(err),
    });
    return checks;
  }

  const columnsByTable = new Map<string, Array<{ title: string }>>();
  async function columnsOf(table: NocoTableRef) {
    if (!columnsByTable.has(table.id)) {
      columnsByTable.set(table.id, await getTableColumns(config!, table.id));
    }
    return columnsByTable.get(table.id)!;
  }

  let tagebuchTable: NocoTableRef | null = null;
  for (const t of tables) {
    const cols = await columnsOf(t);
    const titles = new Set(cols.map((c) => c.title));
    if (TAGEBUCH_REQUIRED.every((c) => titles.has(c))) {
      tagebuchTable = t;
      break;
    }
  }
  checks.push({
    id: "tagebuch",
    label: "Tagebuch-Tabelle gefunden",
    ok: !!tagebuchTable,
    detail: tagebuchTable
      ? `Tabelle "${tagebuchTable.title}"`
      : `Keine Tabelle mit den Spalten ${TAGEBUCH_REQUIRED.join(", ")} gefunden.`,
  });

  if (tagebuchTable) {
    const cols = await columnsOf(tagebuchTable);
    const hasStunden = cols.some((c) => c.title === "Stunden");
    checks.push({
      id: "stunden",
      label: "Spalte 'Stunden' vorhanden",
      ok: hasStunden,
      detail: hasStunden
        ? undefined
        : "Wird automatisch angelegt, sobald die App neu startet oder ein Eintrag geladen wird.",
    });
  }

  let settingsTable: NocoTableRef | null = null;
  for (const t of tables) {
    const cols = await columnsOf(t);
    const titles = new Set(cols.map((c) => c.title));
    if (SETTINGS_REQUIRED.every((c) => titles.has(c))) {
      settingsTable = t;
      break;
    }
  }
  checks.push({
    id: "settings",
    label: "Einstellungen-Tabelle vorhanden",
    ok: !!settingsTable,
    detail: settingsTable
      ? `Tabelle "${settingsTable.title}"`
      : "Wird automatisch angelegt, sobald du speicherst oder die App neu startet.",
  });

  if (tagebuchTable) {
    try {
      const entries = await listEntries();
      const totalHours = entries.reduce((s, e) => s + (e.Stunden || 0), 0);
      const withoutHours = entries.filter((e) => !e.Stunden).length;
      checks.push({
        id: "data",
        label: "Einträge & Stunden, die die App sieht",
        ok: entries.length > 0,
        detail:
          entries.length === 0
            ? "Keine Einträge gefunden."
            : `${entries.length} Einträge, ${totalHours.toLocaleString("de-DE")} Std. gesamt` +
              (withoutHours > 0 ? ` (${withoutHours} davon ohne Stunden-Wert).` : "."),
      });
    } catch (err) {
      checks.push({
        id: "data",
        label: "Einträge & Stunden, die die App sieht",
        ok: false,
        detail: err instanceof Error ? err.message : String(err),
      });
    }
  }

  return checks;
}
