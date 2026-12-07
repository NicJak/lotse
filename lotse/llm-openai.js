// llm-openai.js – Übersetzung zwischen dem internen Verlauf (Anthropic-Format) und
// OpenAI-kompatiblen Gateways (Chat Completions). Reine Funktionen ohne Netzwerk –
// geladen vom Seitenpanel und von den Tests (Node).
(function (root) {
  'use strict';

  // Interner Verlauf → OpenAI-«messages».
  function toOpenAIMessages(system, msgs) {
    const out = [{ role: 'system', content: system }];
    for (const m of msgs) {
      if (typeof m.content === 'string') { out.push({ role: m.role, content: m.content }); continue; }
      if (m.role === 'assistant') {
        const text = m.content.filter((b) => b.type === 'text').map((b) => b.text).join('\n');
        const calls = m.content.filter((b) => b.type === 'tool_use').map((b) => ({
          id: b.id, type: 'function',
          function: { name: b.name, arguments: b._rawArgs ?? JSON.stringify(b.input ?? {}) }
        }));
        const msg = { role: 'assistant', content: text || null };
        if (calls.length) msg.tool_calls = calls;
        out.push(msg);
        continue;
      }
      // user-Nachricht mit tool_result-Blöcken → je eine role:"tool"-Nachricht.
      // Bilder sind in Tool-Antworten nicht überall erlaubt → als nachfolgende user-Nachricht.
      const images = [];
      const notes = [];
      for (const b of m.content) {
        if (b.type === 'text') { notes.push(b.text); continue; }
        if (b.type !== 'tool_result') continue;
        let text;
        if (Array.isArray(b.content)) {
          text = 'Screenshot folgt in der nächsten Nachricht.';
          for (const c of b.content) {
            if (c.type === 'image') images.push({ type: 'image_url', image_url: { url: `data:${c.source.media_type};base64,${c.source.data}` } });
          }
        } else {
          text = String(b.content);
        }
        out.push({ role: 'tool', tool_call_id: b.tool_use_id, content: text });
      }
      if (images.length) out.push({ role: 'user', content: [{ type: 'text', text: 'Screenshot des aktiven Tabs:' }, ...images] });
      if (notes.length) out.push({ role: 'user', content: notes.join('\n') });
    }
    return out;
  }

  // Werkzeug-Definitionen → OpenAI-«tools».
  function toOpenAITools(tools) {
    return tools.map((t) => ({ type: 'function', function: { name: t.name, description: t.description, parameters: t.input_schema } }));
  }

  // OpenAI-«choice» → { content, stop_reason } im internen Format.
  function fromOpenAIChoice(choice) {
    const msg = choice.message || {};
    const content = [];
    const text = typeof msg.content === 'string' ? msg.content
      : Array.isArray(msg.content) ? msg.content.map((c) => c.text || '').join('') : '';
    if (text) content.push({ type: 'text', text });
    for (const tc of msg.tool_calls || []) {
      let input, parseError;
      try { input = JSON.parse(tc.function?.arguments || '{}'); }
      catch { input = {}; parseError = true; }
      if (input === null || typeof input !== 'object' || Array.isArray(input)) { input = {}; parseError = true; }
      content.push({ type: 'tool_use', id: tc.id, name: tc.function?.name, input, _rawArgs: tc.function?.arguments, _parseError: parseError });
    }
    const hasTools = content.some((b) => b.type === 'tool_use');
    const map = { tool_calls: 'tool_use', length: 'max_tokens', content_filter: 'refusal' };
    const stop_reason = hasTools ? 'tool_use' : (map[choice.finish_reason] || 'end_turn');
    return { content, stop_reason };
  }

  const api = { toOpenAIMessages, toOpenAITools, fromOpenAIChoice };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.LotseOpenAI = Object.freeze(api);
})(globalThis);
