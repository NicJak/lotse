// markdown.js – kleiner, sicherer Markdown-Renderer für die Antworten im Chat.
// Baut ausschliesslich DOM-Knoten mit textContent (nie innerHTML): HTML im Text wird als Text angezeigt,
// Links nur mit http(s). Unterstützt: Überschriften, Absätze, **fett**, *kursiv*, ~~durchgestrichen~~, `Code`,
// Codeblöcke, Listen (auch verschachtelt und nummeriert), Zitate, Tabellen, Trennlinien, Links.
(function (root) {
  'use strict';

  const el = (tag, cls) => { const e = document.createElement(tag); if (cls) e.className = cls; return e; };

  // ---------- Inline ----------
  const INLINE = [
    { type: 'code', re: /`([^`\n]+)`/ },
    { type: 'link', re: /\[([^\]\n]+)\]\(<?(https?:\/\/[^\s)>]+)>?\)/ },
    { type: 'bold', re: /\*\*(?=\S)([\s\S]+?)(?<=\S)\*\*|__(?=\S)([\s\S]+?)(?<=\S)__/ },
    { type: 'strike', re: /~~(?=\S)([\s\S]+?)(?<=\S)~~/ },
    { type: 'em', re: /(?<![\w*])\*(?=[^\s*])([\s\S]+?)(?<=[^\s*])\*(?![\w*])|(?<![\w])_(?=\S)([\s\S]+?)(?<=\S)_(?![\w])/ },
    { type: 'url', re: /https?:\/\/[^\s<>()«»"]+[^\s<>()«»".,;:!?']/ }
  ];

  function safeHref(u) {
    try {
      const url = new URL(u);
      return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password ? url.href : null;
    } catch { return null; }
  }

  function link(text, href, parent) {
    const h = safeHref(href);
    if (!h) { parent.append(text); return; }
    const a = el('a');
    a.href = h;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.title = h; // Ziel immer sichtbar (Linktext kann täuschen)
    return a;
  }

  function inline(text, parent) {
    let rest = text;
    while (rest) {
      let best = null;
      for (const p of INLINE) {
        const m = p.re.exec(rest);
        if (m && (!best || m.index < best.m.index)) best = { p, m };
      }
      if (!best) { parent.append(rest); break; }
      const { p, m } = best;
      if (m.index) parent.append(rest.slice(0, m.index));
      const inner = m[1] ?? m[2] ?? '';
      if (p.type === 'code') {
        parent.append(Object.assign(el('code'), { textContent: inner }));
      } else if (p.type === 'link') {
        const a = link(inner, m[2], parent);
        if (a) { inline(inner, a); parent.append(a); }
      } else if (p.type === 'url') {
        const a = link(m[0], m[0], parent);
        if (a) { a.textContent = m[0]; parent.append(a); }
      } else {
        const tag = { bold: 'strong', em: 'em', strike: 's' }[p.type];
        const e = el(tag);
        inline(inner, e);
        parent.append(e);
      }
      rest = rest.slice(m.index + m[0].length);
    }
  }

  // ---------- Blöcke ----------
  const RE = {
    fence: /^\s*(```|~~~)\s*([\w+-]*)\s*$/,
    heading: /^\s{0,3}(#{1,6})\s+(.*?)\s*#*\s*$/,
    hr: /^\s{0,3}([-*_])(\s*\1){2,}\s*$/,
    quote: /^\s{0,3}>\s?(.*)$/,
    item: /^(\s*)([-*+•]|\d{1,3}[.)])\s+(.*)$/,
    tableSep: /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/
  };
  const isTableRow = (l) => l.includes('|');
  const cells = (l) => l.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
  const startsBlock = (l, next) =>
    RE.fence.test(l) || RE.heading.test(l) || RE.hr.test(l) || RE.quote.test(l) || RE.item.test(l) ||
    (isTableRow(l) && next != null && RE.tableSep.test(next));
  const indentOf = (s) => s.replace(/\t/g, '    ').length;

  function blocks(lines, parent) {
    let i = 0;
    while (i < lines.length) {
      const line = lines[i];
      if (!line.trim()) { i++; continue; }

      let m;
      if ((m = RE.fence.exec(line))) {
        const code = [];
        i++;
        while (i < lines.length && !new RegExp('^\\s*' + m[1] + '\\s*$').test(lines[i])) code.push(lines[i++]);
        i++; // schliessender Zaun
        const pre = el('pre');
        pre.append(Object.assign(el('code'), { textContent: code.join('\n') }));
        parent.append(pre);
        continue;
      }
      if ((m = RE.heading.exec(line))) {
        const tag = ['h3', 'h4', 'h5', 'h5', 'h5', 'h5'][m[1].length - 1];
        const h = el(tag);
        inline(m[2], h);
        parent.append(h);
        i++;
        continue;
      }
      if (RE.hr.test(line)) { parent.append(el('hr')); i++; continue; }
      if (RE.quote.test(line)) {
        const inner = [];
        while (i < lines.length && (m = RE.quote.exec(lines[i]))) { inner.push(m[1]); i++; }
        const bq = el('blockquote');
        blocks(inner, bq);
        parent.append(bq);
        continue;
      }
      if (isTableRow(line) && i + 1 < lines.length && RE.tableSep.test(lines[i + 1])) {
        const head = cells(line);
        const align = cells(lines[i + 1]).map((c) => (/^:-+:$/.test(c) ? 'center' : /-:$/.test(c) ? 'right' : ''));
        i += 2;
        const wrap = el('div', 'tablewrap');
        const table = el('table');
        const tr = el('tr');
        head.forEach((c, k) => { const th = el('th'); if (align[k]) th.style.textAlign = align[k]; inline(c, th); tr.append(th); });
        table.append(Object.assign(el('thead'), {}));
        table.firstChild.append(tr);
        const tbody = el('tbody');
        while (i < lines.length && lines[i].trim() && isTableRow(lines[i])) {
          const row = el('tr');
          cells(lines[i]).forEach((c, k) => { const td = el('td'); if (align[k]) td.style.textAlign = align[k]; inline(c, td); row.append(td); });
          tbody.append(row);
          i++;
        }
        table.append(tbody);
        wrap.append(table);
        parent.append(wrap);
        continue;
      }
      if (RE.item.test(line)) {
        i = list(lines, i, parent);
        continue;
      }
      // Absatz: bis Leerzeile oder Beginn eines anderen Blocks; Zeilenumbrüche bleiben erhalten.
      const para = [];
      while (i < lines.length && lines[i].trim() && (para.length === 0 || !startsBlock(lines[i], lines[i + 1]))) para.push(lines[i++].trim());
      const p = el('p');
      para.forEach((t, k) => { if (k) p.append(el('br')); inline(t, p); });
      parent.append(p);
    }
  }

  // Liste ab Zeile i; Einrückung bestimmt die Verschachtelung. Gibt die nächste freie Zeile zurück.
  function list(lines, i, parent) {
    const first = RE.item.exec(lines[i]);
    const base = indentOf(first[1]);
    const ordered = /\d/.test(first[2]);
    const ul = el(ordered ? 'ol' : 'ul');
    if (ordered) { const n = parseInt(first[2], 10); if (n !== 1) ul.start = n; }
    let li = null;
    while (i < lines.length) {
      const line = lines[i];
      if (!line.trim()) {
        // Leerzeile: Liste geht weiter, wenn danach wieder ein Punkt (gleiche oder tiefere Ebene) kommt
        const nx = lines[i + 1] != null ? RE.item.exec(lines[i + 1]) : null;
        if (nx && indentOf(nx[1]) >= base) { i++; continue; }
        break;
      }
      const m = RE.item.exec(line);
      if (m) {
        const ind = indentOf(m[1]);
        if (ind < base) break;
        if (ind > base && li) { i = list(lines, i, li); continue; }
        if (/\d/.test(m[2]) !== ordered) break; // anderer Listentyp → neue Liste
        li = el('li');
        const task = /^\[( |x|X)\]\s+(.*)$/.exec(m[3]);
        if (task) li.append(task[1] === ' ' ? '☐ ' : '☑ ');
        inline(task ? task[2] : m[3], li);
        ul.append(li);
        i++;
        continue;
      }
      // Fortsetzungszeile eines Punkts (eingerückt, kein neuer Block)
      if (li && indentOf(/^\s*/.exec(line)[0]) > base && !startsBlock(line.trim(), lines[i + 1])) {
        li.append(el('br'));
        inline(line.trim(), li);
        i++;
        continue;
      }
      break;
    }
    parent.append(ul);
    return i;
  }

  function render(text) {
    const frag = document.createDocumentFragment();
    blocks(String(text || '').replace(/\r\n?/g, '\n').split('\n'), frag);
    return frag;
  }

  root.LotseMarkdown = Object.freeze({ render });
})(globalThis);
