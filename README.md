# Lotse – Read-only Browser-Assistent

Chrome-Extension, mit der Claude Webseiten **liest und reviewt** und dich mit orangen Markierungen
durch die Seite führt. Klicken, Tippen und Absenden machst immer du selbst.

- **[lotse/](lotse/)**: die Chrome-Extension (Manifest V3) mit Seitenpanel. Anleitung, Werkzeuge und Sicherheitsmodell stehen in [lotse/README.md](lotse/README.md).
- **[bridge/](bridge/)**: optionale MCP-Brücke, damit Claude Desktop oder Claude Code die lesenden Werkzeuge im Browser nutzen können.

## Schnellstart

1. `chrome://extensions` öffnen, **Entwicklermodus** einschalten.
2. **Entpackte Erweiterung laden** klicken und den Ordner **`lotse`** auswählen (nicht den obersten Ordner).
3. In den Einstellungen ein OpenAI-kompatibles Gateway oder einen Anthropic-API-Schlüssel eintragen,
   oder die MCP-Brücke aktivieren (siehe [lotse/README.md](lotse/README.md)).

## Lizenz

[MIT](LICENSE): frei verwendbar, veränderbar und weitergebbar, auch kommerziell. Bedingung ist nur, dass der Lizenzhinweis erhalten bleibt.
Ohne Gewähr: Prüfe selbst, ob der Einsatz zu deinen Sicherheits- und Datenschutzvorgaben passt.
