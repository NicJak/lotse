// guard.js – Netzwerk-Sperre auf JavaScript-Ebene.
// Wird als ERSTES Script in jeder Extension-Seite und im Service Worker geladen.
//
// Regel: Jede Anfrage muss GET sein. Einzige Ausnahme ist genau EIN
// LLM-Endpunkt (POST), ohne den das Sprachmodell nicht erreichbar wäre:
//   - https://api.anthropic.com/v1/messages  (Anthropic direkt), oder
//   - <Basis-URL>/chat/completions           (OpenAI-kompatibles Gateway)
// Der Gateway-Endpunkt wird pro Seitenladung genau einmal über
// __lotseAllowPost() freigeschaltet und ist danach versiegelt.
(() => {
  'use strict';
  if (globalThis.__lotseGuardInstalled) return;

  const allowedPost = new Set(['https://api.anthropic.com/v1/messages']);
  let sealed = false;

  function blocked(method, url) {
    return new Error(
      `Blockiert: ${method} ${url} – Lotse darf ausschliesslich HTTP GET ausführen.`
    );
  }

  function check(method, rawUrl) {
    const m = String(method || 'GET').toUpperCase();
    const base = globalThis.location ? globalThis.location.href : undefined;
    const url = new URL(String(rawUrl), base);
    if (m === 'GET') return;
    if (m === 'POST' && allowedPost.has(url.origin + url.pathname)) return;
    throw blocked(m, url.origin + url.pathname);
  }

  Object.defineProperty(globalThis, '__lotseAllowPost', {
    value: function (endpoint) {
      const u = new URL(endpoint);
      const key = u.origin + u.pathname;
      if (allowedPost.has(key)) return;
      if (sealed) throw new Error('LLM-Endpunkt wurde geändert. Bitte das Lotse-Panel neu öffnen.');
      if (!['https:', 'http:'].includes(u.protocol)) throw new Error('Endpunkt muss http(s) sein.');
      if (!u.pathname.endsWith('/chat/completions')) throw new Error('Nur …/chat/completions darf freigeschaltet werden.');
      allowedPost.add(key);
      sealed = true;
    },
    writable: false, configurable: false
  });

  // fetch
  const origFetch = globalThis.fetch.bind(globalThis);
  const guardedFetch = function (input, init) {
    try {
      const isReq = typeof Request !== 'undefined' && input instanceof Request;
      const method = (init && init.method) || (isReq ? input.method : 'GET');
      check(method, isReq ? input.url : input);
    } catch (e) {
      return Promise.reject(e);
    }
    return origFetch(input, init);
  };
  Object.defineProperty(globalThis, 'fetch', {
    value: guardedFetch, writable: false, configurable: false
  });

  // XMLHttpRequest (nur in Seiten vorhanden, nicht im Service Worker)
  if (typeof XMLHttpRequest !== 'undefined') {
    const origOpen = XMLHttpRequest.prototype.open;
    Object.defineProperty(XMLHttpRequest.prototype, 'open', {
      value: function (method, url, ...rest) {
        check(method, url);
        return origOpen.call(this, method, url, ...rest);
      },
      writable: false, configurable: false
    });
  }

  // Kanäle, die per Definition nicht GET-only sind, komplett abschalten.
  const kill = (name) => {
    if (name in globalThis) {
      Object.defineProperty(globalThis, name, {
        value: function () { throw blocked(name, '(Kanal deaktiviert)'); },
        writable: false, configurable: false
      });
    }
  };
  kill('WebSocket');
  kill('WebTransport');
  kill('EventSource');
  kill('RTCPeerConnection');
  if (globalThis.navigator && 'sendBeacon' in globalThis.navigator) {
    Object.defineProperty(globalThis.navigator, 'sendBeacon', {
      value: () => { throw blocked('sendBeacon', '(Kanal deaktiviert)'); },
      writable: false, configurable: false
    });
  }

  Object.defineProperty(globalThis, '__lotseGuardInstalled', { value: true });
})();
