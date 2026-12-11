/**
 * Vorgefertigte Textbausteine fuer Fachinformatiker/-innen Systemintegration.
 * Rein clientseitig nutzbar (keine Server-Imports). Die Bausteine sind
 * neutral formuliert und sollen nach dem Einfuegen an die tatsaechlich
 * erledigte Arbeit angepasst werden - sie ersetzen keine eigene Beschreibung.
 */

export interface BausteinGruppe {
  kategorie: string;
  items: string[];
}

export const FISI_BAUSTEINE: BausteinGruppe[] = [
  {
    kategorie: "Support",
    items: [
      "Bearbeitung von Support-Tickets im Ticketsystem (Fehleranalyse und Lösung von Benutzerproblemen)",
      "Telefonischer und persönlicher Anwendersupport bei Hard- und Softwareproblemen",
      "Einrichtung und Zurücksetzen von Benutzerkonten und Passwörtern",
      "Fehleranalyse und Behebung von Druckerproblemen",
      "Dokumentation gelöster Störungen im Ticketsystem",
      "Rücksprache mit Anwendern zur Klärung von Störungsmeldungen",
    ],
  },
  {
    kategorie: "Clients",
    items: [
      "Installation und Konfiguration eines Arbeitsplatzrechners (Betriebssystem, Treiber, Standardsoftware)",
      "Softwareverteilung und Installation von Anwendungen auf Clientrechnern",
      "Aufnahme von Rechnern in die Domäne und Einrichtung von Benutzerprofilen",
      "Austausch und Einrichtung von Hardware (Monitor, Dockingstation, Peripheriegeräte)",
      "Installation von Betriebssystem-Updates und Patches auf Clientrechnern",
      "Vorbereitung und Ausgabe von Arbeitsplätzen für neue Mitarbeiter",
      "Inventarisierung von Hardware und Aktualisierung der Bestandsliste",
    ],
  },
  {
    kategorie: "Server",
    items: [
      "Installation und Grundkonfiguration eines Servers (Betriebssystem, Netzwerk, Updates)",
      "Einrichtung und Verwaltung virtueller Maschinen",
      "Verwaltung von Benutzern, Gruppen und Berechtigungen im Verzeichnisdienst",
      "Konfiguration von Freigaben und Dateiberechtigungen auf dem Dateiserver",
      "Einrichtung und Anpassung von Gruppenrichtlinien",
      "Durchführung von Updates und Wartungsarbeiten an Servern",
      "Überprüfung von Systemprotokollen und Dienststatus",
    ],
  },
  {
    kategorie: "Netzwerk",
    items: [
      "Konfiguration von Netzwerkkomponenten (Switch, Router, WLAN-Access-Point)",
      "Planung und Einrichtung von VLANs und IP-Adressbereichen",
      "Fehleranalyse bei Netzwerkproblemen (Kabel, Ports, IP-Konfiguration, DNS)",
      "Verlegen und Prüfen von Netzwerkkabeln sowie Beschriftung von Patchfeldern",
      "Konfiguration von DHCP und DNS",
      "Einrichtung von VPN-Zugängen für Mitarbeiter",
      "Dokumentation der Netzwerkstruktur und Aktualisierung von Netzplänen",
    ],
  },
  {
    kategorie: "Backup & Sicherheit",
    items: [
      "Überprüfung und Kontrolle der Datensicherungen",
      "Einrichtung und Test von Backup-Jobs",
      "Durchführung einer Datenwiederherstellung aus dem Backup",
      "Aktualisierung von Virenschutz und Sicherheitseinstellungen",
      "Überprüfung von Benutzerberechtigungen nach dem Prinzip der minimalen Rechte",
      "Einrichtung der Zwei-Faktor-Authentifizierung für Benutzerkonten",
      "Unterweisung zu IT-Sicherheit und Datenschutz",
    ],
  },
  {
    kategorie: "Cloud & Kommunikation",
    items: [
      "Verwaltung von Benutzern und Lizenzen in Microsoft 365",
      "Einrichtung von Postfächern und E-Mail-Konten",
      "Einrichtung von Mobilgeräten (Smartphones, Tablets) und Anbindung an das Firmennetz",
      "Konfiguration von Telefonie- und Videokonferenzsystemen",
    ],
  },
  {
    kategorie: "Monitoring & Wartung",
    items: [
      "Überwachung von Systemen über das Monitoring (Auslastung, Speicherplatz, Dienste)",
      "Durchführung regelmäßiger Wartungsarbeiten (Firmware- und Software-Updates)",
      "Auswertung von Log-Dateien zur Fehlersuche",
    ],
  },
  {
    kategorie: "Projekt & Doku",
    items: [
      "Erstellung und Pflege technischer Dokumentation (Anleitungen, Handbücher)",
      "Anforderungsanalyse und Planung eines Projekts (Ist-/Soll-Analyse)",
      "Recherche und Angebotsvergleich von Hard- und Software",
      "Testen und Abnahme installierter Systeme",
      "Erstellung der Projektdokumentation für die Abschlussprüfung",
      "Teilnahme an Teambesprechungen und Abstimmung offener Aufgaben",
      "Einweisung von Anwendern in neue Systeme oder Software",
    ],
  },
  {
    kategorie: "Lernen",
    items: [
      "Einarbeitung in neue Technologien anhand der Herstellerdokumentation",
      "Wiederholung von Lernthemen zur Vorbereitung auf Berufsschule und Prüfungen",
      "Unterweisung durch den Ausbilder zu betrieblichen Abläufen",
    ],
  },
];

/** Bereinigt eigene Textbausteine: nur Strings, getrimmt, 1-300 Zeichen, ohne Duplikate, max. 60. */
export function sanitizeBausteine(input: unknown): string[] {
  if (!Array.isArray(input)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of input) {
    if (typeof item !== "string") continue;
    const text = item.replace(/\s+/g, " ").trim();
    if (!text || text.length > 300 || seen.has(text)) continue;
    seen.add(text);
    out.push(text);
    if (out.length >= 60) break;
  }
  return out;
}
