import { mkdir, readFile, writeFile } from "fs/promises";
import path from "path";

/**
 * Automatische Ersteinrichtung für den mitgelieferten NocoDB-Container.
 *
 * Sind NC_API_TOKEN und TAGEBUCH_BASE_ID nicht gesetzt, aber NOCODB_ADMIN_EMAIL /
 * NOCODB_ADMIN_PASSWORD vorhanden (dieselben Werte, mit denen NocoDB seinen
 * Admin anlegt), meldet sich die App dort an, legt eine Base "Ausbildungstagebuch"
 * und einen API-Token an und merkt sich beides im Datenvolumen. Wer NocoDB selbst
 * betreibt und Token/Base-ID per .env setzt, ist davon nicht betroffen.
 */

const BASE_TITLE = "Ausbildungstagebuch";
const TOKEN_DESCRIPTION = "ausbildungstagebuch-app";

interface Stored {
  token: string;
  baseId: string;
}

function stateFile(): string {
  // Im selben (persistenten) Volumen wie die unterschriebenen PDFs.
  const dir = process.env.SIGNED_DOCS_DIR ?? "/app/data/signed";
  return path.join(dir, ".bootstrap.json");
}

async function api<T>(baseUrl: string, route: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${baseUrl}${route}`, {
    ...init,
    headers: { "Content-Type": "application/json", ...init.headers },
    cache: "no-store",
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`NocoDB ${route} -> ${res.status} ${body.slice(0, 200)}`);
  }
  return (await res.json()) as T;
}

async function waitForNocoDb(baseUrl: string, attempts = 60): Promise<void> {
  for (let i = 0; i < attempts; i++) {
    try {
      const res = await fetch(`${baseUrl}/api/v1/health`, { cache: "no-store" });
      if (res.ok) return;
    } catch {
      // noch nicht erreichbar
    }
    await new Promise((r) => setTimeout(r, 2000));
  }
  throw new Error(`NocoDB unter ${baseUrl} nicht erreichbar.`);
}

async function tokenWorks(baseUrl: string, stored: Stored): Promise<boolean> {
  try {
    await api(baseUrl, `/api/v2/meta/bases/${stored.baseId}/tables`, {
      headers: { "xc-token": stored.token },
    });
    return true;
  } catch {
    return false;
  }
}

async function createStored(baseUrl: string, email: string, password: string): Promise<Stored> {
  const login = await api<{ token: string }>(baseUrl, "/api/v1/auth/user/signin", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
  const auth = { "xc-auth": login.token };

  const bases = await api<{ list: { id: string; title: string }[] }>(
    baseUrl,
    "/api/v2/meta/bases",
    {
      headers: auth,
    },
  );
  const existing = bases.list.find((b) => b.title === BASE_TITLE);
  const baseId =
    existing?.id ??
    (
      await api<{ id: string }>(baseUrl, "/api/v2/meta/bases", {
        method: "POST",
        headers: auth,
        body: JSON.stringify({ title: BASE_TITLE }),
      })
    ).id;

  const created = await api<{ token: string }>(baseUrl, "/api/v1/tokens", {
    method: "POST",
    headers: auth,
    body: JSON.stringify({ description: TOKEN_DESCRIPTION }),
  });
  return { token: created.token, baseId };
}

/** Setzt NC_API_TOKEN/TAGEBUCH_BASE_ID im Prozess, falls sie fehlen und ein Admin-Login vorliegt. */
export async function ensureNocoCredentials(): Promise<
  "configured" | "bootstrapped" | "restored" | "skipped"
> {
  if (process.env.NC_API_TOKEN && process.env.TAGEBUCH_BASE_ID) return "configured";

  const baseUrl = process.env.NOCODB_BASE_URL?.replace(/\/+$/, "");
  const email = process.env.NOCODB_ADMIN_EMAIL;
  const password = process.env.NOCODB_ADMIN_PASSWORD;
  if (!baseUrl || !email || !password) return "skipped";

  await waitForNocoDb(baseUrl);

  let stored: Stored | null = null;
  try {
    stored = JSON.parse(await readFile(stateFile(), "utf8")) as Stored;
    if (!(await tokenWorks(baseUrl, stored))) stored = null;
  } catch {
    stored = null;
  }

  let created = false;
  if (!stored) {
    created = true;
    stored = await createStored(baseUrl, email, password);
    try {
      const file = stateFile();
      await mkdir(path.dirname(file), { recursive: true });
      await writeFile(file, JSON.stringify(stored), { mode: 0o600 });
    } catch (err) {
      console.warn(
        "[bootstrap] Zugangsdaten konnten nicht im Datenvolumen gespeichert werden:",
        err,
      );
    }
  }

  process.env.NC_API_TOKEN = stored.token;
  process.env.TAGEBUCH_BASE_ID = stored.baseId;
  return created ? "bootstrapped" : "restored";
}
