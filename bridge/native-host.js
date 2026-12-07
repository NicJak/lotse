// native-host.js – wird von CHROME gestartet (Native Messaging), sobald die
// Lotse-Extension die MCP-Brücke aktiviert.
//
//   Claude Desktop/Code ──stdio──▶ mcp-server.js ──Named Pipe + Token──▶ native-host.js ──Native Messaging──▶ Extension
//
// Der Host kann selbst nichts ausführen: Er reicht nur Werkzeug-Aufrufe an die
// Extension weiter, und die Extension kennt ausschliesslich lesende Werkzeuge.
// WICHTIG: stdout gehört dem Native-Messaging-Protokoll. Logs nur auf stderr.
'use strict';
const net = require('net');
const fs = require('fs');
const crypto = require('crypto');
const { PIPE, DATA_DIR, TOKEN_FILE } = require('./common');

const CALL_TIMEOUT_MS = 330000; // wait_for_click wartet bis 5 Min., Freigabe-Dialog bis 2 Min.
const MAX_LINE = 1024 * 1024;
const log = (...a) => process.stderr.write(`[lotse-host] ${a.join(' ')}\n`);

const token = crypto.randomBytes(32).toString('hex');
const pending = new Map(); // globale ID → { sock, id, timer }
let connSeq = 0;

// ---------- Native Messaging (Chrome ⇄ Host) ----------
function sendToExtension(obj) {
  const body = Buffer.from(JSON.stringify(obj), 'utf8');
  const head = Buffer.alloc(4);
  head.writeUInt32LE(body.length, 0);
  process.stdout.write(Buffer.concat([head, body]));
}

let inBuf = Buffer.alloc(0);
process.stdin.on('data', (chunk) => {
  inBuf = Buffer.concat([inBuf, chunk]);
  while (inBuf.length >= 4) {
    const len = inBuf.readUInt32LE(0);
    if (inBuf.length < 4 + len) break;
    const raw = inBuf.subarray(4, 4 + len).toString('utf8');
    inBuf = inBuf.subarray(4 + len);
    try { onExtensionMessage(JSON.parse(raw)); } catch (e) { log('Ungültige Nachricht von Chrome:', e.message); }
  }
});
process.stdin.on('end', shutdown);
process.stdin.on('error', shutdown);

function onExtensionMessage(msg) {
  if (!msg || msg.type !== 'result') return;
  const p = pending.get(msg.id);
  if (!p) return;
  pending.delete(msg.id);
  clearTimeout(p.timer);
  writeLine(p.sock, msg.ok
    ? { type: 'result', id: p.id, ok: true, content: msg.content }
    : { type: 'result', id: p.id, ok: false, error: msg.error });
}

// ---------- Named Pipe (mcp-server.js ⇄ Host) ----------
function writeLine(sock, obj) {
  if (!sock.destroyed) sock.write(JSON.stringify(obj) + '\n');
}

function safeEqual(a, b) {
  const x = Buffer.from(String(a)); const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

const server = net.createServer((sock) => {
  const conn = ++connSeq;
  let authed = false;
  let buf = '';
  const authTimer = setTimeout(() => { if (!authed) sock.destroy(); }, 5000);

  sock.setEncoding('utf8');
  sock.on('data', (data) => {
    buf += data;
    if (buf.length > MAX_LINE) { sock.destroy(); return; }
    let nl;
    while ((nl = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, nl); buf = buf.slice(nl + 1);
      let msg;
      try { msg = JSON.parse(line); } catch { sock.destroy(); return; }

      if (!authed) {
        if (msg.type === 'hello' && safeEqual(msg.token, token)) {
          authed = true; clearTimeout(authTimer);
          writeLine(sock, { type: 'hello', ok: true });
        } else {
          log('Verbindung mit falschem Token abgewiesen.');
          sock.destroy();
          return;
        }
        continue;
      }

      if (msg.type === 'call' && typeof msg.id === 'string' && typeof msg.tool === 'string') {
        const gid = `${conn}:${msg.id}`;
        const timer = setTimeout(() => {
          pending.delete(gid);
          writeLine(sock, { type: 'result', id: msg.id, ok: false, error: 'Zeitüberschreitung: Der Browser hat nicht geantwortet.' });
        }, CALL_TIMEOUT_MS);
        pending.set(gid, { sock, id: msg.id, timer });
        sendToExtension({ type: 'call', id: gid, tool: msg.tool, input: msg.input ?? {} });
      }
    }
  });
  sock.on('error', () => {});
  sock.on('close', () => {
    for (const [gid, p] of pending) if (p.sock === sock) { clearTimeout(p.timer); pending.delete(gid); }
  });
});

server.on('error', (e) => {
  if (e.code === 'EADDRINUSE') {
    // z. B. Lotse läuft parallel in Chrome UND Edge: der erste Browser gewinnt.
    log('Pipe ist bereits belegt – ein anderer Browser stellt die Brücke schon bereit. Dieser Host bleibt passiv.');
  } else {
    log('Pipe-Fehler:', e.message);
  }
});

server.listen(PIPE, () => {
  // Token erst schreiben, wenn wir die Pipe wirklich besitzen.
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(TOKEN_FILE, token, { mode: 0o600 });
  log('Brücke bereit:', PIPE);
});

let stopping = false;
function shutdown() {
  if (stopping) return;
  stopping = true;
  try {
    if (server.listening && fs.readFileSync(TOKEN_FILE, 'utf8') === token) fs.unlinkSync(TOKEN_FILE);
  } catch {}
  server.close();
  process.exit(0);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
