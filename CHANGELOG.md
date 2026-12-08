# Changelog

## 0.4.0 – 2026-12-08

Sicherheit und Datenschutz:

- **Links selbst folgen** ist jetzt eine einstellbare Domainliste, für neue Installationen leer. Bisher folgte Lotse in den Microsoft-Admin-Portalen immer selbst (mit dem Login der Person). Wer von 0.3.x aktualisiert, behält diese Portale in der Liste.
- **Sperrliste:** Auf diesen Domains liest Lotse nichts, macht keine Screenshots, ruft nichts ab und öffnet nichts. Voreingestellt: Webmail, Passwort-Manager, Zahlungsdienste.
- **Schutz prüfen** in den Einstellungen testet beide Netzwerk-Sperren, auch die Browser-Regel allein.
- Die Browser-Regel gilt jetzt für alle Seiten der Extension, auch für Einstellungen und Freigabe-Fenster.
- Das Content Script läuft nicht mehr auf jeder Seite, sondern wird nur bei Bedarf eingefügt.
- Berechtigung `unlimitedStorage` entfernt. Der Verlauf ist auf 6 MB begrenzt und wird standardmässig nach 30 Tagen gelöscht (einstellbar).
- API-Schlüssel optional nur für die Browser-Sitzung speichern.
- Neu: `SECURITY.md` (Meldeweg, Bedrohungsmodell) und `PRIVACY.md` (welche Daten wohin gehen).

Chrome Web Store:

- Store-Texte, Begründungen der Berechtigungen und Datenschutz-Angaben in `store/STORE.md`, Werbekacheln mit `npm run store-images`.
- `bridge/extension-ids.txt`: weitere erlaubte Extension-IDs (z. B. aus dem Store) für die MCP-Brücke, landen auch im Windows-Paket.
- Der alte Name «Reviewer» ist überall durch «Lotse» ersetzt.

Microsoft Edge:

- Lotse läuft unverändert auch in Edge; Anleitungen und Texte nennen beide Browser.
- Unterlagen für Edge Add-ons in `store/EDGE.md`, Store-Logo 300×300 aus `scripts/make-icons.js`.
- `make-store-images.js` findet auch Edge, wenn Chrome fehlt.

## 0.3.0 – 2026-12-07

- Icons (16/32/48/128 px), erzeugt mit `scripts/make-icons.js`.
- MCP-Brücke als eigenständige `lotse-bridge.exe` (Node Single Executable), kein Node.js mehr nötig.
- `install.ps1`: mehrere Extension-IDs (`-ExtensionId`, `extension-ids.txt`), Betrieb mit `.exe` oder Quellcode.
- Build-Skript `scripts/build.js`: Extension-ZIP ohne `key`, Brücke als eine Datei, Windows-Paket, Prüfsummen.
- Tests (`npm test`) und GitHub-Actions für Tests und Releases.
- OpenAI-Übersetzung in `lotse/llm-openai.js` ausgelagert. Werkzeug-Argumente, die kein JSON-Objekt sind, werden abgewiesen.

## 0.2.0

- Erste Version: Seitenpanel mit lesenden Werkzeugen, GET-Sperre, OpenAI-kompatibles Gateway, MCP-Brücke.
