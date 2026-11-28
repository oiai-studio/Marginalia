import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import matter from 'gray-matter';
import { validateOverview } from '../../scripts/epub/overview-validation.mjs';

// Only editorial inputs matter here. Adding registry metadata such as the
// full author count does not invalidate an already reviewed introduction.
function context(data, body) {
  return { title: data.title, authors: data.authors, institutions: data.institutions,
    url: data.url, published: new Date(data.published).toISOString(),
    theme: data.theme, venue: data.venue, venue_type: data.venue_type,
    signals: data.signals, body: body.trim() };
}

export function createOverviewIndex(editions, supplements) {
  const index = new Map();
  const byId = new Map(editions.map(edition => [edition.id, edition]));
  for (const supplement of [...supplements].sort((a, b) => a.editionId.localeCompare(b.editionId))) {
    const edition = byId.get(supplement.editionId);
    if (!edition || edition.schemaVersion !== 1 || supplement.schemaVersion !== 1) continue;
    for (const snapshot of edition.papers) {
      const record = supplement.papers?.[snapshot.fileName];
      if (!record) continue;
      if (record.snapshotSha256 !== snapshot.sha256 || createHash('sha256').update(snapshot.markdown).digest('hex') !== snapshot.sha256) {
        throw new Error(`Stale overview snapshot: ${snapshot.fileName}`);
      }
      const { data, content } = matter(snapshot.markdown);
      if (record.sourceUrl !== snapshot.url || data.url !== snapshot.url) throw new Error(`Overview source mismatch: ${snapshot.fileName}`);
      index.set(snapshot.url, { context: context(data, content), overview: validateOverview(record.overview) });
    }
  }
  return index;
}

export function overviewForEntry(index, entry) {
  const record = index.get(entry.data.url);
  if (!record || entry.data.status !== 'published') return undefined;
  return isDeepStrictEqual(record.context, context(entry.data, entry.body || '')) ? record.overview : undefined;
}
