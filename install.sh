#!/usr/bin/env bash
# Installationsassistent für das Ausbildungstagebuch (Linux/macOS).
#
#   ./install.sh            interaktiv
#   ./install.sh --yes      ohne Rückfragen (Werte aus Umgebungsvariablen, sonst Standard)
#   ./install.sh --no-start nur .env erzeugen, Stack nicht starten
#
# Vorbelegung ohne Rückfragen z. B.:
#   OWNER_EMAIL=ich@example.org TRAINEE_NAME="Mia Muster" PUBLISHED_PORT=3100 ./install.sh --yes
set -euo pipefail

cd "$(dirname "$0")"

ASSUME_YES=0
START=1
for arg in "$@"; do
  case "$arg" in
    -y|--yes) ASSUME_YES=1 ;;
    --no-start) START=0 ;;
    -h|--help) sed -n '2,10p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
    *) echo "Unbekannte Option: $arg (siehe --help)" >&2; exit 2 ;;
  esac
done

say()  { printf '%s\n' "$*"; }
fail() { printf 'Fehler: %s\n' "$*" >&2; exit 1; }

# --- Voraussetzungen ---------------------------------------------------------
command -v docker >/dev/null 2>&1 || fail "Docker ist nicht installiert (https://docs.docker.com/engine/install/)."
docker info >/dev/null 2>&1 || fail "Docker läuft nicht oder der Benutzer darf es nicht nutzen (Gruppe 'docker')."
docker compose version >/dev/null 2>&1 || fail "Das Docker-Compose-Plugin fehlt (https://docs.docker.com/compose/install/)."

# --- Hilfsfunktionen ---------------------------------------------------------
random() { # random <Länge> – nur Buchstaben und Ziffern
  local n="${1:-32}" out
  if command -v openssl >/dev/null 2>&1; then
    out="$(openssl rand -base64 $((n * 2)) | LC_ALL=C tr -dc 'A-Za-z0-9')"
  else
    out="$(LC_ALL=C tr -dc 'A-Za-z0-9' </dev/urandom | head -c $((n * 2)) || true)"
  fi
  printf '%s' "${out:0:n}"
}

ask() { # ask <Variable> <Frage> <Standard>
  local var="$1" question="$2" default="$3" current="${!1:-}" answer
  if [ -n "$current" ]; then default="$current"; fi
  if [ "$ASSUME_YES" -eq 1 ]; then printf -v "$var" '%s' "$default"; return; fi
  read -r -p "$question${default:+ [$default]}: " answer || answer=""
  printf -v "$var" '%s' "${answer:-$default}"
}

quote() { # Werte mit Sonderzeichen für .env in einfache Anführungszeichen setzen
  case "$1" in *[!A-Za-z0-9_.@/:+=,-]*) printf "'%s'" "${1//\'/}" ;; *) printf '%s' "$1" ;; esac
}

set_var() { # set_var <Schlüssel> <Wert>  – ersetzt "Schlüssel=..." in .env
  local key="$1" value tmp
  value="$(quote "$2")"
  tmp="$(mktemp)"
  local found=0 line
  while IFS= read -r line || [ -n "$line" ]; do
    if [[ "$line" == "$key="* ]]; then printf '%s=%s\n' "$key" "$value"; found=1; else printf '%s\n' "$line"; fi
  done <.env >"$tmp"
  [ "$found" -eq 1 ] || printf '%s=%s\n' "$key" "$value" >>"$tmp"
  cat "$tmp" >.env && rm -f "$tmp"
}

# --- .env erzeugen -----------------------------------------------------------
GENERATED_PASSWORD=""
if [ -f .env ]; then
  say "Vorhandene .env gefunden – sie bleibt unverändert."
else
  say "Neue Konfiguration (.env) wird erzeugt."
  cp .env.example .env
  chmod 600 .env

  OWNER_EMAIL="${OWNER_EMAIL:-}"; TRAINEE_NAME="${TRAINEE_NAME:-}"; COMPANY_NAME="${COMPANY_NAME:-}"
  PUBLISHED_PORT="${PUBLISHED_PORT:-}"; HOLIDAY_STATE="${HOLIDAY_STATE:-}"; OWNER_PASSWORD="${OWNER_PASSWORD:-}"

  ask OWNER_EMAIL "E-Mail-Adresse für den Login" "admin@example.org"
  ask TRAINEE_NAME "Dein Name (für den Wochenbericht, optional)" ""
  ask COMPANY_NAME "Ausbildungsbetrieb (optional)" ""
  ask HOLIDAY_STATE "Bundesland für Feiertage (BW BY BE BB HB HH HE MV NI NW RP SL SN ST SH TH)" "BB"
  ask PUBLISHED_PORT "Port der App" "3000"

  if [ -z "$OWNER_PASSWORD" ]; then
    OWNER_PASSWORD="$(random 16)"
    GENERATED_PASSWORD="$OWNER_PASSWORD"
  fi

  set_var AUTH_MODE local
  set_var AUTH_SECRET "$(random 44)"
  set_var AUTH_URL "http://localhost:${PUBLISHED_PORT}"
  set_var PUBLISHED_PORT "$PUBLISHED_PORT"
  set_var OWNER_EMAIL "$OWNER_EMAIL"
  set_var OWNER_PASSWORD "$OWNER_PASSWORD"
  set_var TRAINEE_NAME "$TRAINEE_NAME"
  set_var COMPANY_NAME "$COMPANY_NAME"
  set_var HOLIDAY_STATE "$(printf '%s' "$HOLIDAY_STATE" | tr '[:lower:]' '[:upper:]')"
  [ -z "${NOCODB_PORT:-}" ] || set_var NOCODB_PORT "$NOCODB_PORT"
  set_var POSTGRES_PASSWORD "$(random 32)"
  set_var NC_AUTH_JWT_SECRET "$(random 48)"
  set_var NOCODB_ADMIN_EMAIL "$OWNER_EMAIL"
  # NocoDB verlangt Groß-/Kleinbuchstaben, Ziffer und Sonderzeichen.
  set_var NOCODB_ADMIN_PASSWORD "Aa1-$(random 28)"
  say ".env erzeugt (Zugriff nur für dich: chmod 600)."
fi

if [ "$START" -eq 0 ]; then
  say "Fertig. Starten mit: docker compose up -d --build"
  exit 0
fi

# --- Stack starten -----------------------------------------------------------
say "Baue und starte den Stack (der erste Start dauert einige Minuten) …"
docker compose up -d --build

PORT="$(grep -E '^PUBLISHED_PORT=' .env | head -1 | cut -d= -f2- | tr -d "'\"")"
PORT="${PORT:-3000}"
say "Warte auf die App …"
for _ in $(seq 1 90); do
  if curl -fsS "http://127.0.0.1:${PORT}/api/health" >/dev/null 2>&1; then READY=1; break; fi
  sleep 2
done

if [ "${READY:-0}" -ne 1 ]; then
  fail "Die App antwortet noch nicht. Logs ansehen: docker compose logs app"
fi

say ""
say "Das Ausbildungstagebuch läuft: http://localhost:${PORT}"
say "Login: $(grep -E '^OWNER_EMAIL=' .env | cut -d= -f2- | tr -d "'\"")"
if [ -n "$GENERATED_PASSWORD" ]; then
  say "Passwort: $GENERATED_PASSWORD   (steht auch in .env – bitte sicher aufbewahren)"
else
  say "Passwort: siehe OWNER_PASSWORD in .env"
fi
say "Beenden: docker compose down    Update: git pull && docker compose up -d --build"
