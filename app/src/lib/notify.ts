export async function notifyReviewChange(
  week: string,
  status: "freigegeben" | "abgelehnt",
  feedback: string,
): Promise<void> {
  const url = process.env.N8N_NOTIFY_WEBHOOK_URL;
  if (!url) return;

  try {
    await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ week, status, feedback }),
      signal: AbortSignal.timeout(10_000),
    });
  } catch (err) {
    console.error("[notify] Webhook fehlgeschlagen:", err);
  }
}
