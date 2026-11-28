import { pathToFileURL } from 'node:url';

export async function waitForDeployment({ site, commit, timeoutMs = 480000, fetchImpl = fetch,
  pause = () => new Promise(resolve => setTimeout(resolve, 5000)) }) {
  const started = Date.now();
  do {
    try {
      const response = await fetchImpl(`${site.replace(/\/$/, '')}/build.json?commit=${encodeURIComponent(commit)}`, { cache: 'no-store', signal: AbortSignal.timeout(15000) });
      if (response.ok && (await response.json()).commit === commit) return;
    } catch { /* A previous deployment may still be serving, or the new build may be starting. */ }
    if (Date.now() - started >= timeoutMs) break;
    await pause();
  } while (Date.now() - started < timeoutMs);
  throw new Error('Vercel did not serve the publication commit before the deployment timeout.');
}

async function main() {
  const hook = process.env.VERCEL_DEPLOY_HOOK;
  const commit = process.env.PUBLISH_COMMIT;
  const site = process.env.MARGINALIA_SITE_URL || 'https://marginalia-oiai.vercel.app';
  if (!hook || !/^[a-f0-9]{40}$/.test(commit || '')) throw new Error('Configure VERCEL_DEPLOY_HOOK and a full PUBLISH_COMMIT.');
  const response = await fetch(hook, { method: 'POST', signal: AbortSignal.timeout(30000) });
  if (!response.ok) throw new Error(`Vercel deploy hook returned HTTP ${response.status}.`);
  await waitForDeployment({ site, commit });
  console.log(`Published ${commit} at ${site}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(() => { console.error('Vercel publication failed. Check the deploy-hook configuration, build logs and publication commit.'); process.exitCode = 1; });
}
