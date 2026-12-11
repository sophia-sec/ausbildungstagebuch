#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
NocoDB-Tabellen fuer das Ausbildungstagebuch einrichten/aktualisieren
======================================================================

Legt (falls noch nicht vorhanden) die Tagebuch- und die Einstellungen-
Tabelle in NocoDB an bzw. ergaenzt fehlende Spalten. Macht im Kern dasselbe
wie der automatische Startup-Check der App (app/src/instrumentation.ts),
aber als eigenstaendiges Skript zum manuellen Ausfuehren, Debuggen oder
fuer eine komplett frische NocoDB-Instanz.

Voraussetzung:
    pip install -r requirements.txt   (im scripts/-Ordner, requests + python-dotenv)

Ablauf:
    1. Zuerst mit DRY_RUN = True laufen lassen -> zeigt nur an, was getan
       wuerde (keine Schreibvorgaenge in NocoDB).
    2. Wenn die Vorschau passt: DRY_RUN = False setzen und erneut ausfuehren.

Liest dieselben Variablen wie die App aus der .env im Projekt-Wurzel-
verzeichnis: NOCODB_BASE_URL, NC_API_TOKEN, TAGEBUCH_BASE_ID sowie
TRAINEE_NAME/TRAINEE_BERUF/COMPANY_NAME/AUSBILDUNGSJAHR als Startwerte fuer
die Einstellungen-Tabelle.
"""

import os
import sys
from pathlib import Path

import requests

try:
    from dotenv import load_dotenv
    load_dotenv(Path(__file__).resolve().parent.parent / ".env")
except ImportError:
    print("Hinweis: python-dotenv nicht installiert (pip install -r requirements.txt). "
          "Versuche stattdessen, mit bereits gesetzten Umgebungsvariablen weiterzumachen.")

# ---------------------------------------------------------------------------
# KONFIGURATION
# ---------------------------------------------------------------------------

BASE_URL = os.environ.get("NOCODB_BASE_URL", "").rstrip("/")
API_TOKEN = os.environ.get("NC_API_TOKEN", "")
BASE_ID = os.environ.get("TAGEBUCH_BASE_ID", "")

TRAINEE_NAME = os.environ.get("TRAINEE_NAME", "")
TRAINEE_BERUF = os.environ.get("TRAINEE_BERUF", "Fachinformatiker/-in")
COMPANY_NAME = os.environ.get("COMPANY_NAME", "")
AUSBILDUNGSJAHR = os.environ.get("AUSBILDUNGSJAHR", "1")

# Erst mal nur simulieren (nichts wird geschrieben), bis du auf False stellst:
DRY_RUN = True

HEADERS = {"xc-token": API_TOKEN, "Content-Type": "application/json"}

TAGEBUCH_REQUIRED_COLUMNS = ["Datum", "Finale Version", "Workflow-Status"]
WORKFLOW_STATUS_OPTIONS = [
    "neu", "generiert", "wartet_auf_prüfung", "freigegeben",
    "überarbeitet", "urlaub", "krank", "berufsschule",
]
SETTINGS_REQUIRED_COLUMNS = ["Name", "Beruf", "Betrieb", "Ausbildungsjahr", "Wochenstunden"]


def _check_config():
    missing = [
        name for name, value in [
            ("NOCODB_BASE_URL", BASE_URL),
            ("NC_API_TOKEN", API_TOKEN),
            ("TAGEBUCH_BASE_ID", BASE_ID),
        ] if not value
    ]
    if missing:
        print("Fehlende Konfiguration in .env: " + ", ".join(missing), file=sys.stderr)
        print("Bitte .env im Projekt-Wurzelverzeichnis pruefen.", file=sys.stderr)
        sys.exit(1)


# ---------------------------------------------------------------------------
# NOCODB-HILFSFUNKTIONEN
# ---------------------------------------------------------------------------

def list_tables():
    r = requests.get(f"{BASE_URL}/api/v2/meta/bases/{BASE_ID}/tables", headers=HEADERS, timeout=15)
    r.raise_for_status()
    return r.json().get("list", [])


def get_table(table_id):
    r = requests.get(f"{BASE_URL}/api/v2/meta/tables/{table_id}", headers=HEADERS, timeout=15)
    r.raise_for_status()
    return r.json()


def find_table_by_columns(tables, required_columns):
    """Sucht die Tabelle, deren Spalten required_columns enthaelt (analog zur App)."""
    for t in tables:
        detail = get_table(t["id"])
        titles = {c["title"] for c in detail.get("columns", [])}
        if set(required_columns).issubset(titles):
            return t, detail
    return None, None


def create_table(table_name, title, columns):
    print(f"-> Lege Tabelle '{title}' neu an mit Spalten: {[c['title'] for c in columns]}")
    if DRY_RUN:
        print("   (DRY_RUN: nichts geschrieben)")
        return None
    payload = {"table_name": table_name, "title": title, "columns": columns}
    r = requests.post(
        f"{BASE_URL}/api/v2/meta/bases/{BASE_ID}/tables", headers=HEADERS, json=payload, timeout=15
    )
    if not r.ok:
        print(f"   FEHLER ({r.status_code}): {r.text}")
        r.raise_for_status()
    created = r.json()
    print(f"   -> angelegt (id={created['id']})")
    return created


def add_column(table_id, column):
    print(f"-> Ergaenze Spalte '{column['title']}' in Tabelle {table_id}")
    if DRY_RUN:
        print("   (DRY_RUN: nichts geschrieben)")
        return
    r = requests.post(
        f"{BASE_URL}/api/v2/meta/tables/{table_id}/columns", headers=HEADERS, json=column, timeout=15
    )
    if not r.ok:
        print(f"   FEHLER ({r.status_code}): {r.text}")
        r.raise_for_status()
    print("   -> angelegt")


# ---------------------------------------------------------------------------
# TAGEBUCH-TABELLE
# ---------------------------------------------------------------------------

def ensure_tagebuch_table(tables):
    print("\n=== Tagebuch-Tabelle ===")
    table, detail = find_table_by_columns(tables, TAGEBUCH_REQUIRED_COLUMNS)

    if not table:
        columns = [
            {"title": "Datum", "uidt": "Date"},
            {"title": "Finale Version", "uidt": "LongText"},
            {
                "title": "Workflow-Status",
                "uidt": "SingleSelect",
                "colOptions": {"options": [{"title": o} for o in WORKFLOW_STATUS_OPTIONS]},
            },
            {"title": "Stunden", "uidt": "Decimal"},
        ]
        created = create_table("Tagebuch", "Tagebuch", columns)
        return created["id"] if created else None

    print(f"-> Gefunden: Tabelle '{table['title']}' (id={table['id']})")
    titles = {c["title"] for c in detail.get("columns", [])}

    if "Stunden" not in titles:
        add_column(table["id"], {"title": "Stunden", "uidt": "Decimal", "column_name": "Stunden"})
    else:
        print("-> Spalte 'Stunden' bereits vorhanden.")

    # Workflow-Status-Optionen NUR pruefen, nicht automatisch aendern - das
    # Anpassen bestehender Select-Optionen ist je nach NocoDB-Version
    # unterschiedlich implementiert; hier lieber ein klarer Hinweis statt
    # eines riskanten Rate-Versuchs gegen die Meta-API.
    status_col = next((c for c in detail.get("columns", []) if c["title"] == "Workflow-Status"), None)
    if status_col:
        existing_options = {
            o.get("title") for o in (status_col.get("colOptions") or {}).get("options", [])
        }
        missing = [o for o in WORKFLOW_STATUS_OPTIONS if o not in existing_options]
        if missing:
            print(
                "   ACHTUNG: In 'Workflow-Status' fehlen folgende Optionen: "
                + ", ".join(missing)
                + " -> bitte manuell in NocoDB unter Spalte bearbeiten ergaenzen."
            )
        else:
            print("-> Workflow-Status-Optionen vollstaendig.")

    return table["id"]


# ---------------------------------------------------------------------------
# EINSTELLUNGEN-TABELLE
# ---------------------------------------------------------------------------

def ensure_settings_table(tables):
    print("\n=== Einstellungen-Tabelle ===")
    table, _ = find_table_by_columns(tables, SETTINGS_REQUIRED_COLUMNS)

    if not table:
        columns = [
            {"title": "Name", "uidt": "SingleLineText"},
            {"title": "Beruf", "uidt": "SingleLineText"},
            {"title": "Betrieb", "uidt": "SingleLineText"},
            {"title": "Ausbildungsjahr", "uidt": "SingleLineText"},
            {"title": "Wochenstunden", "uidt": "Decimal"},
        ]
        created = create_table("Einstellungen", "Einstellungen", columns)
        table_id = created["id"] if created else None
    else:
        print(f"-> Gefunden: Tabelle '{table['title']}' (id={table['id']})")
        table_id = table["id"]

    if not table_id:
        return  # DRY_RUN oder Anlage fehlgeschlagen -> nichts weiter zu tun

    # Erste Zeile mit .env-Werten befuellen, falls noch keine existiert.
    r = requests.get(
        f"{BASE_URL}/api/v2/tables/{table_id}/records?limit=1", headers=HEADERS, timeout=15
    )
    r.raise_for_status()
    existing = r.json().get("list", [])
    if existing:
        print("-> Es existiert bereits eine Einstellungen-Zeile, wird nicht ueberschrieben.")
        return

    payload = {
        "Name": TRAINEE_NAME,
        "Beruf": TRAINEE_BERUF,
        "Betrieb": COMPANY_NAME,
        "Ausbildungsjahr": AUSBILDUNGSJAHR,
        "Wochenstunden": 38.5,
    }
    print(f"-> Lege Standard-Einstellungen an: {payload}")
    if DRY_RUN:
        print("   (DRY_RUN: nichts geschrieben)")
        return
    r = requests.post(
        f"{BASE_URL}/api/v2/tables/{table_id}/records", headers=HEADERS, json=payload, timeout=15
    )
    if not r.ok:
        print(f"   FEHLER ({r.status_code}): {r.text}")
        r.raise_for_status()
    print("   -> angelegt")


# ---------------------------------------------------------------------------
# HAUPTPROGRAMM
# ---------------------------------------------------------------------------

def main():
    _check_config()
    print(f"Verbinde zu {BASE_URL} ... DRY_RUN = {DRY_RUN}")
    tables = list_tables()
    print(f"{len(tables)} Tabelle(n) in der Base gefunden.")

    ensure_tagebuch_table(tables)
    ensure_settings_table(tables)

    if DRY_RUN:
        print("\nDRY_RUN war aktiv - es wurde NICHTS in NocoDB geschrieben.")
        print("Wenn die Vorschau oben passt: DRY_RUN = False setzen und erneut ausfuehren.")
    else:
        print("\nFertig.")


if __name__ == "__main__":
    try:
        main()
    except requests.exceptions.ConnectionError:
        print(f"\nKonnte {BASE_URL} nicht erreichen. Pruefe NOCODB_BASE_URL in der .env.",
              file=sys.stderr)
        sys.exit(1)
    except requests.exceptions.HTTPError as e:
        print(f"\nNocoDB-Fehler: {e}", file=sys.stderr)
        sys.exit(1)
