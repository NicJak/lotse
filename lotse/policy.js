// policy.js – Domain-Regeln, die die Person in den Einstellungen festlegt.
//
//  - Sperrliste (blockedHosts): Auf diesen Seiten liest Lotse nichts, macht keine Screenshots,
//    ruft nichts per GET ab und öffnet sie auch nicht. Standard: Webmail und Passwort-Manager.
//  - Selbst folgen (autoFollowHosts): Nur auf diesen Domains folgt follow_link Links ohne Rückfrage
//    (GET-Navigation im Tab, also MIT dem Login der Person). Standard: leer, d. h. jeder Link wird
//    nur vorgeschlagen und erst nach Zustimmung geöffnet.
//
// Muster: «example.com» passt genau auf diesen Host, «*.example.com» auf example.com und alle Subdomains.
(function (root) {
  'use strict';

  const DEFAULT_BLOCKED_HOSTS = Object.freeze([
    // Webmail
    'mail.google.com', 'outlook.office.com', 'outlook.office365.com', 'outlook.live.com',
    'mail.yahoo.com', 'mail.proton.me', '*.gmx.net', '*.gmx.ch', '*.web.de', '*.bluewin.ch',
    // Passwort-Manager
    'vault.bitwarden.com', 'vault.bitwarden.eu', '*.1password.com', '*.1password.eu', '*.lastpass.com', '*.keepersecurity.com',
    // Zahlungen
    '*.paypal.com', '*.twint.ch'
  ]);

  // Vorschlag für Admin-Reviews in Microsoft 365 (Knopf in den Einstellungen).
  const MICROSOFT_ADMIN_HOSTS = Object.freeze([
    'intune.microsoft.com', 'endpoint.microsoft.com', 'entra.microsoft.com',
    'admin.microsoft.com', 'security.microsoft.com', 'portal.azure.com'
  ]);

  const PATTERN = /^(\*\.)?([a-z0-9-]+\.)+[a-z0-9-]{2,}$/;

  // Text (eine Domain pro Zeile, Komma oder Leerzeichen) → bereinigte Liste. Ungültiges landet in invalid.
  function parseHosts(text) {
    const hosts = [];
    const invalid = [];
    const words = String(text || '').split(/\r?\n/).map((line) => line.replace(/(^|\s)#.*/, '$1')).join(' ').split(/[\s,;]+/);
    for (let raw of words) {
      raw = raw.trim().toLowerCase();
      if (!raw) continue;
      // Ganze URLs akzeptieren und auf den Host reduzieren.
      if (/^https?:\/\//.test(raw)) { try { raw = new URL(raw).hostname; } catch { invalid.push(raw); continue; } }
      raw = raw.replace(/\.$/, '');
      if (PATTERN.test(raw)) { if (!hosts.includes(raw)) hosts.push(raw); } else invalid.push(raw);
    }
    return { hosts, invalid };
  }

  function hostMatches(host, pattern) {
    host = String(host || '').toLowerCase().replace(/\.$/, '');
    pattern = String(pattern || '').toLowerCase();
    if (!host || !pattern) return false;
    if (pattern.startsWith('*.')) {
      const base = pattern.slice(2);
      return host === base || host.endsWith('.' + base);
    }
    return host === pattern;
  }

  const matchesAny = (host, list) => Array.isArray(list) && list.some((p) => hostMatches(host, p));

  const hostOf = (url) => { try { return new URL(String(url)).hostname; } catch { return ''; } };

  function isBlocked(url, policy) {
    const host = hostOf(url);
    return !!host && matchesAny(host, policy.blockedHosts);
  }

  function isAutoFollow(url, policy) {
    let u;
    try { u = new URL(String(url)); } catch { return false; }
    return u.protocol === 'https:' && matchesAny(u.hostname, policy.autoFollowHosts);
  }

  async function load() {
    const s = await chrome.storage.local.get({ blockedHosts: null, autoFollowHosts: [] });
    return {
      blockedHosts: Array.isArray(s.blockedHosts) ? s.blockedHosts : [...DEFAULT_BLOCKED_HOSTS],
      autoFollowHosts: Array.isArray(s.autoFollowHosts) ? s.autoFollowHosts : []
    };
  }

  // Einmalige Übernahme beim Wechsel auf 0.4: Bis 0.3.x folgte Lotse in den Microsoft-Admin-Portalen immer selbst.
  // Wer schon Einstellungen oder Daten hat, behält dieses Verhalten; neue Installationen starten mit leerer Liste.
  // Läuft bei jedem Start des Service Workers, wirkt aber nur einmal (settingsVersion) – unabhängig von onInstalled.
  const SETTINGS_VERSION = 1;
  const EXISTING_KEYS = ['provider', 'apiKey', 'baseUrl', 'model', 'mcpEnabled', 'saveHistory', 'reviewHistory', 'linkCatalog'];
  async function migrate(storage = chrome.storage.local) {
    const { settingsVersion = 0, autoFollowHosts } = await storage.get(['settingsVersion', 'autoFollowHosts']);
    if (settingsVersion >= SETTINGS_VERSION) return null;
    const update = { settingsVersion: SETTINGS_VERSION };
    if (!Array.isArray(autoFollowHosts)) {
      const existing = await storage.get(EXISTING_KEYS);
      update.autoFollowHosts = Object.keys(existing).length ? [...MICROSOFT_ADMIN_HOSTS] : [];
    }
    await storage.set(update);
    return update;
  }

  const blockedMessage = (url) =>
    `Lotse arbeitet auf ${hostOf(url) || 'dieser Seite'} nicht: Die Domain steht auf der Sperrliste in den Lotse-Einstellungen. ` +
    'Nicht erneut versuchen; die Person kann die Sperrliste selbst anpassen.';

  const api = Object.freeze({
    DEFAULT_BLOCKED_HOSTS, MICROSOFT_ADMIN_HOSTS, parseHosts, hostMatches, isBlocked, isAutoFollow, load, migrate, blockedMessage
  });
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.LotsePolicy = api;
})(globalThis);
