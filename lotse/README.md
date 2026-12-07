# Lotse – Read-only Browser-Assistent

Chrome-Extension (Manifest V3) mit Claude im Seitenpanel – ähnlich wie Claude in Chrome, aber mit einem
bewussten Unterschied: **Lotse kann nur lesen.** Er prüft Seiten (Reviews) und führt dich durch Oberflächen und Einstellungen:
Er analysiert Seiten und zeigt dir mit orangen Markierungen, wo du klicken oder etwas eintragen musst.
Die Aktion führst immer du selbst aus.

## Installation

1. `chrome://extensions` öffnen, oben rechts **Entwicklermodus** einschalten.
2. **Entpackte Erweiterung laden** → diesen Ordner `lotse` wählen.
3. Die Einstellungsseite öffnet sich. Anbieter wählen:
   - **OpenAI-kompatibles Gateway** (Standard): Basis-URL (z. B. `https://llm-gateway.example.com/v1`),
     Schlüssel und Auth-Art eintragen, **Verbindung testen** klicken und das Claude-Modell aus der Liste wählen.
   - **Anthropic API direkt**: `sk-ant-…`-Schlüssel aus der Claude Console.
4. Speichern, dann auf das Lotse-Symbol in der Toolbar klicken → das Seitenpanel öffnet sich.

> Hinweis: Ein Claude-Abo (Pro/Max/Team) enthält keinen API-Schlüssel. Lotse braucht entweder einen
> Anthropic-API-Schlüssel oder Zugang zu einem Gateway, das Claude über die OpenAI-Schnittstelle anbietet.
> Das Modell muss Tool-Aufrufe (function calling) unterstützen; für Screenshots zusätzlich Bild-Eingaben.

## Variante: Claude Desktop / Claude Code per MCP (mit Claude-Abo)

Statt des Chats im Seitenpanel kann auch Claude Desktop oder Claude Code die Lotse-Werkzeuge benutzen.
Das läuft über dein Claude-Abo, ein API-Schlüssel ist nicht nötig. Die Werkzeuge bleiben genau dieselben, also rein lesend.

```
Claude Desktop/Code ─stdio─▶ bridge\mcp-server.js ─Named Pipe + Token─▶ bridge\native-host.js ─Native Messaging─▶ Lotse-Extension
```

1. Node.js (LTS) muss installiert sein.
2. Im Ordner `bridge` einmalig ausführen:
   `powershell -ExecutionPolicy Bypass -File .\install.ps1`
   Das Skript registriert den Native Host nur für deinen Windows-Benutzer, für Chrome und Edge, ohne Admin-Rechte,
   und zeigt die Zeile, die du in Claude Desktop bzw. Claude Code einträgst.
3. In `chrome://extensions` Lotse neu laden. Danach in den Lotse-Einstellungen **MCP-Brücke aktivieren** einschalten.
   Das Symbol zeigt dann «MCP».
4. Claude Desktop neu starten und z. B. fragen: «Lies den aktiven Tab in Lotse und prüfe das Formular.»

**Sicherheit der Brücke**
- Nur die Lotse-Extension darf den Native Host starten. Das ist im Host-Manifest über die Extension-ID festgelegt.
- Der MCP-Server erreicht den Host nur über eine lokale Named Pipe und muss dabei ein Zufallstoken mitschicken,
  das bei jedem Start neu erzeugt wird und unter `%LOCALAPPDATA%\Lotse` liegt.
- Der Host kann selbst nichts ausführen, er reicht nur Aufrufe an die Extension weiter.
- Fragt Claude ein GET an eine fremde Domain an, öffnet sich **im Browser** ein Freigabe-Fenster.
  Voreinstellung ist «Ablehnen», und nach 2 Minuten ohne Antwort wird automatisch abgelehnt.
- Die Einstellungsseite zeigt die letzten Aufrufe über MCP.
- **Wichtig:** «Nur lesen» gilt für Lotse, nicht für Claude Desktop als Ganzes. Hat Claude weitere MCP-Werkzeuge
  mit Schreibrechten (Dateien, E-Mail, Chat …), könnte eine präparierte Webseite versuchen, Claude über diese Werkzeuge
  handeln zu lassen. Lotse daher bevorzugt ohne andere schreibende Werkzeuge nutzen und Werkzeug-Bestätigungen in Claude eingeschaltet lassen.
