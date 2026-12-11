/**
 * Befüllt eine (leere) NocoDB-Base mit erfundenen Demo-Daten: fiktiver Betrieb,
 * fiktive Person, realistisch wirkende FiSi-Tätigkeiten der letzten Wochen.
 * Gedacht für Screenshots, Demos und lokale Entwicklung – NICHT für echte Daten.
 *
 *   NOCODB_BASE_URL=http://localhost:8080 NOCODB_ADMIN_EMAIL=... NOCODB_ADMIN_PASSWORD=... \
 *     npm run seed:demo
 *   (oder NC_API_TOKEN + TAGEBUCH_BASE_ID statt der Admin-Zugangsdaten)
 *
 * Optionen:  --force   vorhandene Einträge werden vorher gelöscht
 */
import { ensureNocoCredentials } from "@/lib/bootstrap";
import { createEntry, deleteEntry, ensureTagebuchSchemaReady, listEntries } from "@/lib/nocodb";
import { saveProfile } from "@/lib/profile";
import { setReview } from "@/lib/weeklyReview";
import { addDays, isoDate } from "@/lib/dates";
import { getWeekRange } from "@/lib/weekly";
import { feiertag } from "@/lib/holidays";

const force = process.argv.includes("--force");

// Erfundene Tätigkeiten (Betrieb, Berufsschule siehe unten). Reihenfolge = Wochentage rotierend.
const ACTIVITIES: Array<Array<[string, number]>> = [
  [
    [
      "Neuen Arbeitsplatz für eine Kollegin eingerichtet: Windows installiert, Domäne beigetreten, Standardsoftware verteilt.",
      3.5,
    ],
    ["Tickets im Service-Desk bearbeitet (Druckerzuordnung, Passwort-Reset, VPN-Zugang).", 3.25],
    ["Hardware-Bestand in der Inventarliste aktualisiert.", 1],
  ],
  [
    ["Switch-Konfiguration geprüft und VLAN-Zuordnung der Etagenverteiler dokumentiert.", 4],
    ["Patch-Kabel im Serverraum beschriftet und Netzwerkplan angepasst.", 2.25],
    ["Rücksprache mit dem Ausbilder zum Wartungsfenster am Freitag.", 1.5],
  ],
  [
    ["Virtuelle Maschine unter Proxmox angelegt und Linux-Grundkonfiguration durchgeführt.", 3.75],
    ["Backup-Job für die neue VM eingerichtet und Wiederherstellung getestet.", 3],
    ["Dokumentation der Schritte im Wiki ergänzt.", 1],
  ],
  [
    ["Mobile Geräte für ein neues Team vorbereitet (MDM-Profil, Updates, Etikettierung).", 4.25],
    ["Anwendersupport vor Ort: Monitor- und Dockingstation-Probleme behoben.", 2.5],
    ["Fehleranalyse zu einem langsamen Netzlaufwerk, Messwerte gesammelt.", 1.5],
  ],
  [
    ["Update-Planung: ausstehende Windows-Patches priorisiert und Testgruppe ausgewählt.", 3],
    ["Monitoring-Dashboard (Grafana) um Speicherplatz-Panels erweitert.", 3.25],
    ["Wochenrückblick mit dem Ausbilder, Lernziele für die nächste Woche notiert.", 1.5],
  ],
];

const SCHOOL: Array<[string, string]> = [
  [
    "Berufsschule: Netzwerktechnik (Subnetting, Routing-Grundlagen)",
    "IT-Systeme: Subnetting-Aufgaben und Routing-Grundlagen bearbeitet.",
  ],
  [
    "Berufsschule: Wirtschafts- und Sozialkunde, Englisch",
    "Wirtschafts- und Sozialkunde zum Ausbildungsvertrag, im Englischunterricht Fachbegriffe geübt.",
  ],
];

async function main() {
  await ensureNocoCredentials();
  await ensureTagebuchSchemaReady();

  const existing = await listEntries();
  if (existing.length > 0) {
    if (!force) {
      console.error(
        `Die Tagebuch-Tabelle enthält bereits ${existing.length} Einträge. Mit --force werden sie vorher gelöscht.`,
      );
      process.exit(1);
    }
    for (const entry of existing) await deleteEntry(entry.id);
  }

  const today = isoDate(new Date());
  const thisMonday = getWeekRange(new Date(`${today}T00:00:00`)).monday;
  const startMonday = addDays(thisMonday, -7 * 6);

  await saveProfile({
    traineeName: "Mia Muster",
    traineeBeruf: "Fachinformatiker/-in Systemintegration",
    companyName: "Beispiel IT-Service GmbH",
    ausbildungsjahr: "1",
    ausbildungsbeginn: startMonday,
    wochenstunden: 38.5,
    bundesland: "BB",
  });

  let count = 0;
  const add = async (
    date: string,
    text: string,
    hours: number,
    status = "neu",
    order = 1,
    note = "",
  ) => {
    await createEntry({
      Datum: date,
      Stichpunkte: note,
      "Finale Version": text,
      "Workflow-Status": status,
      Häkchen: false,
      Stunden: hours,
      Reihenfolge: order,
    });
    count += 1;
  };

  for (let w = 0; w < 7; w++) {
    const monday = addDays(thisMonday, -7 * (6 - w));
    for (let d = 0; d < 5; d++) {
      const date = addDays(monday, d);
      if (date > today) continue; // Zukunft bleibt leer
      if (feiertag(date, "BB")) continue;

      // Berufsschule: Mittwoch/Donnerstag in jeder zweiten Woche
      if (w % 2 === 1 && (d === 2 || d === 3)) {
        const [note, text] = SCHOOL[d - 2];
        await add(date, text, 7.7, "berufsschule", 1, note);
        continue;
      }
      if (w === 2 && d === 4) {
        await add(date, "Urlaub", 0, "urlaub");
        continue;
      }
      if (w === 4 && d === 1) {
        await add(date, "Krank", 0, "krank");
        continue;
      }
      if (w === 3 && d === 4) continue; // bewusst offene Lücke für die Demo
      if (date === today) continue; // heutiger Tag bleibt zum Ausfüllen leer

      const items = ACTIVITIES[(d + w) % ACTIVITIES.length];
      for (const [i, [text, hours]] of items.entries()) {
        await add(date, text, hours, "neu", i + 1);
      }
    }
  }

  const firstMonday = addDays(thisMonday, -7 * 6);
  await setReview(firstMonday, "freigegeben", "Sauber dokumentiert, weiter so.");
  await setReview(addDays(firstMonday, 7), "freigegeben", "");
  await setReview(
    addDays(firstMonday, 14),
    "abgelehnt",
    "Bitte beim Urlaubstag das Datum ergänzen und die Netzwerk-Tätigkeiten genauer beschreiben.",
  );

  console.log(`Demo-Daten angelegt: ${count} Einträge, Profil „Mia Muster“, 3 Wochen-Reviews.`);
}

main().catch((err) => {
  console.error("Seed fehlgeschlagen:", err instanceof Error ? err.message : err);
  process.exit(1);
});
