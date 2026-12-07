// history.js – Verlauf bisheriger Reviews (nur lokal in diesem Browser) und Markdown-Export.
// Gespeichert wird, was im Chat sichtbar ist (Fragen, Antworten, Werkzeug-Schritte) – keine Seiteninhalte,
// keine Screenshots, keine Schlüssel. Kein Netzwerk: der Download entsteht lokal als Datei.
(function (root) {
  'use strict';

  const KEY = 'reviewHistory';
  const MAX_ENTRIES = 500;
  // chrome.storage.local erlaubt ohne «unlimitedStorage» 10 MB für alles zusammen; der Verlauf bekommt höchstens 6 MB.
  const MAX_BYTES = 6 * 1024 * 1024;
  const DEFAULT_DAYS = 30; // Löschfrist; 0 = nie automatisch löschen
  const DAY = 24 * 60 * 60 * 1000;
  const BACKUP_FORMAT = 'lotse-review-history';

  async function retentionDays() {
    const { historyDays } = await chrome.storage.local.get({ historyDays: DEFAULT_DAYS });
    const d = Number(historyDays);
    return Number.isFinite(d) && d >= 0 ? d : DEFAULT_DAYS;
  }

  // Neueste zuerst; zu alte Einträge fallen weg, danach so viele der ältesten, bis Anzahl und Grösse passen.
  function fit(list, days, now = Date.now()) {
    let out = list
      .filter((e) => !days || (e.updatedAt || e.startedAt || 0) >= now - days * DAY)
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .slice(0, MAX_ENTRIES);
    const size = (l) => new TextEncoder().encode(JSON.stringify(l)).length;
    while (out.length > 1 && size(out) > MAX_BYTES) out = out.slice(0, Math.max(1, Math.floor(out.length * 0.9)));
    return out;
  }

  async function all() {
    const { [KEY]: list = [] } = await chrome.storage.local.get(KEY);
    return Array.isArray(list) ? list : [];
  }

  // Neueste zuerst.
  async function list() {
    return (await all()).sort((a, b) => b.updatedAt - a.updatedAt);
  }

  async function get(id) {
    return (await all()).find((e) => e.id === id) || null;
  }

  async function save(entry) {
    const rest = (await all()).filter((e) => e.id !== entry.id);
    const next = fit([{ ...entry, updatedAt: Date.now() }, ...rest], await retentionDays());
    await chrome.storage.local.set({ [KEY]: next });
  }

  async function remove(id) {
    await chrome.storage.local.set({ [KEY]: (await all()).filter((e) => e.id !== id) });
  }

  async function clear() {
    await chrome.storage.local.remove(KEY);
  }

  // Löschfrist anwenden (beim Start des Browsers, nach Updates und wenn die Frist geändert wird).
  async function prune() {
    const before = await all();
    if (!before.length) return 0;
    const after = fit(before, await retentionDays());
    if (after.length !== before.length) await chrome.storage.local.set({ [KEY]: after });
    return before.length - after.length;
  }

  const fmtDate = (t) => new Date(t).toLocaleString('de-CH', { dateStyle: 'medium', timeStyle: 'short' });

  // Letzte Antwort von Lotse = Bericht.
  function lastAnswer(entry) {
    const a = [...entry.items].reverse().find((i) => i.role === 'assistant');
    return a ? a.text : '';
  }

  // Markdown-Sonderzeichen in Titeln/Linktexten entschärfen (Inhalte der Antworten bleiben, wie sie sind).
  const esc = (s) => String(s || '').replace(/([\\`*_[\]<>#|])/g, '\\$1');

  function toMarkdown(entry) {
    const out = [];
    out.push(`# Review: ${esc(entry.title)}`, '');
    out.push(`- Begonnen: ${fmtDate(entry.startedAt)}`);
    out.push(`- Zuletzt: ${fmtDate(entry.updatedAt || Date.now())}`);
    if (entry.tabUrl) out.push(`- Seite: [${esc(entry.tabTitle || entry.tabUrl)}](<${entry.tabUrl}>)`);
    if (entry.model) out.push(`- Modell: ${esc(entry.model)}${entry.researchModel ? ` (Recherche: ${esc(entry.researchModel)})` : ''}`);
    out.push('', '## Bericht', '', lastAnswer(entry) || '_(noch keine Antwort)_', '', '## Verlauf', '');

    let steps = [];
    const flush = () => {
      if (!steps.length) return;
      out.push('<details><summary>Schritte</summary>', '', ...steps.map((s) => `- ${s}`), '', '</details>', '');
      steps = [];
    };
    for (const i of entry.items) {
      if (i.role === 'tool') { steps.push((i.sub ? '↳ ' : '') + esc(i.text)); continue; }
      flush();
      if (i.role === 'user') out.push('### Frage', '', i.text, '');
      else if (i.role === 'assistant') out.push('### Lotse', '', i.text, '');
      else if (i.role === 'error') out.push(`> **Hinweis:** ${i.text}`, '');
    }
    flush();
    return out.join('\n');
  }

  // Nur Fragen und Antworten – für das Weiterführen eines alten Reviews.
  function toContext(entry, maxChars = 60000) {
    const lines = entry.items
      .filter((i) => i.role === 'user' || i.role === 'assistant')
      .map((i) => `${i.role === 'user' ? 'Person' : 'Lotse'}: ${i.text}`);
    let text = lines.join('\n\n');
    if (text.length > maxChars) text = '… (gekürzt)\n\n' + text.slice(-maxChars);
    return text;
  }

  function fileName(entry) {
    const d = new Date(entry.startedAt || Date.now());
    const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const slug = String(entry.title || 'review').toLowerCase()
      .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue')
      .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50) || 'review';
    return `lotse-${day}-${slug}.md`;
  }

  // Lokaler Download (Blob), kein Netzwerk und keine zusätzliche Berechtigung.
  function saveFile(name, text, type) {
    const blob = new Blob([text], { type });
    const url = URL.createObjectURL(blob);
    const a = Object.assign(document.createElement('a'), { href: url, download: name });
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }

  function download(entry) {
    saveFile(fileName(entry), toMarkdown(entry), 'text/markdown;charset=utf-8');
  }

  // ---------- Sicherung aller Reviews (JSON-Datei) ----------
  async function exportAll() {
    const entries = await list();
    const d = new Date();
    const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const data = { format: BACKUP_FORMAT, version: 1, exportedAt: new Date().toISOString(), entries };
    saveFile(`lotse-sicherung-${day}.json`, JSON.stringify(data, null, 1), 'application/json');
    return entries.length;
  }

  // Eingelesene Daten streng prüfen und auf bekannte Felder reduzieren (die Datei kann verändert worden sein).
  const str = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');
  const num = (v) => (Number.isFinite(v) ? v : 0);
  function cleanEntry(e) {
    if (!e || typeof e !== 'object' || typeof e.id !== 'string' || !e.id || !Array.isArray(e.items)) return null;
    const items = e.items
      .filter((i) => i && ['user', 'assistant', 'tool', 'error'].includes(i.role) && typeof i.text === 'string')
      .slice(0, 2000)
      .map((i) => ({ role: i.role, text: i.text.slice(0, 200000), ...(i.role === 'tool' && i.sub ? { sub: true } : {}) }));
    if (!items.some((i) => i.role === 'user')) return null;
    let tabUrl = str(e.tabUrl, 2000);
    try { if (tabUrl && !/^https?:$/.test(new URL(tabUrl).protocol)) tabUrl = ''; } catch { tabUrl = ''; }
    return {
      id: e.id.slice(0, 100), title: str(e.title, 200), startedAt: num(e.startedAt), updatedAt: num(e.updatedAt),
      tabTitle: str(e.tabTitle, 500), tabUrl, model: str(e.model, 200), researchModel: str(e.researchModel, 200), items
    };
  }

  // Führt eine Sicherung mit dem Bestand zusammen: neue Reviews kommen dazu, bei gleicher id gewinnt die neuere Fassung.
  async function importAll(text) {
    let data;
    try { data = JSON.parse(text); } catch { throw new Error('Die Datei ist kein gültiges JSON.'); }
    if (!data || data.format !== BACKUP_FORMAT || !Array.isArray(data.entries)) {
      throw new Error('Das ist keine Lotse-Sicherung (lotse-sicherung-….json).');
    }
    const byId = new Map((await all()).map((e) => [e.id, e]));
    let added = 0, updated = 0, skipped = 0;
    for (const raw of data.entries) {
      const e = cleanEntry(raw);
      if (!e) { skipped++; continue; }
      const old = byId.get(e.id);
      if (!old) { byId.set(e.id, e); added++; }
      else if (e.updatedAt > old.updatedAt) { byId.set(e.id, e); updated++; }
    }
    const merged = [...byId.values()];
    const kept = fit(merged, await retentionDays());
    const dropped = merged.length - kept.length;
    await chrome.storage.local.set({ [KEY]: kept });
    return { added, updated, skipped, dropped };
  }

  root.LotseHistory = Object.freeze({ list, get, save, remove, clear, prune, fit, DEFAULT_DAYS, toMarkdown, toContext, download, exportAll, importAll, fmtDate });
})(globalThis);
