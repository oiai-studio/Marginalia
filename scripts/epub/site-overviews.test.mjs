import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import matter from 'gray-matter';
import { createOverviewIndex, overviewForEntry } from '../../src/lib/paper-overviews.mjs';

async function fixture() {
  const edition = JSON.parse(await readFile(new URL('../../data/editions/2026-11-28.json', import.meta.url), 'utf8'));
  const supplement = JSON.parse(await readFile(new URL('../../data/edition-overviews/2026-11-28.json', import.meta.url), 'utf8'));
  return { edition, supplement };
}

test('the website reuses all seven exact EPUB overviews despite added author-count metadata', async () => {
  const { edition, supplement } = await fixture();
  const index = createOverviewIndex([edition], [supplement]);
  for (const snapshot of edition.papers) {
    const { data, content } = matter(await readFile(new URL(`../../src/content/entries/${snapshot.fileName}`, import.meta.url), 'utf8'));
    assert.equal(overviewForEntry(index, { data, body: content }), supplement.papers[snapshot.fileName].overview);
  }
});

test('missing, unpublished and changed paper contexts omit the overview', async () => {
  const { edition, supplement } = await fixture();
  const index = createOverviewIndex([edition], [supplement]);
  const { data, content } = matter(edition.papers[0].markdown);
  assert.equal(overviewForEntry(new Map(), { data, body: content }), undefined);
  assert.equal(overviewForEntry(index, { data: { ...data, status: 'draft' }, body: content }), undefined);
  assert.equal(overviewForEntry(index, { data: { ...data, title: 'Revised title' }, body: content }), undefined);
  assert.equal(overviewForEntry(index, { data, body: content + '\nCorrected findings.' }), undefined);
  assert.equal(overviewForEntry(index, { data: { ...data, signals: { ...data.signals, participants: 999 } }, body: content }), undefined);
});

test('stale snapshots, source mismatches and invalid overview prose fail the build', async () => {
  const { edition, supplement } = await fixture();
  const name = edition.papers[0].fileName;
  const stale = structuredClone(supplement);
  stale.papers[name].snapshotSha256 = 'stale';
  assert.throws(() => createOverviewIndex([edition], [stale]), /Stale/);
  const wrongSource = structuredClone(supplement);
  wrongSource.papers[name].sourceUrl = 'https://example.com/other-paper';
  assert.throws(() => createOverviewIndex([edition], [wrongSource]), /source mismatch/);
  const invalid = structuredClone(supplement);
  invalid.papers[name].overview = 'Too short.';
  assert.throws(() => createOverviewIndex([edition], [invalid]), /25 to 80/);
});
