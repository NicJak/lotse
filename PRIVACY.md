# Datenschutz

Lotse hat keinen eigenen Server und sammelt keine Nutzungsdaten. Die Extension spricht nur mit den Stellen,
die du selbst einstellst, und mit den Webseiten, die du liest.

## Was wohin geht

| Daten | Wohin | Wann |
|---|---|---|
| Text der Seite, Links, Formularfelder (nur «leer»/«ausgefüllt», nie Werte), Screenshots, GET-Antworten, deine Nachrichten | an den eingestellten **LLM-Anbieter**: dein OpenAI-kompatibles Gateway oder die Anthropic API | wenn Claude ein Werkzeug benutzt bzw. du eine Nachricht schickst |
| dasselbe, bei Nutzung über MCP | an **Claude Desktop / Claude Code** auf deinem Rechner und von dort an Anthropic, gemäss deinem Claude-Abo | wenn Claude dort ein Lotse-Werkzeug aufruft |
| GET-Anfragen (`http_get`) | an die abgerufene Adresse, **ohne Cookies** | nur gleiche Domain wie der Tab oder nach deiner Freigabe |
| Seitenaufrufe (`follow_link`, `suggest_open_url`) | an die geöffnete Seite, **mit deinem Login** | nach deiner Zustimmung oder auf Domains unter «Links selbst folgen» |
| API-Schlüssel | nur an den eingestellten Anbieter | bei jedem Aufruf des Modells |

Was der LLM-Anbieter mit den Daten macht (Speicherdauer, Training, Standort), regeln seine Bedingungen bzw. die
Konfiguration deines Gateways, nicht Lotse. Prüfe vor dem Einsatz mit vertraulichen oder personenbezogenen Daten,
ob das zu deinen Vorgaben passt (z. B. DSG, DSGVO, interne Richtlinien).

## Was lokal gespeichert wird

Alles nur im Profil dieses Browsers (`chrome.storage`), unverschlüsselt:

| Daten | Dauer |
|---|---|
| Einstellungen (Anbieter, Gateway-URL, Modell, Listen) | bis du sie änderst oder die Extension entfernst |
| API-Schlüssel | dauerhaft, oder mit «nur bis zum Schliessen des Browsers merken» nur im Arbeitsspeicher |
| Review-Verlauf: sichtbarer Chat (Fragen, Antworten, Schritte), ohne Seiteninhalte und Screenshots | standardmässig **30 Tage**, höchstens 500 Reviews bzw. 6 MB; abschaltbar |
| Gelernte Portal-Links (Titel → URL) auf Domains unter «Links selbst folgen» | höchstens 400, in den Einstellungen löschbar |
| Freigaben für fremde Domains, Status der MCP-Brücke | bis zum Schliessen des Browsers |

Dateien entstehen nur, wenn du sie selbst herunterlädst: Bericht (Markdown), Sicherung des Verlaufs (JSON) und
**Sitzung speichern**. Eine Sitzungsdatei enthält auch gelesene Seiteninhalte und Screenshots; behandle sie vertraulich.

## Selbst steuern

- **Sperrliste:** Auf diesen Domains liest Lotse gar nichts. Voreingestellt sind Webmail, Passwort-Manager und
  Zahlungsdienste; E-Banking und interne Tools selbst ergänzen.
- **Verlauf:** Löschfrist einstellen, Speichern ausschalten oder Einträge im Panel (🕘) löschen.
- **Alles löschen:** Extension entfernen. Der Browser löscht dann alle lokal gespeicherten Daten von Lotse.
