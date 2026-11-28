import { resolveRow } from '../import/resolve-row.mjs';
import { formatAuthors } from '../lib/write-entries.mjs';
import { processCandidate } from '../lib/process-candidate.mjs';
import { isDuplicate } from '../pipeline/dedupe.mjs';

export function identifierFromUrl(value) {
  try {
    const url = new URL(value);
    if (!['https:', 'http:'].includes(url.protocol)) return '';
    if (['arxiv.org', 'www.arxiv.org', 'export.arxiv.org'].includes(url.hostname)) {
      return url.pathname.match(/^\/(?:abs|html|pdf)\/(\d{4}\.\d{4,5})(?:v\d+)?(?:\.pdf)?\/?$/)?.[1] || '';
    }
    if (['doi.org', 'dx.doi.org', 'dl.acm.org'].includes(url.hostname)) {
      const doi = decodeURIComponent(url.pathname).replace(/^\/(?:doi\/(?:abs\/|full\/|pdf\/)?|)/, '');
      if (/^10\.\d{4,9}\/\S+$/.test(doi)) return doi.toLowerCase();
    }
  } catch { /* Unsupported or malformed URLs fall back to title resolution. */ }
  return '';
}

export function validWindow(window) {
  const start = Date.parse(window?.start);
  const end = Date.parse(window?.end);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end - start !== 7 * 86400000) {
    throw new Error('Research window must contain exactly seven days.');
  }
  return { start, end };
}

export function inWindow(published, window) {
  // Crossref can supply a year or month only. Never invent the missing day.
  if (typeof published !== 'string' || !/^\d{4}-\d{2}-\d{2}(?:T|$)/.test(published)) return false;
  const date = Date.parse(published);
  const { start, end } = validWindow(window);
  return Number.isFinite(date) && date >= start && date < end;
}

export async function ingestShortlist(papers, { window, known, dryRun = true, ceiling = 15,
  resolve = resolveRow, process = processCandidate, onProgress = console.log } = {}) {
  validWindow(window);
  if (!Number.isInteger(ceiling) || ceiling < 1 || ceiling > 40) throw new Error('Research ceiling must be an integer from 1 to 40.');
  const ids = { arxivIds: new Set(known.arxivIds), dois: new Set(known.dois), rejected: new Set(known.rejected) };
  const decisions = [];
  let accepted = 0;
  for (const paper of papers) {
    const decision = { title: paper.title, discoveryUrl: paper.url };
    try {
      onProgress(`Resolving: ${paper.title}`);
      const resolution = await resolve({ identifier: identifierFromUrl(paper.url), title: paper.title });
      if (resolution.status !== 'resolved') {
        decisions.push({ ...decision, status: 'unresolved', reason: 'No unambiguous registry match for the claimed title.' });
        continue;
      }
      const r = resolution.resolved;
      const candidate = {
        source: r.type === 'arxiv' ? 'arxiv' : 'crossref',
        arxivId: r.type === 'arxiv' ? r.id.replace(/v\d+$/, '') : undefined,
        doi: r.type === 'doi' ? r.id.toLowerCase() : undefined,
        title: r.title, published: r.published, url: r.url,
        authors: formatAuthors(r.authors), abstract: r.abstract,
        authorCount: r.authors?.length || undefined,
        venue: r.venue, venueType: r.venueType,
      };
      decision.candidate = candidate;
      if (!inWindow(r.published, window)) {
        decisions.push({ ...decision, status: 'outside-window', reason: 'Registry first-publication date is missing, imprecise or outside the search window.' });
        continue;
      }
      if (isDuplicate(candidate, ids)) {
        decisions.push({ ...decision, status: 'duplicate', reason: 'Already indexed, rejected or seen in this run.' });
        continue;
      }
      if (candidate.arxivId) ids.arxivIds.add(candidate.arxivId);
      if (candidate.doi) ids.dois.add(candidate.doi);
      if (accepted >= ceiling) {
        decisions.push({ ...decision, status: 'deferred', reason: 'Extraction ceiling reached; kept here for review.' });
        continue;
      }
      accepted++;
      if (dryRun) {
        decisions.push({ ...decision, status: 'ready', reason: 'Resolved and date-checked; no entry written in dry run.' });
        continue;
      }
      onProgress(`Extracting: ${candidate.title}`);
      const result = await process(candidate, 'pipeline', { status: 'published' });
      decisions.push({ ...decision, status: result.ok ? 'written' : 'failed', fileName: result.fileName,
        reason: result.ok ? 'Ready for automated validation and publication.' : result.errors.join('; '),
        repairs: result.extraction?.repairs, proposedTags: result.extraction?.proposedTags });
    } catch (error) {
      decisions.push({ ...decision, status: 'failed', reason: error.message });
    }
  }
  return decisions;
}

const escapeCell = value => String(value ?? '').replace(/\|/g, '\\|').replace(/[\r\n]/g, ' ');

export function ingestSummary(report) {
  const counts = {};
  for (const decision of report.decisions) counts[decision.status] = (counts[decision.status] || 0) + 1;
  return [
    '# Weekly research publication', '',
    `Window: ${report.search.window.start} inclusive to ${report.search.window.end} exclusive.`,
    `Model: ${report.search.model}. ${report.dryRun ? 'Dry run: no entries written.' : 'Valid entries publish automatically after the site build passes.'}`,
    `Outcomes: ${JSON.stringify(counts)}.`, '',
    '## Paper decisions', '',
    '| Paper | Result | Reason |', '|---|---|---|',
    ...report.decisions.map(d => `| ${escapeCell(d.title)} | ${d.status} | ${escapeCell(d.reason)} |`), '',
    'The search shortlist supplies selection. The old calibrated scoring filter is not applied again. Registry resolution, date checks, duplicate checks and extraction validation still apply.', '',
    '## Search digest', '', report.search.text, '',
    'The digest is model-written research guidance. Entry findings come from the existing full-text extraction step. The run report retains encountered sources, tool activity, and every decision.', '',
  ].join('\n');
}
