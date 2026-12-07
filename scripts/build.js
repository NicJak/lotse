// build.js – baut die Release-Pakete nach dist/. Keine Abhängigkeiten.
//
//   node scripts/build.js          Extension-ZIP + Brücke als einzelne .js-Datei
//   node scripts/build.js --exe    zusätzlich lotse-bridge.exe (Windows, Node Single Executable)
//                                  und das Windows-Paket mit Installer. Lädt dafür das
//                                  Werkzeug «postject» per npx (Version fest vorgegeben).
//
// Ergebnis (dist/):
//   lotse-extension-<v>.zip          für Chrome Web Store / Edge Add-ons / Firmenverteilung (ohne "key")
//   lotse-bridge-<v>.js              MCP-Brücke als eine Datei, läuft mit «node»
//   lotse-bridge-<v>-windows.zip     lotse-bridge.exe + install.ps1 + extension-ids.txt   (nur mit --exe)
//   SHA256SUMS.txt                   Prüfsummen aller Pakete
'use strict';
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const EXT = path.join(ROOT, 'lotse');
const BRIDGE = path.join(ROOT, 'bridge');
const DIST = path.join(ROOT, 'dist');
const POSTJECT = 'postject@1.0.0-alpha.6';
const SEA_FUSE = 'NODE_SEA_FUSE_fce680ab2cc467b6e072b8b5df1996b2';

const manifest = JSON.parse(fs.readFileSync(path.join(EXT, 'manifest.json'), 'utf8'));
const VERSION = manifest.version;
const wantExe = process.argv.includes('--exe');

// ---------- ZIP (deflate, feste Zeitstempel → reproduzierbar) ----------
const CRC = new Int32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
  return c;
});
function crc32(buf) {
  let c = -1;
  for (const b of buf) c = CRC[(c ^ b) & 0xFF] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
}
function zip(entries) { // entries: [{ name, data: Buffer }]
  const DOS_TIME = 0, DOS_DATE = ((2026 - 1980) << 9) | (1 << 5) | 1; // 01.01.2026 00:00
  const locals = [], centrals = [];
  let offset = 0;
  for (const { name, data } of entries) {
    const nameBuf = Buffer.from(name, 'utf8');
    const comp = zlib.deflateRawSync(data, { level: 9 });
    const crc = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(8, 8); local.writeUInt16LE(DOS_TIME, 10); local.writeUInt16LE(DOS_DATE, 12);
    local.writeUInt32LE(crc, 14); local.writeUInt32LE(comp.length, 18); local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBuf.length, 26); local.writeUInt16LE(0, 28);
    locals.push(local, nameBuf, comp);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0); central.writeUInt16LE(20, 4); central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8); central.writeUInt16LE(8, 10); central.writeUInt16LE(DOS_TIME, 12);
    central.writeUInt16LE(DOS_DATE, 14); central.writeUInt32LE(crc, 16); central.writeUInt32LE(comp.length, 20);
    central.writeUInt32LE(data.length, 24); central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt32LE(offset, 42);
    centrals.push(central, nameBuf);
    offset += 30 + nameBuf.length + comp.length;
  }
  const cd = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, cd, end]);
}

function listFiles(dir, base = dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name);
    return e.isDirectory() ? listFiles(full, base) : [path.relative(base, full).split(path.sep).join('/')];
  }).sort();
}

// ---------- Extension-ID aus dem öffentlichen Schlüssel ----------
function idFromKey(key) {
  const hex = crypto.createHash('sha256').update(Buffer.from(key, 'base64')).digest('hex').slice(0, 32);
  return [...hex].map((h) => String.fromCharCode(97 + parseInt(h, 16))).join('');
}

