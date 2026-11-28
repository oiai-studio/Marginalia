import sharp from 'sharp';
import { readAllEntries } from '../lib/entries.mjs';
import { readPapers } from './book.mjs';
import { glyphKey, glyphSvg } from '../../src/lib/paper-glyphs/index.mjs';

export async function editionGlyphs(edition) {
  const current = new Map((await readAllEntries()).map(entry => [entry.fileName, entry.data]));
  const papers = readPapers(edition);
  const glyphs = {};
  for (let i = 0; i < papers.length; i++) {
    const snapshot = edition.papers[i];
    const paper = papers[i];
    const entry = current.get(snapshot.fileName);
    // Historical snapshots predate author_count. Reuse verified metadata
    // only when the source still names that exact publication version.
    const authorCount = entry?.url === snapshot.url ? entry.author_count : undefined;
    const options = { authorCount };
    const key = glyphKey(paper, options);
    // librsvg supports the preset's CSS multiply blending. Flatten once so
    // Kindle conversion need not implement SVG blending or font outlines.
    const png = await sharp(Buffer.from(glyphSvg(paper, options))).png().toBuffer();
    glyphs[snapshot.fileName] = { href: `glyphs/${key}.png`, png };
  }
  return glyphs;
}
