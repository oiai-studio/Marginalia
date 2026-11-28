import { createHash } from 'node:crypto';
import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises';
import path from 'node:path';
import matter from 'gray-matter';
import { validWindow } from './ingest.mjs';

// Edition snapshots contain our summaries and signals, never paper full text.
export function buildEdition(report, entries, previous = null) {
  validWindow(report.search.window);
  const id = report.search.window.end.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(id)) throw new Error('Invalid edition date.');
  if (previous && (previous.id !== id || previous.window.start !== report.search.window.start || previous.window.end !== report.search.window.end)) {
    throw new Error('An edition cannot change its publication window.');
  }
  const papers = [...(previous?.papers || [])];
  const seen = new Set(papers.map(paper => paper.fileName));
  for (const entry of entries) {
    if (seen.has(entry.fileName)) continue;
    if (!/^\d{4}-[a-zA-Z0-9.-]+\.md$/.test(entry.fileName)) throw new Error('Invalid edition entry filename.');
    const { data } = matter(entry.markdown);
    if (data.status !== 'published' || !data.title || !data.url) throw new Error('Editions require published entry snapshots.');
    papers.push({ fileName: entry.fileName, title: data.title, url: data.url,
      arxivId: data.arxiv_id || null, doi: data.doi || null,
      sha256: createHash('sha256').update(entry.markdown).digest('hex'), markdown: entry.markdown });
    seen.add(entry.fileName);
  }
  // Reruns retain the published edition exactly if no papers were added.
  if (previous && papers.length === previous.papers.length) return previous;
  return {
    ...(previous?.editionNumber ? { editionNumber: previous.editionNumber } : {}),
    schemaVersion: 1, id, title: `Marginalia: ${id}`, window: report.search.window,
    createdAt: previous?.createdAt || report.completedAt, updatedAt: report.completedAt,
    model: report.search.model, digest: report.search.text, papers,
  };
}

export async function saveEdition(report, root) {
  const dir = path.join(root, 'data/editions');
  const id = report.search.window.end.slice(0, 10);
  const file = path.join(dir, `${id}.json`);
  const entries = [];
  for (const decision of report.decisions.filter(decision => decision.status === 'written')) {
    if (!/^\d{4}-[a-zA-Z0-9.-]+\.md$/.test(decision.fileName)) throw new Error('Invalid edition entry filename.');
    entries.push({ fileName: decision.fileName, markdown: await readFile(path.join(root, 'src/content/entries', decision.fileName), 'utf8') });
  }
  let previous = null;
  try { previous = JSON.parse(await readFile(file, 'utf8')); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
  const edition = buildEdition(report, entries, previous);
  await mkdir(dir, { recursive: true });
  if (edition.papers.length && !edition.editionNumber) {
    const existing = await Promise.all((await readdir(dir)).filter(name => /^\d{4}-\d{2}-\d{2}\.json$/.test(name)).map(async name => JSON.parse(await readFile(path.join(dir, name), 'utf8'))));
    edition.editionNumber = Math.max(0, ...existing.map(saved => saved.editionNumber || 0)) + 1;
  }
  await writeFile(file, JSON.stringify(edition, null, 2) + '\n');
  return edition;
}
