#!/usr/bin/env node
// Erzeugt die Werbekacheln für Chrome Web Store und Edge Add-ons (store/promo-440x280.png, store/marquee-1400x560.png).
// Rendert eine HTML-Vorlage mit einem lokal installierten Chrome oder Edge (headless). Kein Netzwerk, keine Abhängigkeiten.
// Browser-Pfad überschreibbar mit der Umgebungsvariable CHROME.
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'store');

function findChrome() {
  const candidates = [
    process.env.CHROME,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Google/Chrome/Application/chrome.exe'),
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge', '/usr/bin/microsoft-edge'
  ].filter(Boolean);
  const hit = candidates.find((c) => fs.existsSync(c));
  if (!hit) throw new Error('Weder Chrome noch Edge gefunden. Pfad mit der Umgebungsvariable CHROME angeben.');
  return hit;
}

const icon = 'data:image/png;base64,' + fs.readFileSync(path.join(ROOT, 'lotse/icons/icon-128.png')).toString('base64');

function html(w, h) {
  const big = w > 1000;
  const s = big ? 1.75 : 1; // Skalierung für die grosse Kachel
  return `<!doctype html><html><head><meta charset="utf-8"><style>
  html, body { margin: 0; width: ${w}px; height: ${h}px; overflow: hidden; }
  body { font-family: "Segoe UI", system-ui, sans-serif; color: #fff;
    background: radial-gradient(circle at 85% 20%, #3a2a12 0, #1d1d1f 55%); display: flex; align-items: center; }
  .wrap { display: flex; align-items: center; gap: ${28 * s}px; padding: 0 ${40 * s}px; }
  img { width: ${110 * s}px; height: ${110 * s}px; }
  h1 { margin: 0; font-size: ${54 * s}px; font-weight: 700; letter-spacing: -1px; }
  p { margin: ${6 * s}px 0 0; font-size: ${19 * s}px; line-height: 1.35; color: #e8e8e8; }
  .accent { color: #FA9400; font-weight: 600; }
  .bar { position: absolute; left: 0; right: 0; bottom: 0; height: ${8 * s}px; background: #FA9400; }
  ${big ? `.page { position: absolute; right: 110px; top: 120px; width: 330px; padding: 26px; border-radius: 16px;
    background: #2a2a2d; display: flex; flex-direction: column; gap: 16px; }
  .line { height: 14px; border-radius: 7px; background: #45454a; }
  .btn { position: relative; align-self: flex-start; margin-top: 54px; padding: 14px 30px; border-radius: 10px;
    background: #3a3a3f; font-size: 24px; color: #fff; outline: 5px solid #FA9400; outline-offset: 7px; }
  .btn span { position: absolute; left: -12px; top: -62px; white-space: nowrap; background: #FA9400; color: #1d1d1f;
    font-weight: 700; font-size: 22px; padding: 6px 14px; border-radius: 8px 8px 8px 0; }` : ''}
  </style></head><body>
  <div class="wrap"><img src="${icon}" alt="">
    <div><h1>Lotse</h1><p>Liest Webseiten und zeigt dir den Weg.<br><span class="accent">Klickt, tippt und sendet nie selbst.</span></p></div>
  </div>
  ${big ? '<div class="page"><div class="line" style="width:70%"></div><div class="line"></div><div class="line" style="width:85%"></div>' +
    '<div class="btn"><span>1 · Hier klicken</span>Einstellungen</div></div>' : ''}
  <div class="bar"></div>
  </body></html>`;
}

const chrome = findChrome();
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lotse-store-'));
fs.mkdirSync(OUT, { recursive: true });
try {
  for (const [w, h, name] of [[440, 280, 'promo-440x280.png'], [1400, 560, 'marquee-1400x560.png']]) {
    const page = path.join(tmp, `${w}x${h}.html`);
    fs.writeFileSync(page, html(w, h));
    const out = path.join(OUT, name);
    execFileSync(chrome, [
      '--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run', '--no-default-browser-check',
      `--user-data-dir=${path.join(tmp, 'profile')}`, '--force-device-scale-factor=1',
      `--window-size=${w},${h}`, `--screenshot=${out}`, 'file:///' + page.replace(/\\/g, '/')
    ], { stdio: 'ignore', timeout: 60000 });
    const png = fs.readFileSync(out);
    const size = `${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`;
    if (size !== `${w}x${h}`) throw new Error(`${name}: ${size} statt ${w}x${h}`);
    console.log(`store/${name}  (${size})`);
  }
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
