// Tests für die Domain-Regeln (Sperrliste, «Links selbst folgen») und die Löschfrist des Verlaufs.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const P = require('../lotse/policy.js');

test('hostMatches: exakt und mit *.', () => {
  assert.ok(P.hostMatches('mail.google.com', 'mail.google.com'));
  assert.ok(!P.hostMatches('evilmail.google.com', 'mail.google.com'));
  assert.ok(P.hostMatches('paypal.com', '*.paypal.com'));
  assert.ok(P.hostMatches('www.paypal.com', '*.paypal.com'));
  assert.ok(!P.hostMatches('notpaypal.com', '*.paypal.com'));
  assert.ok(!P.hostMatches('paypal.com.evil.example', '*.paypal.com'));
  assert.ok(P.hostMatches('MAIL.Google.com.', 'mail.google.com'));
});

test('parseHosts: bereinigt, nimmt URLs an, meldet Ungültiges', () => {
  const r = P.parseHosts('Intune.Microsoft.com\nhttps://portal.azure.com/#home, *.example.ch\n# Kommentar\n\nnicht gültig!\nexample');
  assert.deepEqual(r.hosts, ['intune.microsoft.com', 'portal.azure.com', '*.example.ch']);
  assert.deepEqual(r.invalid, ['nicht', 'gültig!', 'example']);
});

test('isBlocked und isAutoFollow', () => {
  const policy = { blockedHosts: [...P.DEFAULT_BLOCKED_HOSTS], autoFollowHosts: ['intune.microsoft.com'] };
  assert.ok(P.isBlocked('https://mail.google.com/mail/u/0/', policy));
  assert.ok(P.isBlocked(new URL('https://my.1password.com/'), policy));
  assert.ok(!P.isBlocked('https://intune.microsoft.com/', policy));
  assert.ok(!P.isBlocked('kein url', policy));
  assert.ok(P.isAutoFollow('https://intune.microsoft.com/#view/x', policy));
  assert.ok(!P.isAutoFollow('http://intune.microsoft.com/', policy), 'nur https');
  assert.ok(!P.isAutoFollow('https://entra.microsoft.com/', policy));
  assert.ok(!P.isAutoFollow('https://intune.microsoft.com/', { blockedHosts: [], autoFollowHosts: [] }));
});

test('Standardlisten sind gültig, «Links selbst folgen» ist standardmässig leer', async () => {
  for (const h of [...P.DEFAULT_BLOCKED_HOSTS, ...P.MICROSOFT_ADMIN_HOSTS]) {
    assert.deepEqual(P.parseHosts(h).hosts, [h], h);
  }
  const store = {};
  globalThis.chrome = { storage: { local: { get: async (d) => ({ ...d, ...store }) } } };
  try {
    const p = await P.load();
    assert.deepEqual(p.autoFollowHosts, []);
    assert.deepEqual(p.blockedHosts, [...P.DEFAULT_BLOCKED_HOSTS]);
    store.blockedHosts = [];
    assert.deepEqual((await P.load()).blockedHosts, [], 'leere Sperrliste bleibt leer');
  } finally {
    delete globalThis.chrome;
  }
});

test('Übernahme: bestehende Installation behält Microsoft-Portale, neue startet leer, nur einmal', async () => {
  const mem = (data) => ({
    data,
    async get(keys) { return Object.fromEntries(keys.filter((k) => k in this.data).map((k) => [k, this.data[k]])); },
    async set(o) { Object.assign(this.data, o); }
  });

  const alt = mem({ provider: 'openai', baseUrl: 'https://gw.example/v1' });
  await P.migrate(alt);
  assert.deepEqual(alt.data.autoFollowHosts, [...P.MICROSOFT_ADMIN_HOSTS]);
  assert.equal(alt.data.settingsVersion, 1);

  const neu = mem({});
  await P.migrate(neu);
  assert.deepEqual(neu.data.autoFollowHosts, []);

  const bewusstLeer = mem({ provider: 'openai', autoFollowHosts: [] });
  await P.migrate(bewusstLeer);
  assert.deepEqual(bewusstLeer.data.autoFollowHosts, [], 'eine gespeicherte Liste wird nie überschrieben');

  alt.data.autoFollowHosts = [];
  assert.equal(await P.migrate(alt), null, 'läuft nur einmal');
  assert.deepEqual(alt.data.autoFollowHosts, []);
});

test('Verlauf: Löschfrist, Höchstzahl und Grösse', () => {
  const ctx = { TextEncoder, Date, JSON, Math, Number };
  ctx.globalThis = ctx;
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'lotse', 'history.js'), 'utf8'), ctx);
  const H = ctx.LotseHistory;
  const now = Date.UTC(2026, 11, 7);
  const day = 86400000;
  const e = (id, ageDays, size = 10) => ({ id, updatedAt: now - ageDays * day, items: [{ role: 'user', text: 'x'.repeat(size) }] });

  const kept = H.fit([e('alt', 40), e('neu', 1), e('mittel', 29)], 30, now);
  assert.deepEqual(kept.map((x) => x.id), ['neu', 'mittel']);
  assert.equal(H.fit([e('alt', 4000)], 0, now).length, 1, '0 Tage = nie löschen');

  const many = Array.from({ length: 520 }, (_, i) => e('n' + i, i / 100));
  assert.equal(H.fit(many, 0, now).length, 500);

  const big = Array.from({ length: 20 }, (_, i) => e('b' + i, i, 500 * 1024));
  const fitted = H.fit(big, 0, now);
  assert.ok(fitted.length < 20 && fitted.length >= 1);
  assert.ok(Buffer.byteLength(JSON.stringify(fitted)) <= 6 * 1024 * 1024);
  assert.equal(fitted[0].id, 'b0', 'die neuesten bleiben');
});
