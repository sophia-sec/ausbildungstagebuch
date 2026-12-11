# Architektur

Das Ausbildungstagebuch besteht aus **einer** Next.js-Anwendung, die ihre Daten in
[NocoDB](https://nocodb.com) ablegt. NocoDB (mit Postgres) kann mitgeliefert oder extern
betrieben werden.

```mermaid
flowchart LR
    Browser["Browser<br/>(Desktop / Smartphone)"]
    subgraph Compose["Docker Compose"]
        App["Next.js-App<br/>(Auth.js, API-Routen, PDF)"]
        Noco["NocoDB"]
        PG[("Postgres")]
        Vol[("Volume:<br/>unterschriebene PDFs,<br/>Bootstrap-Zugang")]
    end
    SSO["OIDC-Anbieter<br/>(optional, z. B. Authentik)"]
    Untis["WebUntis<br/>(optional)"]
    LLM["Ollama / Webhook<br/>(optional)"]
    Auto["Automatisierung<br/>(optional, z. B. n8n)"]

    Browser -->|HTTPS| App
    App -->|REST-API, API-Token| Noco
    Noco --> PG
    App --- Vol
    App -.->|OIDC| SSO
    App -.->|Stundenplan, nur lesend| Untis
    App -.->|"Text verbessern"| LLM
    Auto -.->|"GET /api/weekly/pdf<br/>(Basic-Auth)"| App
    App -.->|Webhook bei Freigabe| Auto
```

## Komponenten

| Teil | Aufgabe |
| --- | --- |
| `app/src/app` | Seiten (`/`, `/login`) und API-Routen unter `/api/*` |
| `app/src/components` | Oberfläche: Tages-, Wochen- und Einstellungsansicht, Login, Navigation |
| `app/src/auth.config.ts`, `auth.ts` | Auth.js: edge-taugliche Regeln (Middleware) und Provider (lokal / OIDC) |
| `app/src/lib/nocodb*.ts` | NocoDB-REST-Client; legt Tabellen und Spalten bei Bedarf an |
| `app/src/lib/bootstrap.ts` | Erststart: Base und API-Token im mitgelieferten NocoDB anlegen |
| `app/src/lib/holidays.ts`, `luecken.ts` | Feiertage je Bundesland, Lückenprüfung |
| `app/src/lib/weekly*.ts` | Wochenberechnung, Freigaben, PDF-Erzeugung (`@react-pdf/renderer`) |
| `app/src/lib/schulSync.ts`, `webuntis.ts` | Optionaler Berufsschul-Abgleich aus WebUntis |
| `app/src/instrumentation*.ts` | Start-Routinen: Bootstrap, Schema-Prüfung, geplanter WebUntis-Abgleich |

## Datenmodell (NocoDB)

| Tabelle | Inhalt |
| --- | --- |
| `Tagebuch` | je Tätigkeit eine Zeile: Datum, Text, Dauer (Stunden), Status, Reihenfolge |
| `Einstellungen` | eine Zeile: Name, Beruf, Betrieb, Ausbildungsjahr/-beginn, Wochenstunden, Bundesland |
| Freigaben | je Woche: Status (offen/freigegeben/abgelehnt), Rückmeldung, Zeitpunkt |

Die Tabellen werden beim Start automatisch angelegt bzw. um fehlende Spalten ergänzt.
Unterschriebene Wochennachweise liegen als PDF im Docker-Volume `signed_docs`.

## Anmeldung und Rollen

```mermaid
flowchart TD
    A[Anfrage] --> B{Middleware<br/>auth.config.ts}
    B -->|/api/auth, /login, /api/health,<br/>/api/weekly/pdf| C[Ausnahmen]
    B -->|alles andere| D{Session?}
    D -->|nein| E[Login-Seite / 401 bei API]
    D -->|ja| F{Rolle}
    F -->|OWNER_EMAIL| G[Lesen + Schreiben]
    F -->|READER_EMAILS| H[Lesen + Wochen freigeben]
    C --> I["/api/weekly/pdf: Session ODER Basic-Auth<br/>(mit Bremse gegen Passwort-Raten)"]
```

- **Modus `local`:** E-Mail + Passwort aus `OWNER_*` / `READER_*` (Passwortvergleich zeitkonstant,
  Fehlversuche begrenzt).
- **Modus `oidc`:** Anmeldung über den OpenID-Connect-Anbieter; zugelassen sind nur die Adressen aus
  `OWNER_EMAIL` und `READER_EMAILS`.
- Änderende API-Aufrufe werden zusätzlich auf gleiche Herkunft geprüft (CSRF-Schutz).

## Konfiguration statt Code

Alles Instanzspezifische kommt aus Umgebungsvariablen (`.env`, siehe `.env.example`) oder der
lokalen, nicht versionierten `docker-compose.override.yml`. Im Code stehen nur Voreinstellungen
(z. B. Bundesland `BB`, wenn nichts anderes gewählt ist).
