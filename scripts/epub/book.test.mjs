import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, mkdir, mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { makeBook } from './book.mjs';

function fixture() {
  const markdown = `---\ntitle: "A & B <study>"\nauthors: "A. Author"\nstatus: published\nurl: https://arxiv.org/abs/2611.12345\npublished: 2026-11-24\nvenue: arXiv\nvenue_type: preprint\ntheme: interaction\ninstitutions: "A & B University"\nsignals:\n  model_tested: "Model <A>"\n  participants: 12\n  population: designers\n  study_type: interview-study\n  task_setting: field-real-work\n---\n\n## What they found\n\nParticipants compared A & B.\n`;
  return { schemaVersion: 1, id: '2026-11-28', updatedAt: '2026-11-28T12:00:00Z',
    window: { start: '2026-11-21T00:00:00Z', end: '2026-11-28T00:00:00Z' },
    digest: 'EXCLUDED PAPER THAT FAILED VALIDATION', papers: [{ fileName: '2026-2611.12345.md', url: 'https://arxiv.org/abs/2611.12345', markdown,
      sha256: createHash('sha256').update(markdown).digest('hex') }] };
}

test('only edition snapshots enter the book; the broader search digest is excluded', () => {
  const book = makeBook(fixture());
  const content = [...book.files.values()].join('\n');
  assert.equal(book.papers.length, 1);
  assert.doesNotMatch(content, /EXCLUDED PAPER/);
  assert.match(content, /Participants compared A &amp; B/);
  assert.match(content, /A &amp; B &lt;study&gt;/);
  assert.match(content, /Model &lt;A&gt;/);
});

test('tampered snapshots, unsafe links and duplicate papers fail before packaging', () => {
  const tampered = fixture(); tampered.papers[0].markdown += 'Changed';
  assert.throws(() => makeBook(tampered), /checksum/);
  const unsafe = fixture(); unsafe.papers[0].url = 'javascript:alert(1)';
  assert.throws(() => makeBook(unsafe), /unsafe/);
  const duplicate = fixture(); duplicate.papers.push(duplicate.papers[0]);
  assert.throws(() => makeBook(duplicate), /duplicate/);
});

test('proof revisions have distinct reader-library identities', () => {
  const first = makeBook(fixture(), { proof: '01' });
  const second = makeBook(fixture(), { proof: '02' });
  assert.notEqual(first.files.get('EPUB/package.opf'), second.files.get('EPUB/package.opf'));
  assert.match(second.title, /Proof 02/);
});

test('the packaged EPUB has valid XML, a complete reading order and working internal navigation', async t => {
  const dir = await mkdtemp(path.join(tmpdir(), 'marginalia-epub-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const book = makeBook(fixture());
  book.files.set('EPUB/book.css', await readFile(new URL('./book.css', import.meta.url), 'utf8'));
  for (const [name, content] of book.files) {
    const file = path.join(dir, 'source', name); await mkdir(path.dirname(file), { recursive: true }); await writeFile(file, content);
  }
  const output = execFileSync('python3', [fileURLToPath(new URL('./package.py', import.meta.url)), path.join(dir, 'source'), path.join(dir, 'test.epub')], { encoding: 'utf8' });
  const result = JSON.parse(output);
  assert.equal(result.xml, 'passed');
  assert.ok(result.internal_links_checked > 10);
});

test('overview precedes the finding and must match the saved snapshot', () => {
  const edition = fixture();
  const overview = 'The team explored how designers could inspect an agent before delegating work. They built an interface around the decisions a person needed to make, examining the tension between providing useful control and adding more work.';
  const record = { snapshotSha256: edition.papers[0].sha256, overview };
  const supplement = { schemaVersion: 1, editionId: edition.id, papers: { [edition.papers[0].fileName]: record } };
  const html = makeBook(edition, { proof: '02', overviews: supplement }).files.get('EPUB/paper-01.xhtml');
  assert.ok(html.indexOf(overview) < html.indexOf('<h2>What they found</h2>'));
  assert.match(html, /Participants compared A &amp; B/);
  record.snapshotSha256 = 'stale';
  assert.throws(() => makeBook(edition, { overviews: supplement }), /stale/);
});

test('missing study fields disappear while reported participant information remains', () => {
  const edition = fixture();
  const paper = edition.papers[0];
  paper.markdown = paper.markdown.replace('model_tested: "Model <A>"', 'model_tested: "not reported"')
    .replace('participants: 12', 'participants: "n/a"').replace('task_setting: field-real-work', 'task_setting: "n/a"');
  paper.sha256 = createHash('sha256').update(paper.markdown).digest('hex');
  const html = makeBook(edition).files.get('EPUB/paper-01.xhtml');
  assert.doesNotMatch(html, /<strong>Model tested<\/strong>|<strong>Setting<\/strong>|Not applicable|not reported/);
  assert.match(html, /<strong>Participants<\/strong><br\/>designers/);
});

test('the whole study-details section disappears when every field is missing', () => {
  const edition = fixture();
  const paper = edition.papers[0];
  paper.markdown = paper.markdown.replace('institutions: "A & B University"', 'institutions: "not reported"')
    .replace('model_tested: "Model <A>"', 'model_tested: "not reported"').replace('participants: 12', 'participants: "n/a"')
    .replace('population: designers', 'population: "not reported"').replace('study_type: interview-study', 'study_type: "not reported"')
    .replace('task_setting: field-real-work', 'task_setting: "n/a"');
  paper.sha256 = createHash('sha256').update(paper.markdown).digest('hex');
  assert.doesNotMatch(makeBook(edition).files.get('EPUB/paper-01.xhtml'), /Study details|class="signals"/);
});

test('the cover shows only the closing date and omits proof and explanatory copy', () => {
  const book = makeBook(fixture(), { proof: '02' });
  const cover = book.files.get('EPUB/title.xhtml');
  assert.match(cover, /class="edition-date">27 November 2026<\/p>/);
  assert.doesNotMatch(cover, /Reading proof|Original summaries|Links lead|>Contents<\/a>|21 November 2026 to/);
  assert.match(book.files.get('EPUB/nav.xhtml'), /epub:type="toc"/);
});

test('weekly editions have a stable identity without proof labels and allow absent overviews', () => {
  const edition = fixture();
  const supplement = { schemaVersion: 1, editionId: edition.id, papers: {} };
  const book = makeBook(edition, { proof: null, overviews: supplement });
  assert.equal(book.title, 'Marginalia | 27 November 2026');
  assert.match(book.files.get('EPUB/package.opf'), /urn:marginalia:edition:2026-11-28</);
  assert.doesNotMatch(book.files.get('EPUB/package.opf'), /Proof null|proof:null/);
  assert.match(book.files.get('EPUB/paper-01.xhtml'), /What they found/);
});
