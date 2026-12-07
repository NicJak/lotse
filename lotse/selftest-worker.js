// selftest-worker.js – Selbsttest der Browser-Regel (declarativeNetRequest), gestartet in den Einstellungen.
//
// Lädt absichtlich KEIN guard.js: Geprüft wird, ob der Browser einen POST der Extension auch dann stoppt,
// wenn die Script-Sperre fehlt. Sonst tut dieses Script nichts. Es sendet keine Daten: Der POST hat einen
// leeren Text und geht an example.com, eine Domain, die die IANA für Beispiele und Tests reserviert hat.
'use strict';
const TARGET = 'https://example.com/';
const opts = { credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer' };

self.onmessage = async () => {
  const result = { getOk: false, get: '', postBlocked: false, post: '' };
  try {
    const r = await fetch(TARGET, { ...opts, method: 'GET' });
    result.getOk = true;
    result.get = r.status;
  } catch (e) {
    result.get = String((e && e.message) || e);
  }
  if (result.getOk) {
    try {
      const r = await fetch(TARGET, { ...opts, method: 'POST', body: '' });
      result.post = r.status; // Antwort erhalten → nicht blockiert
    } catch (e) {
      result.postBlocked = true; // net::ERR_BLOCKED_BY_CLIENT zeigt sich in JavaScript als TypeError
      result.post = String((e && e.message) || e);
    }
  }
  self.postMessage(result);
};
