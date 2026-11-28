import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import sharp from 'sharp';
import { coverDetails, editionCover } from './cover.mjs';
import { editionGlyphs } from './glyphs.mjs';
import { makeBook, browserProof } from './book.mjs';

test('a cover uses the closing date and saved issue number independently of proof revisions', () => {
  const edition = { editionNumber: 1, window: { end: '2026-11-28T00:00:00Z' } };
  assert.deepEqual(coverDetails(edition), { number: '001', date: '27 November 2026', monthDay: '27 NOVEMBER', year: '2026' });
  assert.throws(() => coverDetails({ ...edition, editionNumber: undefined }), /saved positive/);
});

test('the generated JPEG is embedded and declared as the EPUB and Kindle cover', async () => {
  const edition = JSON.parse(await readFile(new URL('../../data/editions/2026-11-28.json', import.meta.url), 'utf8'));
  const glyphs = await editionGlyphs(edition);
  const cover = await editionCover(edition, glyphs);
  const again = await editionCover(edition, glyphs);
  assert.deepEqual(cover.jpeg, again.jpeg);
  const metadata = await sharp(cover.jpeg).metadata();
  assert.equal(metadata.width, 1600); assert.equal(metadata.height, 2560); assert.equal(metadata.format, 'jpeg');
  const book = makeBook(edition, { proof: '04', glyphs, cover });
  const opf = book.files.get('EPUB/package.opf');
  assert.match(opf, /id="cover-image" href="cover.jpg" media-type="image\/jpeg" properties="cover-image"/);
  assert.match(opf, /<meta name="cover" content="cover-image"\/>/);
  assert.match(opf, /reference type="cover" title="Cover" href="title.xhtml"/);
  assert.deepEqual(book.files.get('EPUB/cover.jpg'), cover.jpeg);
  assert.match(book.files.get('EPUB/title.xhtml'), /alt="Marginalia\. Edition 001\. 27 November 2026\."/);
  assert.match(browserProof(book, ''), /src="source\/EPUB\/cover.jpg"/);
});
