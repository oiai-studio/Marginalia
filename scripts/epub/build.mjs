#!/usr/bin/env node
import { readFile, writeFile, mkdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';
import { makeBook, browserProof } from './book.mjs';
import { editionGlyphs } from './glyphs.mjs';
import { editionCover } from './cover.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
export async function buildEpub(id, { proof = null, overviewFile } = {}) {
if (!/^\d{4}-\d{2}-\d{2}$/.test(id) || (proof !== null && !/^\d{2}$/.test(proof))) throw new Error('Choose an edition date and optional two-digit proof number.');
const edition = JSON.parse(await readFile(path.join(root, 'data/editions', `${id}.json`), 'utf8'));
if (!edition.papers.length) return null;
const css = await readFile(new URL('./book.css', import.meta.url), 'utf8');
let overviews = null;
try { overviews = JSON.parse(await readFile(overviewFile ? path.resolve(root, overviewFile) : path.join(root, 'data/edition-overviews', `${id}.json`), 'utf8')); }
catch (error) { if (error.code !== 'ENOENT' || overviewFile) throw error; }
const glyphs = await editionGlyphs(edition);
const cover = await editionCover(edition, glyphs);
const book = makeBook(edition, { proof, overviews, glyphs, cover });
book.files.set('EPUB/book.css', css);
const suffix = proof === null ? '' : `-proof-${proof}`;
const out = path.join(root, 'output/epub', `${id}${suffix}`);
const source = path.join(out, 'source');
await mkdir(out, { recursive: true });
await writeFile(path.join(out, "cover.jpg"), cover.jpeg);
await rm(source, { recursive: true, force: true });
for (const [name, contents] of book.files) {
  const file = path.join(source, name);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, contents);
}
const target = path.join(out, `Marginalia-${id}${suffix}.epub`);
execFileSync('python3', [fileURLToPath(new URL('./package.py', import.meta.url)), source, target], { stdio: 'inherit' });
if (proof !== null) await writeFile(path.join(out, 'preview.html'), browserProof(book, css));
console.log(`EPUB: ${target}\nPaper briefs: ${book.papers.length}`);
return { target, out, title: book.title, edition };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const id = process.argv[2];
  const proof = process.argv[3] === '--edition' ? null : (process.argv[3] || '01');
  buildEpub(id, { proof, overviewFile: process.argv[4] }).catch(error => { console.error(error.message); process.exitCode = 1; });
}
