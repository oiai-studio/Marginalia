import { readFile } from 'node:fs/promises';
import opentype from 'opentype.js';
import sharp from 'sharp';

export function coverDetails(edition) {
  if (!Number.isInteger(edition.editionNumber) || edition.editionNumber < 1) throw new Error('A cover requires a saved positive edition number.');
  const closing = new Date(new Date(edition.window.end).getTime() - 86400000);
  const date = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(closing);
  return { number: String(edition.editionNumber).padStart(3, '0'), date,
    monthDay: new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(closing).toUpperCase(),
    year: String(closing.getUTCFullYear()) };
}

export async function editionCover(edition, glyphs) {
  const details = coverDetails(edition);
  const bytes = await readFile(new URL('../../node_modules/@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-700-normal.woff', import.meta.url));
  const font = opentype.parse(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
  const type = (text, x, y, size, align = 'left') => {
    const width = font.getAdvanceWidth(text, size);
    return `<path d="${font.getPath(text, align === 'right' ? x - width : x, y, size).toPathData(2)}" fill="#141414"/>`;
  };
  const mastheadSize = Math.min(212, 1360 / font.getAdvanceWidth('Marginalia', 1));
  const numberSize = Math.min(290, 560 / font.getAdvanceWidth(details.number, 1));
  const dateSize = Math.min(86, 700 / font.getAdvanceWidth(details.monthDay, 1));
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="2560" viewBox="0 0 1600 2560">
<rect width="1600" height="2560" fill="white"/><rect x="7" y="7" width="1586" height="2546" fill="none" stroke="#888" stroke-width="6"/>
${type('RESEARCH NOTES', 120, 174, 42)}
${type('Marginalia', 120, 420, mastheadSize)}
<path d="M120 504H1480M120 1920H1480" stroke="#141414" stroke-width="5"/>
${type('EDITION', 120, 2070, 44)}${type(details.number, 108, 2400, numberSize)}
${type(details.monthDay, 1480, 2180, dateSize, 'right')}${type(details.year, 1480, 2320, 100, 'right')}
</svg>`;
  // Four of the edition's own glyphs give each cover its visual identity.
  // All type is outlined from the bundled font, independent of host fonts.
  const composites = [];
  for (let i = 0; i < Math.min(4, edition.papers.length); i++) {
    const glyph = glyphs[edition.papers[i].fileName];
    if (!glyph) throw new Error('Missing cover glyph.');
    composites.push({ input: await sharp(glyph.png).resize(550, 550).png().toBuffer(), left: 180 + (i % 2) * 690, top: 650 + Math.floor(i / 2) * 620 });
  }
  const jpeg = await sharp(Buffer.from(svg)).composite(composites).jpeg({ quality: 92, chromaSubsampling: '4:4:4' }).toBuffer();
  return { jpeg, ...details, alt: `Marginalia. Edition ${details.number}. ${details.date}.` };
}
