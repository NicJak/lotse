// background.js – Service Worker.
// Aufgaben:
//  1. Seitenpanel öffnen.
//  2. Zweite, vom JavaScript unabhängige Netzwerk-Sperre im Browser (declarativeNetRequest).
//  3. MCP-Brücke: Claude Desktop / Claude Code rufen über einen lokalen Native-Messaging-Host
//     dieselben rein lesenden Werkzeuge auf wie das Seitenpanel.
importScripts('guard.js', 'policy.js', 'history.js', 'tools.js');

// ---------- Seitenpanel pro Tab (wie Claude in Chrome) ----------
// Kein fensterweites Panel: Ein Klick aufs Symbol öffnet Lotse nur im aktuellen Tab. Tabs, die Lotse selbst
// öffnet, bekommen ein Begleit-Panel (follower.html), das den Chat des Ursprungs-Tabs zeigt.
chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: false }).catch((e) => console.error('sidePanel:', e));
chrome.sidePanel.setOptions({ enabled: false }).catch(() => {});
const panelPaths = new Map(); // tabId → Pfad, in diesem Service-Worker-Leben gesetzt
const followers = new Map();  // tabId → Tab des Chats, zu dem er gehört
chrome.storage.session.get({ lotseFollowers: {} }).then(({ lotseFollowers }) => {
  for (const [t, o] of Object.entries(lotseFollowers)) if (!followers.has(+t)) followers.set(+t, o);
}).catch(() => {});
const saveFollowers = () => chrome.storage.session.set({ lotseFollowers: Object.fromEntries(followers) }).catch(() => {});

chrome.action.onClicked.addListener((tab) => {
  const owner = followers.get(tab.id);
  const p = owner ? `follower.html?owner=${owner}&tab=${tab.id}` : `sidepanel.html?tab=${tab.id}`;
  // Ohne await: open() muss im selben Klick-Ereignis laufen; Chrome arbeitet die Aufrufe der Reihe nach ab.
  if (panelPaths.get(tab.id) !== p) {
    chrome.sidePanel.setOptions({ tabId: tab.id, path: p, enabled: true }).catch((e) => console.error('sidePanel.setOptions:', e));
    panelPaths.set(tab.id, p);
  }
  chrome.sidePanel.open({ tabId: tab.id }).catch((e) => console.error('sidePanel.open:', e));
});
chrome.runtime.onMessage.addListener((msg, sender) => {
  if (sender.id !== chrome.runtime.id || sender.tab || !msg) return; // nur eigene Extension-Seiten (Panels)
  if (msg.lotseFollower) {
    const { tabId, owner, path: p } = msg.lotseFollower;
    if (Number.isInteger(tabId) && Number.isInteger(owner)) { followers.set(tabId, owner); if (p) panelPaths.set(tabId, p); saveFollowers(); }
  }
  if (msg.lotseOwnPanel && Number.isInteger(msg.lotseOwnPanel.tabId)) {
    // Begleit-Tab wird zum eigenen Chat (Ursprungs-Tab geschlossen)
    followers.delete(msg.lotseOwnPanel.tabId);
    panelPaths.set(msg.lotseOwnPanel.tabId, msg.lotseOwnPanel.path);
    saveFollowers();
  }
});
chrome.tabs.onRemoved.addListener((id) => {
  panelPaths.delete(id);
  if (followers.delete(id)) saveFollowers();
});

// ======================= Netzwerk-Sperre (DNR) =======================
// Chrome blockiert alle Anfragen, die von DIESER Extension ausgehen (Service Worker, Seitenpanel,
// Einstellungen, Freigabe-Fenster) und nicht GET sind – ausser zum konfigurierten LLM-Host.
// Webseiten sind nicht betroffen: Ihr Initiator ist die Seite selbst, nicht die Extension.
// Seitennavigationen (main_frame) erfasst die Regel ohne resourceTypes ohnehin nicht.
// Prüfen lässt sich die Regel in den Einstellungen («Schutz prüfen», selftest-worker.js).
const RULE_ID = 1;
const OLD_TOKEN_RULE_ID = 2; // aus früherer Version, wird beim Start entfernt

