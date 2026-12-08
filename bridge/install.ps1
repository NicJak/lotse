# install.ps1 – registriert die Lotse-MCP-Brücke für Chrome und Edge (nur für den aktuellen Windows-Benutzer).
#
#   Installieren:            powershell -ExecutionPolicy Bypass -File .\install.ps1
#   Mit Store-/Firmen-ID:    powershell -ExecutionPolicy Bypass -File .\install.ps1 -ExtensionId abcdefghijklmnopabcdefghijklmnop
#   Entfernen:               powershell -ExecutionPolicy Bypass -File .\install.ps1 -Uninstall
#
# Zwei Betriebsarten, automatisch erkannt:
#   - Release-Paket: neben diesem Skript liegt lotse-bridge.exe → kein Node.js nötig.
#   - Quellcode:     kein .exe vorhanden → bridge\*.js wird mit dem installierten Node.js gestartet.
#
# Was das Skript tut (keine Admin-Rechte nötig):
#   1. Sammelt die erlaubten Extension-IDs: aus lotse\manifest.json (Feld "key"), aus extension-ids.txt
#      neben diesem Skript und aus -ExtensionId (z. B. die ID aus dem Chrome Web Store).
#   2. Legt in %LOCALAPPDATA%\Lotse das Programm bzw. einen Start-Wrapper und das Native-Messaging-Manifest ab.
#      Das Manifest erlaubt NUR diesen Extension-IDs, den Host zu starten.
#   3. Trägt das Manifest in der Registry unter HKCU für Chrome und Edge ein.
#   4. Zeigt, wie du den MCP-Server in Claude Desktop bzw. Claude Code einträgst.
param(
  [switch]$Uninstall,
  [string[]]$ExtensionId = @(),
  [string]$BridgeExe
)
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
  foreach ($f in @('lotse-host.bat', 'lotse-bridge.exe', "$HostName.json", 'bridge-token')) {
    $fp = Join-Path $DataDir $f
    if (Test-Path $fp) { Remove-Item $fp -Force; Write-Host "Entfernt: $fp" }
  }
  Write-Host "`nLotse-Brücke deinstalliert. Den Eintrag 'lotse' in Claude Desktop/Code bitte selbst entfernen."
  exit 0
}

# --- Erlaubte Extension-IDs sammeln ---
function Get-IdFromKey([string]$key) {
  $der  = [Convert]::FromBase64String($key)
  $hash = [System.Security.Cryptography.SHA256]::Create().ComputeHash($der)
  $hex  = -join ($hash[0..15] | ForEach-Object { $_.ToString('x2') })
  return -join ($hex.ToCharArray() | ForEach-Object { [char](97 + [Convert]::ToInt32([string]$_, 16)) })
}

$ids = New-Object System.Collections.Generic.List[string]
$manifestFile = Join-Path $ExtDir 'manifest.json'
if (Test-Path $manifestFile) {
  $manifest = Get-Content $manifestFile -Raw -Encoding UTF8 | ConvertFrom-Json
  if ($manifest.key) { $ids.Add((Get-IdFromKey $manifest.key)) }
}
$idFile = Join-Path $BridgeDir 'extension-ids.txt'
if (Test-Path $idFile) {
  Get-Content $idFile | ForEach-Object { $_.Trim() } | Where-Object { $_ -and -not $_.StartsWith('#') } | ForEach-Object { $ids.Add($_) }
}
foreach ($i in $ExtensionId) { $ids.Add($i.Trim()) }
$ids = @($ids | Select-Object -Unique)
foreach ($i in $ids) {
  if ($i -notmatch '^[a-p]{32}$') { throw "Ungültige Extension-ID: '$i' (erwartet: 32 Buchstaben a–p)." }
}
if ($ids.Count -eq 0) { throw 'Keine Extension-ID gefunden. Bitte mit -ExtensionId <id> angeben (siehe chrome://extensions bzw. edge://extensions).' }

