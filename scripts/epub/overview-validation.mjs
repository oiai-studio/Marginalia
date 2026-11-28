import { wordCount } from '../lib/prose.mjs';

export function validateOverview(text) {
  if (typeof text !== 'string' || /\n\s*\n/.test(text)) throw new Error('The overview must be one paragraph.');
  const overview = text.replace(/\s+/g, ' ').trim();
  const words = wordCount(overview);
  if (words < 25 || words > 80) throw new Error('The overview must contain 25 to 80 words.');
  return overview;
}
