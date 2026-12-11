/**
 * Minimaler WebUntis-Client ueber die offizielle JSON-RPC-Schnittstelle
 * (https://<server>/WebUntis/jsonrpc.do?school=<schule>). Liest nur den
 * eigenen Stundenplan - es werden keine Daten in WebUntis geschrieben.
 * Zugangsdaten kommen ausschliesslich aus der .env (nur serverseitig).
 */

export interface WebUntisConfig {
  baseUrl: string; // z.B. https://example.webuntis.com
  school: string;
  user: string;
  password: string;
  /** Optional: Klassen-Stundenplan statt persoenlichem (Name wie in WebUntis, z.B. "FI24a"). */
  klasse?: string;
}

export interface Lesson {
  date: string; // yyyy-mm-dd
  start: number; // Minuten seit 0 Uhr
  end: number;
  subjects: { name: string; longname: string }[];
  cancelled: boolean;
  /** Lehrstoff/Thema aus dem Klassenbuch (falls die Schule es freigibt). */
  topic?: string;
}

export class WebUntisError extends Error {}

/** null, wenn WebUntis nicht (vollstaendig) konfiguriert ist. */
export function getWebUntisConfig(): WebUntisConfig | null {
  const server = process.env.WEBUNTIS_SERVER?.trim();
  const school = process.env.WEBUNTIS_SCHULE?.trim();
  const user = process.env.WEBUNTIS_BENUTZER?.trim();
  const password = process.env.WEBUNTIS_PASSWORT ?? "";
  if (!server || !school || !user || !password) return null;
  const baseUrl = (/^https?:\/\//.test(server) ? server : `https://${server}`)
    .replace(/\/+$/, "")
    .replace(/\/WebUntis.*$/i, "");
  return {
    baseUrl,
    school,
    user,
    password,
    klasse: process.env.WEBUNTIS_KLASSE?.trim() || undefined,
  };
}

const toUntisDate = (iso: string) => Number(iso.replaceAll("-", ""));
const fromUntisDate = (n: number) => {
  const s = String(n);
  return `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`;
};
const toMinutes = (hhmm: number) => Math.floor(hhmm / 100) * 60 + (hhmm % 100);

/** Bekannte WebUntis-Fehlercodes in verstaendliche Meldungen uebersetzen. */
function explain(code: number | undefined, message: string): string {
  if (code === -8504) return "WebUntis: Benutzername oder Passwort falsch.";
  if (code === -8520) return "WebUntis: Sitzung abgelaufen.";
  if (code === -8509 || code === -8998)
    return "WebUntis: Dieses Konto darf den Stundenplan nicht per Schnittstelle abrufen (Rechte bei der Schule).";
  if (code === -7004) return "WebUntis: Zeitraum liegt außerhalb des Schuljahres.";
  return `WebUntis-Fehler${code !== undefined ? ` (${code})` : ""}: ${message}`;
}

/** Lehrstoff-Text saeubern: HTML raus, Leerraum zusammenfassen, kuerzen. */
function cleanTopic(raw: string): string {
  const t = raw
    .replace(/<br\s*\/?>/gi, ", ")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, " ")
    .replace(/^[\s,;.-]+|[\s,;]+$/g, "")
    .trim();
  return t.length > 200 ? `${t.slice(0, 197).trimEnd()} …` : t;
}

const TOPIC_KEYS = ["teachingContent", "lessonTopic", "topic"];

/** Sucht fehlertolerant nach Lehrstoff-Feldern (Antwortformat ist nicht offiziell dokumentiert). */
function findTopics(node: unknown, out: string[] = [], depth = 0): string[] {
  if (depth > 6 || node === null || typeof node !== "object") return out;
  for (const [key, value] of Object.entries(node as Record<string, unknown>)) {
    if (TOPIC_KEYS.includes(key) && typeof value === "string" && value.trim()) out.push(value);
    else if (typeof value === "object") findTopics(value, out, depth + 1);
  }
  return out;
}

