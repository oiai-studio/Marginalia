#!/usr/bin/env node
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { runResearchSearch, shortlistFromDigest, DEFAULT_MODEL, DEFAULT_PROMPT } from './search.mjs';
import { ingestShortlist, ingestSummary } from './ingest.mjs';
import { loadKnownIds, loadRejectedIds } from '../pipeline/dedupe.mjs';
import { saveEdition } from './edition.mjs';
import { generateOverviews } from '../epub/overviews.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));

async function main() {
  const dryRun = process.env.RESEARCH_DRY_RUN !== '0';
  if (!process.env.AI_GATEWAY_API_KEY && !process.env.VERCEL_OIDC_TOKEN) throw new Error('Set AI_GATEWAY_API_KEY for discovery and Astra extraction.');
  const ceiling = Number(process.env.RESEARCH_MAX_PAPERS || 15);
  if (!Number.isInteger(ceiling) || ceiling < 1 || ceiling > 40) throw new Error('RESEARCH_MAX_PAPERS must be an integer from 1 to 40.');
  const outputDir = path.join(root, '.research-output');
  await mkdir(outputDir, { recursive: true });
  // Resume a previously completed search without paying for discovery again.
  const search = process.env.RESEARCH_INPUT
    ? JSON.parse(await readFile(process.env.RESEARCH_INPUT, 'utf8'))
    : await runResearchSearch({ model: process.env.RESEARCH_MODEL || DEFAULT_MODEL, prompt: process.env.RESEARCH_PROMPT || DEFAULT_PROMPT });
  if (typeof search.text !== 'string' || !search.text.trim()) throw new Error('No search digest to process.');
  await writeFile(path.join(outputDir, 'search.json'), JSON.stringify(search, null, 2));
  if (search.finishReason !== 'stop') throw new Error('Search did not finish normally. Inspect .research-output/search.json before retrying.');
  if (!search.activity?.some(call => call.tool === 'browserbase_search' && call.query)) throw new Error('Search has no live web-search activity.');
  if (search.activity.some(call => call.error)) throw new Error('Search tools reported failures. Inspect the saved search before processing.');
  console.log(`Processing ${search.model} search for ${search.window.start} to ${search.window.end}${dryRun ? ' (dry run)' : ''}.`);
  const papers = await shortlistFromDigest(search);
  const known = { ...await loadKnownIds(), rejected: await loadRejectedIds() };
  const decisions = await ingestShortlist(papers, { window: search.window, known, dryRun, ceiling });
  const report = { schemaVersion: 1, dryRun, completedAt: new Date().toISOString(), search, decisions };
  const summary = ingestSummary(report);
  await writeFile(path.join(outputDir, 'report.json'), JSON.stringify(report, null, 2));
  await writeFile(path.join(outputDir, 'summary.md'), summary);
  if (!dryRun) {
    const archiveDir = path.join(root, 'data/research-runs');
    await mkdir(archiveDir, { recursive: true });
    await writeFile(path.join(archiveDir, `${search.window.end.slice(0, 10)}.json`), JSON.stringify(report, null, 2));
  }
  console.log(decisions.map(d => `${d.status}: ${d.title}${d.status === 'failed' ? ` (${d.reason})` : ''}`).join('\n'));
  console.log('Report and publication summary saved in .research-output/.');
  // Preserve reports for partial failures; never make total processing failure look successful.
  if (papers.length && !decisions.some(d => ['ready', 'written', 'duplicate', 'outside-window'].includes(d.status))) {
    throw new Error('No shortlisted paper could be processed. Inspect the run report.');
  }
  if (!dryRun) {
    const edition = await saveEdition(report, root);
    if (edition.papers.length) await generateOverviews(edition.id, { allowPartial: true });
    console.log(`Edition ${edition.id}: ${edition.papers.length} paper snapshots saved for EPUB generation.`);
  }
}

main().catch(error => { console.error(`Research ingest failed: ${error.message}`); process.exitCode = 1; });
