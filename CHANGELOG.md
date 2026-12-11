# Changelog

Alle nennenswerten Änderungen an diesem Projekt. Das Format orientiert sich an
[Keep a Changelog](https://keepachangelog.com/de/1.1.0/), die Versionierung an
[Semantic Versioning](https://semver.org/lang/de/).

## [Unveröffentlicht]

## [1.0.0] – 2026-12-11

Erste öffentlich vorzeigbare Version.

### Hinzugefügt

- Einfache Installation per `install.sh` (Linux/macOS) und `install.ps1` (Windows) sowie
  Docker Compose mit mitgeliefertem NocoDB und Postgres; die App richtet Base, API-Token und
  Tabellen beim ersten Start selbst ein.
- Lokaler Login (E-Mail + Passwort) als Standard für Einzelnutzer; SSO über OpenID Connect
  (Authentik) bleibt per `AUTH_MODE=oidc` bzw. gesetztem `AUTH_AUTHENTIK_ISSUER` verfügbar.
- Feiertage und Lückenprüfung für alle 16 Bundesländer (`HOLIDAY_STATE` bzw. Einstellungen).
- Dunkelmodus (folgt dem System, umschaltbar), selbst gehostete Schrift, mitwachsende Textfelder,
  kompakte Wochenleiste auf dem Smartphone, Skip-Link, Fokusrahmen, ARIA-Beschriftungen.
- `npm run seed:demo` (erfundene Demo-Daten) und `npm run screenshots` (Playwright).
- ESLint, Prettier, Vitest (Feiertage, Wochen-/Stundenrechnung, Login, PDF), GitHub-Actions-CI.
- Dokumentation: README, Architektur, Migration bestehender Installationen.

### Geändert

- `page.tsx` in einzelne Komponenten aufgeteilt; Farben laufen über Theme-Token.
- Compose-Datei ist instanzneutral; Container-Namen, externe Netze u. Ä. gehören in die
  ignorierte `docker-compose.override.yml`.

### Entfernt

- Einmalige Hilfsskripte (Patch-Skripte, Import mit Echtdaten) und das separate Python-Setup-Skript.
