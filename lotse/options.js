'use strict';
const $ = (id) => document.getElementById(id);
const DEFAULTS = { provider: 'openai', apiKey: '', model: '', effort: 'medium', baseUrl: '', authHeader: 'bearer', extraPrompt: '', researchModel: '', maxSteps: 100 };

function toggle() {
  const openai = $('provider').value === 'openai';
  $('openaiFields').hidden = !openai;
  $('effortField').hidden = openai; // Denkaufwand gibt es nur bei der Anthropic API direkt
  $('apiKey').placeholder = openai ? 'Schlüssel für das Gateway' : 'sk-ant-…';
}

chrome.storage.local.get(DEFAULTS).then((s) => {
  for (const k of Object.keys(DEFAULTS)) $(k).value = s[k];
  toggle();
});
$('provider').addEventListener('change', toggle);

function read() {
  return {
    provider: $('provider').value,
    apiKey: $('apiKey').value.trim(),
    model: $('model').value.trim(),
    effort: $('effort').value,
    baseUrl: $('baseUrl').value.trim().replace(/\/+$/, ''),
    authHeader: $('authHeader').value,
    extraPrompt: $('extraPrompt').value.trim(),
    researchModel: $('researchModel').value.trim(),
    maxSteps: Math.min(500, Math.max(5, Number.parseInt($('maxSteps').value, 10) || 100))
  };
}

function validate(s) {
  if (s.provider === 'openai') {
    let u;
    try { u = new URL(s.baseUrl); } catch { return 'Bitte eine gültige Basis-URL eintragen (z. B. https://…/v1).'; }
    if (!['https:', 'http:'].includes(u.protocol)) return 'Die Basis-URL muss mit https:// beginnen.';
    if (/\/chat\/completions$/.test(u.pathname)) return 'Nur die Basis-URL eintragen, ohne /chat/completions.';
    if (!s.model) return 'Bitte einen Modellnamen eintragen.';
  } else if (s.apiKey && !s.apiKey.startsWith('sk-ant-')) {
    return 'Das sieht nicht nach einem Anthropic-Schlüssel aus (sk-ant-…).';
  }
  return null;
}

$('save').addEventListener('click', async () => {
  const s = read();
  const err = validate(s);
  if (err) { $('saved').textContent = err; return; }
  await chrome.storage.local.set(s);
  let note = 'Gespeichert.';
  if (s.provider === 'openai' && s.baseUrl.startsWith('http:')) note += ' Achtung: unverschlüsselte Verbindung (http).';
  $('saved').textContent = note;
  setTimeout(() => { $('saved').textContent = ''; }, 4000);
});

// ---------- MCP-Brücke ----------
const STATUS_TEXT = {
  off: 'Aus.',
  connected: 'Verbunden – Claude Desktop / Claude Code kann die lesenden Werkzeuge nutzen.',
  disconnected: 'Getrennt – neuer Versuch alle 15 Sekunden.',
  not_installed: 'Native Host nicht gefunden. Bitte zuerst bridge\\install.ps1 ausführen und die Extension neu laden.',
  error: 'Fehler.'
};

async function renderBridge() {
  const { bridgeStatus, mcpLog = [] } = await chrome.storage.session.get(['bridgeStatus', 'mcpLog']);
  const s = bridgeStatus || { status: 'off' };
  $('bridgeStatus').textContent = `Status: ${STATUS_TEXT[s.status] || s.status}${s.detail ? ` (${s.detail})` : ''}`;
  $('mcpLog').replaceChildren(...(mcpLog.length ? mcpLog : [{ label: 'noch keine' }]).map((e) => {
    const li = document.createElement('li');
    const time = e.at ? new Date(e.at).toLocaleTimeString('de-CH') + ' – ' : '';
    li.textContent = time + e.label + (e.ok === false ? ` – Fehler: ${e.error}` : '');
    return li;
  }));
}

chrome.storage.local.get({ saveHistory: true }).then(({ saveHistory }) => { $('saveHistory').checked = saveHistory; });
$('saveHistory').addEventListener('change', () => chrome.storage.local.set({ saveHistory: $('saveHistory').checked }));
chrome.storage.local.get({ mcpEnabled: false }).then(({ mcpEnabled }) => { $('mcpEnabled').checked = mcpEnabled; });
$('mcpEnabled').addEventListener('change', (e) => chrome.storage.local.set({ mcpEnabled: e.target.checked }));
chrome.storage.onChanged.addListener((_, area) => { if (area === 'session') renderBridge(); });
renderBridge();

// Verbindungstest: reiner GET auf /models (bzw. /v1/models bei Anthropic).
$('test').addEventListener('click', async () => {
  const s = read();
  const out = $('testResult');
  out.textContent = 'Teste …';
  try {
    const ids = (await LotseModels.fetchModels(s)).map((m) => m.id);
    const list = $('modelList');
    list.replaceChildren(...ids.map((id) => Object.assign(document.createElement('option'), { value: id })));
    const claude = ids.filter((id) => /claude/i.test(id));
    out.textContent = ids.length
      ? `Verbunden. ${ids.length} Modelle${claude.length ? `, davon Claude: ${claude.slice(0, 8).join(', ')}` : ''}. Im Modellfeld auswählbar.`
      : 'Verbunden, aber das Gateway liefert keine Modellliste. Modellname manuell eintragen.';
  } catch (e) {
    out.textContent = /^Fehler \d/.test(e.message) ? e.message : `Keine Verbindung: ${e.message}`;
  }
});

// ---------- Gelernte Portal-Links ----------
async function renderCatalog() {
  const { linkCatalog = {} } = await chrome.storage.local.get('linkCatalog');
  $('catalogCount').textContent = String(Object.keys(linkCatalog).length);
}
$('catalogClear').addEventListener('click', async () => { await chrome.storage.local.remove('linkCatalog'); renderCatalog(); });
chrome.storage.onChanged.addListener((changes, area) => { if (area === 'local' && changes.linkCatalog) renderCatalog(); });
renderCatalog();
