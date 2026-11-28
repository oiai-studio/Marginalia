#!/usr/bin/env node
import { createHash } from 'node:crypto';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { buildEpub } from '../epub/build.mjs';
import { checkMailConfig, deliverOnce, deliveryKey } from './delivery.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' });
async function main() {
  const id = process.env.KINDLE_EDITION_ID;
  const test = process.env.KINDLE_TEST === 'true';
  const send = process.env.KINDLE_SEND === 'true';
  const proof = test ? '05' : null;
  const key = deliveryKey(id, test, proof);
  if (send) {
    checkMailConfig(process.env);
    if (process.env.GITHUB_ACTIONS !== 'true' || process.env.GITHUB_REF !== 'refs/heads/main') throw new Error('Sending runs from the main-branch GitHub workflow so receipts remain durable.');
  }
  const preparedFile = path.join(root, 'output/epub', `${id}${proof ? `-proof-${proof}` : ''}`, 'prepared.json');
  const book = send ? JSON.parse(await readFile(preparedFile, 'utf8')) : await buildEpub(id, { proof });
  if (!book) { console.log('No new papers this week; no EPUB to send.'); return; }
  if (process.env.GITHUB_OUTPUT) await writeFile(process.env.GITHUB_OUTPUT, `epub=${book.target}\n`, { flag: 'a' });
  if (!send) {
    const sha256 = createHash('sha256').update(await readFile(book.target)).digest('hex');
    await writeFile(preparedFile, JSON.stringify({ target: book.target, title: book.title, sha256 }) + '\n');
    console.log('Prepared only. No email sent.'); return;
  }
  // The workflow validates this same file with EPUBCheck before send mode.
  const checked = JSON.parse(await readFile(book.target.replace(/\.epub$/, '.epubcheck.json'), 'utf8'));
  if (checked.checker?.nFatal !== 0 || checked.checker?.nError !== 0 || checked.checker?.nWarning !== 0) throw new Error('EPUBCheck must pass without warnings before sending.');
  const bytes = await readFile(book.target);
  if (createHash('sha256').update(bytes).digest('hex') !== book.sha256) throw new Error('The prepared EPUB changed before sending.');
  const receiptDir = path.join(root, 'data/kindle-deliveries');
  const result = await deliverOnce({ key, bytes,
    verify: async () => execFileSync('python3', [path.join(root, 'scripts/kindle/smtp.py'), '--verify'], { env: process.env, stdio: ['ignore', 'pipe', 'pipe'] }),
    load: async name => { try { return JSON.parse(await readFile(path.join(receiptDir, `${name}.json`), 'utf8')); } catch (error) { if (error.code !== 'ENOENT') throw error; return null; } },
    save: async (name, receipt) => {
      await mkdir(receiptDir, { recursive: true });
      await writeFile(path.join(receiptDir, `${name}.json`), JSON.stringify(receipt, null, 2) + '\n');
      git('config', 'user.name', 'github-actions[bot]');
      git('config', 'user.email', '41898282+github-actions[bot]@users.noreply.github.com');
      git('add', '--', `data/kindle-deliveries/${name}.json`);
      git('commit', '-m', `Record Kindle delivery ${name}: ${receipt.status}`);
      git('push', 'origin', 'HEAD:main');
    },
    send: async () => JSON.parse(execFileSync('python3', [path.join(root, 'scripts/kindle/smtp.py'), book.target, book.title], { encoding: 'utf8', env: process.env, stdio: ['ignore', 'pipe', 'pipe'] })),
  });
  const summary = result.skipped ? 'Already accepted by SMTP; skipped duplicate send.' : 'Gmail accepted the EPUB for Kindle delivery. Device receipt still needs confirmation.';
  console.log(summary);
  if (process.env.GITHUB_STEP_SUMMARY) await writeFile(process.env.GITHUB_STEP_SUMMARY, `\n${summary}\n`, { flag: 'a' });
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
