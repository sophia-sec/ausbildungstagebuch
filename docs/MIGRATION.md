# Migration einer bestehenden Installation

Diese Anleitung beschreibt, wie eine **bereits laufende Instanz** (Compose-Projekt `ausbildungstagebuch`,
Container `at_app`, eigene NocoDB, SSO über Authentik) auf dieses Repository umgestellt wird – mit
**unveränderter `.env`**, denselben Daten und ohne neue Anmeldung bei NocoDB oder dem SSO-Anbieter.

> Die Umstellung ist reversibel: Daten liegen in NocoDB und im Docker-Volume
> `ausbildungstagebuch_signed_docs`; beides bleibt unangetastet. Der alte Ordner bleibt als Rückfallebene erhalten.

## Prinzip: Upstream und eigene Instanz getrennt

| Gehört ins Repository (Upstream) | Bleibt lokal (nicht versioniert) |
| --- | --- |
| Code, `docker-compose.yml`, `.env.example` | `.env` – alle Zugangsdaten und Einstellungen |
| Dokumentation, Tests, CI | `docker-compose.override.yml` – Container-Name, externes Netzwerk, Besonderheiten |
| `docker-compose.override.example.yml` als Vorlage | Docker-Volume mit unterschriebenen PDFs, NocoDB-Daten |

Beide lokalen Dateien stehen in der `.gitignore`; ein `git pull` kann sie nie überschreiben.

## Was bleibt, was ist neu?

**Unverändert übernommen** (gleicher Name, gleiche Bedeutung): `NOCODB_BASE_URL`, `NC_API_TOKEN`,
`TAGEBUCH_BASE_ID`, `PUBLISHED_PORT`, `BASIC_AUTH_USER/PASSWORD`, `TRAINEE_NAME`, `TRAINEE_BERUF`,
`COMPANY_NAME`, `AUSBILDUNGSJAHR`, `AUTH_SECRET`, `AUTH_URL`, `AUTH_AUTHENTIK_ID/SECRET/ISSUER`,
`OWNER_EMAIL`, `READER_EMAILS`, `OLLAMA_*`, `N8N_*`, `WEBUNTIS_*`.

**Nicht mehr benötigt** (kann in der `.env` stehen bleiben, wird ignoriert): `BASE_URL`, `SCHULE_BASE_ID`
(gehörten zum entfernten Import-Skript).

**Neu und optional** (die Voreinstellung entspricht dem bisherigen Verhalten):

| Variable | Voreinstellung | Wirkung |
| --- | --- | --- |
| `HOLIDAY_STATE` | `BB` | Bundesland für Feiertage. Zusätzlich in den App-Einstellungen wählbar (Spalte „Bundesland“ wird in NocoDB automatisch ergänzt). |
| `AUTH_MODE` | leer → `oidc`, solange `AUTH_AUTHENTIK_ISSUER` gesetzt ist | Anmeldeverfahren; für bestehende SSO-Setups nichts zu tun. |
| `AUSBILDUNGSBEGINN` | leer | Startwert für den Ausbildungsbeginn (die App-Einstellung hat Vorrang). |
| `COMPOSE_PROFILES` | leer | **Leer lassen** – `bundled` würde zusätzlich ein eigenes NocoDB + Postgres starten. |
| `OWNER_PASSWORD`, `READER_PASSWORD`, `POSTGRES_PASSWORD`, `NC_AUTH_JWT_SECRET`, `NOCODB_ADMIN_*`, `NOCODB_PORT`, `NOCODB_IMAGE_TAG` | – | Nur für lokalen Login bzw. mitgeliefertes NocoDB; bei SSO + eigener NocoDB nicht nötig. |
| `SIGNED_DOCS_VOLUME` | `ausbildungstagebuch_signed_docs` | Name des Volumes mit den unterschriebenen PDFs (Voreinstellung = bisheriger Name). |
| `TZ` | `Europe/Berlin` | Zeitzone des Containers. |