# --- Programm bzw. Start-Wrapper ablegen ---
New-Item -ItemType Directory -Force -Path $DataDir | Out-Null
if (-not $BridgeExe) {
  $candidate = Join-Path $BridgeDir 'lotse-bridge.exe'
  if (Test-Path $candidate) { $BridgeExe = $candidate }
}

if ($BridgeExe) {
  $exe = Join-Path $DataDir 'lotse-bridge.exe'
  try { Copy-Item -Path $BridgeExe -Destination $exe -Force }
  catch { throw "lotse-bridge.exe ist in Benutzung. Bitte Claude Desktop, Chrome und Edge schliessen und erneut ausführen. ($($_.Exception.Message))" }
  $hostPath   = $exe
  $mcpCommand = $exe
  $mcpArgs    = @()
  $mode       = 'Programm (ohne Node.js)'
} else {
  $node = (Get-Command node -ErrorAction SilentlyContinue).Source
  if (-not $node) { throw 'Weder lotse-bridge.exe noch Node.js gefunden. Bitte das Release-Paket verwenden oder Node.js (LTS) installieren.' }
  $hostScript = Join-Path $BridgeDir 'native-host.js'
  $bat = Join-Path $DataDir 'lotse-host.bat'
  Set-Content -Path $bat -Encoding ASCII -Value "@echo off`r`n`"$node`" `"$hostScript`" %*`r`n"
  $hostPath   = $bat
  $mcpCommand = $node
  $mcpArgs    = @((Join-Path $BridgeDir 'mcp-server.js'))
  $mode       = "Quellcode mit Node.js ($node)"
}

$hostManifest = [ordered]@{
  name            = $HostName
  description     = 'Lotse MCP-Bruecke (nur lesende Werkzeuge)'
  path            = $hostPath
  type            = 'stdio'
  allowed_origins = @($ids | ForEach-Object { "chrome-extension://$_/" })
}
$manifestPath = Join-Path $DataDir "$HostName.json"
# Ohne BOM schreiben – Chrome liest das Manifest als reines JSON.
[System.IO.File]::WriteAllText($manifestPath, ($hostManifest | ConvertTo-Json), (New-Object System.Text.UTF8Encoding $false))

foreach ($p in $RegPaths) {
  New-Item -Path $p -Force | Out-Null
  Set-ItemProperty -Path $p -Name '(default)' -Value $manifestPath
}

# --- Anleitung für Claude ---
$claudeArgs = ($mcpArgs | ForEach-Object { "`"$_`"" }) -join ' '
$jsonCmd    = $mcpCommand.Replace('\', '\\')
$jsonArgs   = ($mcpArgs | ForEach-Object { "`"$($_.Replace('\', '\\'))`"" }) -join ', '

Write-Host ''
Write-Host 'Lotse-Brücke installiert.' -ForegroundColor Green
Write-Host "  Betriebsart:    $mode"
Write-Host "  Extension-IDs:  $($ids -join ', ')"
Write-Host "  Host-Manifest:  $manifestPath"
Write-Host ''
Write-Host 'Nächste Schritte:' -ForegroundColor Yellow
Write-Host '  1. In chrome://extensions bzw. edge://extensions die Lotse-Extension neu laden.'
Write-Host '  2. In den Lotse-Einstellungen «MCP-Brücke aktivieren» einschalten. Das Symbol zeigt dann «MCP».'
Write-Host '  3. MCP-Server in Claude eintragen:'
Write-Host ''
Write-Host '     Claude Code:' -ForegroundColor Cyan
Write-Host "       claude mcp add lotse -- `"$mcpCommand`" $claudeArgs"
Write-Host ''
Write-Host '     Claude Desktop (Einstellungen > Entwickler > Konfiguration bearbeiten), unter "mcpServers":' -ForegroundColor Cyan
Write-Host "       `"lotse`": { `"command`": `"$jsonCmd`", `"args`": [$jsonArgs] }"
Write-Host ''
Write-Host '     Danach Claude Desktop komplett beenden und neu starten.'