- Entfernen: `install.ps1 -Uninstall`, danach den Eintrag `lotse` in Claude löschen.

## So arbeitet Lotse (Review-Ablauf)

Lotse ist ein allgemeines Review-Tool. Seine Grund-Anweisungen (System-Prompt in [sidepanel.js](sidepanel.js),
für MCP in [../bridge/mcp-server.js](../bridge/mcp-server.js)) legen den Ablauf fest:

1. **Selbst recherchieren:** Seite inkl. iframes lesen, auf freigegebenen Domains (z. B. Admin-Portalen) selbst per Link weiternavigieren,
   Dokumentation und Best Practices per `http_get` nachlesen (Websuche über DuckDuckGo-HTML; Suchbegriffe nur allgemein,
   nie Daten aus der Seite).
2. **Nur wenn nötig um einen Klick bitten:** Element orange markieren und warten, bis du klickst.
3. **Befunde** mit Fundstelle, priorisiert, Fakten getrennt von Vermutungen.

**Zeigen statt beschreiben:** Soll die Person im Browser etwas tun, markiert Lotse das Element und wartet auf den Klick.
Schreibt das Modell trotzdem nur «Klicke auf …», erinnert Lotse es automatisch (einmal pro Runde) daran, das Element zu markieren.

**Panel pro Tab (wie Claude in Chrome):** Ein Klick aufs Lotse-Symbol öffnet das Panel nur im aktuellen Tab. Wechselst du
den Tab, verschwindet es; zurück im Tab ist es mit dem Chat wieder da. Jeder Tab kann so seinen eigenen Chat haben.
Der Chat liest und markiert immer in seinem Tab, auch wenn du gerade woanders bist; zum Markieren holt er den Tab nach vorne.
**Tab-Gruppe «Lotse»:** Der Chat bleibt immer im Tab, in dem er begonnen hat. Dieser Tab und alle Tabs, die Lotse selbst öffnet,
bilden die orange Tab-Gruppe «Lotse». Neue Tabs öffnet Lotse im Hintergrund – du bleibst beim Chat, Lotse liest sie trotzdem.
Nur wenn du dort etwas anklicken sollst, holt Lotse den Tab nach vorne. Tabs, die du selbst in der Gruppe öffnest oder in sie
hineinziehst, gehören ebenfalls zum Chat; ziehst du einen Tab heraus, ist er wieder eigenständig. Es entsteht nie ein zweiter
Chat: Klickst du in einem Gruppen-Tab aufs Lotse-Symbol, siehst du dort den Chat des ersten Tabs (nur lesend, Getipptes geht
an den Chat, «Zum Chat-Tab» springt hin). Über MCP (Claude Desktop / Code) gilt weiterhin der aktive Tab.

**Recherche-Modell (optional):** Trägst du in den Einstellungen ein günstiges Recherche-Modell ein (z. B. `claude-haiku-5-5`),
bekommt das Hauptmodell das Werkzeug `research`. Damit gibt es das Sammeln ab: Ansichten durchgehen, Links folgen,
Dokumentation lesen. Zurück kommt nur ein Bericht mit wörtlichen Werten und Fundstellen. Analyse, Bewertung und das Gespräch mit dir
bleiben beim Hauptmodell, das bei Bedarf Folgeaufträge gibt. Das Recherche-Modell kann nur lesen und sammeln: kein Markieren,
kein Warten auf Klicks, keine Vorschläge an dich. Im Chat erscheinen seine Schritte eingerückt.

**Schreiben, während Claude arbeitet:** Das Eingabefeld bleibt immer offen. Schickst du etwas ab, während Claude noch
liest oder nachdenkt, wird die Nachricht eingereiht (gestrichelt, «⏳ wird beim nächsten Schritt übergeben», zurücknehmbar)
und Claude beim nächsten Schritt übergeben. Wartet Claude gerade auf deinen Klick, endet das Warten sofort. Ist Claude
vorher fertig, geht sie als neue Nachricht raus. Bei Stopp landet sie wieder im Eingabefeld.

