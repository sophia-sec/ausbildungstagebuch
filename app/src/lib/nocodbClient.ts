/**
 * Gemeinsame, einfache NocoDB-REST-Grundfunktionen (Config, Header, Fetch).
 * Wird von lib/nocodb.ts (Tagebuch-Eintraege) UND lib/settings.ts
 * (Einstellungen-Tabelle) sowie vom Startup-Schema-Check verwendet.
 */

export interface NocoConfig {
  baseUrl: string;
  apiToken: string;
  baseId: string;
}

export function getNocoConfig(): NocoConfig {
  const baseUrl = process.env.NOCODB_BASE_URL;
  const apiToken = process.env.NC_API_TOKEN;
  const baseId = process.env.TAGEBUCH_BASE_ID;

  const missing: string[] = [];
  if (!baseUrl) missing.push("NOCODB_BASE_URL");
  if (!apiToken) missing.push("NC_API_TOKEN");
  if (!baseId) missing.push("TAGEBUCH_BASE_ID");
  if (missing.length > 0) {
    throw new Error(
      `Fehlende Umgebungsvariablen fuer NocoDB: ${missing.join(", ")}. Bitte .env pruefen.`,
    );
  }

  return {
    baseUrl: baseUrl!.replace(/\/+$/, ""),
    apiToken: apiToken!,
    baseId: baseId!,
  };
}

export function ncHeaders(apiToken: string): HeadersInit {
  return {
    "xc-token": apiToken,
    "Content-Type": "application/json",
  };
}

export async function ncFetch(url: string, init: RequestInit): Promise<Response> {
  const res = await fetch(url, { ...init, cache: "no-store" });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`NocoDB-Fehler (${res.status}) bei ${url}: ${body}`);
  }
  return res;
}

export interface NocoTableRef {
  id: string;
  title: string;
}

export async function listTables(config: NocoConfig): Promise<NocoTableRef[]> {
  const headers = ncHeaders(config.apiToken);
  const res = await ncFetch(`${config.baseUrl}/api/v2/meta/bases/${config.baseId}/tables`, {
    headers,
  });
  const data = (await res.json()) as { list: NocoTableRef[] };
  return data.list;
}

export async function getTableColumns(
  config: NocoConfig,
  tableId: string,
): Promise<Array<{ title: string; id: string }>> {
  const headers = ncHeaders(config.apiToken);
  const res = await ncFetch(`${config.baseUrl}/api/v2/meta/tables/${tableId}`, { headers });
  const data = (await res.json()) as { columns: Array<{ title: string; id: string }> };
  return data.columns;
}
