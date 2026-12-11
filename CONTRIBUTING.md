# Mitwirken

Danke für dein Interesse! Fehler und Ideen gern als Issue, Änderungen als Pull Request.

## Entwicklung

```bash
cd app
npm ci
npm run dev          # Entwicklungsserver (Variablen in app/.env.local, siehe .env.example)
npm run check        # Lint + Typecheck + Tests
npm run format       # Prettier anwenden
```

Für eine lauffähige Testumgebung reicht `./install.sh` im Repository-Hauptordner; mit
`npm run seed:demo` (im Ordner `app`) lassen sich erfundene Demo-Daten einspielen.

## Richtlinien

- Kleine, thematisch getrennte Commits mit aussagekräftiger Nachricht (Deutsch oder Englisch).
- Neue Einstellungen gehören in `.env.example`, `docker-compose.yml` und die Tabelle im README.
- Instanzspezifisches (Domains, Zugangsdaten, Netzwerknamen) nie im Code, sondern per Umgebungsvariable.
- Neue Logik mit Tests absichern (`app/tests`); die CI muss grün sein.
- Keine echten Daten in Issues, Commits oder Screenshots.
