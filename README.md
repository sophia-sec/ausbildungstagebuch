# Ausbildungstagebuch

Ein digitales Berichtsheft für die Ausbildung zum **Fachinformatiker für Systemintegration (FiSi)**.
Statt Wochennachweise von Hand zu schreiben, trägt man Tätigkeiten täglich in einer Weboberfläche ein
und erzeugt daraus den wöchentlichen Ausbildungsnachweis als A4-PDF, den der Ausbildungsbetrieb
unterschreibt und der wieder hochgeladen werden kann.

> Persönliches Lern- und Portfolio-Projekt. Alle Beispiele in diesem Repository sind erfunden;
> es enthalten keine echten Einträge, Zugangsdaten oder Namen.

## Funktionen

- **Tagesansicht**: pro Tag mehrere Tätigkeiten mit flexibler Dauer-Eingabe (`1 Std 30 Min`, `45 Min`),
  Umsortieren, Duplizieren und „Vom letzten Arbeitstag übernehmen“.
- **Textbausteine** für typische FiSi-Tätigkeiten (Support, Clients, Server, Netzwerk, …) als Formulierungshilfe.
- **Wochenübersicht** mit Fortschrittsring gegen die konfigurierte Wochenstundenzahl.
- **Lückenprüfung**: Werktage ohne Eintrag oder ohne Dauer werden markiert; Feiertage (Brandenburg) und
  Urlaub/Krank/Berufsschule werden berücksichtigt.
- **Wochennachweis als PDF** (A4, angelehnt an das IHK-Berichtsheft) mit Upload der unterschriebenen Fassung.
- **Freigabe-Workflow**: Eine Leserrolle (z. B. Ausbilder/in) kann Wochen lesen, freigeben oder ablehnen;
  optional Benachrichtigung per Webhook.
- **Berufsschule automatisch aus WebUntis** (optional): Stundenplan wird abgeglichen, leere Schultage werden
  befüllt und bei Ausfall angepasst; von Hand geänderte Einträge bleiben unangetastet.
- **„Mit KI verbessern“** (optional): Formulierungen per lokalem Ollama-Modell oder Webhook glätten.
- **Rollen & Login**: SSO über OpenID Connect (Authentik) mit Besitzer-/Leser-Rolle, Rate-Limit am offenen PDF-Endpunkt.

## Architektur

```
Browser ──► Next.js-App (Auth.js, Tailwind) ──► NocoDB (REST-API, Postgres dahinter)
               │  ├─ PDF-Erzeugung (@react-pdf/renderer)
               │  ├─ WebUntis-Sync (optional, Hintergrundjob)
               │  └─ Ollama / Webhook (optional)
               └─ Volume für unterschriebene PDFs
```

| Baustein | Technik |
| --- | --- |
| Frontend & API | Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS |
| Login | Auth.js (next-auth v5) mit Authentik als OIDC-Provider |
| Datenhaltung | [NocoDB](https://nocodb.com) – Tabellen werden beim Start automatisch angelegt/ergänzt |
| PDF | `@react-pdf/renderer` |
| Betrieb | Docker (mehrstufiges Dockerfile, Standalone-Output), Docker Compose |
| Hilfsskript | `scripts/nocodb_setup.py` (Python): legt die NocoDB-Tabellen manuell/auf frischer Instanz an |

NocoDB und der SSO-Provider laufen **separat** und sind nicht Teil des Compose-Stacks.

## Projektstruktur

```
.
├── docker-compose.yml     # startet den App-Container
├── .env.example           # Vorlage für alle Einstellungen (ohne Werte)
├── app/                   # Next.js-Anwendung
│   ├── Dockerfile
│   └── src/
│       ├── auth.ts, middleware.ts      # Login und Zugriffsschutz
│       ├── app/                        # Seiten und API-Routen
│       └── lib/                        # NocoDB-Client, PDF, WebUntis, Lückenprüfung, …
└── scripts/
    ├── nocodb_setup.py    # NocoDB-Tabellen einrichten (Dry-Run als Standard)
    └── requirements.txt
```

## Setup

Voraussetzungen: Docker + Docker Compose, eine laufende NocoDB-Instanz mit API-Token, ein OIDC-Provider (Authentik).

1. **Konfiguration anlegen**
   ```bash
   cp .env.example .env
   openssl rand -base64 33   # Wert für AUTH_SECRET
   ```
   Danach `.env` ausfüllen. Die wichtigsten Variablen:

   | Variable | Bedeutung |
   | --- | --- |
   | `NOCODB_BASE_URL`, `NC_API_TOKEN`, `TAGEBUCH_BASE_ID` | Zugang zu NocoDB und die Base für die Tagebuch-Tabellen |
   | `AUTH_SECRET`, `AUTH_URL` | Auth.js-Secret und öffentliche URL der App |
   | `AUTH_AUTHENTIK_ID/SECRET/ISSUER` | OIDC-Client (Provider-Typ **OAuth2/OpenID**, nicht Proxy) |
   | `OWNER_EMAIL` | Wer bearbeiten darf (**Pflicht**, sonst ist der Login gesperrt) |
   | `READER_EMAILS` | Kommagetrennt: Lese-/Freigaberolle |
   | `BASIC_AUTH_USER/PASSWORD` | Schutz des maschinell abrufbaren Endpunkts `/api/weekly/pdf` |
   | `TRAINEE_*`, `COMPANY_NAME`, `AUSBILDUNGSJAHR` | Startwerte für die Kopfzeile des Nachweises (später in den Einstellungen änderbar) |
   | `WEBUNTIS_*` | Optional: Schulsync, siehe Kommentare in `.env.example` |
   | `OLLAMA_MODEL`, `N8N_*_WEBHOOK_URL` | Optional: KI-Verbesserung und Benachrichtigungen |

   Redirect-URI im OIDC-Provider: `<AUTH_URL>/api/auth/callback/authentik`.

2. **Starten**
   ```bash
   docker compose up -d --build
   ```
   Die App läuft auf `http://localhost:3000` (`PUBLISHED_PORT` anpassbar). Beim Start legt sie fehlende
   NocoDB-Tabellen/Spalten selbst an (`docker compose logs app`, Zeilen mit `[startup]`).

3. **Lokale Entwicklung**
   ```bash
   cd app
   npm ci
   npm run dev      # Variablen dafür in app/.env.local, AUTH_URL=http://localhost:3000
   npm run build    # Produktions-Build
   ```

4. **Optional – NocoDB manuell vorbereiten**
   ```bash
   cd scripts && pip install -r requirements.txt
   python nocodb_setup.py   # Dry-Run; danach DRY_RUN = False setzen
   ```

## Sicherheit

- Secrets liegen ausschließlich in `.env` (per `.gitignore` ausgeschlossen), nie im Code.
- Container läuft ohne Linux-Capabilities und mit `no-new-privileges`.
- Alle Seiten und APIs sind per Middleware geschützt; nur `/api/weekly/pdf` ist zusätzlich per Basic-Auth
  mit Bremse gegen Passwort-Raten erreichbar.
- Wer nicht in `OWNER_EMAIL`/`READER_EMAILS` steht, wird abgewiesen.

## Hinweise

- Die Feiertagslogik ist auf **Brandenburg** ausgelegt (`app/src/lib/luecken.ts`) und für andere Bundesländer anzupassen.
- Die Oberfläche ist deutschsprachig.

## Screenshots

_Folgen: Screenshots mit reinen Beispieldaten (noch nicht erstellt)._

## Lizenz

Noch nicht festgelegt (Vorschlag: MIT).
