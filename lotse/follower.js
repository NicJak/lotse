// follower.js – Begleit-Panel in Tabs, die Lotse für einen Chat geöffnet hat.
// Zeigt den Chat des Ursprungs-Tabs (nur lesend) und leitet Getipptes dorthin weiter. Kein eigener Zugriff auf Seiten oder LLM.
'use strict';
const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const OWNER = Number(params.get('owner'));
const SELF = Number(params.get('tab'));
const log = $('log');

function render(m) {
  $('ownerTitle').textContent = m.tabTitle || 'Chat-Tab';
  const atBottom = log.scrollHeight - log.scrollTop - log.clientHeight < 40;
  log.replaceChildren();
  for (const i of m.items || []) {
    const d = document.createElement('div');
    if (i.role === 'tool') d.className = i.sub ? 'tool sub' : 'tool';
    else d.className = `msg ${i.role}`;
    if (i.role === 'assistant') { d.classList.add('md'); d.replaceChildren(LotseMarkdown.render(i.text)); }
    else d.textContent = i.text;
    log.append(d);
  }
  if (atBottom || !log.dataset.seen) log.scrollTop = log.scrollHeight;
  log.dataset.seen = '1';
  $('status').textContent = m.status || '';
  $('input').placeholder = m.waiting ? 'Hier antworten (Knöpfe gibt es im Chat-Tab) …'
    : m.busy ? 'Schreib ruhig – wird beim nächsten Schritt übergeben …' : 'Nachricht an Lotse …';
}

chrome.runtime.onMessage.addListener((msg, sender) => {
  if (sender.id !== chrome.runtime.id || sender.tab || msg?.lotseMirror?.owner !== OWNER) return;
  render(msg.lotseMirror);
});

async function checkOwner() {
  try { await chrome.tabs.get(OWNER); $('orphan').hidden = true; return true; }
  catch { $('orphan').hidden = false; $('status').textContent = ''; return false; }
}
chrome.tabs.onRemoved.addListener((id) => { if (id === OWNER) checkOwner(); });
checkOwner().then((ok) => { if (ok) chrome.runtime.sendMessage({ lotseMirrorReq: OWNER }).catch(() => {}); });

$('toChat').addEventListener('click', async () => {
  try { const t = await chrome.tabs.update(OWNER, { active: true }); await chrome.windows.update(t.windowId, { focused: true }); }
  catch { checkOwner(); }
});

// Ursprungs-Tab zu: dieser Tab bekommt sein eigenes, normales Lotse-Panel.
$('ownChat').addEventListener('click', async () => {
  const p = `sidepanel.html?tab=${SELF}`;
  chrome.runtime.sendMessage({ lotseOwnPanel: { tabId: SELF, path: p } }).catch(() => {});
  await chrome.sidePanel.setOptions({ tabId: SELF, path: p, enabled: true });
});

$('composer').addEventListener('submit', async (e) => {
  e.preventDefault();
  const text = $('input').value.trim();
  if (!text) return;
  try {
    const r = await chrome.runtime.sendMessage({ lotseForward: { owner: OWNER, text } });
    if (!r?.ok) throw new Error('kein Chat-Panel'); // nur der Service Worker hat geantwortet → Chat-Panel ist zu
    $('input').value = '';
  } catch {
    $('status').textContent = 'Der Chat-Tab ist nicht erreichbar. Wechsle mit «Zum Chat-Tab» dorthin.';
    checkOwner();
  }
});
$('input').addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $('composer').requestSubmit(); }
});