**Markierungen ausblenden:** Klickst du in der Seite neben die orangen Markierungen oder drückst ESC, verschwinden sie, damit sie nicht im
Weg sind. Das gilt auch für den Rahmen um ein Feld mit Eingabe-Vorschlag. Im Panel erscheint dann gut sichtbar
**«Markierung wieder einblenden»**. Klickst du das markierte Element selbst an, ist dieser Schritt erledigt und seine Markierung verschwindet (die übrigen bleiben). Wird ein markiertes Element unsichtbar oder ersetzt, blendet Lotse die Markierung aus, statt sie am Rand stehen zu lassen.

**Schrittlimit:** Pro Nachricht darf Claude höchstens 100 Runden machen (Seite lesen, Links folgen, markieren …;
einstellbar unter ⚙, 5–500). Dann hält Lotse an und bietet **«Weiter»** an: Das setzt genau dort fort, ohne dass
etwas verloren geht. Das Limit schützt vor Endlosschleifen und unerwarteten Kosten. Ein Recherche-Auftrag zählt als eine Runde.

**Verlauf und Markdown-Bericht:** Jeder Chat wird nach jeder Antwort lokal gespeichert (höchstens 500 Reviews bzw. 6 MB,
nach 30 Tagen automatisch gelöscht; Frist einstellbar, Speichern abschaltbar). Bis dahin bleibt der Verlauf über Browser-Neustarts, Reboots und Extension-Updates erhalten;
beim Entfernen der Extension löscht Chrome ihn. Dagegen hilft **Alle sichern** (JSON-Datei); **Wiederherstellen** führt
eine Sicherung mit dem Bestand zusammen (neue Reviews kommen dazu, bei gleichen Reviews gewinnt die neuere Fassung). 🕘 zeigt die bisherigen Reviews: ansehen, als Markdown herunterladen, löschen oder
**weiterführen** – dann geht der bisherige Verlauf (nur Fragen und Antworten) mit deiner nächsten Nachricht an das Modell,
und es liest die Seite neu. ⬇ **Bericht** lädt das aktuelle Review als Markdown herunter: Kopf mit Datum, Seite und Modell,
dann «Bericht» (die letzte Antwort) und der ganze Verlauf mit aufklappbaren Schritten. Der Download entsteht lokal, ohne Netzwerk.

**Sitzung speichern / laden (⬇):** Getrennt vom Bericht speichert **Sitzung speichern** *alles* in eine JSON-Datei
(`lotse-sitzung-….json`): den vollständigen internen Verlauf inkl. gelesener Seiteninhalte, GET-Antworten, Screenshots,
Denkschritte und Recherche-Verläufe. **Sitzung laden …** stellt genau diesen Stand wieder her – auch auf einem anderen
Rechner oder nach dem Entfernen der Extension – und du schreibst einfach weiter. Speichern geht jederzeit, auch wenn Lotse gerade auf deine Antwort oder deinen Klick wartet; nach dem Laden ist deine nächste Nachricht die Antwort darauf. Nicht enthalten ist der API-Schlüssel.
Die Datei enthält Seiteninhalte aus deinen Portalen: **vertraulich behandeln**. Mit einem anderen Modell gehen nur die
gespeicherten Denkschritte verloren; Lotse bietet dann an, auf das ursprüngliche Modell umzustellen.

**Eingabe-Vorschläge:** Soll etwas in ein Such- oder Textfeld, markiert Lotse das Feld und zeigt den Text **direkt in
der Seite über dem Feld** mit dem Knopf «In Feld übernehmen». Klickst du stattdessen woanders hin, verschwindet das
Overlay; im Panel erscheint dann gut sichtbar «Im Tab wieder anzeigen» (dazu «Kopieren» und «Nicht verwenden»).

Eigene Ergänzungen (z. B. «prüfe gegen die CIS-Benchmarks», Rahmenbedingungen eurer Umgebung) trägst du in den
Einstellungen unter **Eigene Zusatz-Anweisungen** ein. Sie werden angehängt; die Lese-Grenzen gelten weiterhin,
weil sie im Code und im Browser durchgesetzt werden, nicht nur im Prompt.

## Was Claude darf

