/**
 * Anbindung an eine lokale Ollama-Instanz fuer die "Mit KI verbessern"-Funktion.
 * Erwartet die Standard-Ollama-API (POST /api/generate, stream: false).
 * Es werden bewusst keine Geheimnisse geloggt; die Basis-URL und das Modell
 * sind unkritisch und duerfen in Fehlermeldungen erscheinen.
 */

export interface OllamaConfig {
  url: string;
  model: string;
  timeoutMs: number;
}

/** Liest die Konfiguration aus den Umgebungsvariablen. null, wenn kein Modell gesetzt ist. */
export function getOllamaConfig(): OllamaConfig | null {
  const model = process.env.OLLAMA_MODEL?.trim();
  if (!model) return null;
  const url = (process.env.OLLAMA_URL?.trim() || "http://host.docker.internal:11434").replace(
    /\/+$/,
    "",
  );
  const timeoutMs = Number(process.env.OLLAMA_TIMEOUT_MS) || 45_000;
  return { url, model, timeoutMs };
}

const SYSTEM_PROMPT = `Du hilfst einem Auszubildenden, Stichpunkte aus seinem Ausbildungsnachweis (Berichtsheft) in einen sachlichen, vollstaendigen Satz oder zwei kurze Saetze umzuformulieren.
Regeln:
- Schreibe auf Deutsch, in der Vergangenheitsform, sachlich und in neutraler Ausbildungssprache.
- Erfinde KEINE Taetigkeiten, Werkzeuge, Systeme oder Details, die nicht im Text vorkommen oder sich nicht zwingend daraus ergeben.
- Keine Ich-Form ("Ich habe ..."), sondern direkt die Taetigkeit beschreiben (z.B. "Einrichtung eines Clientrechners ...").
- Keine Anrede, keine Einleitung, keine Anfuehrungszeichen, kein Markdown - gib NUR den fertigen Text zurueck.
- Maximal etwa 240 Zeichen.`;

/** Kuerzt sehr lange Eingaben, damit der Prompt nicht ausufert (Schutz, kein Qualitaetsmerkmal). */
function clampInput(text: string): string {
  const t = text.trim();
  return t.length > 600 ? t.slice(0, 600) : t;
}

/** Entfernt gelegentliche Anfuehrungszeichen/Praefixe, die Modelle trotz Anweisung anhaengen. */
function cleanOutput(text: string): string {
  let t = text.trim();
  t = t.replace(/^["'„“]+|["'„“]+$/g, "");
  t = t.replace(/^(Hier ist der( verbesserte)? Text:?|Verbesserter Text:?)\s*/i, "");
  return t.trim();
}

export class OllamaError extends Error {}

export async function improveWithOllama(config: OllamaConfig, text: string): Promise<string> {
  const input = clampInput(text);
  if (!input) throw new OllamaError("Kein Text übergeben.");

  let res: Response;
  try {
    res = await fetch(`${config.url}/api/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: config.model,
        system: SYSTEM_PROMPT,
        prompt: input,
        stream: false,
        options: { temperature: 0.3 },
      }),
      signal: AbortSignal.timeout(config.timeoutMs),
    });
  } catch (err) {
    if (err instanceof Error && err.name === "TimeoutError") {
      throw new OllamaError(
        `Ollama hat nicht innerhalb von ${config.timeoutMs / 1000}s geantwortet.`,
      );
    }
    throw new OllamaError(
      `Ollama unter ${config.url} nicht erreichbar. ` +
        `(Ursprünglicher Fehler: ${err instanceof Error ? err.message : err})`,
    );
  }

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new OllamaError(
      `Ollama antwortete mit ${res.status}${body ? `: ${body.slice(0, 200)}` : ""}`,
    );
  }

  const data = (await res.json()) as { response?: string; error?: string };
  if (data.error) throw new OllamaError(`Ollama-Fehler: ${data.error}`);
  const out = cleanOutput(data.response ?? "");
  if (!out) throw new OllamaError("Ollama lieferte eine leere Antwort.");
  return out;
}
