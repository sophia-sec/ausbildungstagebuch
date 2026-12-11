<#
.SYNOPSIS
    Installationsassistent für das Ausbildungstagebuch (Windows / PowerShell).

.DESCRIPTION
    Prüft Docker, erzeugt eine .env mit zufälligen Secrets, fragt das Nötigste ab
    und startet den Stack mit Docker Compose (App + NocoDB + Postgres).

.PARAMETER Yes
    Keine Rückfragen: Werte kommen aus Umgebungsvariablen (OWNER_EMAIL, TRAINEE_NAME,
    COMPANY_NAME, HOLIDAY_STATE, PUBLISHED_PORT, OWNER_PASSWORD), sonst Standardwerte.

.PARAMETER NoStart
    Nur die .env erzeugen, den Stack nicht starten.

.EXAMPLE
    .\install.ps1

.EXAMPLE
    $env:OWNER_EMAIL = "ich@example.org"; .\install.ps1 -Yes
#>
[CmdletBinding()]
param(
    [switch]$Yes,
    [switch]$NoStart
)

$ErrorActionPreference = 'Stop'
Set-Location -Path $PSScriptRoot

function Fail([string]$Message) {
    Write-Host "Fehler: $Message" -ForegroundColor Red
    exit 1
}

# --- Voraussetzungen ---------------------------------------------------------
if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
    Fail 'Docker ist nicht installiert (Docker Desktop: https://docs.docker.com/desktop/setup/install/windows-install/).'
}
docker info *> $null
if ($LASTEXITCODE -ne 0) { Fail 'Docker läuft nicht. Bitte Docker Desktop starten und erneut versuchen.' }
docker compose version *> $null
if ($LASTEXITCODE -ne 0) { Fail 'Das Docker-Compose-Plugin fehlt (ist in Docker Desktop enthalten).' }

# --- Hilfsfunktionen ---------------------------------------------------------
function New-RandomString([int]$Length = 32) {
    $chars = [char[]]('ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789')
    $bytes = New-Object byte[] ($Length)
    $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
    try { $rng.GetBytes($bytes) } finally { $rng.Dispose() }
    -join ($bytes | ForEach-Object { $chars[$_ % $chars.Length] })
}

function Read-Value([string]$EnvName, [string]$Question, [string]$Default) {
    $current = [Environment]::GetEnvironmentVariable($EnvName)
    if ($current) { $Default = $current }
    if ($Yes) { return $Default }
    $suffix = if ($Default) { " [$Default]" } else { '' }
    $answer = Read-Host "$Question$suffix"
    if ([string]::IsNullOrWhiteSpace($answer)) { return $Default }
    return $answer
}

function Format-EnvValue([string]$Value) {
    if ($Value -match '^[A-Za-z0-9_.@/:+=,-]*$') { return $Value }
    return "'" + $Value.Replace("'", '') + "'"
}

function Set-EnvValue([System.Collections.Generic.List[string]]$Lines, [string]$Key, [string]$Value) {
    $formatted = "$Key=" + (Format-EnvValue $Value)
    for ($i = 0; $i -lt $Lines.Count; $i++) {
        if ($Lines[$i].StartsWith("$Key=")) { $Lines[$i] = $formatted; return }
    }
    $Lines.Add($formatted)
}

function Get-EnvValue([string]$Key) {
    $line = Get-Content .env | Where-Object { $_ -like "$Key=*" } | Select-Object -First 1
    if (-not $line) { return '' }
    return $line.Substring($Key.Length + 1).Trim("'", '"')
}

