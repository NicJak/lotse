// Tests für Manifest, Werkzeug-Definitionen und Paketinhalt der Extension.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const EXT = path.join(__dirname, '..', 'lotse');
const manifest = JSON.parse(fs.readFileSync(path.join(EXT, 'manifest.json'), 'utf8'));
const { DEFS } = require('../lotse/tools.js');

test('Manifest: Version, Icons und referenzierte Dateien', () => {
  assert.match(manifest.version, /^\d+\.\d+\.\d+$/);
  for (const size of ['16', '32', '48', '128']) {
    const file = path.join(EXT, manifest.icons[size]);
    assert.ok(fs.existsSync(file), `Icon ${size} fehlt`);
    const png = fs.readFileSync(file);
    assert.equal(png.readUInt32BE(16), Number(size), `Icon ${size} hat falsche Breite`);
  }
  const referenced = [
    manifest.background.service_worker,
    manifest.options_page,
    "content.js", "policy.js", "selftest-worker.js",
    ...Object.values(manifest.action.default_icon)
  ];
  for (const f of referenced) assert.ok(fs.existsSync(path.join(EXT, f)), `${f} fehlt`);
});

test('HTML-Seiten: alle Scripts lokal vorhanden, guard.js zuerst, kein Inline-Script', () => {
  for (const page of fs.readdirSync(EXT).filter((f) => f.endsWith('.html'))) {
    const html = fs.readFileSync(path.join(EXT, page), 'utf8');
    const srcs = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)];
    assert.ok(srcs.length > 0, `${page}: keine Scripts`);
    srcs.forEach(([, attrs, body], i) => {
      const src = (attrs.match(/src="([^"]+)"/) || [])[1];
      assert.ok(src, `${page}: Inline-Script ist durch die CSP verboten`);
      assert.equal(body.trim(), '', `${page}: Script-Tag mit Inhalt`);
      assert.doesNotMatch(src, /^(https?:)?\/\//, `${page}: externes Script ${src}`);
      assert.ok(fs.existsSync(path.join(EXT, src)), `${page}: ${src} fehlt`);
      if (i === 0) assert.equal(src, 'guard.js', `${page}: guard.js muss als erstes Script geladen werden`);
    });
  }
});

test('Manifest: keine unnötigen Berechtigungen, Content Script nur bei Bedarf, Beschreibung passt in den Store', () => {
  assert.ok(!manifest.content_scripts, 'content_scripts: Das Content Script wird nur bei Bedarf eingefügt');
  assert.ok(!manifest.permissions.includes('unlimitedStorage'));
  assert.deepEqual([...manifest.permissions].sort(), ['declarativeNetRequest', 'nativeMessaging', 'scripting', 'sidePanel', 'storage', 'tabGroups']);
  assert.ok(manifest.description.length <= 132, 'Beschreibung höchstens 132 Zeichen');
});

test('Browser-Regel: gilt für alle Anfragen der Extension, ohne Tab-Einschränkung', () => {
  const bg = fs.readFileSync(path.join(EXT, manifest.background.service_worker), 'utf8');
  const rule = bg.slice(bg.indexOf('async function installNetworkRule'), bg.indexOf('const install ='));
  assert.match(rule, /initiatorDomains: \[chrome\.runtime\.id\]/);
  assert.doesNotMatch(rule, /tabIds|resourceTypes/);
  assert.match(rule, /'post'/);
});

test('Nur selftest-worker.js läuft ohne guard.js', () => {
  const w = fs.readFileSync(path.join(EXT, 'selftest-worker.js'), 'utf8');
  assert.doesNotMatch(w, /importScripts/);
  assert.equal((w.match(/fetch\(/g) || []).length, 2);
  assert.match(w, /const TARGET = 'https:\/\/example\.com\/';/);
  for (const f of fs.readdirSync(EXT).filter((x) => x.endsWith('.js'))) {
    if (f === 'selftest-worker.js') continue;
    assert.doesNotMatch(fs.readFileSync(path.join(EXT, f), 'utf8'), /new (Shared)?Worker\((?!'selftest-worker\.js')/, f);
  }
});

test('Service Worker lädt guard.js zuerst', () => {
  const bg = fs.readFileSync(path.join(EXT, manifest.background.service_worker), 'utf8');
  assert.match(bg, /importScripts\(\s*'guard\.js'/);
});

test('CSP: nur eigene Scripts', () => {
  const csp = manifest.content_security_policy.extension_pages;
  assert.match(csp, /script-src 'self'(;|$)/);
  assert.doesNotMatch(csp, /unsafe-eval|unsafe-inline|https?:/);
});

test('Kein nachgeladener oder dynamisch ausgeführter Code', () => {
  for (const f of fs.readdirSync(EXT).filter((x) => x.endsWith('.js'))) {
    const src = fs.readFileSync(path.join(EXT, f), 'utf8');
    assert.doesNotMatch(src, /\beval\s*\(|new Function\s*\(|importScripts\(\s*['"]https?:/, f);
  }
});

test('Werkzeug-Definitionen sind vollständig und strikt', () => {
  const names = new Set();
  for (const d of DEFS) {
    assert.match(d.name, /^[a-z_]+$/);
    assert.ok(!names.has(d.name), `doppelt: ${d.name}`); names.add(d.name);
    assert.ok(d.description.length > 20, `${d.name}: Beschreibung fehlt`);
    assert.equal(d.input_schema.type, 'object');
    assert.equal(d.input_schema.additionalProperties, false, `${d.name}: additionalProperties muss false sein`);
    for (const r of d.input_schema.required || []) assert.ok(r in d.input_schema.properties, `${d.name}: ${r}`);
    assert.equal(typeof d.annotations?.readOnlyHint, 'boolean', `${d.name}: readOnlyHint fehlt`);
    assert.notEqual(d.annotations.destructiveHint, true, `${d.name}: darf nicht destruktiv sein`);
  }
});

// Sicherheits-Gate: Jedes neue Werkzeug muss hier bewusst eingetragen und geprüft werden.
// Kein Werkzeug darf klicken, tippen, absenden oder Script ausführen.
const ERLAUBT = {
  read_page: 'liest', find_elements: 'liest', get_selection: 'liest', take_screenshot: 'liest',
  find_known_link: 'liest', http_get: 'GET ohne Cookies, fremde Ursprünge nur mit Freigabe',
  highlight_element: 'nur Overlay', clear_highlights: 'nur Overlay', scroll_page: 'scrollt',
  wait_for_click: 'wartet auf den Klick der Person, klickt nicht selbst',
  suggest_open_url: 'öffnet nur nach Zustimmung',
  follow_link: 'GET-Navigation, ohne Rückfrage nur auf Domains, die die Person freigibt (Standard: keine)'
};

test('Nur freigegebene Werkzeuge – nichts zum Klicken, Tippen oder Absenden', () => {
  assert.deepEqual(DEFS.map((d) => d.name).sort(), Object.keys(ERLAUBT).sort());
  for (const d of DEFS) {
    const navigiert = ['follow_link', 'suggest_open_url'].includes(d.name);
    assert.equal(d.annotations.readOnlyHint, !navigiert, `${d.name}: readOnlyHint stimmt nicht`);
  }
});
