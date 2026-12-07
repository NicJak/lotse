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
    ...manifest.content_scripts.flatMap((c) => c.js),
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
  follow_link: 'GET-Navigation, ohne Rückfrage nur in festgelegten Admin-Portalen'
};

test('Nur freigegebene Werkzeuge – nichts zum Klicken, Tippen oder Absenden', () => {
  assert.deepEqual(DEFS.map((d) => d.name).sort(), Object.keys(ERLAUBT).sort());
  for (const d of DEFS) {
    const navigiert = ['follow_link', 'suggest_open_url'].includes(d.name);
    assert.equal(d.annotations.readOnlyHint, !navigiert, `${d.name}: readOnlyHint stimmt nicht`);
  }
});
