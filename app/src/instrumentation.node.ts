/** Start-Routinen der Node-Laufzeit (Schema-Prüfung, NocoDB-Bootstrap, WebUntis-Abgleich). */
export async function registerNode() {
  try {
    const { ensureNocoCredentials } = await import("@/lib/bootstrap");
    const state = await ensureNocoCredentials();
    if (state === "restored")
      console.log("[startup] NocoDB-Zugang aus dem Datenvolumen übernommen.");
    if (state === "bootstrapped")
      console.log("[startup] NocoDB-Base und API-Token automatisch eingerichtet.");
  } catch (err) {
    console.error(
      "[startup] Automatische NocoDB-Einrichtung fehlgeschlagen:",
      err instanceof Error ? err.message : err,
    );
  }

  const { ensureTagebuchSchemaReady } = await import("@/lib/nocodb");
  const { getProfile } = await import("@/lib/profile");
  const { ensureReviewTable } = await import("@/lib/weeklyReview");

  console.log("[startup] Pruefe NocoDB-Tabellenstruktur ...");

  try {
    await ensureTagebuchSchemaReady();
    console.log("[startup] Tagebuch-Tabelle OK (Datum, Finale Version, Workflow-Status, Stunden).");
  } catch (err) {
    console.error(
      "[startup] Tagebuch-Tabelle konnte nicht automatisch vorbereitet werden:",
      err instanceof Error ? err.message : err,
    );
  }

  try {
    const profile = await getProfile();
    console.log(
      `[startup] Einstellungen-Tabelle OK (Name: "${profile.traineeName || "-"}", ${profile.wochenstunden} Std/Woche).`,
    );
  } catch (err) {
    console.error(
      "[startup] Einstellungen-Tabelle konnte nicht automatisch vorbereitet werden:",
      err instanceof Error ? err.message : err,
    );
  }

  try {
    await ensureReviewTable();
    console.log("[startup] Freigaben-Tabelle OK.");
  } catch (err) {
    console.error(
      "[startup] Freigaben-Tabelle konnte nicht automatisch vorbereitet werden:",
      err instanceof Error ? err.message : err,
    );
  }

  // WebUntis-Abgleich: kurz nach dem Start und danach regelmaessig. Fehler
  // werden protokolliert und in den Einstellungen angezeigt, stoppen aber nie
  // die App - der naechste Lauf versucht es einfach erneut.
  const { getWebUntisConfig } = await import("@/lib/webuntis");
  if (getWebUntisConfig()) {
    const { runSchoolSync } = await import("@/lib/schulSync");
    const hours = Math.min(24, Math.max(1, Number(process.env.WEBUNTIS_SYNC_STUNDEN) || 6));
    const run = () => void runSchoolSync().catch((err) => console.error("[webuntis]", err));
    setTimeout(run, 30_000);
    setInterval(run, hours * 3_600_000).unref();
    console.log(`[startup] WebUntis-Abgleich aktiv (alle ${hours} Std).`);
  } else {
    console.log(
      "[startup] WebUntis nicht konfiguriert – Berufsschultage werden nicht automatisch eingetragen.",
    );
  }
}
