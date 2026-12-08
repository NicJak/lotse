# Chrome Web Store – Eintrag für Lotse

Alles, was das Entwickler-Dashboard (https://chrome.google.com/webstore/devconsole) abfragt, zum Hineinkopieren.
Sprache des Eintrags: **Deutsch** (die Oberfläche von Lotse ist deutsch).
Für Edge Add-ons gelten dieselben Texte; die Unterschiede stehen in [EDGE.md](EDGE.md).

## Paket

`lotse-extension-<version>.zip` aus dem GitHub-Release, oder lokal `npm run build` → `dist/`.
Das Paket enthält **kein** Feld `key`. Der Store vergibt deshalb eine eigene Extension-ID (siehe «Nach der Freigabe»).

## Store-Eintrag

**Name:** Lotse – Read-only Browser-Assistent

**Kurzbeschreibung** (aus `manifest.json`, max. 132 Zeichen):
Liest Webseiten und zeigt dir mit Markierungen den Weg. Klickt, tippt und sendet nie selbst; Anfragen ausser GET sind gesperrt.

**Kategorie:** Tools (Alternative: Workflow & Planning)

**Beschreibung:**

```
Lotse bringt Claude ins Seitenpanel deines Browsers – als Assistent, der nur liest.

Lotse prüft Webseiten, Formulare, Admin-Portale und Texte für dich und zeigt dir mit orangen Markierungen,
wo du klicken oder etwas eintragen musst. Die Aktion führst immer du selbst aus.

WAS LOTSE KANN
• Seiten lesen, inklusive eingebetteter Frames
• Elemente suchen, markierten Text lesen, Screenshots ansehen
• Dokumentation per HTTP GET nachlesen – ohne Cookies
• Elemente orange markieren und warten, bis du klickst
• Seiten zum Öffnen vorschlagen – geöffnet wird erst nach deiner Zustimmung
• Berichte als Markdown speichern

WAS LOTSE NICHT KANN
• Klicken, tippen, Formulare absenden – diese Funktionen gibt es im Code nicht
• Daten per POST, PUT oder DELETE senden: Zwei unabhängige Sperren (im Script und im Browser) lassen nur GET durch.
  Einzige Ausnahme ist die Anfrage an das Sprachmodell, das du selbst einstellst.
• Auf Seiten der Sperrliste lesen (voreingestellt: Webmail, Passwort-Manager, Zahlungsdienste)

Mit «Schutz prüfen» in den Einstellungen testest du selbst, ob beide Sperren greifen.

WAS DU BRAUCHST
Lotse bringt kein eigenes Sprachmodell mit. Du brauchst eines davon:
• einen Schlüssel für die Anthropic API, oder
• ein OpenAI-kompatibles Gateway, das Claude anbietet (z. B. in deiner Firma), oder
• Claude Desktop bzw. Claude Code mit der optionalen MCP-Brücke (Windows, separat herunterladen)

DATENSCHUTZ
Was Lotse liest, geht an das Sprachmodell, das du einstellst – sonst nirgendwohin. Lotse hat keinen eigenen Server
und sammelt keine Nutzungsdaten. Der Verlauf bleibt lokal und wird nach 30 Tagen gelöscht.

Quellcode (MIT-Lizenz): https://github.com/NicJak/lotse
```

**Website:** https://github.com/NicJak/lotse

**Support-URL:** https://github.com/NicJak/lotse/issues

## Bilder

| Feld | Datei | Pflicht |
|---|---|---|
| Store-Symbol 128×128 | `lotse/icons/icon-128.png` | ja |
| Kleine Werbekachel 440×280 | `store/promo-440x280.png` | ja |
| Grosse Werbekachel 1400×560 | `store/marquee-1400x560.png` | nein |
| Screenshots 1280×800 (1–5) | selbst aufnehmen, siehe unten | mind. 1 |

Die Werbekacheln erzeugt `node scripts/make-store-images.js` neu (braucht ein installiertes Chrome oder Edge).

**Screenshots:** Sie müssen Lotse so zeigen, wie es wirklich aussieht. Vorschläge:
1. Seitenpanel neben einer öffentlichen Seite, mit einer Antwort und einer orangen Markierung in der Seite
2. Der Vorschlag «Seite öffnen?» mit den Knöpfen
3. Die Einstellungen mit «Schutz prüfen» und zwei grünen Häkchen
4. Ein Bericht im Verlauf (🕘)

Keine internen Portale, Kundendaten oder Namen zeigen. Fenstergrösse auf 1280×800 stellen
(DevTools → Gerätesymbolleiste, oder Fenster entsprechend verkleinern) und mit Windows-Umschalt-S aufnehmen.

## Datenschutz-Tab

**Alleiniger Zweck (Single purpose):**

```
Lotse ist ein lesender KI-Assistent im Seitenpanel: Er liest die aktuelle Webseite, beantwortet Fragen dazu
und zeigt mit Markierungen, wo die Person selbst klicken oder etwas eintragen muss. Er führt selbst keine Aktionen auf Webseiten aus.
```

**Begründung der Berechtigungen:**

| Berechtigung | Begründung |
|---|---|
| `sidePanel` | Der Chat mit dem Assistenten läuft im Seitenpanel neben der Seite, die gerade geprüft wird. |
| `storage` | Speichert Einstellungen (Anbieter, Modell, Sperrliste), den lokalen Verlauf der Reviews und – wenn gewünscht – den API-Schlüssel, nur in diesem Browser. |
| `scripting` | Fügt bei Bedarf das Lese-Script in den Tab ein, um den Seitentext zu lesen und Elemente orange zu markieren. Es wird nur eingefügt, wenn die Person eine Frage zur Seite stellt. |
| `declarativeNetRequest` | Sicherheitsfunktion: Eine Regel blockiert alle Anfragen der Extension, die nicht GET sind (ausser an das eingestellte Sprachmodell). Die Regel betrifft nur Anfragen der Extension selbst, nie die von Webseiten. |
| `nativeMessaging` | Nur für die optionale MCP-Brücke: Claude Desktop oder Claude Code können darüber dieselben lesenden Werkzeuge nutzen. Die Verbindung muss die Person selbst installieren und in den Einstellungen einschalten. |
| `tabGroups` | Tabs, die der Assistent auf Wunsch der Person öffnet, kommen in eine gemeinsame Tab-Gruppe «Lotse», damit sie zum Chat zugeordnet bleiben. |
| Host-Berechtigung `<all_urls>` | Die Person entscheidet selbst, welche Seite sie prüfen lässt; das kann jede Website sein. Gelesen wird nur der Tab, zu dem sie eine Frage stellt, und nie auf Domains ihrer Sperrliste. |

**Remote-Code:** Nein. Alle Scripts sind im Paket enthalten; die CSP erlaubt nur `script-src 'self'`.

**Datennutzung – welche Daten werden erhoben:**

- ☑ **Website-Inhalte** (Text, Bilder/Screenshots, Links der gelesenen Seite)
- ☑ **Authentifizierungsinformationen** (der API-Schlüssel, den die Person für ihr Sprachmodell einträgt)
- ☐ alle anderen Kategorien (personenbezogene Daten, Gesundheit, Finanzen, Standort, Webverlauf, Nutzeraktivität …)

Begründung, falls nachgefragt: Seiteninhalte und Schlüssel werden nur an den Anbieter des Sprachmodells übertragen,
den die Person selbst einträgt, um ihre Frage zu beantworten. Lotse betreibt keinen eigenen Server.

**Bestätigungen** (alle drei anhaken):
- Daten werden nicht an Dritte verkauft oder übertragen, ausser für die genehmigten Anwendungsfälle.
- Daten werden nicht für Zwecke verwendet, die nichts mit dem Hauptzweck zu tun haben.
- Daten werden nicht zur Bestimmung der Kreditwürdigkeit oder für Kreditzwecke verwendet.

**Datenschutzerklärung (URL):** https://github.com/NicJak/lotse/blob/main/PRIVACY.md

## Vertrieb

- Sichtbarkeit: **Öffentlich**, oder zuerst **Nicht gelistet** zum Testen
- Regionen: alle

## Nach der Freigabe

1. Die Store-ID steht im Dashboard und in der Store-URL (32 Buchstaben a–p).
2. In `bridge/extension-ids.txt` eintragen und ein neues Release erstellen. Dann akzeptiert `install.ps1`
   aus dem Release-Paket die Store-Version ohne weitere Angaben.
3. Bis dahin: `install.ps1 -ExtensionId <store-id>`.
4. In README und Release-Text den Link zum Store ergänzen.

## Prüfung durch Google

Mit `<all_urls>`, `nativeMessaging` und `scripting` prüft Google von Hand. Das dauert meist einige Tage,
manchmal Wochen. Häufige Rückfragen und die Antwort darauf:

- *Warum alle Websites?* → siehe Begründung `<all_urls>`; das Script wird nur bei Bedarf eingefügt.
- *Wohin gehen die Daten?* → nur an das Sprachmodell der Person, siehe PRIVACY.md.
- *Native Messaging?* → optional, nur nach Installation durch die Person; der Host akzeptiert nur diese Extension.
