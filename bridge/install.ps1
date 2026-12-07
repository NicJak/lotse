# install.ps1 – registriert die Reviewer-MCP-Brücke für Chrome und Edge (nur für den aktuellen Windows-Benutzer).
#
#   Installieren:    powershell -ExecutionPolicy Bypass -File .\install.ps1
#   Entfernen:       powershell -ExecutionPolicy Bypass -File .\install.ps1 -Uninstall
#
# Was das Skript tut (keine Admin-Rechte nötig):
#   1. Liest die Extension-ID aus lotse\manifest.json (Feld "key").
#   2. Legt in %LOCALAPPDATA%\Lotse einen Start-Wrapper und das Native-Messaging-Manifest ab.
#      Das Manifest erlaubt NUR der Reviewer-Extension, den Host zu starten.
#   3. Trägt das Manifest in der Registry unter HKCU für Chrome und Edge ein.
#   4. Zeigt, wie du den MCP-Server in Claude Desktop bzw. Claude Code einträgst.
param([switch]$Uninstall)
$ErrorActionPreference = 'Stop'

$HostName  = 'ch.lotse.bridge'
$BridgeDir = $PSScriptRoot
$ExtDir    = Join-Path (Split-Path $BridgeDir -Parent) 'lotse'
$DataDir   = Join-Path $env:LOCALAPPDATA 'Lotse'
$RegPaths  = @(
  "HKCU:\Software\Google\Chrome\NativeMessagingHosts\$HostName",
  "HKCU:\Software\Microsoft\Edge\NativeMessagingHosts\$HostName"
)

if ($Uninstall) {
  foreach ($p in $RegPaths) { if (Test-Path $p) { Remove-Item $p -Force; Write-Host "Entfernt: $p" } }
  foreach ($f in @('lotse-host.bat', "$HostName.json", 'bridge-token')) {
    $fp = Join-Path $DataDir $f
    if (Test-Path $fp) { Remove-Item $fp -Force; Write-Host "Entfernt: $fp" }
  }
  Write-Host "`nLotse-Brücke deinstalliert. Den Eintrag 'lotse' in Claude Desktop/Code bitte selbst entfernen."
  exit 0
}

# --- Node finden ---
$node = (Get-Command node -ErrorAction SilentlyContinue).Source
if (-not $node) { throw 'Node.js wurde nicht gefunden. Bitte Node.js (LTS) installieren: https://nodejs.org' }

# --- Extension-ID aus dem öffentlichen Schlüssel berechnen ---
$manifest = Get-Content (Join-Path $ExtDir 'manifest.json') -Raw -Encoding UTF8 | ConvertFrom-Json
if (-not $manifest.key) { throw 'manifest.json enthält kein "key"-Feld.' }
$der  = [Convert]::FromBase64String($manifest.key)
$hash = [System.Security.Cryptography.SHA256]::Create().ComputeHash($der)
$hex  = -join ($hash[0..15] | ForEach-Object { $_.ToString('x2') })
$ExtId = -join ($hex.ToCharArray() | ForEach-Object { [char](97 + [Convert]::ToInt32([string]$_, 16)) })

# --- Dateien ablegen ---
New-Item -ItemType Directory -Force -Path $DataDir | Out-Null
$hostScript = Join-Path $BridgeDir 'native-host.js'
$bat = Join-Path $DataDir 'lotse-host.bat'
Set-Content -Path $bat -Encoding ASCII -Value "@echo off`r`n`"$node`" `"$hostScript`" %*`r`n"

$hostManifest = [ordered]@{
  name            = $HostName
  description     = 'Reviewer MCP-Bruecke (nur lesende Werkzeuge)'
  path            = $bat
  type            = 'stdio'
  allowed_origins = @("chrome-extension://$ExtId/")
}
$manifestPath = Join-Path $DataDir "$HostName.json"
# Ohne BOM schreiben – Chrome liest das Manifest als reines JSON.
[System.IO.File]::WriteAllText($manifestPath, ($hostManifest | ConvertTo-Json), (New-Object System.Text.UTF8Encoding $false))

foreach ($p in $RegPaths) {
  New-Item -Path $p -Force | Out-Null
  Set-ItemProperty -Path $p -Name '(default)' -Value $manifestPath
}

$mcpServer = Join-Path $BridgeDir 'mcp-server.js'
$jsonPath  = $mcpServer.Replace('\', '\\')
$jsonNode  = $node.Replace('\', '\\')

Write-Host ''
Write-Host 'Reviewer-Brücke installiert.' -ForegroundColor Green
Write-Host "  Extension-ID:  $ExtId"
Write-Host "  Host-Manifest: $manifestPath"
Write-Host ''
Write-Host 'Nächste Schritte:' -ForegroundColor Yellow
Write-Host '  1. In chrome://extensions die Reviewer-Extension neu laden.'
Write-Host '  2. In den Reviewer-Einstellungen «MCP-Brücke aktivieren» einschalten. Das Symbol zeigt dann «MCP».'
Write-Host '  3. MCP-Server in Claude eintragen:'
Write-Host ''
Write-Host '     Claude Code:' -ForegroundColor Cyan
Write-Host "       claude mcp add lotse -- `"$node`" `"$mcpServer`""
Write-Host ''
Write-Host '     Claude Desktop (Einstellungen > Entwickler > Konfiguration bearbeiten), unter "mcpServers":' -ForegroundColor Cyan
Write-Host "       `"lotse`": { `"command`": `"$jsonNode`", `"args`": [`"$jsonPath`"] }"
Write-Host ''
Write-Host '     Danach Claude Desktop komplett beenden und neu starten.'
