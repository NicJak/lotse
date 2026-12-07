// Tests für die Übersetzung zwischen internem Verlauf und OpenAI-kompatiblen Gateways.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { toOpenAIMessages, toOpenAITools, fromOpenAIChoice } = require('../lotse/llm-openai.js');

test('Text, Werkzeugaufruf und Ergebnis werden korrekt übersetzt', () => {
  const out = toOpenAIMessages('SYS', [
    { role: 'user', content: 'Prüfe das Formular' },
    { role: 'assistant', content: [
      { type: 'thinking', thinking: '' },
      { type: 'text', text: 'Ich lese die Seite.' },
      { type: 'tool_use', id: 't1', name: 'read_page', input: { offset: 0 } }
    ] },
    { role: 'user', content: [{ type: 'tool_result', tool_use_id: 't1', content: 'URL: x' }] }
  ]);
  assert.deepEqual(out, [
    { role: 'system', content: 'SYS' },
    { role: 'user', content: 'Prüfe das Formular' },
    { role: 'assistant', content: 'Ich lese die Seite.', tool_calls: [
      { id: 't1', type: 'function', function: { name: 'read_page', arguments: '{"offset":0}' } }] },
    { role: 'tool', tool_call_id: 't1', content: 'URL: x' }
  ]);
});

test('Ursprüngliche Argument-Zeichenkette bleibt erhalten', () => {
  const out = toOpenAIMessages('S', [{ role: 'assistant', content: [
    { type: 'tool_use', id: 'a', name: 'x', input: {}, _rawArgs: '{"q": "ä"}' }] }]);
  assert.equal(out[1].tool_calls[0].function.arguments, '{"q": "ä"}');
  assert.equal(out[1].content, null);
});

test('Screenshots kommen als eigene user-Nachricht nach allen Tool-Antworten', () => {
  const out = toOpenAIMessages('S', [{ role: 'user', content: [
    { type: 'tool_result', tool_use_id: 'a', content: [{ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: 'QUJD' } }] },
    { type: 'tool_result', tool_use_id: 'b', content: 'ok' }
  ] }]);
  assert.deepEqual(out.slice(1).map((m) => m.role), ['tool', 'tool', 'user']);
  assert.equal(out[3].content[1].image_url.url, 'data:image/jpeg;base64,QUJD');
});

test('Werkzeug-Definitionen im OpenAI-Format', () => {
  const [t] = toOpenAITools([{ name: 'n', description: 'd', input_schema: { type: 'object' } }]);
  assert.deepEqual(t, { type: 'function', function: { name: 'n', description: 'd', parameters: { type: 'object' } } });
});

test('Antwort mit Werkzeugaufrufen → stop_reason tool_use (auch bei finish_reason "stop")', () => {
  const r = fromOpenAIChoice({ finish_reason: 'stop', message: { content: 'Moment', tool_calls: [
    { id: 'c1', function: { name: 'find_elements', arguments: '{"query":"Weiter"}' } }] } });
  assert.equal(r.stop_reason, 'tool_use');
  assert.deepEqual(r.content[1].input, { query: 'Weiter' });
  assert.equal(r.content[1]._parseError, undefined);
});

test('Ungültige oder nicht-objektförmige Argumente werden markiert statt ausgeführt', () => {
  for (const args of ['{kaputt', '[1,2]', 'null', '"text"']) {
    const r = fromOpenAIChoice({ message: { tool_calls: [{ id: 'c', function: { name: 'read_page', arguments: args } }] } });
    assert.equal(r.content[0]._parseError, true, args);
    assert.deepEqual(r.content[0].input, {});
  }
});

test('finish_reason wird übersetzt', () => {
  assert.equal(fromOpenAIChoice({ finish_reason: 'length', message: { content: 'x' } }).stop_reason, 'max_tokens');
  assert.equal(fromOpenAIChoice({ finish_reason: 'content_filter', message: {} }).stop_reason, 'refusal');
  assert.equal(fromOpenAIChoice({ finish_reason: 'stop', message: { content: [{ type: 'text', text: 'a' }, { type: 'text', text: 'b' }] } }).content[0].text, 'ab');
});