async function llmHost() {
  const { provider, baseUrl } = await chrome.storage.local.get({ provider: 'openai', baseUrl: '' });
  if (provider === 'anthropic') return 'api.anthropic.com';
  try { return new URL(baseUrl).hostname; } catch { return null; }
}

async function installNetworkRule() {
  const host = await llmHost();
  const condition = {
    initiatorDomains: [chrome.runtime.id],
    requestMethods: ['connect', 'delete', 'head', 'options', 'patch', 'post', 'put', 'other']
  };
  if (host) condition.excludedRequestDomains = [host];
  await chrome.declarativeNetRequest.updateSessionRules({
    removeRuleIds: [RULE_ID, OLD_TOKEN_RULE_ID],
    addRules: [
      { id: RULE_ID, priority: 1, action: { type: 'block' }, condition }
    ]
  });
}
const install = () => installNetworkRule().catch((e) => console.error('DNR:', e));

// ======================= MCP-Brücke =======================
const NATIVE_HOST = 'ch.lotse.bridge';
const RETRY_MS = 15000;
let port = null;
let retryTimer = null;

const runner = LotseTools.createRunner({
  askApproval: (url, source) => askPopup({ kind: 'get', url: url.href, host: url.host, hasQuery: !!url.search, source }, ['once', 'origin']),
  askNavigation: (url, { newTab, reason }, source) =>
    askPopup({ kind: 'navigate', url: url.href, host: url.host, hasQuery: !!url.search, newTab, reason, source }, ['open_new', 'open_here']),
  source: 'Claude Desktop / Claude Code (MCP)'
});

async function mcpEnabled() {
  return (await chrome.storage.local.get({ mcpEnabled: false })).mcpEnabled;
}

function setStatus(status, detail = '') {
  chrome.storage.session.set({ bridgeStatus: { status, detail, at: Date.now() } });
  const on = status === 'connected';
  chrome.action.setBadgeText({ text: on ? 'MCP' : '' });
  chrome.action.setBadgeBackgroundColor({ color: '#FA9400' });
  chrome.action.setTitle({ title: on ? 'Lotse – MCP-Brücke verbunden (nur lesend)' : 'Lotse öffnen' });
}

async function logActivity(entry) {
  const { mcpLog = [] } = await chrome.storage.session.get('mcpLog');
  mcpLog.unshift({ at: Date.now(), ...entry });
  await chrome.storage.session.set({ mcpLog: mcpLog.slice(0, 30) });
}

function scheduleRetry() {
  clearTimeout(retryTimer);
  retryTimer = setTimeout(connectBridge, RETRY_MS);
}

async function connectBridge() {
  clearTimeout(retryTimer);
  if (port) return;
  if (!(await mcpEnabled())) { setStatus('off'); return; }
  try {
    port = chrome.runtime.connectNative(NATIVE_HOST);
  } catch (e) {
    setStatus('error', e.message);
    scheduleRetry();
    return;
  }
  setStatus('connected');
  port.onMessage.addListener(onBridgeMessage);
  port.onDisconnect.addListener(() => {
    const err = chrome.runtime.lastError?.message || '';
    port = null;
    const notInstalled = /not found|nicht gefunden/i.test(err);
    setStatus(notInstalled ? 'not_installed' : 'disconnected', err);
    mcpEnabled().then((on) => { if (on) scheduleRetry(); });
  });
}

function disconnectBridge() {
  clearTimeout(retryTimer);
  if (port) { port.disconnect(); port = null; }
  setStatus('off');
}

// Werkzeug-Ergebnis ins MCP-Format übersetzen.
function toMcpContent(out) {
  if (typeof out === 'string') return [{ type: 'text', text: out }];
  return out.map((b) => b.type === 'image'
    ? { type: 'image', data: b.source.data, mimeType: b.source.media_type }
    : { type: 'text', text: String(b.text ?? '') });
}

