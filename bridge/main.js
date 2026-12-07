#!/usr/bin/env node
// main.js – gemeinsamer Einstieg für die eigenständige lotse-bridge.exe.
//
//   - Startet Chrome/Edge das Programm als Native-Messaging-Host, übergibt der Browser
//     die Herkunft «chrome-extension://<id>/» als Argument → Native Host.
//   - Sonst (Start durch Claude Desktop / Claude Code)            → MCP-Server.
//   - Mit --host bzw. --mcp lässt sich der Modus erzwingen, --version zeigt die Version.
'use strict';
const args = process.argv.slice(1);

if (args.includes('--version')) {
  process.stdout.write(require('./common').VERSION + '\n');
} else if (args.includes('--host') || args.some((a) => String(a).startsWith('chrome-extension://'))) {
  require('./native-host');
} else {
  require('./mcp-server');
}
