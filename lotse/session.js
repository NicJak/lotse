// session.js – vollständige Sitzung als Datei (zum späteren Weiterarbeiten), getrennt vom Markdown-Bericht.
// Enthält ALLES, was das Modell gesehen hat: internen Verlauf inkl. Seiteninhalten, GET-Antworten, Screenshots,
// Denk-Blöcken und den Verläufen des Recherche-Modells – dazu den sichtbaren Chat und die Metadaten.
// Nie enthalten: API-Schlüssel oder andere Einstellungen ausser Anbieter/Modellnamen.
(function (root) {
  'use strict';

  const FORMAT = 'lotse-session';
  const FORMATS = new Set([FORMAT, 'review' + 'er-session']); // auch Sitzungsdateien aus der Zeit, als die App «Reviewer» hiess
  const VERSION = 1;
  const MAX_FILE_BYTES = 300 * 1024 * 1024;

  function fileName(meta) {
    const d = new Date();
    const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const slug = String(meta?.title || 'sitzung').toLowerCase()
      .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue')
      .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50) || 'sitzung';
    return `lotse-sitzung-${day}-${slug}.json`;
  }

  function serialize(state) {
    return JSON.stringify({
      format: FORMAT,
      version: VERSION,
      savedAt: new Date().toISOString(),
      app: chrome.runtime.getManifest?.().version || '',
      ...state
    });
  }

  function download(state) {
    const blob = new Blob([serialize(state)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = Object.assign(document.createElement('a'), { href: url, download: fileName(state.meta) });
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }

  // ---------- Prüfung beim Laden ----------
  // Blöcke werden NICHT verändert (Denk-Blöcke müssen byte-genau zurück an die API), nur auf bekannte Formen geprüft.
  const BLOCK_TYPES = new Set(['text', 'tool_use', 'tool_result', 'thinking', 'redacted_thinking', 'image']);
  const IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);

  function checkImage(b, where) {
    const src = b.source;
    if (!src || src.type !== 'base64' || !IMAGE_TYPES.has(src.media_type) || typeof src.data !== 'string') {
      throw new Error(`${where}: ungültiges Bild.`);
    }
  }

  function checkBlock(b, where) {
    if (!b || typeof b !== 'object' || !BLOCK_TYPES.has(b.type)) throw new Error(`${where}: unbekannter Inhaltstyp.`);
    if (b.type === 'text' && typeof b.text !== 'string') throw new Error(`${where}: Text fehlt.`);
    if (b.type === 'tool_use' && (typeof b.id !== 'string' || typeof b.name !== 'string')) throw new Error(`${where}: Werkzeugaufruf unvollständig.`);
    if (b.type === 'image') checkImage(b, where);
    if (b.type === 'tool_result') {
      if (typeof b.tool_use_id !== 'string') throw new Error(`${where}: Werkzeugergebnis ohne Bezug.`);
      if (Array.isArray(b.content)) {
        for (const c of b.content) {
          if (c?.type === 'image') checkImage(c, where);
          else if (c?.type !== 'text' || typeof c.text !== 'string') throw new Error(`${where}: ungültiges Werkzeugergebnis.`);
        }
      } else if (typeof b.content !== 'string') {
        throw new Error(`${where}: ungültiges Werkzeugergebnis.`);
      }
    }
  }

  function checkMessages(msgs, label) {
    if (!Array.isArray(msgs)) throw new Error(`${label}: Verlauf fehlt.`);
    const open = new Set();
    msgs.forEach((m, i) => {
      const where = `${label}, Nachricht ${i + 1}`;
      if (!m || !['user', 'assistant'].includes(m.role)) throw new Error(`${where}: ungültige Rolle.`);
      if (typeof m.content === 'string') return;
      if (!Array.isArray(m.content)) throw new Error(`${where}: ungültiger Inhalt.`);
      for (const b of m.content) {
        checkBlock(b, where);
        if (b.type === 'tool_use') open.add(b.id);
        if (b.type === 'tool_result') open.delete(b.tool_use_id);
      }
    });
    return open.size; // offene Werkzeugaufrufe (sollte 0 sein)
  }

  const str = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');

  async function parse(file) {
    if (file.size > MAX_FILE_BYTES) throw new Error('Die Datei ist zu gross (über 300 MB).');
    let data;
    try { data = JSON.parse(await file.text()); } catch { throw new Error('Die Datei ist kein gültiges JSON.'); }
    if (!data || !FORMATS.has(data.format)) {
      if (data?.format === 'lotse-review-history') throw new Error('Das ist eine Verlaufs-Sicherung – die lädst du unter 🕘 mit «Wiederherstellen».');
      throw new Error('Das ist keine Lotse-Sitzung (lotse-sitzung-….json).');
    }
    if (data.version > VERSION) throw new Error('Die Sitzung stammt aus einer neueren Lotse-Version. Bitte Lotse aktualisieren.');

    if (checkMessages(data.messages, 'Hauptverlauf')) {
      throw new Error('Die Sitzung wurde mitten in einer laufenden Antwort gespeichert und ist unvollständig.');
    }
    const research = Array.isArray(data.research) ? data.research : [];
    research.forEach((r, i) => checkMessages(r?.messages, `Recherche ${i + 1}`));

    const items = (Array.isArray(data.items) ? data.items : [])
      .filter((i) => i && ['user', 'assistant', 'tool', 'error'].includes(i.role) && typeof i.text === 'string')
      .map((i) => ({ role: i.role, text: i.text, ...(i.role === 'tool' && i.sub ? { sub: true } : {}) }));

    const m = data.meta || {};
    let tabUrl = str(m.tabUrl, 2000);
    try { if (tabUrl && !/^https?:$/.test(new URL(tabUrl).protocol)) tabUrl = ''; } catch { tabUrl = ''; }
    const meta = {
      id: str(m.id, 100) || crypto.randomUUID(), title: str(m.title, 200), startedAt: Number(m.startedAt) || Date.now(),
      tabTitle: str(m.tabTitle, 500), tabUrl, model: str(m.model, 200), researchModel: str(m.researchModel, 200)
    };
    const s = data.settings || {};
    const tabs = (Array.isArray(data.tabs) ? data.tabs : []).slice(0, 20)
      .map((t) => ({ title: str(t?.title, 300), url: str(t?.url, 2000) }))
      .filter((t) => /^https?:\/\//.test(t.url));
    return {
      savedAt: str(data.savedAt, 40),
      meta, items, tabs,
      messages: data.messages,
      research: research.map((r) => ({ id: str(r.id, 100), task: str(r.task, 5000), model: str(r.model, 200), messages: r.messages })),
      settings: { provider: str(s.provider, 20), model: str(s.model, 200), researchModel: str(s.researchModel, 200), effort: str(s.effort, 20) },
      pending: { rebindNote: str(data.pending?.rebindNote, 2000), resumeContext: str(data.pending?.resumeContext, 200000) }
    };
  }

  root.LotseSession = Object.freeze({ download, parse });
})(globalThis);