# --- .env erzeugen -----------------------------------------------------------
$generatedPassword = ''
if (Test-Path .env) {
    Write-Host 'Vorhandene .env gefunden – sie bleibt unverändert.'
} else {
    Write-Host 'Neue Konfiguration (.env) wird erzeugt.'
    $lines = [System.Collections.Generic.List[string]]::new()
    $lines.AddRange([string[]](Get-Content .env.example))

    $ownerEmail = Read-Value 'OWNER_EMAIL' 'E-Mail-Adresse für den Login' 'admin@example.org'
    $traineeName = Read-Value 'TRAINEE_NAME' 'Dein Name (für den Wochenbericht, optional)' ''
    $company = Read-Value 'COMPANY_NAME' 'Ausbildungsbetrieb (optional)' ''
    $state = Read-Value 'HOLIDAY_STATE' 'Bundesland für Feiertage (BW BY BE BB HB HH HE MV NI NW RP SL SN ST SH TH)' 'BB'
    $port = Read-Value 'PUBLISHED_PORT' 'Port der App' '3000'

    $ownerPassword = $env:OWNER_PASSWORD
    if (-not $ownerPassword) {
        $ownerPassword = New-RandomString 16
        $generatedPassword = $ownerPassword
    }

    Set-EnvValue $lines 'AUTH_MODE' 'local'
    Set-EnvValue $lines 'AUTH_SECRET' (New-RandomString 44)
    Set-EnvValue $lines 'AUTH_URL' "http://localhost:$port"
    Set-EnvValue $lines 'PUBLISHED_PORT' $port
    Set-EnvValue $lines 'OWNER_EMAIL' $ownerEmail
    Set-EnvValue $lines 'OWNER_PASSWORD' $ownerPassword
    Set-EnvValue $lines 'TRAINEE_NAME' $traineeName
    Set-EnvValue $lines 'COMPANY_NAME' $company
    Set-EnvValue $lines 'HOLIDAY_STATE' $state.ToUpper()
    if ($env:NOCODB_PORT) { Set-EnvValue $lines 'NOCODB_PORT' $env:NOCODB_PORT }
    Set-EnvValue $lines 'POSTGRES_PASSWORD' (New-RandomString 32)
    Set-EnvValue $lines 'NC_AUTH_JWT_SECRET' (New-RandomString 48)
    Set-EnvValue $lines 'NOCODB_ADMIN_EMAIL' $ownerEmail
    # NocoDB verlangt Groß-/Kleinbuchstaben, Ziffer und Sonderzeichen.
    Set-EnvValue $lines 'NOCODB_ADMIN_PASSWORD' ('Aa1-' + (New-RandomString 28))

    # UTF-8 ohne BOM, sonst liest Docker Compose den ersten Schlüssel falsch.
    $utf8NoBom = New-Object System.Text.UTF8Encoding($false)
    [System.IO.File]::WriteAllLines((Join-Path $PSScriptRoot '.env'), $lines, $utf8NoBom)
    Write-Host '.env erzeugt.'
}

if ($NoStart) {
    Write-Host 'Fertig. Starten mit: docker compose up -d --build'
    exit 0
}

# --- Stack starten -----------------------------------------------------------
Write-Host 'Baue und starte den Stack (der erste Start dauert einige Minuten) ...'
docker compose up -d --build
if ($LASTEXITCODE -ne 0) { Fail 'docker compose up ist fehlgeschlagen.' }

$port = Get-EnvValue 'PUBLISHED_PORT'
if (-not $port) { $port = '3000' }
Write-Host 'Warte auf die App ...'
$ready = $false
for ($i = 0; $i -lt 90 -and -not $ready; $i++) {
    try {
        $response = Invoke-WebRequest -Uri "http://127.0.0.1:$port/api/health" -UseBasicParsing -TimeoutSec 3
        if ($response.StatusCode -eq 200) { $ready = $true }
    } catch {
        Start-Sleep -Seconds 2
    }
}
if (-not $ready) { Fail 'Die App antwortet noch nicht. Logs ansehen: docker compose logs app' }

Write-Host ''
Write-Host "Das Ausbildungstagebuch läuft: http://localhost:$port" -ForegroundColor Green
Write-Host ('Login: ' + (Get-EnvValue 'OWNER_EMAIL'))
if ($generatedPassword) {
    Write-Host "Passwort: $generatedPassword   (steht auch in .env – bitte sicher aufbewahren)"
} else {
    Write-Host 'Passwort: siehe OWNER_PASSWORD in .env'
}
Write-Host 'Beenden: docker compose down    Update: git pull; docker compose up -d --build'
