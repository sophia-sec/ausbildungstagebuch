import { getNocoConfig, ncHeaders, ncFetch, listTables, getTableColumns } from "@/lib/nocodbClient";

export type ReviewStatus = "offen" | "freigegeben" | "abgelehnt";

export interface WeeklyReview {
  week: string;
  status: ReviewStatus;
  feedback: string;
  updatedAt: string | null;
}

interface ReviewRecord {
  Id: number;
  Woche: string;
  Status: string;
  Feedback: string;
  Zeitpunkt: string | null;
}

const REQUIRED_COLUMNS = ["Woche", "Status", "Feedback", "Zeitpunkt"];

let cachedTableId: string | null = null;

export async function ensureReviewTable(): Promise<string> {
  if (cachedTableId) return cachedTableId;

  const config = getNocoConfig();
  const tables = await listTables(config);

  for (const table of tables) {
    const columns = await getTableColumns(config, table.id);
    const titles = new Set(columns.map((c) => c.title));
    if (REQUIRED_COLUMNS.every((c) => titles.has(c))) {
      cachedTableId = table.id;
      return table.id;
    }
  }

  const res = await ncFetch(`${config.baseUrl}/api/v2/meta/bases/${config.baseId}/tables`, {
    method: "POST",
    headers: ncHeaders(config.apiToken),
    body: JSON.stringify({
      table_name: "Freigaben",
      title: "Freigaben",
      columns: [
        { title: "Woche", uidt: "SingleLineText" },
        {
          title: "Status",
          uidt: "SingleSelect",
          colOptions: {
            options: [{ title: "offen" }, { title: "freigegeben" }, { title: "abgelehnt" }],
          },
        },
        { title: "Feedback", uidt: "LongText" },
        { title: "Zeitpunkt", uidt: "DateTime" },
      ],
    }),
  });
  const created = (await res.json()) as { id: string };
  cachedTableId = created.id;
  return created.id;
}

function toReview(record: ReviewRecord | null, week: string): WeeklyReview {
  if (!record) {
    return { week, status: "offen", feedback: "", updatedAt: null };
  }
  return {
    week,
    status: (record.Status as ReviewStatus) || "offen",
    feedback: record.Feedback ?? "",
    updatedAt: record.Zeitpunkt ?? null,
  };
}

async function findRecord(tableId: string, week: string): Promise<ReviewRecord | null> {
  const config = getNocoConfig();
  const where = encodeURIComponent(`(Woche,eq,${week})`);
  const res = await ncFetch(
    `${config.baseUrl}/api/v2/tables/${tableId}/records?where=${where}&limit=1`,
    { headers: ncHeaders(config.apiToken) },
  );
  const data = (await res.json()) as { list: ReviewRecord[] };
  return data.list[0] ?? null;
}

export async function getReview(week: string): Promise<WeeklyReview> {
  try {
    const tableId = await ensureReviewTable();
    const record = await findRecord(tableId, week);
    return toReview(record, week);
  } catch (err) {
    console.error("Konnte Freigabe-Status nicht laden:", err);
    return { week, status: "offen", feedback: "", updatedAt: null };
  }
}

export async function setReview(
  week: string,
  status: ReviewStatus,
  feedback: string,
): Promise<WeeklyReview> {
  const config = getNocoConfig();
  const tableId = await ensureReviewTable();
  const existing = await findRecord(tableId, week);
  const headers = ncHeaders(config.apiToken);
  const fields = {
    Woche: week,
    Status: status,
    Feedback: feedback,
    Zeitpunkt: new Date().toISOString(),
  };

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

  return { week, status, feedback, updatedAt: fields.Zeitpunkt };
}

/** Alle gespeicherten Freigaben (fuer die Wochenuebersicht in EINER Anfrage). */
export async function listReviews(): Promise<WeeklyReview[]> {
  const config = getNocoConfig();
  const tableId = await ensureReviewTable();
  const headers = ncHeaders(config.apiToken);
  const out: WeeklyReview[] = [];
  const limit = 100;
  for (let offset = 0; offset < 10_000; offset += limit) {
    const res = await ncFetch(
      `${config.baseUrl}/api/v2/tables/${tableId}/records?limit=${limit}&offset=${offset}`,
      { headers },
    );
    const data = (await res.json()) as { list: ReviewRecord[] };
    out.push(...data.list.filter((r) => r.Woche).map((r) => toReview(r, r.Woche)));
    if (data.list.length < limit) break;
  }
  return out;
}
