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