// ---------- Brücke zu einer Datei bündeln ----------
// Nur unsere eigenen Module werden eingebettet; alles andere sind Node-Bordmittel.
function bundleBridge() {
  const strip = (src) => src.replace(/^#!.*\r?\n/, '');
  const mods = {
    './main': strip(fs.readFileSync(path.join(BRIDGE, 'main.js'), 'utf8')),
    './common': strip(fs.readFileSync(path.join(BRIDGE, 'common.js'), 'utf8')),
    './native-host': strip(fs.readFileSync(path.join(BRIDGE, 'native-host.js'), 'utf8')),
    './mcp-server': strip(fs.readFileSync(path.join(BRIDGE, 'mcp-server.js'), 'utf8')),
    '../lotse/tools': fs.readFileSync(path.join(EXT, 'tools.js'), 'utf8'),
    // aus dem Manifest nur die Version, nie den Schlüssel
    '../lotse/manifest.json': `module.exports = ${JSON.stringify({ version: VERSION })};`
  };
  const defs = Object.entries(mods).map(([id, src]) =>
    `  ${JSON.stringify(id)}: function (module, exports, require) {\n${src}\n  }`).join(',\n');
  return `'use strict';
// lotse-bridge ${VERSION} – gebündelt aus bridge/*.js und lotse/tools.js (scripts/build.js). Nicht von Hand ändern.
const __defs = {
${defs}
};
const __cache = {};
function __require(id) {
  const key = id.replace(/\\.js$/, '');
  if (!Object.prototype.hasOwnProperty.call(__defs, key)) return require(id);
  if (!__cache[key]) {
    const module = { exports: {} };
    __cache[key] = module;
    __defs[key](module, module.exports, __require);
  }
  return __cache[key].exports;
}
__require('./main');
`;
}

// ---------- Ablauf ----------
fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(DIST, { recursive: true });
const outputs = [];

// 1. Extension-ZIP ohne "key" (der Store vergibt eine eigene ID; Firmen-CRX signieren mit eigenem Schlüssel)
const extEntries = listFiles(EXT).map((name) => {
  let data = fs.readFileSync(path.join(EXT, name));
  if (name === 'manifest.json') {
    const m = JSON.parse(data.toString('utf8'));
    delete m.key;
    data = Buffer.from(JSON.stringify(m, null, 2) + '\n');
  }
  return { name, data };
});
const extZip = path.join(DIST, `lotse-extension-${VERSION}.zip`);
fs.writeFileSync(extZip, zip(extEntries));
outputs.push(extZip);

// 2. Brücke als eine Datei
const bundlePath = path.join(DIST, `lotse-bridge-${VERSION}.js`);
fs.writeFileSync(bundlePath, bundleBridge());
execFileSync(process.execPath, ['--check', bundlePath]);
outputs.push(bundlePath);

// 3. Optional: Windows-Programm + Paket mit Installer
if (wantExe) {
  if (process.platform !== 'win32') throw new Error('--exe wird nur unter Windows gebaut.');
  const work = path.join(DIST, 'sea');
  fs.mkdirSync(work);
  const blob = path.join(work, 'sea-prep.blob');
  const cfg = path.join(work, 'sea-config.json');
  fs.writeFileSync(cfg, JSON.stringify({ main: bundlePath, output: blob, disableExperimentalSEAWarning: true, useCodeCache: false }));
  execFileSync(process.execPath, ['--experimental-sea-config', cfg], { stdio: 'inherit' });
  const exe = path.join(work, 'lotse-bridge.exe');
  fs.copyFileSync(process.execPath, exe);
  execFileSync('npx', ['--yes', POSTJECT, exe, 'NODE_SEA_BLOB', blob, '--sentinel-fuse', SEA_FUSE],
    { stdio: 'inherit', shell: true });
  const version = execFileSync(exe, ['--version'], { encoding: 'utf8' }).trim();
  if (version !== VERSION) throw new Error(`lotse-bridge.exe meldet Version ${version}, erwartet ${VERSION}.`);

  // Erlaubte IDs: aus dem Feld «key» (Entwicklung) und aus bridge/extension-ids.txt (z. B. Chrome Web Store).
  const listed = fs.existsSync(path.join(BRIDGE, 'extension-ids.txt'))
    ? fs.readFileSync(path.join(BRIDGE, 'extension-ids.txt'), 'utf8').split(/\r?\n/).map((l) => l.trim()).filter((l) => /^[a-p]{32}$/.test(l))
    : [];
  const ids = [...new Set([...(manifest.key ? [idFromKey(manifest.key)] : []), ...listed])].map((i) => `${i}\n`).join('');
  const winZip = path.join(DIST, `lotse-bridge-${VERSION}-windows.zip`);
  fs.writeFileSync(winZip, zip([
    { name: 'lotse-bridge.exe', data: fs.readFileSync(exe) },
    { name: 'install.ps1', data: fs.readFileSync(path.join(BRIDGE, 'install.ps1')) },
    { name: 'extension-ids.txt', data: Buffer.from(
      '# Erlaubte Extension-IDs, eine pro Zeile. Weitere IDs (Chrome Web Store, Firmen-CRX)\n' +
      '# hier ergänzen oder beim Installieren mit -ExtensionId angeben.\n' + ids) }
  ]));
  outputs.push(winZip);
  fs.rmSync(work, { recursive: true, force: true });
}

// 4. Prüfsummen
const sums = outputs.map((f) =>
  `${crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex')}  ${path.basename(f)}`).join('\n') + '\n';
fs.writeFileSync(path.join(DIST, 'SHA256SUMS.txt'), sums);

console.log(`Lotse ${VERSION} gebaut:`);
for (const f of [...outputs, path.join(DIST, 'SHA256SUMS.txt')]) {
  console.log(`  dist/${path.basename(f)}  (${Math.round(fs.statSync(f).size / 1024)} KB)`);
}
