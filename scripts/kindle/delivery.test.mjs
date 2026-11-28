import test from 'node:test';
import assert from 'node:assert/strict';
import { checkMailConfig, deliverOnce, deliveryKey } from './delivery.mjs';

test('test and weekly editions have independent delivery identities', () => {
  assert.equal(deliveryKey('2026-11-28'), '2026-11-28');
  assert.equal(deliveryKey('2026-11-28', true), '2026-11-28-test-05');
  assert.notEqual(deliveryKey('2026-11-28', true, '04'), deliveryKey('2026-11-28', true, '05'));
  assert.throws(() => deliveryKey('../bad'), /date/);
});
test('mail configuration rejects missing credentials and non-Kindle recipients', () => {
  const config = { KINDLE_FROM: 'sender@gmail.com', KINDLE_TO: 'reader@kindle.com', KINDLE_SMTP_PASSWORD: 'app password' };
  checkMailConfig(config);
  assert.throws(() => checkMailConfig({ ...config, KINDLE_TO: 'reader@example.com' }), /repository secrets/);
  assert.throws(() => checkMailConfig({ ...config, KINDLE_SMTP_PASSWORD: '' }), /repository secrets/);
});
function harness() {
  let record = null; const events = [];
  return { events, get record() { return record; }, options: {
    key: '2026-11-28', bytes: Buffer.from('book'), load: async () => record,
    save: async (_key, value) => { events.push(value.status); record = value; },
    send: async () => { events.push('SMTP'); return { messageId: 'message-id' }; },
  } };
}
test('a durable claim precedes SMTP, and reruns skip accepted editions', async () => {
  const h = harness();
  await deliverOnce(h.options);
  assert.deepEqual(h.events, ['sending', 'SMTP', 'smtp-accepted']);
  assert.equal((await deliverOnce(h.options)).skipped, true);
  assert.equal(h.events.length, 3);
});
test('an unrecordable claim cannot send, and an uncertain SMTP result blocks retry', async () => {
  const h = harness();
  await assert.rejects(deliverOnce({ ...h.options, save: async () => { throw new Error('Push failed'); } }), /Push failed/);
  assert.deepEqual(h.events, []);
  await assert.rejects(deliverOnce({ ...h.options, send: async () => { throw new Error('Connection lost after DATA'); } }), /Connection lost/);
  assert.equal(h.record.status, 'uncertain');
  await assert.rejects(deliverOnce(h.options), /could duplicate/);
});
test('a failure persisting acceptance leaves a claim that blocks duplicate sends', async () => {
  const h = harness();
  await assert.rejects(deliverOnce({ ...h.options, save: async (key, value) => {
    if (value.status === 'smtp-accepted') throw new Error('Push failed after sending');
    await h.options.save(key, value);
  } }), /Push failed/);
  await assert.rejects(deliverOnce(h.options), /could duplicate/);
  assert.deepEqual(h.events, ['sending', 'SMTP']);
});

test('failed SMTP authentication does not reserve or send an edition', async () => {
  const h = harness();
  await assert.rejects(deliverOnce({ ...h.options, verify: async () => { throw new Error('Bad app password'); } }), /Bad app password/);
  assert.deepEqual(h.events, []);
  assert.equal(h.record, null);
});
