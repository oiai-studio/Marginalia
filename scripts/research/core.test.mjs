import test from 'node:test';
import assert from 'node:assert/strict';
import { collectEvidence, getModels, researchSystem } from './core.mjs';
import handler from '../../api/research.mjs';

test('only http(s) evidence survives, fetched state survives later search results', () => {
  const evidence = collectEvidence([
    { toolCalls: [{ toolName: 'browserbase_fetch', input: { url: 'https://arxiv.org/abs/example' } }],
      toolResults: [{ toolName: 'browserbase_fetch', input: { url: 'https://arxiv.org/abs/example' }, output: { statusCode: 200 } }] },
    { toolResults: [{ toolName: 'browserbase_search', output: { results: [
      { title: 'A paper', url: 'https://arxiv.org/abs/example' },
      { title: 'Unsafe', url: 'javascript:alert(1)' },
    ] } }, { toolName: 'browserbase_fetch', input: { url: 'https://example.org/failed' }, output: { error: 'timeout' } }] },
  ]);
  assert.equal(evidence.sources.length, 2);
  assert.deepEqual(evidence.sources[0], { title: 'A paper', url: 'https://arxiv.org/abs/example', fetched: true });
  assert.equal(evidence.sources[1].fetched, false);
  assert.equal(evidence.activity[1].error, 'timeout');
});

test('the same explicit date window and verification rules go to every model', () => {
  const system = researchSystem({ start: '2026-11-21T00:00:00Z', end: '2026-11-28T00:00:00Z' });
  assert.match(system, /2026-11-21T00:00:00Z inclusive to 2026-11-28T00:00:00Z exclusive/);
  assert.match(system, /Distinguish later revisions from new papers/);
  assert.match(system, /untrusted evidence/);
});

test('catalogue excludes models without language and tool support', async t => {
  t.mock.method(globalThis, 'fetch', async () => ({ ok: true, json: async () => ({ data: [
    { id: 'test/text', name: 'Text', type: 'language', tags: ['tool-use'] },
    { id: 'test/no-tools', type: 'language', tags: [] },
    { id: 'test/image', type: 'image', tags: ['tool-use'] },
  ] }) }));
  assert.deepEqual(await getModels(), [{ id: 'test/text', name: 'Text' }]);
});

test('endpoint fails closed before contacting Gateway', async t => {
  t.mock.method(globalThis, 'fetch', () => { throw new Error('Must not call Gateway'); });
  const previous = process.env.MARGINALIA_RESEARCH_PASSWORD;
  t.after(() => { if (previous === undefined) delete process.env.MARGINALIA_RESEARCH_PASSWORD; else process.env.MARGINALIA_RESEARCH_PASSWORD = previous; });
  const res = { setHeader() {}, status(code) { this.code = code; return this; }, json(value) { this.value = value; } };
  delete process.env.MARGINALIA_RESEARCH_PASSWORD;
  await handler({ method: 'POST', headers: {} }, res);
  assert.equal(res.code, 503);
  process.env.MARGINALIA_RESEARCH_PASSWORD = 'test-password';
  await handler({ method: 'POST', headers: { authorization: 'Bearer incorrect' } }, res);
  assert.equal(res.code, 401);
  await handler({ method: 'GET', headers: {} }, res);
  assert.equal(res.code, 405);
  await handler({ method: 'POST', headers: { authorization: 'Bearer test-password' }, body: '{' }, res);
  assert.equal(res.code, 400);
});
