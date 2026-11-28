// Build-time example: render every paper to an SVG file, plus a contact sheet.
// Run from the package root:  node examples/build.mjs
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createRenderer } from '../src/paper-glyph.js';

const preset = JSON.parse(readFileSync(new URL('../presets/rob-default.json', import.meta.url)));
const papers = JSON.parse(readFileSync(new URL('./papers.json', import.meta.url)));
const render = createRenderer(preset);

const out = new URL('./out/', import.meta.url);
mkdirSync(out, { recursive: true });

const slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
const cards = papers.map(p => {
  const file = `${slug(p.title)}.svg`;
  writeFileSync(new URL(file, out), render(p));
  return `<figure><img src="${file}" alt=""><figcaption>${p.title}</figcaption></figure>`;
});

writeFileSync(new URL('index.html', out), `<!doctype html><meta charset="utf-8"><title>Paper glyphs</title>
<style>body{font:13px/1.4 ui-monospace,monospace;background:#efe9dd;color:#262524;padding:24px}main{display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:20px}img{width:100%;display:block}figure{margin:0}</style>
<main>${cards.join('')}</main>`);
console.log(`Wrote ${papers.length} SVGs to examples/out/`);
