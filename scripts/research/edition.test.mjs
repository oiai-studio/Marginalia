import test from 'node:test';
import assert from 'node:assert/strict';
import { buildEdition } from './edition.mjs';

const report = { completedAt: '2026-11-28T12:00:00Z', search: { model: 'test/model', text: 'Weekly digest',
  window: { start: '2026-11-21T00:00:00Z', end: '2026-11-28T00:00:00Z' } } };
const entry = { fileName: '2026-2611.12345.md', markdown: '---\ntitle: A paper\nstatus: published\nurl: https://arxiv.org/abs/2611.12345\narxiv_id: "2611.12345"\n---\n\n## What they found\n\nAn original summary.\n' };

test('edition keeps the exact published summary snapshot after the site entry changes', () => {
  const edition = buildEdition(report, [entry]);
  assert.equal(edition.papers[0].markdown, entry.markdown);
  assert.match(edition.papers[0].sha256, /^[a-f0-9]{64}$/);
  const rerun = buildEdition({ ...report, completedAt: '2026-11-28T14:00:00Z' }, [{ ...entry, markdown: entry.markdown + 'Changed later.' }], edition);
  assert.deepEqual(rerun, edition);
});

test('reruns append new papers without duplicating existing ones', () => {
  const edition = buildEdition(report, [entry]);
  const second = { ...entry, fileName: '2026-2611.12346.md' };
  const rerun = buildEdition(report, [entry, second, second], edition);
  assert.equal(rerun.papers.length, 2);
  assert.deepEqual(rerun.papers[0], edition.papers[0]);
});

test('empty weeks remain explicit and malformed or unpublished entries cannot be bundled', () => {
  assert.equal(buildEdition(report, []).papers.length, 0);
  assert.throws(() => buildEdition(report, [{ ...entry, fileName: '../../bad.md' }]), /filename/);
  assert.throws(() => buildEdition(report, [{ ...entry, markdown: entry.markdown.replace('published', 'queued') }]), /published/);
  const edition = buildEdition(report, [entry]);
  assert.throws(() => buildEdition({ ...report, search: { ...report.search, window: { start: '2026-11-22T00:00:00Z', end: '2026-11-29T00:00:00Z' } } }, [], edition), /window/);
});

test('saved issue numbers survive retries and appends, while empty weeks consume no number', async t => {
  const { mkdtemp, mkdir, writeFile, rm } = await import('node:fs/promises');
  const { tmpdir } = await import('node:os');
  const path = await import('node:path');
  const { saveEdition } = await import('./edition.mjs');
  const root = await mkdtemp(path.join(tmpdir(), 'marginalia-issues-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(path.join(root, 'src/content/entries'), { recursive: true });
  await writeFile(path.join(root, 'src/content/entries', entry.fileName), entry.markdown);
  const written = { ...report, decisions: [{ status: 'written', fileName: entry.fileName }] };
  const first = await saveEdition(written, root);
  assert.equal(first.editionNumber, 1);
  assert.equal((await saveEdition(written, root)).editionNumber, 1);
  const secondEntry = { ...entry, fileName: '2026-2611.12346.md' };
  await writeFile(path.join(root, 'src/content/entries', secondEntry.fileName), secondEntry.markdown);
  assert.equal((await saveEdition({ ...written, decisions: [{ status: 'written', fileName: secondEntry.fileName }] }, root)).editionNumber, 1);
  const next = { ...report, decisions: [], search: { ...report.search, window: { start: '2026-11-28T00:00:00Z', end: '2026-12-05T00:00:00Z' } } };
  assert.equal((await saveEdition(next, root)).editionNumber, undefined);
  const later = { ...written, search: { ...report.search, window: { start: '2026-12-05T00:00:00Z', end: '2026-12-12T00:00:00Z' } } };
  assert.equal((await saveEdition(later, root)).editionNumber, 2);
  assert.deepEqual(first.papers[0], (await saveEdition(written, root)).papers[0]);
});
