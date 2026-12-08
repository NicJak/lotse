// make-icons.js – erzeugt die Extension-Icons (16/32/48/128 px) ohne Abhängigkeiten.
// Motiv: Kompassnadel in einem Ring auf Noser-Orange – «Lotse» weist den Weg.
// Zusätzlich store/logo-300x300.png für Edge Add-ons.
// Aufruf: node scripts/make-icons.js
'use strict';
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const OUT = path.join(__dirname, '..', 'lotse', 'icons');
const SIZES = [16, 32, 48, 128];
const SS = 8; // Supersampling für Kantenglättung

const ORANGE = [0xFA, 0x94, 0x00];
const WHITE = [0xFF, 0xFF, 0xFF];
const DARK = [0x1F, 0x1F, 0x1F];

// Alle Formen in einem 128er-Koordinatensystem.
const ANGLE = (35 * Math.PI) / 180;
function shade(x, y) {
  // abgerundetes Quadrat
  const r = 28, m = 0;
  const cx = Math.min(Math.max(x, m + r), 128 - m - r);
  const cy = Math.min(Math.max(y, m + r), 128 - m - r);
  if ((x - cx) ** 2 + (y - cy) ** 2 > r * r) return null;

  const dx = x - 64, dy = y - 64;
  // Nadel: Raute, um ANGLE gedreht (Koordinaten zurückdrehen)
  const u = dx * Math.cos(-ANGLE) - dy * Math.sin(-ANGLE);
  const v = dx * Math.sin(-ANGLE) + dy * Math.cos(-ANGLE);
  const halfLen = 40, halfWid = 12;
  if (Math.abs(u) / halfWid + Math.abs(v) / halfLen <= 1) {
    if (u * u + v * v <= 5.5 * 5.5) return ORANGE; // Achse
    return v < 0 ? WHITE : DARK;                   // Spitze weiss, Ende dunkel
  }
  // Ring
  const d = Math.sqrt(dx * dx + dy * dy);
  if (d >= 46 && d <= 54) return WHITE;
  return ORANGE;
}

function render(size) {
  const px = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const c = shade(((x + (sx + 0.5) / SS) / size) * 128, ((y + (sy + 0.5) / SS) / size) * 128);
          if (c) { r += c[0]; g += c[1]; b += c[2]; a++; }
        }
      }
      const i = (y * size + x) * 4;
      if (a) { px[i] = r / a; px[i + 1] = g / a; px[i + 2] = b / a; }
      px[i + 3] = Math.round((a / (SS * SS)) * 255);
    }
  }
  return px;
}

// ---------- PNG-Kodierung ----------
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
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(size, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6; // 8 Bit, RGBA
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) rgba.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0))
  ]);
}

fs.mkdirSync(OUT, { recursive: true });
for (const s of SIZES) {
  fs.writeFileSync(path.join(OUT, `icon-${s}.png`), png(s, render(s)));
  console.log(`icons/icon-${s}.png`);
}
const STORE = path.join(__dirname, '..', 'store');
fs.mkdirSync(STORE, { recursive: true });
fs.writeFileSync(path.join(STORE, 'logo-300x300.png'), png(300, render(300)));
console.log('store/logo-300x300.png');
