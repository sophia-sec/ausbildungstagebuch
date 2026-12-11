import { DEFAULT_REGION, parseRegion, type Region } from "@/lib/holidays";
import { getNocoConfig, ncHeaders, ncFetch, listTables, getTableColumns } from "@/lib/nocodbClient";

/**
 * Speichert die persoenlichen Einstellungen (Name, Betrieb, Ausbildungsjahr,
 * Ausbildungsbeginn, Wochenstunden, Bundesland) als EINE Zeile in einer eigenen
 * NocoDB-Tabelle "Einstellungen" in derselben Base wie das Tagebuch. Die
 * Tabelle wird beim ersten Zugriff automatisch angelegt, falls sie noch nicht
 * existiert (siehe ensureSettingsTable, auch vom Startup-Schema-Check
 * aufgerufen). Die Spalte "Ausbildungsbeginn" wird bei einer bereits
 * vorhandenen Tabelle nachtraeglich ergaenzt (ohne neue Tabelle anzulegen).
 */

export interface Profile {
  traineeName: string;
  traineeBeruf: string;
  companyName: string;
  ausbildungsjahr: string;
  /** ISO yyyy-mm-dd oder "" (unbekannt). Woche des Beginns = Nachweis Nr. 1. */
  ausbildungsbeginn: string;
  wochenstunden: number;
  /** Bundesland-Kürzel (z. B. "BB") für die Feiertage. */
  bundesland: Region;
}

interface SettingsRecord {
  Id: number;
  Name: string;
  Beruf: string;
  Betrieb: string;
  Ausbildungsjahr: string;
  Ausbildungsbeginn?: string | null;
  Wochenstunden: number;
  Bundesland?: string | null;
}

// Pflichtspalten: bewusst OHNE "Ausbildungsbeginn", damit eine bestehende
// Tabelle weiter erkannt und nicht durch eine neue, leere ersetzt wird.
const REQUIRED_SETTINGS_COLUMNS = ["Name", "Beruf", "Betrieb", "Ausbildungsjahr", "Wochenstunden"];

let cachedTableId: string | null = null;
let hasBeginnColumn = false;
let hasBundeslandColumn = false;

function defaults(): Profile {
  return {
    traineeName: process.env.TRAINEE_NAME ?? "",
    traineeBeruf: process.env.TRAINEE_BERUF ?? "Fachinformatiker/-in",
    companyName: process.env.COMPANY_NAME ?? "",
    ausbildungsjahr: process.env.AUSBILDUNGSJAHR ?? "1",
    ausbildungsbeginn: process.env.AUSBILDUNGSBEGINN ?? "",
    wochenstunden: 38.5,
    bundesland: parseRegion(process.env.HOLIDAY_STATE, DEFAULT_REGION),
  };
}

async function addTextColumn(tableId: string, title: string): Promise<boolean> {
  try {
    const config = getNocoConfig();
    await ncFetch(`${config.baseUrl}/api/v2/meta/tables/${tableId}/columns`, {
      method: "POST",
      headers: ncHeaders(config.apiToken),
      body: JSON.stringify({
        title,
        column_name: title,
        uidt: "SingleLineText",
      }),
    });
    return true;
  } catch (err) {
    console.error(`Konnte Spalte '${title}' nicht anlegen:`, err);
    return false;
  }
}

/**
 * Findet die "Einstellungen"-Tabelle, oder legt sie an, falls sie noch nicht
 * existiert. Idempotent und mit In-Memory-Cache pro Serverprozess.
 */
