// Tests für guard.js: Die Extension darf nur GET senden – einzige Ausnahme ist genau ein LLM-Endpunkt.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const SRC = fs.readFileSync(path.join(__dirname, '..', 'lotse', 'guard.js'), 'utf8');

// Lädt guard.js in eine frische, browserähnliche Umgebung und protokolliert, was wirklich gesendet wurde.
function sandbox() {
  const sent = [];
  class FakeXHR { open(method, url) { sent.push(['xhr', method, url]); } }
  const ctx = {
    URL,
    location: { href: 'chrome-extension://abc/sidepanel.html' },
    fetch: async (input, init) => { sent.push(['fetch', (init && init.method) || 'GET', String(input)]); return { ok: true }; },
    XMLHttpRequest: FakeXHR,
    WebSocket: function () { sent.push(['ws']); },
    EventSource: function () { sent.push(['sse']); },
    navigator: { sendBeacon: () => { sent.push(['beacon']); return true; } }
  };
  vm.createContext(ctx);
  vm.runInContext(SRC, ctx);
  return { ctx, sent };
}

const blocked = (p) => assert.rejects(p, /Blockiert/);

test('GET ist erlaubt', async () => {
  const { ctx, sent } = sandbox();
  await ctx.fetch('https://example.com/a?b=1');
  await ctx.fetch('https://example.com/b', { method: 'get' });
  assert.equal(sent.length, 2);
});

test('POST, PUT, PATCH, DELETE, HEAD, OPTIONS sind blockiert', async () => {
  const { ctx, sent } = sandbox();
  for (const method of ['POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS', 'post']) {
    await blocked(ctx.fetch('https://example.com/', { method }));
  }
  assert.equal(sent.length, 0);
});

test('POST nur an die Anthropic-Messages-API, nicht an andere Pfade', async () => {
  const { ctx, sent } = sandbox();
  await ctx.fetch('https://api.anthropic.com/v1/messages', { method: 'POST' });
  await blocked(ctx.fetch('https://api.anthropic.com/v1/files', { method: 'POST' }));
  await blocked(ctx.fetch('https://api.anthropic.com.evil.example/v1/messages', { method: 'POST' }));
  assert.equal(sent.length, 1);
});

test('Gateway-Endpunkt: nur /chat/completions, nur einmal freischaltbar', async () => {
  const { ctx, sent } = sandbox();
  await blocked(ctx.fetch('https://gw.example/v1/chat/completions', { method: 'POST' }));
  assert.throws(() => ctx.__lotseAllowPost('https://gw.example/v1/embeddings'), /chat\/completions/);
  ctx.__lotseAllowPost('https://gw.example/v1/chat/completions');
  await ctx.fetch('https://gw.example/v1/chat/completions', { method: 'POST' });
  await blocked(ctx.fetch('https://gw.example/v1/completions', { method: 'POST' }));
  assert.throws(() => ctx.__lotseAllowPost('https://evil.example/v1/chat/completions'), /neu öffnen/);
  await blocked(ctx.fetch('https://evil.example/v1/chat/completions', { method: 'POST' }));
  assert.equal(sent.length, 1);
});

test('Request-Objekte werden ebenfalls geprüft', async () => {
  const { ctx } = sandbox();
  ctx.Request = class { constructor(url, init) { this.url = url; this.method = (init && init.method) || 'GET'; } };
  // guard.js prüft «instanceof Request» zur Laufzeit
  await blocked(ctx.fetch(new ctx.Request('https://example.com/', { method: 'POST' })));
});

test('XMLHttpRequest: nur GET', () => {
  const { ctx, sent } = sandbox();
  const x = new ctx.XMLHttpRequest();
  x.open('GET', 'https://example.com/');
  assert.throws(() => x.open('POST', 'https://example.com/'), /Blockiert/);
  assert.deepEqual(sent, [['xhr', 'GET', 'https://example.com/']]);
});

test('WebSocket, EventSource und sendBeacon sind abgeschaltet', () => {
  const { ctx, sent } = sandbox();
  assert.throws(() => new ctx.WebSocket('wss://x'), /Blockiert/);
  assert.throws(() => new ctx.EventSource('https://x'), /Blockiert/);
  assert.throws(() => ctx.navigator.sendBeacon('https://x', 'd'), /Blockiert/);
  assert.equal(sent.length, 0);
});

test('Die Sperre lässt sich nicht überschreiben', async () => {
  const { ctx } = sandbox();
  vm.runInContext('try { fetch = async () => "frei"; } catch (e) {}', ctx);
  vm.runInContext('try { Object.defineProperty(globalThis, "fetch", { value: async () => "frei" }); } catch (e) {}', ctx);
  await blocked(ctx.fetch('https://example.com/', { method: 'POST' }));
});
