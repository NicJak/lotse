'use strict';
const $ = (id) => document.getElementById(id);
const DEFAULTS = { provider: 'openai', apiKey: '', model: '', effort: 'medium', baseUrl: '', authHeader: 'bearer', extraPrompt: '', researchModel: '', maxSteps: 100 };

function toggle() {
  const openai = $('provider').value === 'openai';
  $('openaiFields').hidden = !openai;
  $('effortField').hidden = openai; // Denkaufwand gibt es nur bei der Anthropic API direkt
  $('apiKey').placeholder = openai ? 'Schlüssel für das Gateway' : 'sk-ant-…';
}

const PRIVACY_DEFAULTS = { keySessionOnly: false, blockedHosts: null, autoFollowHosts: [], historyDays: LotseHistory.DEFAULT_DAYS };
const showHosts = (id, list) => { $(id).value = list.join('\n'); };

Promise.all([chrome.storage.local.get({ ...DEFAULTS, ...PRIVACY_DEFAULTS }), chrome.storage.session.get({ apiKey: '' })]).then(([s, sess]) => {
  for (const k of Object.keys(DEFAULTS)) $(k).value = s[k];
  if (s.keySessionOnly) $('apiKey').value = sess.apiKey;
  $('keySessionOnly').checked = s.keySessionOnly;
  showHosts('blockedHosts', Array.isArray(s.blockedHosts) ? s.blockedHosts : LotsePolicy.DEFAULT_BLOCKED_HOSTS);
  showHosts('autoFollowHosts', s.autoFollowHosts);
  $('historyDays').value = s.historyDays;
  toggle();
});
$('blockedDefault').addEventListener('click', () => showHosts('blockedHosts', LotsePolicy.DEFAULT_BLOCKED_HOSTS));
$('msAdmin').addEventListener('click', () => {
  const { hosts } = LotsePolicy.parseHosts($('autoFollowHosts').value);
  showHosts('autoFollowHosts', [...new Set([...hosts, ...LotsePolicy.MICROSOFT_ADMIN_HOSTS])]);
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
  const blocked = LotsePolicy.parseHosts($('blockedHosts').value);
  const follow = LotsePolicy.parseHosts($('autoFollowHosts').value);
  const invalid = [...blocked.invalid, ...follow.invalid];
  if (invalid.length) { $('saved').textContent = `Ungültige Domain: ${invalid.slice(0, 3).join(', ')}`; return; }
  const days = Math.min(3650, Math.max(0, Number.parseInt($('historyDays').value, 10) || 0));
  const sessionOnly = $('keySessionOnly').checked;

  // Schlüssel: entweder dauerhaft (local) oder nur im Arbeitsspeicher (session) – nie an beiden Orten.
  if (sessionOnly) {
    await chrome.storage.session.set({ apiKey: s.apiKey });
    s.apiKey = '';
  } else {
    await chrome.storage.session.remove('apiKey');
  }
  await chrome.storage.local.set({
    ...s, keySessionOnly: sessionOnly, blockedHosts: blocked.hosts, autoFollowHosts: follow.hosts, historyDays: days
  });
  showHosts('blockedHosts', blocked.hosts);
  showHosts('autoFollowHosts', follow.hosts);
  $('historyDays').value = days;
  const removed = await LotseHistory.prune().catch(() => 0);
  let note = 'Gespeichert.' + (removed ? ` ${removed} alte Reviews gelöscht.` : '');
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

// ---------- Schutz prüfen ----------
// 1. Script-Sperre: Diese Seite hat guard.js geladen – ein POST muss sofort abgewiesen werden.
// 2. Browser-Regel: selftest-worker.js läuft OHNE guard.js. Kommt sein GET durch, sein POST aber nicht,
//    hat die declarativeNetRequest-Regel den POST gestoppt.
$('selfTest').addEventListener('click', async () => {
  const out = $('selfTestResult');
  const line = (ok, text) => { const li = document.createElement('li'); li.textContent = `${ok === true ? '✅' : ok === false ? '❌' : '⚠️'} ${text}`; out.append(li); };
  out.replaceChildren();
  $('selfTest').disabled = true;
  try {
    try {
      await fetch('https://example.com/', { method: 'POST', body: '' });
      line(false, 'Script-Sperre: POST wurde NICHT abgewiesen.');
    } catch (e) {
      line(/Blockiert/.test(e.message), /Blockiert/.test(e.message) ? 'Script-Sperre greift: POST abgewiesen.' : `Script-Sperre: unerwarteter Fehler (${e.message}).`);
    }
    const r = await new Promise((resolve) => {
      const w = new Worker('selftest-worker.js');
      const t = setTimeout(() => { w.terminate(); resolve({ timeout: true }); }, 20000);
      w.onmessage = (ev) => { clearTimeout(t); w.terminate(); resolve(ev.data); };
      w.onerror = (ev) => { clearTimeout(t); w.terminate(); resolve({ error: ev.message || 'Worker-Fehler' }); };
      w.postMessage('start');
    });
    if (r.timeout || r.error) line(null, `Browser-Regel: Test nicht möglich (${r.error || 'Zeitüberschreitung'}).`);
    else if (!r.getOk) line(null, `Browser-Regel: Test nicht möglich – example.com ist nicht erreichbar (${r.get}). Netzwerk prüfen.`);
    else if (r.postBlocked) line(true, 'Browser-Regel greift: Der POST wurde vom Browser gestoppt, obwohl GET an dieselbe Adresse durchkam.');
    else line(false, `Browser-Regel greift NICHT: Der POST kam durch (Status ${r.post}). Bitte melden (siehe SECURITY.md).`);
  } finally {
    $('selfTest').disabled = false;
  }
});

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
