// models.js – Modellliste vom Anbieter holen (reiner GET).
// Wird von sidepanel.html (Modellauswahl neben «Senden») und options.html (Verbindungstest) geladen.
(function (root) {
  'use strict';

  const CACHE_MS = 24 * 60 * 60 * 1000;

  function request(s) {
    const headers = {};
    let url;
    if (s.provider === 'openai') {
      if (!s.baseUrl) throw new Error('Basis-URL fehlt.');
      url = `${s.baseUrl.replace(/\/+$/, '')}/models`;
      if (s.authHeader === 'api-key') headers['api-key'] = s.apiKey;
      else headers.authorization = `Bearer ${s.apiKey}`;
    } else {
      url = 'https://api.anthropic.com/v1/models?limit=1000';
      headers['x-api-key'] = s.apiKey;
      headers['anthropic-version'] = '2023-06-01';
      headers['anthropic-dangerous-direct-browser-access'] = 'true';
    }
    return { url, headers };
  }

  // → [{ id, label }]. Anthropic liefert die neuesten Modelle zuerst; Gateways werden sortiert (Claude zuerst).
  async function fetchModels(s, signal) {
    if (!s.apiKey) throw new Error('Kein API-Schlüssel hinterlegt.');
    const { url, headers } = request(s);
    const res = await fetch(url, { method: 'GET', headers, credentials: 'omit', cache: 'no-store', signal });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(`Fehler ${res.status}: ${data?.error?.message || res.statusText}`);
    let models = (Array.isArray(data.data) ? data.data : [])
      .filter((m) => m && typeof m.id === 'string' && m.id)
      .map((m) => ({ id: m.id, label: typeof m.display_name === 'string' && m.display_name ? m.display_name : m.id }));
    if (s.provider === 'openai') {
      const claude = (id) => (/claude/i.test(id) ? 0 : 1);
      models.sort((a, b) => claude(a.id) - claude(b.id) || a.id.localeCompare(b.id));
    }
    return models;
  }

  const cacheKey = (s) => `${s.provider}|${s.provider === 'openai' ? s.baseUrl : 'anthropic'}`;

  // Zwischengespeicherte Liste (sofort anzeigen), danach mit refresh() aktualisieren.
  async function cached(s) {
    const { modelCache } = await chrome.storage.local.get('modelCache');
    if (!modelCache || modelCache.key !== cacheKey(s)) return null;
    return { models: modelCache.models, fresh: Date.now() - modelCache.at < CACHE_MS };
  }

  async function refresh(s, signal) {
    const models = await fetchModels(s, signal);
    await chrome.storage.local.set({ modelCache: { key: cacheKey(s), at: Date.now(), models } });
    return models;
  }

  root.LotseModels = Object.freeze({ fetchModels, cached, refresh });
})(globalThis);
