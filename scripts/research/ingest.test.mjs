import test from 'node:test';
import assert from 'node:assert/strict';
import { identifierFromUrl, inWindow, ingestShortlist } from './ingest.mjs';
import { researchWindow, validateShortlist } from './search.mjs';
import { crossrefDate } from '../lib/fetch-crossref.mjs';

const window = { start: '2026-11-21T00:00:00.000Z', end: '2026-11-28T00:00:00.000Z' };
const known = () => ({ arxivIds: new Set(), dois: new Set(), rejected: new Set() });
const paper = (id = '2611.12345') => ({ title: 'Real paper', url: `https://arxiv.org/abs/${id}` });
const resolved = (id = '2611.12345', published = '2026-11-24T12:00:00Z') => ({ status: 'resolved', resolved: {
  type: 'arxiv', id, title: 'Real paper', published, url: `https://arxiv.org/abs/${id}`,
  authors: ['First Author', 'Second Author'], venue: 'arXiv', venueType: 'preprint',
} });
const quiet = { onProgress() {} };

test('structured parsing cannot introduce titles or URLs missing from the digest', () => {
  const p = paper();
  assert.deepEqual(validateShortlist({ papers: [p] }, `${p.title} ${p.url}`), [p]);
  assert.throws(() => validateShortlist({ papers: [p] }, p.url), /absent/);
  assert.throws(() => validateShortlist({ papers: [p] }, p.title), /absent/);
  assert.throws(() => validateShortlist({ papers: [{ title: 'Bad', url: 'javascript:alert(1)' }] }, 'Bad javascript:alert(1)'), /absent/);
});

test('canonical identifiers are normalised without accepting lookalike hosts', () => {
  assert.equal(identifierFromUrl('https://arxiv.org/html/2611.12345v2'), '2611.12345');
  assert.equal(identifierFromUrl('https://arxiv.org/pdf/2611.12345v1.pdf'), '2611.12345');
  assert.equal(identifierFromUrl('https://dl.acm.org/doi/full/10.1145/123.456'), '10.1145/123.456');
  assert.equal(identifierFromUrl('https://doi.org/10.1145%2F123.456'), '10.1145/123.456');
  assert.equal(identifierFromUrl('https://arxiv.org.evil.example/abs/2611.12345'), '');
  assert.equal(identifierFromUrl('javascript:alert(1)'), '');
});

test('publication checks enforce boundaries and reject incomplete dates', () => {
  assert.equal(inWindow(window.start, window), true);
  assert.equal(inWindow(window.end, window), false);
  assert.equal(inWindow('2026-11-20', window), false);
  assert.equal(inWindow('2026-11', window), false);
  assert.equal(inWindow(null, window), false);
  assert.deepEqual(researchWindow(new Date('2026-11-28T10:00:00Z')), window);
  assert.equal(researchWindow(new Date('2026-07-01T23:30:00Z')).end, '2026-07-02T00:00:00.000Z');
});

test('Crossref date-parts reach the window check as precise ISO dates', () => {
  // Regression (4 December 2026): [2026, 12, 2] joined raw gave "2026-12-2",
  // which inWindow refused as imprecise. Two in-window journal papers were
  // dropped as outside-window and the digest promised papers the edition
  // never contained. Any day from 1 to 9 hit this.
  const december = { start: '2026-11-27T00:00:00.000Z', end: '2026-12-04T00:00:00.000Z' };
  assert.equal(crossrefDate([2026, 12, 2]), '2026-12-02');
  assert.equal(crossrefDate([2026, 1, 9]), '2026-01-09');
  assert.equal(crossrefDate([2026, 11, 30]), '2026-11-30');
  assert.equal(inWindow(crossrefDate([2026, 12, 2]), december), true);
  assert.equal(inWindow(crossrefDate([2026, 12, 3]), december), true);

  // Partial deposits stay short so the window check keeps refusing them
  // rather than having a missing day invented for it.
  assert.equal(crossrefDate([2026]), '2026');
  assert.equal(crossrefDate([2026, 12]), '2026-12');
  assert.equal(crossrefDate([]), null);
  assert.equal(crossrefDate(undefined), null);
  assert.equal(inWindow(crossrefDate([2026]), december), false);
  assert.equal(inWindow(crossrefDate([2026, 12]), december), false);
});

test('dry run resolves metadata but never writes or extracts', async () => {
  let called = false;
  const decisions = await ingestShortlist([paper()], { ...quiet, window, known: known(), resolve: async () => resolved(),
    process: async () => { called = true; } });
  assert.equal(called, false);
  assert.equal(decisions[0].status, 'ready');
  assert.equal(decisions[0].candidate.authors, 'First Author, Second Author');
});

test('registry failures, old papers, duplicate IDs and rejects never reach extraction', async () => {
  const indexed = known(); indexed.rejected.add('2611.12347');
  const results = [resolved(), resolved(), resolved('2611.12346', '2026-11-01'), resolved('2611.12347'), { status: 'unresolved' }];
  let writes = 0;
  const decisions = await ingestShortlist(Array.from({ length: 5 }, () => paper()), { ...quiet, window, known: indexed, dryRun: false,
    resolve: async () => results.shift(), process: async () => { writes++; return { ok: true, fileName: 'new.md' }; } });
  assert.equal(writes, 1);
  assert.deepEqual(decisions.map(d => d.status), ['written', 'duplicate', 'outside-window', 'duplicate', 'unresolved']);
});

test('a per-paper extraction failure is reported and does not lose later papers', async () => {
  let n = 0;
  const decisions = await ingestShortlist([paper(), paper('2611.12346')], { ...quiet, window, known: known(), dryRun: false,
    resolve: async row => resolved(row.identifier), process: async (_candidate, source, options) => {
      assert.equal(source, 'pipeline'); assert.equal(options.status, 'published');
      if (n++ === 0) throw new Error('Full text unavailable');
      return { ok: true, fileName: 'second.md' };
    } });
  assert.deepEqual(decisions.map(d => d.status), ['failed', 'written']);
});

test('the spend ceiling keeps surplus papers visible for review', async () => {
  const decisions = await ingestShortlist([paper(), paper('2611.12346')], { ...quiet, window, known: known(), ceiling: 1,
    resolve: async row => resolved(row.identifier) });
  assert.deepEqual(decisions.map(d => d.status), ['ready', 'deferred']);
  await assert.rejects(ingestShortlist([], { window, known: known(), ceiling: -1 }), /ceiling/);
});