const hhmm = (minutes: number) =>
  `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}:00`;

export class WebUntisSession {
  private sessionId: string | null = null;
  private bearer: string | null | undefined; // undefined = noch nicht versucht, null = nicht verfuegbar
  private element: { id: number; type: number } | null = null;
  private seq = 0;

  constructor(private readonly config: WebUntisConfig) {}

  private async rpc<T>(method: string, params: unknown): Promise<T> {
    const url = `${this.config.baseUrl}/WebUntis/jsonrpc.do?school=${encodeURIComponent(this.config.school)}`;
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      Accept: "application/json",
    };
    if (this.sessionId) headers.Cookie = `JSESSIONID=${this.sessionId}`;

    let lastErr: unknown;
    // Kurze Wiederholung bei Netzwerk-/Serverproblemen (WebUntis ist morgens oft ueberlastet).
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const res = await fetch(url, {
          method: "POST",
          headers,
          body: JSON.stringify({ id: String(++this.seq), method, params, jsonrpc: "2.0" }),
          signal: AbortSignal.timeout(20_000),
          cache: "no-store",
        });
        if (res.status >= 500) throw new Error(`HTTP ${res.status}`);
        if (!res.ok)
          throw new WebUntisError(
            `WebUntis antwortete mit HTTP ${res.status} – Server/Schulname prüfen.`,
          );
        const data = (await res.json()) as {
          result?: T;
          error?: { code?: number; message?: string };
        };
        if (data.error)
          throw new WebUntisError(explain(data.error.code, data.error.message ?? "unbekannt"));
        return data.result as T;
      } catch (err) {
        if (err instanceof WebUntisError) throw err;
        lastErr = err;
        await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
      }
    }
    throw new WebUntisError(
      `WebUntis nicht erreichbar (${lastErr instanceof Error ? lastErr.message : String(lastErr)}).`,
    );
  }

  async login(): Promise<void> {
    const r = await this.rpc<{
      sessionId: string;
      personType?: number;
      personId?: number;
      klasseId?: number;
    }>("authenticate", {
      user: this.config.user,
      password: this.config.password,
      client: "ausbildungstagebuch",
    });
    this.sessionId = r.sessionId;

    if (this.config.klasse) {
      const klassen = await this.rpc<{ id: number; name: string }[]>("getKlassen", {});
      const k = klassen.find((x) => x.name.toLowerCase() === this.config.klasse!.toLowerCase());
      if (!k) throw new WebUntisError(`WebUntis: Klasse "${this.config.klasse}" nicht gefunden.`);
      this.element = { id: k.id, type: 1 };
    } else if (r.personId && r.personType) {
      this.element = { id: r.personId, type: r.personType };
    } else if (r.klasseId) {
      this.element = { id: r.klasseId, type: 1 };
    } else {
      throw new WebUntisError(
        "WebUntis: Konto ohne eigenen Stundenplan – bitte WEBUNTIS_KLASSE in .env setzen.",
      );
    }
  }

  async timetable(fromIso: string, toIso: string): Promise<Lesson[]> {
    if (!this.element) throw new WebUntisError("WebUntis: nicht eingeloggt.");
    type Raw = {
      date: number;
      startTime: number;
      endTime: number;
      su?: { name?: string; longname?: string }[];
      code?: string;
      lstype?: string;
    };
    const raw = await this.rpc<Raw[]>("getTimetable", {
      options: {
        element: this.element,
        startDate: toUntisDate(fromIso),
        endDate: toUntisDate(toIso),
        subjectFields: ["name", "longname"],
      },
    });
    return (
      raw
        // Nur echter Unterricht und Pruefungen - keine Sprechstunden/Bereitschaften/Pausenaufsichten.
        .filter((l) => !l.lstype || l.lstype === "ls" || l.lstype === "ex")
        .map((l) => ({
          date: fromUntisDate(l.date),
          start: toMinutes(l.startTime),
          end: toMinutes(l.endTime),
          subjects: (l.su ?? []).map((s) => ({ name: s.name ?? "", longname: s.longname ?? "" })),
          cancelled: l.code === "cancelled",
        }))
    );
  }

  /**
   * Ergaenzt `topic` (Lehrstoff) fuer stattgefundene Stunden ueber die
   * REST-Schnittstelle der WebUntis-Weboberflaeche. Liefert, wie viele
   * Stunden ein Thema bekommen haben, oder null, wenn die Schule den
   * Lehrstoff nicht freigibt - dann bleibt einfach alles ohne Thema.
   */
  async addTopics(lessons: Lesson[]): Promise<number | null> {
    if (!(await this.ensureBearer())) return null;
    const held = lessons.filter((l) => !l.cancelled);
    let found = 0;
    let failures = 0;
    // Max. 3 Anfragen gleichzeitig, um WebUntis nicht zu ueberlasten.
    for (let i = 0; i < held.length; i += 3) {
      await Promise.all(
        held.slice(i, i + 3).map(async (l) => {
          try {
            const topics = await this.topicsFor(l);
            if (topics) {
              l.topic = topics;
              found += 1;
            }
          } catch (err) {
            failures += 1;
            if (failures === 1) console.warn("[webuntis] Lehrstoff nicht abrufbar:", err);
          }
        }),
      );
      // Geht schon die erste Runde komplett schief, gibt es den Endpunkt hier nicht.
      if (i === 0 && failures > 0 && found === 0 && failures >= Math.min(3, held.length))
        return null;
    }
    return found;
  }

  private async ensureBearer(): Promise<boolean> {
    if (this.bearer !== undefined) return this.bearer !== null;
    this.bearer = null;
    if (!this.sessionId) return false;
    try {
      const school = Buffer.from(this.config.school).toString("base64");
      const res = await fetch(`${this.config.baseUrl}/WebUntis/api/token/new`, {
        headers: { Cookie: `JSESSIONID=${this.sessionId}; schoolname="_${school}"` },
        signal: AbortSignal.timeout(15_000),
        cache: "no-store",
      });
      const token = (await res.text()).trim();
      if (res.ok && /^[\w-]+\.[\w-]+\.[\w-]+$/.test(token)) this.bearer = token;
    } catch (err) {
      console.warn("[webuntis] Kein Token fuer Lehrstoff:", err);
    }
    return this.bearer !== null;
  }

  private async topicsFor(l: Lesson): Promise<string | null> {
    if (!this.element || !this.bearer) return null;
    const q = new URLSearchParams({
      elementId: String(this.element.id),
      elementType: String(this.element.type),
      startDateTime: `${l.date}T${hhmm(l.start)}`,
      endDateTime: `${l.date}T${hhmm(l.end)}`,
      homeworkOption: "DUE",
    });
    const res = await fetch(
      `${this.config.baseUrl}/WebUntis/api/rest/view/v2/calendar-entry/detail?${q}`,
      {
        headers: { Authorization: `Bearer ${this.bearer}`, Accept: "application/json" },
        signal: AbortSignal.timeout(15_000),
        cache: "no-store",
      },
    );
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as { calendarEntries?: unknown[] };
    // Bei parallelen Gruppen kommen mehrere Eintraege - bevorzugt den zum eigenen Fach.
    const entries = Array.isArray(data.calendarEntries) ? data.calendarEntries : [data];
    const subject = l.subjects[0]?.name.toLowerCase();
    const own = entries.filter((e) =>
      JSON.stringify((e as { subject?: unknown }).subject ?? "")
        .toLowerCase()
        .includes(`"${subject}"`),
    );
    const topics = [
      ...new Set(
        findTopics(own.length ? own : entries)
          .map(cleanTopic)
          .filter(Boolean),
      ),
    ];
    return topics.length ? topics.join("; ") : null;
  }

  async logout(): Promise<void> {
    if (!this.sessionId) return;
    await this.rpc("logout", {}).catch(() => undefined);
    this.sessionId = null;
  }
}
