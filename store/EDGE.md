# Edge Add-ons – Eintrag für Lotse

Edge basiert auf Chromium. Lotse läuft dort **ohne Codeänderung**, mit demselben Paket wie im Chrome Web Store.
Dieses Dokument listet nur, was für Edge anders ist. Alle Texte (Beschreibung, Begründungen, Datenschutz) stehen in [STORE.md](STORE.md).

## Vorher in Edge testen

1. `edge://extensions` öffnen, **Entwicklermodus** einschalten, **Entpackte Erweiterung laden** → Ordner `lotse/`.
   Wegen des Felds `key` im Manifest hat Lotse dieselbe ID wie in Chrome; eine installierte MCP-Brücke passt also.
2. Lotse-Symbol in der Symbolleiste anheften, Seitenpanel öffnen, in den Einstellungen **Schutz prüfen**: beide Häkchen grün.
3. Eine Frage zu einer Seite stellen, eine Markierung setzen lassen, `follow_link` auf einer freigegebenen Domain ausprobieren.
4. Optional MCP-Brücke: `install.ps1` trägt sich für Chrome **und** Edge ein. Läuft Lotse in beiden Browsern gleichzeitig,
   verbindet sich der zuerst gestartete.

## Konto

Partner Center, Programm «Microsoft Edge»: https://partner.microsoft.com/dashboard/microsoftedge/overview
Die Registrierung ist kostenlos (anders als die 5 USD bei Google).

## Einreichung

| Schritt im Partner Center | Was eintragen |
|---|---|
| **Pakete** | `lotse-extension-<version>.zip` (dasselbe wie für Chrome, ohne `key`) |
| **Verfügbarkeit** | Sichtbarkeit **Öffentlich**, oder zuerst **Ausgeblendet** zum Testen; Märkte: alle |
| **Eigenschaften** | Kategorie **Produktivität** (Alternative: Entwicklertools) |
| | Datenschutzrichtlinie erforderlich: **Ja**, URL https://github.com/NicJak/lotse/blob/main/PRIVACY.md |
| | Website: https://github.com/NicJak/lotse |
| | Support: https://github.com/NicJak/lotse/issues |
| | Nicht jugendfreie Inhalte: **Nein** |
| **Store-Einträge** (Sprache Deutsch) | Beschreibung: Text aus STORE.md (Edge verlangt mind. 250 Zeichen, das passt) |
| | Store-Logo 300×300: `store/logo-300x300.png` (Pflicht) |
| | Kleine Werbekachel 440×280: `store/promo-440x280.png` (optional) |
| | Grosse Werbekachel 1400×560: `store/marquee-1400x560.png` (optional) |
| | Screenshots 1280×800 oder 640×480, bis zu 10 (optional, aber empfohlen) – dieselben wie für Chrome |
| | Suchbegriffe (max. 7, je max. 30 Zeichen): `Claude`, `KI-Assistent`, `Review`, `read-only`, `Barrierefreiheit Hilfe`, `Intune`, `Anleitung` |

Die Felder im Partner Center ändern sich gelegentlich. Massgebend ist, was das Formular verlangt.

**Hinweise für die Zertifizierung** (Feld «Notes for certification»):

```
Lotse is a read-only AI assistant in the side panel. It never clicks, types or submits forms.
A declarativeNetRequest session rule blocks every non-GET request from the extension itself, except to the
LLM endpoint the user configures. Settings → "Schutz prüfen" demonstrates both blocks.

To test: open the options page, choose "Anthropic API" and enter your own API key (no test key provided),
or leave it unconfigured and verify the side panel, highlighting and the protection self-test.
nativeMessaging is only used by the optional MCP bridge, which the user installs separately (Windows).
Source code: https://github.com/NicJak/lotse
```

Die Prüfung dauert laut Microsoft bis zu 7 Arbeitstage.

## Nach der Freigabe

1. Edge Add-ons vergibt eine **eigene** Extension-ID, verschieden von der Chrome-Web-Store-ID.
   Sie steht im Partner Center und in der Store-URL.
2. In `bridge/extension-ids.txt` eintragen (neben der Chrome-ID) und ein neues Release erstellen.
   Bis dahin: `install.ps1 -ExtensionId <edge-id>`.
3. In README und Release-Text den Link zu Edge Add-ons ergänzen.

Wer Lotse in Edge aus dem **Chrome Web Store** installiert («Erweiterungen aus anderen Stores zulassen»),
bekommt die Chrome-ID. Auch das funktioniert, sobald die Chrome-ID in `extension-ids.txt` steht.

## Firmengeräte

In verwalteten Umgebungen steuern Gruppenrichtlinien bzw. Intune, was erlaubt ist, z. B.:

- `ExtensionInstallAllowlist` / `ExtensionInstallForcelist`: Lotse per ID freigeben oder verteilen
- `NativeMessagingAllowlist` bzw. `NativeMessagingUserLevelHosts`: nötig für die MCP-Brücke
  (`install.ps1` registriert sie auf Benutzerebene unter HKCU, Host-Name `ch.lotse.bridge`)

Dieselben Richtlinien gibt es für Chrome.
