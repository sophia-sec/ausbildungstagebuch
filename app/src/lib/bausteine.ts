import { getNocoConfig, ncHeaders, ncFetch, getTableColumns } from "@/lib/nocodbClient";
import { ensureSettingsTable, getProfile } from "@/lib/profile";
import { sanitizeBausteine } from "@/lib/textbausteine";
import { PublicError } from "@/lib/validate";

/**
 * Eigene Textbausteine, gespeichert als JSON-Text in der Spalte "Textbausteine"
 * der vorhandenen NocoDB-Tabelle "Einstellungen" (dieselbe Zeile wie das
 * Profil). Bewusst getrennt von profile.ts: Das Speichern der Einstellungen
 * ueberschreibt die Bausteine nicht, und es entsteht keine neue Tabelle.
 */

let columnEnsured = false;
let columnAvailable = false;

interface SettingsRow {
  Id: number;
  Textbausteine?: string | null;
}

async function ensureColumn(tableId: string): Promise<void> {
  if (columnEnsured) return;
  const config = getNocoConfig();
  try {
    const columns = await getTableColumns(config, tableId);
    if (!columns.some((c) => c.title === "Textbausteine")) {
      await ncFetch(`${config.baseUrl}/api/v2/meta/tables/${tableId}/columns`, {
        method: "POST",
        headers: ncHeaders(config.apiToken),
        body: JSON.stringify({
          title: "Textbausteine",
          column_name: "Textbausteine",
          uidt: "LongText",
        }),
      });
    }
    columnAvailable = true;
  } catch (err) {
    columnAvailable = false;
    console.error(
      "Konnte Spalte 'Textbausteine' nicht anlegen (bitte in der Tabelle 'Einstellungen' eine Long-Text-Spalte 'Textbausteine' hinzufuegen):",
      err,
    );
  }
  columnEnsured = true;
}

async function firstRow(tableId: string): Promise<SettingsRow | null> {
  const config = getNocoConfig();
  const res = await ncFetch(`${config.baseUrl}/api/v2/tables/${tableId}/records?limit=1`, {
    headers: ncHeaders(config.apiToken),
  });
  const data = (await res.json()) as { list: SettingsRow[] };
  return data.list[0] ?? null;
}

export async function getBausteine(): Promise<string[]> {
  try {
    const tableId = await ensureSettingsTable();
    await ensureColumn(tableId);
    if (!columnAvailable) return [];
    const row = await firstRow(tableId);
    if (!row?.Textbausteine) return [];
    return sanitizeBausteine(JSON.parse(row.Textbausteine));
  } catch (err) {
    console.error("Konnte Textbausteine nicht laden:", err);
    return [];
  }
}

export async function saveBausteine(list: string[]): Promise<string[]> {
  const clean = sanitizeBausteine(list);
  const tableId = await ensureSettingsTable();
  await ensureColumn(tableId);
  if (!columnAvailable) {
    throw new PublicError(
      "Die Spalte 'Textbausteine' fehlt und konnte nicht automatisch angelegt werden. " +
        "Bitte in der NocoDB-Tabelle 'Einstellungen' eine Long-Text-Spalte 'Textbausteine' hinzufuegen.",
    );
  }

  let row = await firstRow(tableId);
  if (!row) {
    await getProfile(); // legt die Einstellungen-Zeile an, falls noch keine existiert
    row = await firstRow(tableId);
  }
  if (!row) throw new PublicError("Einstellungen-Zeile nicht gefunden.");

  const config = getNocoConfig();
  await ncFetch(`${config.baseUrl}/api/v2/tables/${tableId}/records`, {
    method: "PATCH",
    headers: ncHeaders(config.apiToken),
    body: JSON.stringify({ Id: row.Id, Textbausteine: JSON.stringify(clean) }),
  });
  return clean;
}
