# Sicherheit

## Lücken melden

Bitte **nicht** als öffentliches Issue. Melde Sicherheitslücken vertraulich über GitHub:
[Security → Report a vulnerability](https://github.com/NicJak/lotse/security/advisories/new).

Hilfreich sind: betroffene Version, Schritte zum Nachstellen und was ein Angreifer damit erreicht.
Du bekommst eine Rückmeldung, sobald die Meldung gesichtet ist. Behoben wird in der jeweils neuesten Version;
ältere Versionen erhalten keine Sicherheits-Updates.

## Was Lotse verspricht

Lotse ist ein **lesender** Assistent. Die Zusagen und wo sie durchgesetzt werden:

| Zusage | Durchgesetzt in |
|---|---|
| Kein Klicken, Tippen oder Absenden | Diese Funktionen gibt es im Code nicht ([lotse/content.js](lotse/content.js), [lotse/tools.js](lotse/tools.js)). Einzige Ausnahme: ein Eingabe-Vorschlag, den die Person selbst per Klick übernimmt. |
| Netzwerk nur per GET | Zwei unabhängige Sperren: [lotse/guard.js](lotse/guard.js) (Script) und eine `declarativeNetRequest`-Regel ([lotse/background.js](lotse/background.js)). Prüfbar mit «Schutz prüfen» in den Einstellungen. |
| Einzige Ausnahme: ein POST an das LLM | `https://api.anthropic.com/v1/messages` oder genau ein `<Basis-URL>/chat/completions`, pro Seite einmal freigeschaltet und danach versiegelt |
| `http_get` ohne Login | `credentials: 'omit'`, Weiterleitungen werden nicht verfolgt |
| Fremde Domains nur mit Zustimmung | GET an einen anderen Ursprung als den Tab und jedes Öffnen einer Seite brauchen eine Freigabe der Person – ausser auf Domains, die sie unter «Links selbst folgen» einträgt (Standard: keine) |
| Heikle Seiten bleiben tabu | Sperrliste ([lotse/policy.js](lotse/policy.js)): kein Lesen, kein Screenshot, kein Abruf, kein Öffnen |
| MCP-Brücke nur für Lotse | Native-Messaging-Manifest erlaubt nur die Lotse-Extension-ID; der MCP-Server braucht ein Zufallstoken aus `%LOCALAPPDATA%\Lotse` |

## Bedrohungsmodell

**Geschützt** wird gegen:

- **Prompt Injection aus Webseiten**, die Claude zu schreibenden Aktionen bringen will: Es gibt keine Werkzeuge dafür,
  und die Netzwerk-Sperren gelten auch dann, wenn das Modell es versucht.
- **Datenabfluss über URLs** («rufe evil.example/?daten=… auf»): GET an fremde Ursprünge braucht eine Freigabe,
  mit Warnung bei Query-Parametern.
- **Fehler im eigenen Code**, die versehentlich POST oder andere Methoden senden: zweite Sperre im Browser.
- **Fremde Programme, die die MCP-Brücke ansprechen**: Extension-ID im Host-Manifest, Token für den MCP-Server.

**Nicht** geschützt wird gegen:

- **Falsche Ratschläge.** Eine präparierte Seite kann Claude dazu bringen, das falsche Element zu markieren
  («hier auf Bestätigen klicken»). Die Aktion führt die Person aus; Markierungen kritisch lesen.
- **Datenweitergabe an den LLM-Anbieter.** Alles, was Lotse liest, geht an das eingestellte Gateway bzw. an Anthropic.
  Das ist der Zweck. Siehe [PRIVACY.md](PRIVACY.md).
- **Angemeldete Navigation.** Seiten, die die Person öffnen lässt, und Links auf Domains unter «Links selbst folgen»
  werden mit ihrem Login geöffnet. Schlecht gebaute Seiten, die schon bei GET etwas ändern, werden dabei ausgelöst.
  Links mit Mustern wie logout, delete oder confirm folgt Lotse nie selbst.
- **Andere MCP-Werkzeuge.** «Nur lesen» gilt für Lotse, nicht für Claude Desktop oder Claude Code als Ganzes. Hat Claude
  dort Werkzeuge mit Schreibrechten (Dateien, E-Mail, Chat …), kann Text aus einer Webseite über Lotse zu Claude gelangen
  und dort zu Aktionen mit diesen Werkzeugen führen. Lotse in einem Profil ohne schreibende Werkzeuge verwenden und
  Werkzeug-Bestätigungen eingeschaltet lassen.
- **Ein kompromittiertes Gerät oder Browserprofil.** Wer Dateien im Profil oder im Extension-Ordner ändern kann,
  kann auch Lotse ändern oder den gespeicherten API-Schlüssel lesen.

## Bewusste Ausnahmen

- **Eingabe-Vorschläge:** Text kommt nur in ein Feld (nie Passwortfelder), wenn die Person im Overlay auf
  «In Feld übernehmen» klickt. Das Modell kann das nicht auslösen.
- **[lotse/selftest-worker.js](lotse/selftest-worker.js)** lädt `guard.js` absichtlich nicht, um die Browser-Regel allein
  zu prüfen. Es läuft nur nach einem Klick auf «Schutz prüfen» und sendet einen leeren POST an `example.com`.
- **Berechtigungen:** `<all_urls>` ist nötig, damit Lotse den Tab lesen kann, in dem die Person gerade arbeitet.
  Das Content Script wird aber nur eingefügt, wenn ein Werkzeug es braucht. `nativeMessaging` wird nur für die
  optionale MCP-Brücke verwendet.
