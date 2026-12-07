'use strict';
// Freigabe-Popup für Anfragen über die MCP-Brücke.
//   kind 'get'      → GET an fremden Ursprung freigeben (once | origin | deny)
//   kind 'navigate' → vorgeschlagene URL öffnen (open_new | open_here | deny)
const id = location.hash.slice(1);
const $ = (x) => document.getElementById(x);

chrome.storage.session.get('approval_' + id).then((data) => {
  const req = data['approval_' + id];
  if (!req) { document.body.textContent = 'Diese Anfrage ist abgelaufen.'; return; }
  $('src').textContent = `Anfrage von: ${req.source}`;
  $('url').textContent = req.url;
  const paramWarn = req.hasQuery ? 'Achtung: Die URL enthält Parameter. Prüfe, dass darin keine persönlichen Daten stecken. ' : '';

  let buttons;
  if (req.kind === 'navigate') {
    document.title = 'Lotse – Seite öffnen?';
    $('title').textContent = 'Seite öffnen?';
    $('reason').textContent = req.reason ? `Begründung von Claude: ${req.reason}` : '';
    $('intro').textContent = `Claude schlägt vor, diese Seite auf ${req.host} zu öffnen:`;
    $('warn').textContent = paramWarn + 'Die Seite wird ganz normal geöffnet, mit deinem Login.' +
      ' «Im aktuellen Tab» ersetzt die aktuelle Seite – ungespeicherte Eingaben gehen verloren.' +
      ' Ohne Antwort wird nach 2 Minuten abgelehnt.';
    const tabs = [['open_new', 'In neuem Tab'], ['open_here', 'Im aktuellen Tab']];
    if (!req.newTab) tabs.reverse();
    buttons = [[...tabs[0], true], tabs[1], ['deny', 'Nein']];
  } else {
    document.title = 'Lotse – GET freigeben?';
    $('title').textContent = 'GET-Anfrage freigeben?';
    $('intro').textContent = 'Claude möchte diese Adresse abrufen (nur lesen, ohne Cookies):';
    $('warn').textContent = paramWarn || 'Prüfe, ob du dieser Adresse vertraust. Ohne Antwort wird nach 2 Minuten abgelehnt.';
    buttons = [['once', 'Einmal erlauben', true], ['origin', `Immer für ${req.host}`], ['deny', 'Ablehnen']];
  }

  for (const [answer, label, primary] of buttons) {
    const b = document.createElement('button');
    b.textContent = label;
    if (primary) b.className = 'primary';
    b.addEventListener('click', () => chrome.runtime.sendMessage({ lotseApproval: id, answer }));
    $('buttons').appendChild(b);
    if (answer === 'deny') b.focus(); // sichere Voreinstellung: Enter lehnt ab
  }
});
