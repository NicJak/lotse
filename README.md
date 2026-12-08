# Lotse – Read-only Browser-Assistent

Browser-Extension für Chrome und Edge, mit der Claude Webseiten **liest und reviewt** und dich mit orangen Markierungen
durch die Seite führt. Klicken, Tippen und Absenden machst immer du selbst.

- **[lotse/](lotse/)**: die Extension (Manifest V3, Chrome und Edge) mit Seitenpanel. Anleitung, Werkzeuge und Sicherheitsmodell stehen in [lotse/README.md](lotse/README.md).
- **[bridge/](bridge/)**: optionale MCP-Brücke, damit Claude Desktop oder Claude Code die lesenden Werkzeuge im Browser nutzen können.

## Schnellstart

1. `chrome://extensions` (Edge: `edge://extensions`) öffnen, **Entwicklermodus** einschalten.
2. **Entpackte Erweiterung laden** klicken und den Ordner **`lotse`** auswählen (nicht den obersten Ordner).
3. In den Einstellungen ein OpenAI-kompatibles Gateway oder einen Anthropic-API-Schlüssel eintragen,
   oder die MCP-Brücke aktivieren (siehe [lotse/README.md](lotse/README.md)).

## Releases

Fertige Pakete liegen unter [Releases](https://github.com/NicJak/lotse/releases):

| Datei | Wofür |
|---|---|
| `lotse-extension-<version>.zip` | Extension für Chrome Web Store, Edge Add-ons oder Firmenverteilung |
| `lotse-bridge-<version>-windows.zip` | MCP-Brücke für Windows: `lotse-bridge.exe` (kein Node.js nötig) und `install.ps1` |
| `lotse-bridge-<version>.js` | MCP-Brücke als einzelne Datei für `node` (alle Plattformen) |
| `SHA256SUMS.txt` | Prüfsummen |

Wird die Extension aus dem Store oder als signiertes Firmen-CRX installiert, hat sie eine andere ID.
Diese beim Installieren der Brücke angeben: `install.ps1 -ExtensionId <id>`.

## Entwicklung

Ohne Abhängigkeiten, nur Node.js ab Version 22:

```
npm test              # Tests: GET-Sperre, OpenAI-Übersetzung, Manifest, Werkzeuge, MCP-Brücke Ende-zu-Ende
npm run build         # Pakete nach dist/
npm run build:exe     # zusätzlich lotse-bridge.exe (Windows, lädt «postject» per npx)
npm run icons         # Icons neu erzeugen
npm run store-images  # Werbekacheln und Store-Logo (braucht Chrome oder Edge)
```

Ein Release entsteht automatisch, wenn ein Tag zur Version in `lotse/manifest.json` gepusht wird,
z. B. `git tag v0.3.0 && git push origin v0.3.0`. Die GitHub-Action baut, testet und hängt die Pakete an.

## Chrome Web Store und Edge Add-ons

Texte, Begründungen der Berechtigungen, Angaben zum Datenschutz und Werbebilder für den Store-Eintrag liegen in [store/STORE.md](store/STORE.md).
Was für Edge Add-ons anders ist, steht in [store/EDGE.md](store/EDGE.md). Beide Stores bekommen dasselbe ZIP.

## Sicherheit und Datenschutz

- [SECURITY.md](SECURITY.md): was Lotse verspricht, wogegen es schützt und wogegen nicht, und wie du Lücken meldest.
- [PRIVACY.md](PRIVACY.md): welche Daten an den LLM-Anbieter gehen und was lokal gespeichert wird.

## Lizenz

[MIT](LICENSE): frei verwendbar, veränderbar und weitergebbar, auch kommerziell. Bedingung ist nur, dass der Lizenzhinweis erhalten bleibt.
Ohne Gewähr: Prüfe selbst, ob der Einsatz zu deinen Sicherheits- und Datenschutzvorgaben passt.
