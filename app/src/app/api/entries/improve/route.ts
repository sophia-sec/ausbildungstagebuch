import { NextRequest, NextResponse } from "next/server";
import { requireOwner } from "@/lib/authz";
import { getOllamaConfig, improveWithOllama, OllamaError } from "@/lib/ollama";

/**
 * "Mit KI verbessern". Bevorzugt eine lokale Ollama-Instanz (OLLAMA_MODEL
 * gesetzt); ist Ollama nicht konfiguriert, faellt die Route auf den
 * bestehenden n8n-Webhook zurueck (N8N_IMPROVE_WEBHOOK_URL), falls gesetzt.
 */
export async function POST(req: NextRequest) {
  const denied = await requireOwner();
  if (denied) return denied;

  let text: string | undefined;
  try {
    ({ text } = (await req.json()) as { text?: string });
  } catch {
    return NextResponse.json({ error: "Ungültige Anfrage." }, { status: 400 });
  }
  if (typeof text !== "string" || !text.trim()) {
    return NextResponse.json({ error: "Kein Text übergeben." }, { status: 400 });
  }
  if (text.length > 2000) {
    return NextResponse.json({ error: "Text ist zu lang (max. 2000 Zeichen)." }, { status: 400 });
  }

  const ollama = getOllamaConfig();
  if (ollama) {
    try {
      const improved = await improveWithOllama(ollama, text);
      return NextResponse.json({ text: improved });
    } catch (err) {
      console.error(err);
      const message = err instanceof OllamaError ? err.message : "Unbekannter Fehler bei Ollama";
      return NextResponse.json({ error: message }, { status: 502 });
    }
  }

  const webhookUrl = process.env.N8N_IMPROVE_WEBHOOK_URL;
  if (!webhookUrl) {
    return NextResponse.json(
      {
        error:
          "KI-Verbesserung ist nicht konfiguriert (weder OLLAMA_MODEL noch N8N_IMPROVE_WEBHOOK_URL gesetzt).",
      },
      { status: 501 },
    );
  }

  try {
    const res = await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) throw new Error(`Webhook antwortete mit ${res.status}`);
    const data = (await res.json()) as { text?: unknown };
    if (typeof data.text !== "string" || !data.text.trim()) {
      throw new Error("Webhook-Antwort enthielt kein 'text'-Feld.");
    }
    return NextResponse.json({ text: data.text.trim().slice(0, 2000) });
  } catch (err) {
    console.error(err);
    const message = err instanceof Error ? err.message : "Unbekannter Fehler";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
