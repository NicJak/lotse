// content.js – läuft in der Webseite (isolierte Welt).
// Darf: lesen, hervorheben, scrollen.
// Einzige Ausnahme: ein Eingabe-Vorschlag erscheint als Overlay über dem Feld; NUR ein echter Klick der Person auf
// «In Feld übernehmen» trägt den Text ein (das Modell kann das nicht auslösen). Kein Passwortfeld, kein Absenden,
// keine Tastendrücke.
// Darf NICHT: klicken, Formulare absenden, navigieren (das macht nur tools.js nach Zustimmung),
// Netzwerkanfragen stellen. Entsprechende Funktionen existieren hier schlicht nicht.
(() => {
  'use strict';
  if (window.__lotseContentLoaded) return;
  window.__lotseContentLoaded = true;

  // ---------- Element-Referenzen (ohne das DOM zu verändern) ----------
  let nextRef = 1;
  const refByEl = new WeakMap();
  const elByRef = new Map();

  function refOf(el) {
    let r = refByEl.get(el);
    if (!r) {
      r = nextRef++;
      refByEl.set(el, r);
      elByRef.set(r, new WeakRef(el));
    }
    return r;
  }
  function elOf(ref) {
    const w = elByRef.get(Number(ref));
    const el = w && w.deref();
    return el && el.isConnected ? el : null;
  }

  // ---------- Seite lesen ----------
  const SKIP = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'SVG', 'CANVAS', 'IFRAME', 'OBJECT', 'EMBED', 'HEAD', 'META', 'LINK']);
  const BLOCK = new Set(['P', 'DIV', 'SECTION', 'ARTICLE', 'MAIN', 'ASIDE', 'HEADER', 'FOOTER', 'NAV', 'LI', 'UL', 'OL', 'TR', 'TABLE', 'FORM', 'FIELDSET', 'BLOCKQUOTE', 'PRE', 'DL', 'DT', 'DD', 'FIGURE', 'FIGCAPTION', 'BR', 'HR']);
  const INTERACTIVE_ROLES = new Set(['button', 'link', 'checkbox', 'radio', 'tab', 'menuitem', 'switch', 'combobox', 'option', 'textbox', 'searchbox']);

  const clean = (s) => (s || '').replace(/\s+/g, ' ').trim();

  function visible(el) {
    if (typeof el.checkVisibility === 'function') {
      return el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true });
    }
    const cs = getComputedStyle(el);
    return cs.display !== 'none' && cs.visibility !== 'hidden';
  }

  function labelFor(el) {
    const aria = el.getAttribute('aria-label');
    if (aria) return clean(aria);
    const by = el.getAttribute('aria-labelledby');
    if (by) {
      const t = by.split(/\s+/).map((id) => document.getElementById(id)?.innerText || '').join(' ');
      if (clean(t)) return clean(t);
    }
    if (el.id) {
      const l = document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
      if (l) return clean(l.innerText);
    }
    const parentLabel = el.closest('label');
    if (parentLabel) return clean(parentLabel.innerText);
    return clean(el.getAttribute('placeholder') || el.getAttribute('title') || el.getAttribute('name') || '');
  }

  function isInteractive(el) {
    const t = el.tagName;
    if (t === 'A' && el.hasAttribute('href')) return true;
    if (['BUTTON', 'INPUT', 'SELECT', 'TEXTAREA', 'SUMMARY'].includes(t)) return true;
    const role = el.getAttribute('role');
    return !!(role && INTERACTIVE_ROLES.has(role));
  }

  function describe(el) {
    const r = refOf(el);
    const t = el.tagName;
    if (t === 'A') {
      const text = clean(el.innerText) || labelFor(el) || '(ohne Text)';
      return `[Link ref=${r}] ${text} → ${el.href}`;
    }
    if (t === 'INPUT') {
      const type = (el.type || 'text').toLowerCase();
      if (type === 'hidden') return null;
      if (['submit', 'button', 'reset', 'image'].includes(type)) {
        return `[Button ref=${r}] ${clean(el.value) || labelFor(el) || type}`;
      }
      let state;
      if (type === 'checkbox' || type === 'radio') state = el.checked ? 'angewählt' : 'nicht angewählt';
      else state = el.value ? 'ausgefüllt' : 'leer'; // Werte werden bewusst nie ausgelesen
      const req = el.required ? ', Pflichtfeld' : '';
      const inv = el.matches(':invalid') && el.value ? ', ungültig' : '';
      return `[Eingabefeld ref=${r} typ=${type}${req}${inv}] „${labelFor(el)}“ (${state})`;
    }
    if (t === 'TEXTAREA') {
      return `[Textfeld ref=${r}${el.required ? ', Pflichtfeld' : ''}] „${labelFor(el)}“ (${el.value ? 'ausgefüllt' : 'leer'})`;
    }
    if (t === 'SELECT') {
      const opts = [...el.options].slice(0, 30).map((o) => clean(o.text)).join(' | ');
      const sel = el.selectedOptions[0] ? clean(el.selectedOptions[0].text) : '–';
      return `[Auswahl ref=${r}] „${labelFor(el)}“ gewählt: ${sel} – Optionen: ${opts}`;
    }
    const role = el.getAttribute('role') || t.toLowerCase();
    const text = clean(el.innerText) || labelFor(el) || '(ohne Text)';
    const dis = el.disabled || el.getAttribute('aria-disabled') === 'true' ? ', deaktiviert' : '';
    return `[${role === 'button' ? 'Button' : role} ref=${r}${dis}] ${text.slice(0, 200)}`;
  }

  function outline() {
    const out = [];
    let line = '';
    const flush = () => { const l = clean(line); if (l) out.push(l); line = ''; };

    function walk(node) {
      for (const child of node.childNodes) {
        if (child.nodeType === Node.TEXT_NODE) {
          line += ' ' + child.nodeValue;
          continue;
        }
        if (child.nodeType !== Node.ELEMENT_NODE) continue;
        const el = child;
        if (SKIP.has(el.tagName.toUpperCase())) {
          // Frame-Inhalte liest tools.js separat (Content Script läuft in jedem Frame) und hängt sie unten an.
          if (el.tagName === 'IFRAME' && visible(el) && el.offsetWidth * el.offsetHeight >= 100) {
            flush();
            out.push(`[Frame: ${el.title || el.name || el.src || 'ohne Adresse'} – Inhalt siehe Abschnitt «Frame» weiter unten]`);
          }
          continue;
        }
        if (!visible(el)) continue;

        if (/^H[1-6]$/.test(el.tagName)) {
          flush();
          out.push(`${'#'.repeat(Number(el.tagName[1]))} ${clean(el.innerText)}`);
          continue;
        }
        if (isInteractive(el)) {
          flush();
          const d = describe(el);
          if (d) out.push(d);
          continue;
        }
        if (el.tagName === 'IMG') {
          const alt = clean(el.alt);
          if (alt) { flush(); out.push(`[Bild] ${alt}`); }
          continue;
        }
        const block = BLOCK.has(el.tagName);
        if (block) flush();
        walk(el);
        if (el.shadowRoot) walk(el.shadowRoot);
        if (block) flush();
      }
    }
    walk(document.body || document.documentElement);
    flush();
    return out.join('\n');
  }

  function readPage({ offset = 0, maxChars = 40000 } = {}) {
    const full = outline();
    const chunk = full.slice(offset, offset + maxChars);
    const more = offset + maxChars < full.length;
    return {
      url: location.href,
      title: document.title,
      totalChars: full.length,
      offset,
      text: chunk + (more ? `\n\n[… gekürzt. Weiterlesen mit offset=${offset + maxChars}]` : '')
    };
  }

  function findElements({ query }) {
    const q = clean(query).toLowerCase();
    if (!q) return { matches: [] };
    const all = document.querySelectorAll('a[href],button,input,select,textarea,summary,[role],h1,h2,h3,h4,h5,h6,label,p,li,td,th,span');
    const matches = [];
    for (const el of all) {
      if (matches.length >= 25) break;
      if (!visible(el)) continue;
      const hay = (clean(el.innerText) + ' ' + labelFor(el)).toLowerCase();
      if (!hay.includes(q)) continue;
      // nur das innerste passende Element behalten
      if ([...el.children].some((c) => (clean(c.innerText) + ' ').toLowerCase().includes(q))) continue;
      matches.push(isInteractive(el) ? describe(el) : `[${el.tagName.toLowerCase()} ref=${refOf(el)}] ${clean(el.innerText).slice(0, 200)}`);
    }
    return { matches };
  }

  // ---------- Hervorheben (rein visuelles Overlay, klick-durchlässig) ----------
  let host, shadow;
  const marks = [];
  let marksHidden = false; // per Klick daneben ausgeblendet (bleiben gespeichert, «wieder einblenden» im Panel)

  function ensureOverlay() {
    if (host && host.isConnected) return;
    host = document.createElement('lotse-overlay');
    host.style.cssText = 'all:initial;position:fixed;inset:0;pointer-events:none;z-index:2147483647;';
    shadow = host.attachShadow({ mode: 'closed' });
    shadow.innerHTML = `<style>
      .box{position:fixed;border:3px solid #FA9400;border-radius:6px;box-shadow:0 0 0 4px rgba(250,148,0,.25),0 0 18px rgba(250,148,0,.55);transition:all .15s ease;pointer-events:none;animation:pulse 1.6s ease-in-out infinite}
      .note{position:fixed;max-width:280px;background:#1f1f1f;color:#fff;font:13px/1.4 system-ui,-apple-system,Segoe UI,sans-serif;padding:8px 10px;border-radius:8px;border-left:4px solid #FA9400;box-shadow:0 4px 16px rgba(0,0,0,.3);pointer-events:none}
      .num{display:inline-block;background:#FA9400;color:#1f1f1f;font-weight:700;border-radius:10px;padding:0 7px;margin-right:6px}
      .offer{position:fixed;max-width:340px;min-width:200px;background:#1f1f1f;color:#fff;font:13px/1.4 system-ui,-apple-system,Segoe UI,sans-serif;padding:10px 12px;border-radius:10px;border:2px solid #FA9400;box-shadow:0 6px 24px rgba(0,0,0,.4);pointer-events:auto}
      .offer .oh{color:#FA9400;font-weight:600;margin-bottom:4px}
      .offer .ov{font:12.5px/1.4 ui-monospace,Consolas,monospace;background:#2c2c2c;border-radius:6px;padding:6px 8px;white-space:pre-wrap;word-break:break-word;max-height:120px;overflow:auto}
      .offer button{all:unset;cursor:pointer;margin-top:8px;display:inline-block;background:#FA9400;color:#1f1f1f;font-weight:700;border-radius:8px;padding:6px 12px}
      .offer button:focus-visible{outline:2px solid #fff;outline-offset:2px}
      .offer .ox{color:#aaa;font-size:11.5px;margin-top:6px}
      @keyframes pulse{50%{box-shadow:0 0 0 8px rgba(250,148,0,.12),0 0 24px rgba(250,148,0,.7)}}
    </style>`;
    document.documentElement.appendChild(host);
    window.addEventListener('scroll', reposition, { passive: true, capture: true });
    window.addEventListener('resize', reposition, { passive: true });
    window.addEventListener('pointerdown', onOutside, true);
    window.addEventListener('keydown', onEscape, true);
  }

  // ESC blendet Markierungen und Vorschlags-Overlay aus (Taste wird nicht abgefangen, die Seite bekommt sie trotzdem).
  function onEscape(e) {
    if (!e.isTrusted || e.key !== 'Escape') return;
    closeOffer({ ok: true, action: 'dismissed' });
    hideMarks();
  }

  function hideMarks() {
    if (marksHidden || !marks.length) return;
    marksHidden = true;
    reposition();
    try { chrome.runtime.sendMessage({ lotseMarksHidden: true, count: marks.length }).catch(() => {}); } catch {}
  }

  // Echter Klick der Person neben alle Markierungen → ausblenden und dem Panel melden.
  // Klicks auf ein markiertes Element (oder dessen Fläche) und ins Vorschlags-Overlay zählen nicht.
  function onOutside(e) {
    if (!e.isTrusted || marksHidden || !marks.length) return;
    const p = e.composedPath();
    if (p.includes(host)) return;
    for (const m of marks) {
      const el = m.ref.deref();
      if (!el) continue;
      const r = m.box.getBoundingClientRect();
      const onBox = r.width && e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
      if (p.includes(el) || onBox) { removeMark(m); return; } // Schritt erledigt → diese Markierung weg
    }
    hideMarks();
  }

  function removeMark(m) {
    const i = marks.indexOf(m);
    if (i < 0) return;
    marks.splice(i, 1);
    m.box.remove();
    m.note.remove();
    if (!marks.length) stopTracking();
  }

  // Portale verschieben Elemente ohne Scroll-Ereignis (Blades, Animationen) – Markierungen regelmässig nachführen.
  let tracker = 0;
  function startTracking() { if (!tracker) tracker = setInterval(() => { if (!marks.length) stopTracking(); else if (!marksHidden) reposition(); }, 250); }
  function stopTracking() { clearInterval(tracker); tracker = 0; }

  function showHighlights() {
    if (!marks.length) return { ok: true, shown: 0 };
    marksHidden = false;
    reposition();
    const el = marks[0].ref.deref();
    if (el?.isConnected) el.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
    setTimeout(reposition, 400);
    return { ok: true, shown: marks.length };
  }

  function reposition() {
    for (const m of marks) {
      const el = m.ref.deref();
      if (marksHidden || !el || !el.isConnected) { m.box.style.display = m.note.style.display = 'none'; continue; }
      const r = el.getBoundingClientRect();
      // Unsichtbar (eingeklappt, display:none, ersetzt): nicht anzeigen statt oben links in der Ecke.
      const invisible = (!r.width && !r.height) || (el.checkVisibility && !el.checkVisibility({ visibilityProperty: true }));
      if (invisible) { m.box.style.display = m.note.style.display = 'none'; continue; }
      Object.assign(m.box.style, { display: 'block', left: `${r.left - 4}px`, top: `${r.top - 4}px`, width: `${r.width + 8}px`, height: `${r.height + 8}px` });
      const below = r.bottom + 12 + 60 < innerHeight;
      Object.assign(m.note.style, {
        display: m.note.textContent ? 'block' : 'none',
        left: `${Math.max(8, Math.min(r.left, innerWidth - 296))}px`,
        top: below ? `${r.bottom + 10}px` : `${Math.max(8, r.top - 10 - m.note.offsetHeight)}px`
      });
    }
  }

  function highlight({ ref, note, step }) {
    const el = elOf(ref);
    if (!el) return { ok: false, error: `Element ref=${ref} nicht (mehr) gefunden. Seite erneut lesen.` };
    ensureOverlay();
    const box = document.createElement('div'); box.className = 'box';
    const n = document.createElement('div'); n.className = 'note';
    if (note) {
      if (step) { const s = document.createElement('span'); s.className = 'num'; s.textContent = String(step); n.appendChild(s); }
      n.appendChild(document.createTextNode(note));
    }
    shadow.append(box, n);
    marksHidden = false;
    marks.push({ ref: new WeakRef(el), box, note: n });
    startTracking();
    el.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
    setTimeout(reposition, 400);
    reposition();
    return { ok: true };
  }

  function clearHighlights() {
    for (const m of marks) { m.box.remove(); m.note.remove(); }
    marks.length = 0;
    marksHidden = false;
    stopTracking();
    return { ok: true };
  }

  function scrollPage({ direction }) {
    const h = innerHeight * 0.8;
    const map = { up: [0, -h], down: [0, h] };
    if (direction === 'top') window.scrollTo({ top: 0, behavior: 'smooth' });
    else if (direction === 'bottom') window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'smooth' });
    else if (map[direction]) window.scrollBy({ left: map[direction][0], top: map[direction][1], behavior: 'smooth' });
    else return { ok: false, error: 'direction muss up, down, top oder bottom sein' };
    return { ok: true };
  }

  function getSelectionText() {
    return { text: clean(String(window.getSelection() || '')) || '(nichts markiert)' };
  }

  // Ziel-URL eines Elements (für follow_link). Nur echte Links haben eine; Buttons mit
  // reinem JavaScript dahinter liefern href: null.
  function linkInfo({ ref }) {
    const el = elOf(ref);
    if (!el) return { ok: false, error: `Element ref=${ref} nicht (mehr) gefunden. Seite erneut lesen.` };
    const a = el.closest('a[href]') || (el.querySelector && el.querySelector('a[href]'));
    const text = clean((a || el).innerText || labelFor(a || el)).slice(0, 120);
    if (!a) return { ok: true, href: null, text };
    return { ok: true, href: a.href, text, newTab: (a.target || '').toLowerCase() === '_blank', top: window === window.top, origin: location.origin };
  }

  // ---------- Auf einen Klick der Person warten (rein beobachtend) ----------
  // Passiver Listener: kein preventDefault, kein Auslösen von Events. Zählt nur echte
  // Klicks der Person (isTrusted) – Seiten-Scripts können keinen Klick vortäuschen.
  let waiter = null;

  function cancelWait() {
    if (waiter) waiter.finish({ ok: true, clicked: false, reason: 'abgebrochen' });
    return { ok: true };
  }

  function waitForClick({ ref, timeoutMs = 60000 }, respond) {
    cancelWait();
    let targets;
    if (ref != null) {
      const el = elOf(ref);
      if (!el) { respond({ ok: false, error: `Element ref=${ref} nicht (mehr) gefunden. Seite erneut lesen.` }); return; }
      targets = [el];
    } else {
      targets = marks.map((m) => m.ref.deref()).filter((el) => el && el.isConnected);
    }

    // Letzte bekannte Fläche jedes Ziels – Oberflächen wie das Intune-Portal ersetzen Buttons beim
    // Hovern/Drücken oft durch neue DOM-Knoten; dann zählt der Klick auf die markierte Fläche.
    const lastRect = targets.map((t) => t.getBoundingClientRect());
    const rectOf = (i) => {
      const t = targets[i];
      if (t.isConnected) { const r = t.getBoundingClientRect(); if (r.width || r.height) lastRect[i] = r; }
      return lastRect[i];
    };
    const inside = (r, x, y) => r && x >= r.left - 4 && x <= r.right + 4 && y >= r.top - 4 && y <= r.bottom + 4;

    // Sieht das Element klickbar aus? (Rolle/Tag oder Hand-Cursor – Portale bauen Klappen oft aus <div>.)
    const clickable = (n) => {
      if (!(n instanceof Element) || n === host) return false;
      if (isInteractive(n)) return true;
      try { return getComputedStyle(n).cursor === 'pointer'; } catch { return false; }
    };

    const report = (hit, offTarget = false) => {
      const element = !hit.isConnected
        ? `[ersetztes Element] ${clean(hit.innerText || hit.textContent).slice(0, 200)}`
        : isInteractive(hit)
          ? describe(hit)
          : `[${hit.tagName.toLowerCase()} ref=${refOf(hit)}] ${clean(hit.innerText).slice(0, 200)}`;
      finish({ ok: true, clicked: true, element, ...(offTarget ? { offTarget: true } : {}) });
    };

    // pointerdown/click im Capture-Modus am window: läuft vor den meisten Seiten-Handlern,
    // auch wenn die Seite die Ausbreitung später stoppt.
    const onPointer = (e) => {
      if (!e.isTrusted || e.button > 0) return;
      const path = e.composedPath();
      if (!targets.length) {
        const hit = path.find((n) => n instanceof Element && isInteractive(n)) || path.find((n) => n instanceof Element);
        if (hit) report(hit);
        return;
      }
      let i = targets.findIndex((t) => path.includes(t));
      if (i < 0 && e.type === 'pointerdown') i = targets.findIndex((_, k) => inside(rectOf(k), e.clientX, e.clientY));
      if (i >= 0) { report(targets[i]); return; }
      // Klick daneben: Hat die Person etwas anderes Klickbares getroffen (z. B. den eigentlich gemeinten Eintrag),
      // geht es mit diesem Klick weiter. Klicks auf leere Fläche (nur Overlay ausblenden) warten weiter.
      if (e.type === 'pointerdown' && !path.includes(host)) {
        const hit = path.slice(0, 8).find(clickable);
        if (hit) report(hit, true);
      }
    };
    const onLeave = () => finish({ ok: true, clicked: false, reason: 'seite_verlassen' });
    const timer = setTimeout(() => finish({ ok: true, clicked: false, reason: 'timeout' }), timeoutMs);

    const w = { finish };
    function finish(res) {
      if (waiter !== w) return;
      waiter = null;
      clearTimeout(timer);
      window.removeEventListener('pointerdown', onPointer, true);
      window.removeEventListener('click', onPointer, true);
      window.removeEventListener('pagehide', onLeave);
      respond(res);
    }
    waiter = w;
    window.addEventListener('pointerdown', onPointer, true);
    window.addEventListener('click', onPointer, true); // Tastatur (Enter/Leertaste) löst nur click aus
    window.addEventListener('pagehide', onLeave);
  }

  // Für executeScript: Promise, das beim Klick (oder Timeout/Abbruch) erfüllt wird.
  const waitForClickAsync = (args) => new Promise((resolve) => {
    try { waitForClick(args || {}, resolve); }
    catch (e) { resolve({ ok: false, error: String(e && e.message || e) }); }
  });

  // Grösse, Scrollbarkeit und Markierungen dieses Frames – damit tools.js den richtigen Frame wählt.
  function frameInfo() {
    const se = document.scrollingElement || document.documentElement;
    return {
      top: window === window.top,
      area: innerWidth * innerHeight,
      visible: document.visibilityState === 'visible' && innerWidth * innerHeight >= 100,
      canScroll: !!se && se.scrollHeight > innerHeight + 10,
      marks: marks.length,
      url: location.href
    };
  }

  // ---------- Eingabe-Vorschlag übernehmen (nur nach Klick der Person im Panel) ----------
  const FILL_TYPES = new Set(['text', 'search', 'email', 'url', 'tel', 'number', '']);
  function fillable(el) {
    if (!el) return { ok: false, error: 'Feld nicht (mehr) gefunden. Seite erneut lesen.' };
    const t = el.tagName;
    const type = t === 'INPUT' ? (el.getAttribute('type') || 'text').toLowerCase() : '';
    if (!(t === 'TEXTAREA' || (t === 'INPUT' && FILL_TYPES.has(type)))) {
      return { ok: false, error: 'Das ist kein Text- oder Suchfeld (Passwort-, Auswahl- und andere Felder sind ausgeschlossen).' };
    }
    if (el.disabled || el.readOnly) return { ok: false, error: 'Das Feld ist gesperrt oder schreibgeschützt.' };
    return { ok: true, label: labelFor(el) || type || 'Textfeld', multiline: t === 'TEXTAREA', type };
  }
  function fieldInfo({ ref }) { return fillable(elOf(ref)); }

  // Vorschlag über dem Feld anbieten. Endet mit: filled (echter Klick auf den Knopf), dismissed (Klick daneben),
  // cancelled (vom Panel zurückgezogen) oder replaced (neuer Vorschlag).
  let offer = null;
  function closeOffer(result) {
    if (!offer) return;
    const o = offer;
    offer = null;
    o.pop.remove();
    window.removeEventListener('pointerdown', o.onDown, true);
    window.removeEventListener('scroll', o.place, true);
    window.removeEventListener('resize', o.place);
    o.resolve(result);
  }
  const offerFillAsync = ({ ref, text, note }) => new Promise((resolve) => {
    const el = elOf(ref);
    const chk = fillable(el);
    if (!chk.ok) { resolve(chk); return; }
    closeOffer({ ok: true, action: 'replaced' });
    ensureOverlay();
    const pop = document.createElement('div');
    pop.className = 'offer';
    const head = Object.assign(document.createElement('div'), { className: 'oh', textContent: note ? String(note).slice(0, 120) : `Vorschlag für «${chk.label}»` });
    const val = Object.assign(document.createElement('div'), { className: 'ov', textContent: String(text).slice(0, 2000) });
    const btn = Object.assign(document.createElement('button'), { textContent: 'In Feld übernehmen' });
    const hint = Object.assign(document.createElement('div'), { className: 'ox', textContent: 'Klick daneben oder ESC schliesst den Vorschlag – im Lotse-Panel kannst du ihn wieder anzeigen.' });
    pop.append(head, val, btn, hint);
    shadow.append(pop);
    const place = () => {
      if (!el.isConnected) { closeOffer({ ok: true, action: 'dismissed' }); return; }
      const r = el.getBoundingClientRect();
      const h = pop.offsetHeight;
      const above = r.top - h - 12 > 8;
      pop.style.left = `${Math.max(8, Math.min(r.left, innerWidth - pop.offsetWidth - 8))}px`;
      pop.style.top = above ? `${r.top - h - 12}px` : `${Math.min(innerHeight - h - 8, r.bottom + 12)}px`;
    };
    btn.addEventListener('click', (e) => {
      if (!e.isTrusted) return; // nur echte Klicks der Person
      e.preventDefault();
      e.stopPropagation();
      const res = fillField({ ref, text });
      closeOffer(res.ok ? { ok: true, action: 'filled' } : res);
    });
    // Klick irgendwo anders (nicht im Overlay) schliesst den Vorschlag.
    const onDown = (e) => {
      if (!e.isTrusted) return;
      if (e.composedPath().includes(host)) return;
      closeOffer({ ok: true, action: 'dismissed' });
    };
    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('scroll', place, { passive: true, capture: true });
    window.addEventListener('resize', place, { passive: true });
    offer = { pop, resolve, onDown, place };
    place();
    setTimeout(() => { if (offer?.pop === pop) place(); }, 450); // nach dem Scrollen zum Feld
    btn.focus({ preventScroll: true });
  });
  function cancelOffer() { closeOffer({ ok: true, action: 'cancelled' }); return { ok: true }; }
  function fillField({ ref, text }) {
    const el = elOf(ref);
    const chk = fillable(el);
    if (!chk.ok) return chk;
    let value = String(text ?? '').slice(0, 2000);
    if (!chk.multiline) value = value.replace(/[\r\n]+/g, ' ');
    el.focus();
    const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, value);
    // Nur die Ereignisse, die auch beim Einfügen entstehen – kein Enter, kein Absenden.
    el.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertFromPaste', data: value }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    return { ok: true };
  }

  // ---------- Nachrichten nur von der eigenen Extension ----------
  const handlers = { readPage, findElements, highlight, clearHighlights, showHighlights, scrollPage, getSelectionText, cancelWait, frameInfo, waitForClickAsync, linkInfo, ping: () => ({ ok: true }) };

  // Für chrome.scripting.executeScript (läuft in derselben isolierten Welt, für die Seite unsichtbar).
  Object.defineProperty(globalThis, '__lotseApi', { value: Object.freeze({ ...handlers, fieldInfo, offerFillAsync, cancelOffer }), writable: false, configurable: false });

  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (sender.id !== chrome.runtime.id || !msg || msg.lotse !== true) return;
    if (msg.op === 'waitForClick') {
      try { waitForClick(msg.args || {}, sendResponse); }
      catch (e) { sendResponse({ ok: false, error: String(e && e.message || e) }); }
      return true; // Antwort kommt asynchron
    }
    const fn = handlers[msg.op];
    if (!fn) { sendResponse({ ok: false, error: `Unbekannte Operation: ${msg.op}` }); return; }
    try { sendResponse(fn(msg.args || {})); }
    catch (e) { sendResponse({ ok: false, error: String(e && e.message || e) }); }
  });
})();
