import type { APIRoute } from 'astro';
import { getPublishedEntries } from '../../lib/entries';
import { glyphKey, glyphSvg } from '../../lib/paper-glyphs/index.mjs';

export async function getStaticPaths() {
  return (await getPublishedEntries()).map(entry => ({
    params: { key: glyphKey(entry.data) }, props: { data: entry.data },
  }));
}

export const GET: APIRoute = ({ props }) => new Response(glyphSvg(props.data), {
  headers: { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'public, max-age=31536000, immutable' },
});
