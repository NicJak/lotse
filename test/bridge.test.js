// End-to-End-Test der MCP-Brücke ohne Browser:
//   MCP-Client (Test) → mcp-server.js → Pipe + Token → native-host.js → simulierte Extension (Test)
// Läuft mit eigener Pipe und eigenem Datenordner, stört also keine echte Brücke.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('child_process');
const net = require('net');
const fs = require('fs');
const os = require('os');
const path = require('path');

const BRIDGE = path.join(__dirname, '..', 'bridge');
const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'lotse-test-'));
const PIPE = process.platform === 'win32'
  ? `\\\\.\\pipe\\lotse-test-${process.pid}`
  : path.join(DATA, 'bridge.sock');
const env = { ...process.env, LOCALAPPDATA: DATA, LOTSE_BRIDGE_PIPE: PIPE };
const TOKEN_FILE = path.join(DATA, 'Lotse', 'bridge-token');

const received = [];
let host;

// ---------- simulierte Extension hinter dem Native Host ----------
function startHost(entry) {
  host = spawn(process.execPath, [entry, 'chrome-extension://abcdefghijklmnopabcdefghijklmnop/'], { env });
  let buf = Buffer.alloc(0);
  host.stdout.on('data', (c) => {
    buf = Buffer.concat([buf, c]);
    while (buf.length >= 4) {
      const len = buf.readUInt32LE(0);
      if (buf.length < 4 + len) break;
      const msg = JSON.parse(buf.subarray(4, 4 + len));
      buf = buf.subarray(4 + len);
      received.push(msg);
      const reply = msg.tool === 'http_get'
        ? { type: 'result', id: msg.id, ok: false, error: 'Die Person hat diese GET-Anfrage abgelehnt.' }
        : { type: 'result', id: msg.id, ok: true, content: [{ type: 'text', text: 'URL: https://example.com' }] };
      const body = Buffer.from(JSON.stringify(reply));
      const head = Buffer.alloc(4); head.writeUInt32LE(body.length);
      host.stdin.write(Buffer.concat([head, body]));
    }
  });
  return new Promise((resolve, reject) => {
    const t = setInterval(() => { if (fs.existsSync(TOKEN_FILE)) { clearInterval(t); resolve(); } }, 50);
    setTimeout(() => { clearInterval(t); reject(new Error('Host startet nicht')); }, 5000);
  });
}

// ---------- MCP-Client ----------
function startMcp(entry) {
  const proc = spawn(process.execPath, [entry], { env });
  const waiting = new Map();
  let buf = '';
  proc.stdout.setEncoding('utf8');
  proc.stdout.on('data', (d) => {
    buf += d;
    let nl;
    while ((nl = buf.indexOf('\n')) >= 0) {
      const msg = JSON.parse(buf.slice(0, nl)); buf = buf.slice(nl + 1);
      waiting.get(msg.id)?.(msg); waiting.delete(msg.id);
    }
  });
  let seq = 0;
  return {
    proc,
    request(method, params) {
      const id = ++seq;
      proc.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
      return new Promise((resolve) => waiting.set(id, resolve));
    },
    notify(method) { proc.stdin.write(JSON.stringify({ jsonrpc: '2.0', method }) + '\n'); }
  };
}

for (const variant of ['Quellcode', 'Bundle']) {
  test(`MCP-Brücke Ende-zu-Ende (${variant})`, async (t) => {
    let entryHost = path.join(BRIDGE, 'native-host.js');
    let entryMcp = path.join(BRIDGE, 'mcp-server.js');
    if (variant === 'Bundle') {
      const bundle = fs.readdirSync(path.join(__dirname, '..', 'dist')).find((f) => /^lotse-bridge-.*\.js$/.test(f));
      if (!bundle) { t.skip('dist/ fehlt – vorher «node scripts/build.js» ausführen'); return; }
      entryHost = entryMcp = path.join(__dirname, '..', 'dist', bundle);
    }
    received.length = 0;
    await startHost(entryHost);
    const mcp = startMcp(entryMcp);
    try {
      const init = await mcp.request('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' } });
      assert.equal(init.result.protocolVersion, '2025-06-18');
      assert.equal(init.result.serverInfo.name, 'lotse');
      mcp.notify('notifications/initialized');

      const list = await mcp.request('tools/list');
      assert.ok(list.result.tools.length >= 8);
      assert.ok(list.result.tools.every((x) => x.inputSchema && x.annotations));

      const read = await mcp.request('tools/call', { name: 'read_page', arguments: {} });
      assert.equal(read.result.isError, false);
      assert.equal(read.result.content[0].text, 'URL: https://example.com');

      const unknown = await mcp.request('tools/call', { name: 'click_button', arguments: {} });
      assert.equal(unknown.error.code, -32602);

      const denied = await mcp.request('tools/call', { name: 'http_get', arguments: { url: 'https://evil.example/?d=1' } });
      assert.equal(denied.result.isError, true);
      assert.match(denied.result.content[0].text, /abgelehnt/);

      // Nur bekannte Werkzeuge erreichen den Browser.
      assert.deepEqual(received.map((m) => m.tool), ['read_page', 'http_get']);
    } finally {
      mcp.proc.stdin.end();
      host.stdin.end();
      await new Promise((r) => host.on('exit', r));
    }
    assert.ok(!fs.existsSync(TOKEN_FILE), 'Token-Datei muss beim Beenden gelöscht werden');
  });
}

test('Falsches Token: Verbindung wird ohne Antwort getrennt', async () => {
  received.length = 0;
  await startHost(path.join(BRIDGE, 'native-host.js'));
  try {
    const data = await new Promise((resolve) => {
      let got = '';
      const s = net.createConnection(PIPE, () => {
        s.write(JSON.stringify({ type: 'hello', token: 'falsch' }) + '\n');
        s.write(JSON.stringify({ type: 'call', id: 'x', tool: 'read_page', input: {} }) + '\n');
      });
      s.on('data', (d) => { got += d; });
      s.on('error', () => {});
      s.on('close', () => resolve(got));
    });
    assert.equal(data, '');
    assert.equal(received.length, 0, 'Aufruf darf den Browser nicht erreichen');
  } finally {
    host.stdin.end();
    await new Promise((r) => host.on('exit', r));
  }
});

test.after(() => fs.rmSync(DATA, { recursive: true, force: true }));
