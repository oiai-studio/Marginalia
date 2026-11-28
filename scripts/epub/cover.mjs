import { readFile } from 'node:fs/promises';
import opentype from 'opentype.js';
import sharp from 'sharp';

export function coverDetails(edition) {
  if (!Number.isInteger(edition.editionNumber) || edition.editionNumber < 1) throw new Error('A cover requires a saved positive edition number.');
  const closing = new Date(new Date(edition.window.end).getTime() - 86400000);
  const format = month => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month, year: 'numeric', timeZone: 'UTC' }).format(closing);
  return { number: String(edition.editionNumber), date: format('long'), shortDate: format('short') };
}

export async function editionCover(edition) {
  const details = coverDetails(edition);
  const bytes = await readFile(new URL('../../node_modules/@fontsource/arimo/files/arimo-latin-400-normal.woff', import.meta.url));
  const font = opentype.parse(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
  // Outline the bundled font so cloud and local builds use identical lettering.
  // Match Rob's 1000 × 1600 reference, scaled to the EPUB's 1600 × 2560 image.
  const type = (text, y, fill) => {
    const glyphs = [...text].map(character => font.charToGlyph(character));
    const advance = glyphs.reduce((sum, glyph) => sum + glyph.advanceWidth, 0) / font.unitsPerEm;
    const size = Math.min(205, 1312 / advance);
    let x = 144;
    return glyphs.map(glyph => {
      const path = glyph.getPath(x, y, size).toPathData(2);
      x += glyph.advanceWidth * size / font.unitsPerEm;
      return `<path d="${path}" fill="${fill}"/>`;
    }).join('');
  };
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="2560" viewBox="0 0 1600 2560">
<rect width="1600" height="2560" fill="#fff"/>
<rect y="890" width="1600" height="339" fill="#bfbfbf"/>
<rect y="1229" width="1600" height="1331" fill="#000"/>
${type(`Edition ${details.number}`, 760, '#000')}
${type(details.shortDate, 1152, '#000')}
${type('Marginalia', 1627, '#fff')}
</svg>`;
  const jpeg = await sharp(Buffer.from(svg)).jpeg({ quality: 95, chromaSubsampling: '4:4:4' }).toBuffer();
  return { jpeg, ...details, alt: `Marginalia. Edition ${details.number}. ${details.date}.` };
}