| Werkzeug | Wirkung |
|---|---|
| `read_page` | Sichtbaren Inhalt des aktiven Tabs lesen (Text, Links, Buttons, Formularfelder mit `ref`) |
| `find_elements` | Elemente per Text suchen |
| `get_selection` | Markierten Text lesen |
| `take_screenshot` | Sichtbaren Bereich ansehen |
| `http_get` | URL per GET abrufen – ohne Cookies, ohne Weiterleitungen |
| `highlight_element` | Element orange markieren + Notiz (klick-durchlässiges Overlay) |
| `wait_for_click` | Wartet, bis die Person das markierte Element selbst anklickt, dann geht es automatisch weiter (passiver Listener, max. 5 Min.). Klickt sie ein anderes klickbares Element an, geht es ebenfalls weiter, und Claude erfährt, was sie angeklickt hat; ein Klick auf leere Fläche blendet nur die Markierung aus |
| `suggest_open_url` | Schlägt vor, eine URL im aktuellen oder in einem neuen Tab zu öffnen. Du wählst jeweils «In neuem Tab» oder «Im aktuellen Tab» (der Tab, in dem Lotse gerade arbeitet; Claudes Vorschlag steht zuerst) oder «Nein» – Karte im Panel bzw. Popup bei MCP |
| `follow_link` | Folgt einem Link (GET-Navigation). Ohne Rückfrage nur innerhalb derselben Seite auf Domains, die du unter «Links selbst folgen» freigegeben hast (Standard: keine); sonst als Vorschlag. Buttons ohne URL werden markiert |
| `find_known_link` | Sucht in gelernten Portal-Links (Titel → URL), die Lotse beim Lesen von Seiten auf freigegebenen Domains sammelt – nur lokal im Browser |
| `clear_highlights`, `scroll_page` | Markierungen entfernen, scrollen |
| `ask_user` (nur Seitenpanel) | Rückfrage mit 2–6 Antwort-Knöpfen (erst wählen ◉, dann «Weiter mit …» bestätigen; Doppelklick geht direkt); bei Möglichkeiten, die sich nicht ausschliessen, mit Mehrfachauswahl (☑ + «Weiter mit N Punkten») – Claude arbeitet dann alle gewählten ab. «Etwas anderes …» öffnet direkt daneben ein Eingabefeld für eine eigene Antwort (bei Mehrfachauswahl als zusätzlicher Punkt) |
| `suggest_input` (nur Seitenpanel) | Schlägt Text für ein Text-/Suchfeld vor: Overlay in der Seite über dem Feld. Eingetragen wird nur, wenn du dort «In Feld übernehmen» klickst; im Panel alternativ «Kopieren» |

Klicken, selbständig Tippen, Absenden, Scripts ausführen: **gibt es im Code nicht.** Einzige Ausnahme beim Tippen:
ein Eingabe-Vorschlag, den *du* per Klick übernimmst (siehe Sicherheitsmodell). Navigieren: Seiten öffnet Lotse nur, wenn du einem Vorschlag ausdrücklich mit «Öffnen» zustimmst. Ausnahme sind Domains, die du in den Einstellungen unter **Links selbst folgen** einträgst (Standard: keine; der Knopf «Microsoft-Admin-Portale einfügen» trägt intune/endpoint/entra/admin/security.microsoft.com und portal.azure.com ein). Dort folgt Lotse Links selbst – nur innerhalb derselben Seite, nur https, nie bei Mustern wie logout/delete/confirm. **Das ist eine normale Navigation mit deinem Login**, also mit Cookies.

## Sicherheitsmodell

1. **Keine schreibenden Werkzeuge.** Das Content Script enthält nur Lese-, Markier- und Scroll-Funktionen.
   Es liest Formularwerte nie aus (nur «leer» / «ausgefüllt»).
   **Einzige Schreib-Ausnahme – Eingabe-Vorschläge:** Text kommt nur in ein Feld, wenn du im Overlay über dem Feld auf
   «In Feld übernehmen» klickst. Das Prüfen auf einen echten Klick passiert in der Seite selbst; das Panel und das Modell haben
   keinen Befehl zum Eintragen (es gibt nur «Vorschlag anzeigen» und «Vorschlag zurückziehen»). Nur Text-, Such-, E-Mail-, URL-,
   Telefon- und Zahlenfelder sowie Textbereiche – nie Passwortfelder, gesperrte oder schreibgeschützte Felder. Es wird
   nur der Wert gesetzt und die üblichen `input`/`change`-Ereignisse ausgelöst (damit Suchfelder reagieren) – kein Enter,
   kein Tastendruck, kein Absenden. Den Text siehst du vor dem Klick vollständig im Overlay und im Panel.
