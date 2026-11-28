import test from 'node:test';
import assert from 'node:assert/strict';
import { waitForDeployment } from './deploy-vercel.mjs';

test('publication completes only after production serves the exact new commit', async () => {
  let calls = 0;
  await waitForDeployment({ site: 'https://example.com', commit: 'new', pause: async () => {}, fetchImpl: async () => ({
    ok: true, json: async () => ({ commit: ++calls === 1 ? 'old' : 'new' }),
  }) });
  assert.equal(calls, 2);
});

test('an old or failed deployment cannot report publication success', async () => {
  await assert.rejects(waitForDeployment({ site: 'https://example.com', commit: 'new', timeoutMs: 0,
    fetchImpl: async () => ({ ok: false }) }), /timeout/);
});
