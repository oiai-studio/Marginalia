import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import sharp from 'sharp';
import { glyphInput, glyphKey, glyphSvg } from '../../src/lib/paper-glyphs/index.mjs';
import { editionGlyphs } from './glyphs.mjs';
import { makeBook, browserProof } from './book.mjs';
import { readAllEntries } from '../lib/entries.mjs';

const paper = { title: 'Designing shared control with AI', theme: 'collaboration', author_count: 3 };

test('the supplied renderer and preset are preserved byte for byte', async () => {
  for (const [source, vendor] of [['src/paper-glyph.js', 'paper-glyph.js'], ['presets/rob-default.json', 'rob-default.json']]) {
    assert.deepEqual(await readFile(new URL(`../../docs/paper-glyphs-kit/${source}`, import.meta.url)),
      await readFile(new URL(`../../src/lib/paper-glyphs/${vendor}`, import.meta.url)));
  }
});

test('glyphs are stable, map all five themes, and never guess an abbreviated author count', () => {
  assert.equal(glyphSvg(paper), glyphSvg({ ...paper }));
  assert.equal(glyphKey(paper), glyphKey({ ...paper }));
  assert.notEqual(glyphKey(paper), glyphKey({ ...paper, title: paper.title + ' together' }));
  assert.notEqual(glyphKey(paper), glyphKey({ ...paper, author_count: 4 }));
  for (const [index, theme] of ['collaboration', 'supervision', 'relationships', 'interaction', 'design-practice'].entries()) {
    assert.equal(glyphInput({ ...paper, theme }).theme, index);
  }
  assert.equal(glyphInput({ title: paper.title, theme: paper.theme, authors: 'Smith et al.' }).authors, null);
  assert.throws(() => glyphInput({ ...paper, theme: 'unknown' }), /recognised/);
});

test('the PNG renderer honours multiply overprint', async () => {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect width="10" height="10" fill="white"/><rect width="10" height="10" fill="red"/><rect width="10" height="10" fill="lime" style="mix-blend-mode:multiply"/></svg>';
  const { data, info } = await sharp(Buffer.from(svg)).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  assert.equal(info.channels, 3);
  assert.deepEqual([...data.subarray(0, 3)], [0, 0, 0]);
});

test('edition PNGs use the same identity as the site and are embedded before each paper title', async () => {
  const edition = JSON.parse(await readFile(new URL('../../data/editions/2026-11-28.json', import.meta.url), 'utf8'));
  const entries = new Map((await readAllEntries()).map(entry => [entry.fileName, entry.data]));
  const glyphs = await editionGlyphs(edition);
  const book = makeBook(edition, { glyphs });
  for (const [index, snapshot] of edition.papers.entries()) {
    const image = glyphs[snapshot.fileName];
    assert.equal(image.href, `glyphs/${glyphKey(entries.get(snapshot.fileName))}.png`);
    const metadata = await sharp(image.png).metadata();
    assert.equal(metadata.width, 512);
    assert.equal(metadata.height, 512);
    assert.equal(metadata.format, 'png');
    assert.deepEqual(book.files.get(`EPUB/${image.href}`), image.png);
    assert.ok(book.bodies[index + 2].body.indexOf('<img') < book.bodies[index + 2].body.indexOf('<h1>'));
    assert.match(book.files.get('EPUB/package.opf'), new RegExp(image.href));
  }
  assert.match(browserProof(book, ''), /src="source\/EPUB\/glyphs\//);
  assert.throws(() => makeBook(edition, { glyphs: {} }), /Missing or invalid/);
});
