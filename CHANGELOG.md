# Changelog

## 0.3.0 – 2026-12-07

- Icons (16/32/48/128 px), erzeugt mit `scripts/make-icons.js`.
- MCP-Brücke als eigenständige `lotse-bridge.exe` (Node Single Executable), kein Node.js mehr nötig.
- `install.ps1`: mehrere Extension-IDs (`-ExtensionId`, `extension-ids.txt`), Betrieb mit `.exe` oder Quellcode.
- Build-Skript `scripts/build.js`: Extension-ZIP ohne `key`, Brücke als eine Datei, Windows-Paket, Prüfsummen.
- Tests (`npm test`) und GitHub-Actions für Tests und Releases.
- OpenAI-Übersetzung in `lotse/llm-openai.js` ausgelagert. Werkzeug-Argumente, die kein JSON-Objekt sind, werden abgewiesen.

## 0.2.0

- Erste Version: Seitenpanel mit lesenden Werkzeugen, GET-Sperre, OpenAI-kompatibles Gateway, MCP-Brücke.