**Umbenannt:** nichts. Geändert hat sich nur der Standard-Port (3000 statt 123), den deine `.env` über
`PUBLISHED_PORT` ohnehin festlegt.

## Schritte

Platzhalter: `<ALT>` = bisheriges Projektverzeichnis mit `docker-compose.yml` und `.env`,
`<NEU>` = neues Verzeichnis für den Git-Checkout.

1. **Sichern** (zur Sicherheit, auch wenn nichts gelöscht wird)

   ```bash
   cd <ALT>
   cp .env ~/at-env-backup
   docker run --rm -v ausbildungstagebuch_signed_docs:/d -v "$PWD":/b alpine \
     tar czf /b/signed_docs_backup.tar.gz -C /d .
   ```

2. **Repository klonen** (neben dem alten Ordner)

   ```bash
   git clone https://github.com/sophia-sec/ausbildungstagebuch.git <NEU>
   cd <NEU>
   ```

3. **Eigene Dateien übernehmen**

   ```bash
   cp <ALT>/.env .env
   cp docker-compose.override.example.yml docker-compose.override.yml
   ```

   In `docker-compose.override.yml` den Netzwerknamen eintragen (`docker network ls` – bisher das
   externe Netzwerk, in dem dein Tunnel/Reverse-Proxy hängt, z. B. `nextcloud`) und den Container-Namen
   `at_app` stehen lassen, wenn dein Tunnel die App darüber erreicht:

   ```yaml
   services:
     app:
       container_name: at_app
       networks: [default, proxy]
   networks:
     proxy:
       external: true
       name: nextcloud      # ← dein bisheriges Netzwerk
   ```

4. **Konfiguration prüfen** (ändert nichts, zeigt die zusammengeführte Konfiguration)

   ```bash
   docker compose config | grep -E "container_name|published|name: "
   ```

   Erwartet: `container_name: at_app`, dein Port, Volume `ausbildungstagebuch_signed_docs`.

5. **Umschalten** – kurze Unterbrechung, weil beide Stacks denselben Projekt- und Containernamen nutzen

   ```bash
   (cd <ALT> && docker compose down)        # ohne -v! Volumes bleiben erhalten
   docker compose up -d --build
   docker compose ps                         # app sollte nach ca. 40 s "healthy" sein
   docker compose logs app | grep startup    # Tabellen "OK"
   ```

6. **Prüfen**: Anmeldung über SSO, Tagesansicht mit vorhandenen Einträgen, Wochenübersicht
   (unterschriebene PDFs sichtbar), PDF-Export, Einstellungen (Bundesland steht auf Brandenburg).
   Hast du eine Automatisierung (n8n) für `/api/weekly/pdf`, einmal manuell auslösen.

7. **Rückfall** bei Problemen:

   ```bash
   cd <NEU> && docker compose down
   cd <ALT> && docker compose up -d --build
   ```

   Die neue Spalte „Bundesland“ in der NocoDB-Tabelle „Einstellungen“ stört die alte Version nicht.

8. **Aufräumen** (nach einigen Tagen Betrieb): alten Ordner archivieren; `<NEU>` ist ab jetzt dein
   Produktivverzeichnis.

## Updates übernehmen

```bash
cd <NEU>
git pull
docker compose up -d --build
```

`.env` und `docker-compose.override.yml` bleiben dabei unverändert, weil sie nicht versioniert sind.
Neue Optionen stehen im [CHANGELOG](../CHANGELOG.md) und in `.env.example` – bei Bedarf ergänzen,
alle neuen Variablen haben sinnvolle Voreinstellungen.

## Bewusst anders als vorher

- Der Container hat einen Healthcheck (`/api/health`); dieser Endpunkt verlangt keine Anmeldung und gibt
  nur `{"status":"ok"}` zurück.
- Fehlt in NocoDB die Tabelle „Tagebuch“, legt die App sie jetzt selbst an (bei dir vorhanden, daher ohne Wirkung).
- Die Schrift wird mit der App ausgeliefert statt von Google Fonts geladen.
