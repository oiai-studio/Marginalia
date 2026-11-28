import { createOverviewIndex, overviewForEntry } from './paper-overviews.mjs';
import type { Entry } from './entries';

// Eager build-time imports keep the website and EPUB on the same saved prose.
// New edition supplements become available on the next static build.
const editions = Object.values(import.meta.glob('../../data/editions/*.json', { eager: true, import: 'default' }));
const supplements = Object.values(import.meta.glob('../../data/edition-overviews/*.json', { eager: true, import: 'default' }));
const index = createOverviewIndex(editions, supplements);

export function getOverview(entry: Entry): string | undefined {
  return overviewForEntry(index, entry);
}
