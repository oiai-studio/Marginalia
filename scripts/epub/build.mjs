#!/usr/bin/env node
import { readFile, writeFile, mkdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { makeBook, browserProof } from './book.mjs';
import { editionGlyphs } from './glyphs.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const id = process.argv[2] || '2026-11-28';
const proof = process.argv[3] || '01';
const overviewFile = process.argv[4];
if (!/^\d{4}-\d{2}-\d{2}$/.test(id) || !/^\d{2}$/.test(proof)) throw new Error('Usage: npm run epub:proof -- YYYY-MM-DD 01');
const edition = JSON.parse(await readFile(path.join(root, 'data/editions', `${id}.json`), 'utf8'));
const css = await readFile(new URL('./book.css', import.meta.url), 'utf8');
const overviews = overviewFile ? JSON.parse(await readFile(path.resolve(root, overviewFile), 'utf8')) : null;
const book = makeBook(edition, { proof, overviews, glyphs: await editionGlyphs(edition) });
book.files.set('EPUB/book.css', css);
const out = path.join(root, 'output/epub', `${id}-proof-${proof}`);
const source = path.join(out, 'source');
await rm(source, { recursive: true, force: true });
for (const [name, contents] of book.files) {
  const file = path.join(source, name);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, contents);
}
const target = path.join(out, `Marginalia-${id}-proof-${proof}.epub`);
execFileSync('python3', [fileURLToPath(new URL('./package.py', import.meta.url)), source, target], { stdio: 'inherit' });
await writeFile(path.join(out, 'preview.html'), browserProof(book, css));
console.log(`EPUB: ${target}\nBrowser proof: ${path.join(out, 'preview.html')}\nPaper briefs: ${book.papers.length}`);
