<div align="center">

# 📒 Ausbildungstagebuch

**Das digitale Berichtsheft für die Fachinformatiker-Ausbildung – Tätigkeiten täglich erfassen, Wochennachweis als PDF, alles selbst gehostet.**

[![CI](https://github.com/sophia-sec/ausbildungstagebuch/actions/workflows/ci.yml/badge.svg)](https://github.com/sophia-sec/ausbildungstagebuch/actions/workflows/ci.yml)
[![Lizenz: MIT](https://img.shields.io/badge/Lizenz-MIT-green.svg)](LICENSE)
![Next.js 15](https://img.shields.io/badge/Next.js-15-black?logo=nextdotjs)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178c6?logo=typescript&logoColor=white)
![Docker Compose](https://img.shields.io/badge/Docker-Compose-2496ed?logo=docker&logoColor=white)
![NocoDB](https://img.shields.io/badge/NocoDB-Backend-1f9f6f)

<img src="docs/hero.png" alt="Ausbildungstagebuch auf Desktop und Smartphone, hell und dunkel" width="100%">

🇬🇧 [English summary](README.en.md)

</div>

> Alle Bilder und Beispiele zeigen erfundene Demo-Daten (fiktive Person und Firma).

## Inhalt

- [Funktionen](#funktionen) · [Screenshots](#screenshots) · [Schnellstart](#schnellstart) · [Konfiguration](#konfiguration)
- [Update](#update) · [Architektur](#architektur) · [Entwicklung](#entwicklung) · [Sicherheit](#sicherheit)
- [Was ich dabei gelernt habe](#was-ich-dabei-gelernt-habe) · [Roadmap](#roadmap) · [Lizenz](#lizenz)

## Funktionen

- 📝 **Tagesansicht**: mehrere Tätigkeiten pro Tag, Dauer in 15-Minuten-Schritten, Umsortieren, Duplizieren, „Vom letzten Arbeitstag übernehmen“, Tagesart (Betrieb, Berufsschule, Urlaub, Krank).
- 🧩 **Textbausteine** für typische FiSi-Tätigkeiten (Support, Clients, Server, Netzwerk, …) plus eigene Bausteine.
- 📅 **Wochenübersicht** mit Fortschrittsring gegen die Wochenstunden, Lückenprüfung und Berichtsheft-Liste.
- 🗓️ **Feiertage für alle 16 Bundesländer** (Voreinstellung Brandenburg, in den Einstellungen wählbar).
- 📄 **Wochennachweis als PDF** im Layout des IHK-Berichtshefts, mit Upload der unterschriebenen Fassung.
- ✅ **Freigabe-Workflow**: Ausbilder/in (Leserrolle) gibt Wochen frei oder lehnt sie mit Rückmeldung ab.
- 🏫 **Berufsschule aus WebUntis** (optional): leere Schultage werden befüllt, Ausfälle angepasst.
- ✨ **„Mit KI verbessern“** (optional) über ein lokales Ollama-Modell oder einen Webhook.
- 🔐 **Anmeldung**: einfacher lokaler Login für Einzelnutzer **oder** Single Sign-on (OpenID Connect, z. B. Authentik).
- 🌗 Dunkelmodus, Smartphone-tauglich, Tastaturbedienung und Screenreader-Beschriftungen.

## Screenshots

| Hell | Dunkel |
| --- | --- |
| ![Tagesansicht hell](docs/screenshots/tagesansicht-desktop-light.png) | ![Tagesansicht dunkel](docs/screenshots/tagesansicht-desktop-dark.png) |
| ![Wochenübersicht hell](docs/screenshots/wochenuebersicht-desktop-light.png) | ![Wochenübersicht dunkel](docs/screenshots/wochenuebersicht-desktop-dark.png) |
| ![Einstellungen hell](docs/screenshots/einstellungen-desktop-light.png) | ![Einstellungen dunkel](docs/screenshots/einstellungen-desktop-dark.png) |

| Eintrag bearbeiten | Wochennachweis als PDF |
| --- | --- |
| ![Eintrag bearbeiten](docs/screenshots/eintrag-bearbeiten-desktop-light.png) | ![Wochennachweis-PDF](docs/screenshots/wochennachweis-pdf.png) |

| Smartphone hell | Smartphone dunkel | Wochenübersicht mobil |
| --- | --- | --- |
| <img src="docs/screenshots/tagesansicht-mobil-light.png" width="240"> | <img src="docs/screenshots/tagesansicht-mobil-dark.png" width="240"> | <img src="docs/screenshots/wochenuebersicht-mobil-light.png" width="240"> |

## Schnellstart

⏱️ Etwa 5 Minuten. Voraussetzung: [Docker](https://docs.docker.com/get-docker/) mit Compose-Plugin (unter Windows: Docker Desktop).
Danach genügt ein Befehl; das Skript prüft Docker, erzeugt eine `.env` mit zufälligen Geheimnissen, fragt das
Nötigste ab, startet den Stack und nennt die Adresse.

**Linux / macOS**

```bash
git clone https://github.com/sophia-sec/ausbildungstagebuch.git
cd ausbildungstagebuch
./install.sh
```

**Windows (PowerShell)**

```powershell
git clone https://github.com/sophia-sec/ausbildungstagebuch.git
cd ausbildungstagebuch
powershell -ExecutionPolicy Bypass -File .\install.ps1
```

Anschließend ist die App unter <http://localhost:3000> erreichbar (Port abfragbar/änderbar). Der erste Start
dauert einige Minuten, weil das Image gebaut wird. Mitgeliefert werden NocoDB und Postgres; die App legt
Datenbank-Base, API-Token und Tabellen selbst an.

**Ohne Skript** – manuell:

```bash
cp .env.example .env      # AUTH_SECRET, OWNER_EMAIL, OWNER_PASSWORD, POSTGRES_PASSWORD,
                          # NC_AUTH_JWT_SECRET, NOCODB_ADMIN_EMAIL/-PASSWORD ausfüllen
docker compose up -d --build
```

`./install.sh --help` bzw. `Get-Help .\install.ps1` zeigen Optionen (z. B. `--yes` für den Betrieb ohne Rückfragen).

### Demo-Daten ausprobieren

```bash
cd app && npm ci
NOCODB_BASE_URL=http://localhost:8080 NOCODB_ADMIN_EMAIL=… NOCODB_ADMIN_PASSWORD=… npm run seed:demo
```

Spielt erfundene Einträge für „Mia Muster“ ein (mit `--force` werden vorhandene Einträge vorher gelöscht).

### Eigene NocoDB statt der mitgelieferten

`COMPOSE_PROFILES=` in der `.env` leeren und `NOCODB_BASE_URL`, `NC_API_TOKEN`, `TAGEBUCH_BASE_ID` setzen.
Dann startet nur die App. Für Besonderheiten (feste Container-Namen, externes Docker-Netz hinter einem
Reverse-Proxy) die Vorlage `docker-compose.override.example.yml` nach `docker-compose.override.yml`
kopieren – sie wird nicht versioniert.

## Konfiguration

Alle Einstellungen stehen in der `.env` (Vorlage: [`.env.example`](.env.example)). Nur `AUTH_SECRET` und
`OWNER_EMAIL` sind immer Pflicht.

| Variable | Voreinstellung | Bedeutung |
| --- | --- | --- |
| `COMPOSE_PROFILES` | `bundled` | `bundled` startet NocoDB + Postgres mit; leer = nur die App (eigene NocoDB). |
| `PUBLISHED_PORT` | `3000` | Port der App auf dem Rechner. |
| `AUTH_URL` | `http://localhost:3000` | Öffentliche Adresse der App (Login-Weiterleitungen); hinter Proxy die https-Adresse. |
| `TZ` | `Europe/Berlin` | Zeitzone. |
| `AUTH_MODE` | automatisch | `local` (E-Mail + Passwort) oder `oidc` (SSO). Leer: `oidc`, wenn `AUTH_AUTHENTIK_ISSUER` gesetzt ist, sonst `local`. |
| `AUTH_SECRET` | – | Geheimer Schlüssel für Sitzungen (`openssl rand -base64 33`). **Pflicht.** |
| `OWNER_EMAIL` | – | Wer bearbeiten darf; im lokalen Modus der Login-Name. **Pflicht.** |
| `OWNER_PASSWORD` | – | Passwort des Besitzers (nur `local`). |
| `READER_EMAILS` | – | Kommagetrennt: Lesezugriff und Wochenfreigabe (z. B. Ausbilder/in). |
| `READER_PASSWORD` | – | Gemeinsames Passwort der Leser (nur `local`). |
| `AUTH_AUTHENTIK_ID`, `AUTH_AUTHENTIK_SECRET`, `AUTH_AUTHENTIK_ISSUER` | – | OIDC-Client (nur `oidc`); Redirect-URI: `<AUTH_URL>/api/auth/callback/authentik`. |
| `POSTGRES_PASSWORD` | – | Passwort der mitgelieferten Datenbank (`bundled`). |
| `NC_AUTH_JWT_SECRET` | – | JWT-Geheimnis der mitgelieferten NocoDB (`bundled`). |
| `NOCODB_ADMIN_EMAIL`, `NOCODB_ADMIN_PASSWORD` | – | Admin der mitgelieferten NocoDB; die App richtet damit Base und API-Token ein. Passwort mit Groß-/Kleinbuchstaben, Ziffer, Sonderzeichen. |
| `NOCODB_PORT` | `8080` | Lokaler Port (nur 127.0.0.1) der NocoDB-Oberfläche. |
| `NOCODB_IMAGE_TAG` | `2026.11.0` | Version des NocoDB-Images. |
| `NOCODB_BASE_URL` | `http://nocodb:8080` | Adresse der NocoDB (nur bei eigener Instanz ändern). |
| `NC_API_TOKEN`, `TAGEBUCH_BASE_ID` | – | Zugang zu einer eigenen NocoDB; bei `bundled` automatisch. |
| `TRAINEE_NAME`, `TRAINEE_BERUF`, `COMPANY_NAME`, `AUSBILDUNGSJAHR`, `AUSBILDUNGSBEGINN` | – / FiSi / – / `1` / – | Startwerte der Einstellungen (später in der App änderbar). Beginn als `JJJJ-MM-TT`. |
| `HOLIDAY_STATE` | `BB` | Bundesland für Feiertage: `BW BY BE BB HB HH HE MV NI NW RP SL SN ST SH TH`. |
| `BASIC_AUTH_USER`, `BASIC_AUTH_PASSWORD` | – | Basic-Auth für `/api/weekly/pdf` (Automatisierung, z. B. n8n); leer = nur mit Login. |
| `OLLAMA_MODEL`, `OLLAMA_URL`, `OLLAMA_TIMEOUT_MS` | – / Docker-Host:11434 / `45000` | Lokale KI-Verbesserung der Formulierungen. |
| `N8N_IMPROVE_WEBHOOK_URL` | – | Alternative zu Ollama: Webhook für die KI-Verbesserung. |
| `N8N_NOTIFY_WEBHOOK_URL` | – | Webhook bei Freigabe/Ablehnung einer Woche. |
| `WEBUNTIS_SERVER`, `WEBUNTIS_SCHULE`, `WEBUNTIS_BENUTZER`, `WEBUNTIS_PASSWORT` | – | Zugang für den Berufsschul-Abgleich (nur lesend). |
| `WEBUNTIS_KLASSE`, `WEBUNTIS_FAECHER` | – | Klassen-Stundenplan statt persönlichem; eigene Fachnamen (`fs06=Fachstufe 6;lf7=Lernfeld 7`). |
| `WEBUNTIS_TAGE_ZURUECK`, `WEBUNTIS_SYNC_STUNDEN`, `WEBUNTIS_INHALTE` | `42`, `6`, `an` | Rückblick in Tagen, Abgleich-Intervall in Stunden, Unterrichtsinhalte übernehmen. |
| `SIGNED_DOCS_VOLUME` | `ausbildungstagebuch_signed_docs` | Name des Docker-Volumes für unterschriebene PDFs. |

## Update

```bash
git pull
docker compose up -d --build
```

`.env` und `docker-compose.override.yml` sind nicht versioniert und bleiben unberührt. Neue Optionen stehen im
[CHANGELOG](CHANGELOG.md); alle haben Voreinstellungen. Daten liegen in NocoDB (Volume `db_data`/`nocodb_data`)
und im Volume `signed_docs` – sie überstehen Updates. Backup z. B. mit
`docker compose exec db pg_dump -U nocodb nocodb > backup.sql`.

Eine bereits laufende, ältere Instanz stellst du mit [docs/MIGRATION.md](docs/MIGRATION.md) um.

## Architektur

```mermaid
flowchart LR
    Browser["Browser<br/>(Desktop / Smartphone)"] -->|HTTPS| App
    subgraph Compose["Docker Compose"]
        App["Next.js-App<br/>(Auth.js, API-Routen, PDF)"] -->|REST + API-Token| Noco["NocoDB"]
        Noco --> PG[("Postgres")]
        App --- Vol[("Volume:<br/>unterschriebene PDFs")]
    end
    App -.->|optional| SSO["OIDC / Authentik"]
    App -.->|optional| Untis["WebUntis"]
    App -.->|optional| LLM["Ollama / Webhook"]
```

Die App ist eine einzelne Next.js-Anwendung; NocoDB (mit Postgres) dient als Datenschicht und wird beim
ersten Start automatisch eingerichtet. Details, Datenmodell und Rollenkonzept stehen in
[docs/ARCHITEKTUR.md](docs/ARCHITEKTUR.md).

## Entwicklung

```bash
cd app
npm ci
npm run dev            # Entwicklungsserver (Konfiguration in app/.env.local)
npm run check          # Lint + Typecheck + Tests
npm run build          # Produktions-Build
npm run seed:demo      # Demo-Daten in die konfigurierte NocoDB schreiben
npm run screenshots    # README-Screenshots mit Playwright neu erzeugen
```

Die CI (GitHub Actions) führt Lint, Prettier-Prüfung, Typecheck, Tests, Build, Docker-Build und einen
Secret-Scan aus. Mehr in [CONTRIBUTING.md](CONTRIBUTING.md) und [docs/ARCHITEKTUR.md](docs/ARCHITEKTUR.md).

## Technik

Next.js 15 (App Router) · React 19 · TypeScript · Tailwind CSS · Auth.js (next-auth v5) · NocoDB (REST) ·
`@react-pdf/renderer` · Vitest · Docker Compose.

## Sicherheit

- Geheimnisse liegen nur in der `.env` (per `.gitignore` ausgeschlossen); `install.sh`/`install.ps1` erzeugen
  zufällige Werte.
- Container ohne Linux-Capabilities und mit `no-new-privileges`; die mitgelieferte NocoDB ist nur auf
  `127.0.0.1` erreichbar.
- Alle Seiten und APIs sind durch Middleware geschützt; Login-Versuche und der PDF-Endpunkt sind gegen
  Passwort-Raten begrenzt; ändernde Aufrufe prüfen die Herkunft (CSRF).
- Betrieb über das Internet nur hinter HTTPS (Reverse-Proxy/Tunnel) und mit starkem Passwort oder SSO.

## Was ich dabei gelernt habe

Das Projekt ist aus meinem eigenen Bedarf in der Ausbildung entstanden und mit der Zeit zu einer vollständigen,
installierbaren Anwendung gewachsen. Dabei habe ich vor allem gelernt:

- **Betrieb statt nur Code:** Ein Stack aus App, NocoDB und Postgres will sauber konfiguriert, mit Healthchecks
  versehen und updatefähig sein. Docker Compose, Volumes, Netzwerke und Profile sind für mich dadurch greifbar geworden.
- **Konfiguration von Code trennen:** Eine laufende Instanz und das öffentliche Projekt müssen sich vertragen.
  Alles Instanzspezifische liegt in `.env` und einer nicht versionierten Override-Datei, sodass ein `git pull` nichts überschreibt.
- **Sicherheit von Anfang an:** Geheimnisse außerhalb des Repositorys, Rollen (Besitzer/Leser), Schutz gegen
  Passwort-Raten und CSRF, Secret-Scans in der CI und ein Blick auf die Git-Historie vor dem Veröffentlichen.
- **Wartbarkeit:** Eine 2.000-Zeilen-Datei in Komponenten zu zerlegen, Linting, Formatierung, Typprüfung und Tests
  (Feiertage, Wochenrechnung, Login, PDF) einzuführen und über CI abzusichern, hat Änderungen deutlich weniger riskant gemacht.
- **Barrierefreiheit und Gestaltung:** Kontraste, Fokusrahmen, Dunkelmodus und eine brauchbare Smartphone-Ansicht
  sind Arbeit, kein Beiwerk – aber sie machen eine Anwendung erst wirklich nutzbar.
- **Dokumentation:** Installationsskripte für Linux und Windows, Migrationsanleitung und Architekturübersicht
  zwingen dazu, die eigenen Entscheidungen zu erklären.

## Roadmap

- [ ] Englische Oberfläche (Internationalisierung)
- [ ] Mehrere Auszubildende bzw. Mandanten in einer Instanz
- [ ] Eigene Passwörter pro Leser und Passwort-Änderung in der App
- [ ] Export des gesamten Berichtshefts als ZIP/Sammel-PDF
- [ ] Automatische Tests im Browser (Playwright) für die wichtigsten Abläufe
- [ ] Optionale Erinnerungen bei offenen Tagen (E-Mail/Webhook)
- [ ] Anpassbare PDF-Vorlagen für weitere Kammern/Berufe

Ideen und Fehler gern als [Issue](https://github.com/sophia-sec/ausbildungstagebuch/issues).

## Lizenz

[MIT](LICENSE) © 2026 Sophia Wendt