async function onBridgeMessage(msg) {
  if (!msg || msg.type !== 'call' || typeof msg.id !== 'string') return;
  const name = String(msg.tool || '');
  const input = msg.input && typeof msg.input === 'object' ? msg.input : {};
  const label = (LotseTools.LABEL[name] || (() => name))(input);
  try {
    const out = await runner.run(name, input);
    port?.postMessage({ type: 'result', id: msg.id, ok: true, content: toMcpContent(out) });
    logActivity({ label, ok: true });
  } catch (e) {
    port?.postMessage({ type: 'result', id: msg.id, ok: false, error: String(e?.message || e) });
    logActivity({ label, ok: false, error: String(e?.message || e) });
  }
}

// ---------- Freigabe-Dialog (GET an fremde Ursprünge, URL öffnen) – immer im Browser ----------
// allowed: erlaubte Zustimmungs-Antworten; alles andere gilt als 'deny'.
const pendingApprovals = new Map();

function askPopup(request, allowed) {
  return new Promise(async (resolve) => {
    const id = crypto.randomUUID();
    await chrome.storage.session.set({ ['approval_' + id]: request });
    let win;
    try {
      win = await chrome.windows.create({
        url: chrome.runtime.getURL('approve.html#' + id),
        type: 'popup', width: 520, height: 440, focused: true
      });
    } catch {
      resolve('deny');
      return;
    }
    const timer = setTimeout(() => done('deny'), 120000);
    function done(answer) {
      if (!pendingApprovals.has(id)) return;
      pendingApprovals.delete(id);
      clearTimeout(timer);
      chrome.storage.session.remove('approval_' + id);
      chrome.windows.remove(win.id).catch(() => {});
      resolve(allowed.includes(answer) ? answer : 'deny');
    }
    pendingApprovals.set(id, { done, winId: win.id });
  });
}

chrome.runtime.onMessage.addListener((msg, sender) => {
  if (sender.id !== chrome.runtime.id || !msg || typeof msg.lotseApproval !== 'string') return;
  // Nur die eigene Freigabe-Seite darf antworten – keine Webseite, kein Content Script.
  if (!sender.url || !sender.url.startsWith(chrome.runtime.getURL('approve.html'))) return;
  pendingApprovals.get(msg.lotseApproval)?.done(msg.answer);
});
chrome.windows.onRemoved.addListener((winId) => {
  for (const p of pendingApprovals.values()) if (p.winId === winId) p.done('deny');
});

// ======================= Start & Änderungen =======================
chrome.runtime.onInstalled.addListener(async ({ reason }) => {
  install();
  pruneHistory();
  const { apiKey } = await chrome.storage.local.get('apiKey');
  const { apiKey: sessionKey } = await chrome.storage.session.get('apiKey');
  const { mcpEnabled } = await chrome.storage.local.get({ mcpEnabled: false });
  if (reason === 'install' && !apiKey && !sessionKey && !mcpEnabled) chrome.runtime.openOptionsPage();
});
chrome.runtime.onStartup.addListener(() => { install(); connectBridge(); pruneHistory(); });

// Verlauf: Einträge älter als die eingestellte Frist löschen (Standard 30 Tage).
function pruneHistory() { LotseHistory.prune().catch((e) => console.error('Verlauf:', e)); }
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local') return;
  if (changes.provider || changes.baseUrl) install();
  if (changes.mcpEnabled) changes.mcpEnabled.newValue ? connectBridge() : disconnectBridge();
});

// Beim Aufwachen des Workers: Einstellungen einmalig übernehmen, Regeln setzen und Brücke verbinden (falls aktiviert).
// Die Übernahme hängt bewusst nicht an onInstalled: Dieses Ereignis kam beim Neuladen nicht zuverlässig an.
LotsePolicy.migrate().catch((e) => console.error('Einstellungen übernehmen:', e));
install();
connectBridge();
