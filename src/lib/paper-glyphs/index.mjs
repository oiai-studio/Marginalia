import { createHash } from 'node:crypto';
import { createRenderer } from './paper-glyph.js';
import preset from './rob-default.json' with { type: 'json' };

const themeIndex = { collaboration: 0, supervision: 1, relationships: 2, interaction: 3, 'design-practice': 4 };
const withAuthors = createRenderer(preset, { title: false, size: 512 });
const withoutAuthors = createRenderer({ ...preset, ch: { ...preset.ch, authors: false } }, { title: false, size: 512 });

export function glyphInput(data, { authorCount } = {}) {
  if (!data.title || !(data.theme in themeIndex)) throw new Error('A glyph needs a title and a recognised primary theme.');
  const count = data.author_count ?? authorCount;
  return { title: data.title, theme: themeIndex[data.theme],
    authors: Number.isInteger(count) && count > 0 ? count : null };
}

export function glyphKey(data, options) {
  return createHash('sha256').update(JSON.stringify({ preset, paper: glyphInput(data, options) })).digest('hex').slice(0, 24);
}

export function glyphSvg(data, options) {
  const paper = glyphInput(data, options);
  // Abbreviated "et al." strings never become a guessed author count.
  return (paper.authors === null ? withoutAuthors : withAuthors)(paper);
}