export async function ensureSettingsTable(): Promise<string> {
  if (cachedTableId) return cachedTableId;

  const config = getNocoConfig();
  const tables = await listTables(config);

  for (const table of tables) {
    const columns = await getTableColumns(config, table.id);
    const columnTitles = new Set(columns.map((c) => c.title));
    if (REQUIRED_SETTINGS_COLUMNS.every((col) => columnTitles.has(col))) {
      hasBeginnColumn = columnTitles.has("Ausbildungsbeginn")
        ? true
        : await addTextColumn(table.id, "Ausbildungsbeginn");
      hasBundeslandColumn = columnTitles.has("Bundesland")
        ? true
        : await addTextColumn(table.id, "Bundesland");
      cachedTableId = table.id;
      return table.id;
    }
  }

  // Nicht gefunden -> Tabelle automatisch anlegen.
  const res = await ncFetch(`${config.baseUrl}/api/v2/meta/bases/${config.baseId}/tables`, {
    method: "POST",
    headers: ncHeaders(config.apiToken),
    body: JSON.stringify({
      table_name: "Einstellungen",
      title: "Einstellungen",
      columns: [
        { title: "Name", uidt: "SingleLineText" },
        { title: "Beruf", uidt: "SingleLineText" },
        { title: "Betrieb", uidt: "SingleLineText" },
        { title: "Ausbildungsjahr", uidt: "SingleLineText" },
        { title: "Ausbildungsbeginn", uidt: "SingleLineText" },
        { title: "Wochenstunden", uidt: "Decimal" },
        { title: "Bundesland", uidt: "SingleLineText" },
      ],
    }),
  });
  const created = (await res.json()) as { id: string };
  hasBeginnColumn = true;
  hasBundeslandColumn = true;
  cachedTableId = created.id;
  return created.id;
}

function toProfile(record: SettingsRecord): Profile {
  return {
    traineeName: record.Name ?? "",
    traineeBeruf: record.Beruf ?? "Fachinformatiker/-in",
    companyName: record.Betrieb ?? "",
    ausbildungsjahr: record.Ausbildungsjahr ?? "1",
    ausbildungsbeginn: record.Ausbildungsbeginn ?? "",
    wochenstunden: record.Wochenstunden ?? 38.5,
    bundesland: parseRegion(record.Bundesland, defaults().bundesland),
  };
}

function toRecordFields(profile: Profile) {
  return {
    Name: profile.traineeName,
    Beruf: profile.traineeBeruf,
    Betrieb: profile.companyName,
    Ausbildungsjahr: profile.ausbildungsjahr,
    ...(hasBeginnColumn ? { Ausbildungsbeginn: profile.ausbildungsbeginn } : {}),
    Wochenstunden: profile.wochenstunden,
    ...(hasBundeslandColumn ? { Bundesland: profile.bundesland } : {}),
  };
}

async function getFirstRecord(tableId: string): Promise<SettingsRecord | null> {
  const config = getNocoConfig();
  const res = await ncFetch(`${config.baseUrl}/api/v2/tables/${tableId}/records?limit=1`, {
    headers: ncHeaders(config.apiToken),
  });
  const data = (await res.json()) as { list: SettingsRecord[] };
  return data.list[0] ?? null;
}

export async function getProfile(): Promise<Profile> {
  try {
    const tableId = await ensureSettingsTable();
    const record = await getFirstRecord(tableId);
    if (record) return toProfile(record);

    // Noch keine Zeile vorhanden -> mit den .env-Werten befuellen und
    // gleich in NocoDB anlegen, statt nur im Speicher zu bleiben.
    const seeded = defaults();
    await saveProfile(seeded);
    return seeded;
  } catch (err) {
    console.error("Konnte Einstellungen nicht aus NocoDB laden, nutze Standardwerte:", err);
    return defaults();
  }
}

export async function saveProfile(profile: Profile): Promise<Profile> {
  const config = getNocoConfig();
  const tableId = await ensureSettingsTable();
  const existing = await getFirstRecord(tableId);
  const headers = ncHeaders(config.apiToken);
  const fields = toRecordFields(profile);

  if (existing) {
    await ncFetch(`${config.baseUrl}/api/v2/tables/${tableId}/records`, {
      method: "PATCH",
      headers,
      body: JSON.stringify({ Id: existing.Id, ...fields }),
    });
  } else {
    await ncFetch(`${config.baseUrl}/api/v2/tables/${tableId}/records`, {
      method: "POST",
      headers,
      body: JSON.stringify(fields),
    });
  }

  return profile;
}
