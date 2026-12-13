<div align="center">

# 📒 Ausbildungstagebuch

**A self-hosted digital training log ("Berichtsheft") for German IT apprenticeships (Fachinformatiker): log activities daily, export the weekly report as PDF.**

[![CI](https://github.com/sophia-sec/ausbildungstagebuch/actions/workflows/ci.yml/badge.svg)](https://github.com/sophia-sec/ausbildungstagebuch/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)

<img src="docs/hero.png" alt="Ausbildungstagebuch on desktop and mobile, light and dark" width="100%">

🇩🇪 [Deutsche Version (vollständig)](README.md)

</div>

> The user interface and the full documentation are in German. All screenshots use fictional demo data.

## What it does

- Daily activity log with flexible durations, text snippets for typical sysadmin tasks, copy/reorder helpers
- Weekly overview with progress against weekly hours and gap detection (public holidays for all 16 German states)
- Weekly report as A4 PDF in the usual chamber-of-commerce layout, upload of the signed copy
- Review workflow: a reader role (trainer) can approve or reject weeks with feedback
- Optional: import of school timetables from WebUntis, AI-assisted wording via local Ollama
- Local login for single users or OpenID Connect SSO (e.g. Authentik); dark mode; mobile friendly

## Quick start

Requires Docker with the Compose plugin.

```bash
git clone https://github.com/sophia-sec/ausbildungstagebuch.git
cd ausbildungstagebuch
./install.sh                                              # Linux / macOS
# Windows: powershell -ExecutionPolicy Bypass -File .\install.ps1
```

The script creates a `.env` with random secrets, starts the app together with NocoDB and Postgres and prints the URL
(default <http://localhost:3000>). All settings are documented in the [German README](README.md#konfiguration) and
`.env.example`.

## Tech

Next.js 15 · React 19 · TypeScript · Tailwind CSS · Auth.js · NocoDB · `@react-pdf/renderer` · Vitest · Docker Compose.
Architecture notes: [docs/ARCHITEKTUR.md](docs/ARCHITEKTUR.md).

## License

[MIT](LICENSE) © 2026 Sophia Wendt