2. **GET-Sperre im Script** ([guard.js](guard.js)): `fetch` und `XMLHttpRequest` werfen bei jeder Methode
   ausser GET einen Fehler. WebSocket, EventSource, WebTransport, RTCPeerConnection und `sendBeacon` sind abgeschaltet.
3. **GET-Sperre im Browser** ([background.js](background.js)): eine `declarativeNetRequest`-Regel blockiert alle
   nicht-GET-Anfragen, die von der Extension selbst ausgehen – unabhängig vom JavaScript.
4. **Einzige Ausnahme:** genau ein LLM-Endpunkt per POST – entweder `https://api.anthropic.com/v1/messages`
   oder `<Basis-URL>/chat/completions` des Gateways. Der Gateway-Endpunkt wird beim Öffnen des Panels einmal
   freigeschaltet und danach versiegelt; die Browser-Regel lässt nur diesen einen Host durch.
   Ohne diesen Aufruf gäbe es kein Sprachmodell.
5. **Schutz vor Datenabfluss per GET:** Auch ein GET kann Daten in der URL hinausschmuggeln (Prompt Injection:
   «rufe evil.com/?daten=… auf»). Deshalb laufen GETs automatisch nur zum **gleichen Ursprung** wie der aktive Tab.
   Jeder andere Ursprung braucht deine Freigabe im Panel (einmalig oder für die Sitzung), mit Warnung bei Query-Parametern.
6. **Keine Cookies, keine Weiterleitungen** bei `http_get` – so kann ein GET keine eingeloggten Aktionen auslösen
   (z. B. schlecht gebaute «Löschen per GET»-Links) und nicht unbemerkt auf andere Server umleiten.
   Navigation im Tab (`follow_link`, `suggest_open_url`) ist dagegen angemeldet – siehe «Was Claude darf».
7. **Strikte CSP** für die Extension-Seiten: nur eigene Scripts, keine Formulare, kein Einbetten.
8. **Sperrliste** ([policy.js](policy.js)): Auf Domains der Sperrliste liest Lotse nichts, macht keine Screenshots,
   ruft nichts ab und öffnet nichts. Voreingestellt: Webmail, Passwort-Manager, Zahlungsdienste; in den Einstellungen anpassbar.
9. **Nur bei Bedarf in der Seite:** Das Content Script wird erst eingefügt, wenn ein Werkzeug die Seite braucht,
   nicht automatisch auf jeder Seite.
10. **Selbsttest:** «Schutz prüfen» in den Einstellungen prüft beide Sperren. Für die Browser-Regel sendet
   [selftest-worker.js](selftest-worker.js) – das einzige Script ohne `guard.js` – einen leeren POST an `example.com`.

Bedrohungsmodell und Meldeweg für Lücken: [../SECURITY.md](../SECURITY.md). Welche Daten wohin gehen: [../PRIVACY.md](../PRIVACY.md).

## Ehrliche Grenzen

- Der **Seiteninhalt geht an den LLM-Anbieter** bzw. das Gateway (das ist der Zweck). Für vertrauliche Seiten Lotse nicht verwenden
  bzw. die Datenschutzregeln deiner Organisation beachten.
- **GET ist nicht immer harmlos.** Manche Server ändern bei GET Zustand. Lotse sendet dabei aber keine Cookies,
  daher handelt er nie in deinem Namen.
- Prompt Injection kann Claude zu **falschen Ratschlägen** verleiten («klicke hier auf Bestätigen»).
  Die Aktion bleibt bei dir – lies die Notizen kritisch.
- Der **Review-Verlauf** liegt unverschlüsselt in `chrome.storage.local` (nur in diesem Browserprofil, standardmässig 30 Tage). Bei vertraulichen
  Reviews das Speichern in den Einstellungen ausschalten oder Einträge im Panel löschen.
