import { createHash } from 'node:crypto';

export function deliveryKey(editionId, test = false, proof = '05') {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(editionId)) throw new Error('Invalid edition date.');
  if (test && !/^\d{2}$/.test(proof || '')) throw new Error('Invalid proof number.');
  return `${editionId}${test ? `-test-${proof}` : ''}`;
}

export function checkMailConfig(env) {
  if (!/^[^\s<>@]+@[^\s<>@]+$/.test(env.KINDLE_FROM || '') || !/^[a-z0-9._+-]+@(?:free\.)?kindle\.com$/i.test(env.KINDLE_TO || '') || !env.KINDLE_SMTP_PASSWORD?.trim()) {
    throw new Error('Set KINDLE_FROM, KINDLE_TO and KINDLE_SMTP_PASSWORD repository secrets.');
  }
}

// A durable claim is written BEFORE contacting SMTP. An interrupted/uncertain
// send stops retries, since an SMTP acknowledgement cannot prove device receipt.
export async function deliverOnce({ key, bytes, load, save, send, verify = async () => {}, now = () => new Date().toISOString() }) {
  const previous = await load(key);
  if (previous?.status === 'smtp-accepted') return { ...previous, skipped: true };
  if (previous) throw new Error('This delivery was started but not confirmed. Check Gmail Sent and Kindle before clearing its receipt; retrying could duplicate the book.');
  if (!bytes.length || bytes.length > 30_000_000) throw new Error('EPUB must be non-empty and under 30 MB.');
  await verify();
  const claim = { schemaVersion: 1, key, status: 'sending', sha256: createHash('sha256').update(bytes).digest('hex'), startedAt: now() };
  await save(key, claim);
  let accepted;
  try { accepted = await send(); }
  catch (error) {
    await save(key, { ...claim, status: 'uncertain', failedAt: now() });
    throw error;
  }
  const receipt = { ...claim, status: 'smtp-accepted', messageId: accepted.messageId, acceptedAt: now() };
  await save(key, receipt);
  return receipt;
}