- Der API-Schlüssel liegt standardmässig unverschlüsselt in `chrome.storage.local`. Mit «nur bis zum Schliessen des Browsers merken»
  liegt er nur im Arbeitsspeicher. Eine Verschlüsselung im Browser ohne eigenes Passwort wäre nur Schein; deshalb gibt es sie nicht.
  Einen eigenen Schlüssel mit Ausgabenlimit verwenden.
- Die **Sperrliste** schützt nur Domains, die darauf stehen. E-Banking und interne Tools musst du selbst eintragen.
- `chrome://`-Seiten, der Chrome Web Store und PDFs im Viewer lassen sich nicht lesen. Inhalte in iframes (auch von anderen Domains, z. B. im Intune-Portal) werden mitgelesen und erscheinen in `read_page` unter «=== Frame: … ===»; ihre `ref`-Nummern sind lang, weil sie den Frame enthalten.

## Dateien

Hinweis zum Namen: Die App hiess zwischenzeitlich «Reviewer». Verlauf, Einstellungen und Sicherungen aus dieser Zeit
funktionieren unverändert weiter, und Sitzungsdateien `reviewer-sitzung-….json` lassen sich weiterhin laden.

| Datei | Zweck |
|---|---|
| [manifest.json](manifest.json) | Berechtigungen, Seitenpanel, CSP |
| [policy.js](policy.js) | Sperrliste und «Links selbst folgen» (Domain-Regeln aus den Einstellungen) |
| [selftest-worker.js](selftest-worker.js) | Selbsttest der Browser-Regel («Schutz prüfen»), läuft absichtlich ohne `guard.js` |
| [guard.js](guard.js) | GET-Sperre auf JavaScript-Ebene |
| [background.js](background.js) | Panel öffnen, GET-Sperre per Browser-Regel, MCP-Brücke |
| [content.js](content.js) | Seite lesen, Elemente markieren, scrollen (wird nur bei Bedarf eingefügt) |
| [models.js](models.js) | Modell-Liste der API (Auswahl neben «Senden»), 24 h zwischengespeichert |
| [history.js](history.js) | Verlauf bisheriger Reviews (lokal) und Markdown-Export |
| [session.js](session.js) | Vollständige Sitzung als Datei speichern und prüfend wieder laden |
| [follower.html](follower.html) / [follower.js](follower.js) | Begleit-Panel in den übrigen Tabs der Gruppe «Lotse»: zeigt den Chat des Ursprungs-Tabs und leitet Getipptes dorthin weiter (kein eigener Seiten- oder LLM-Zugriff) |
| [markdown.js](markdown.js) | Markdown-Darstellung der Antworten im Chat – baut nur DOM-Knoten (kein HTML aus dem Text), Links nur http(s) |
| [tools.js](tools.js) | Werkzeug-Definitionen und -Ausführung (gemeinsam für Panel und MCP) |
| [approve.html](approve.html) / [approve.js](approve.js) | Freigabe-Fenster für GET an fremde Domains (MCP) |
| [../bridge/](../bridge/) | MCP-Server, Native Host und Installationsskript |
| [sidepanel.html](sidepanel.html) / [sidepanel.js](sidepanel.js) / [sidepanel.css](sidepanel.css) | Chat, Agent-Loop, Werkzeuge, Freigabe-Dialog |
| [options.html](options.html) / [options.js](options.js) | Anbieter, Gateway-URL, Schlüssel, Modell, Recherche-Modell, Verbindungstest, Zusatz-Anweisungen, Sperrliste, Links selbst folgen, Löschfrist, Schutz prüfen |

Beide Schnittstellen werden direkt per `fetch` angesprochen (kein SDK, kein Build-Schritt) – so bleibt der
gesamte Code klein und vollständig prüfbar. Der Chatverlauf wird intern im Anthropic-Format geführt und für
das Gateway pro Aufruf ins OpenAI-Format (`tools`, `tool_calls`, `role: "tool"`) übersetzt.
Bei der Anthropic API direkt: Claude Opus 5.5 mit adaptivem Denken, Denkaufwand einstellbar, serverseitiger
Fallback bei Ablehnungen aktiv. Über das Gateway entfallen diese Anthropic-spezifischen Optionen.
