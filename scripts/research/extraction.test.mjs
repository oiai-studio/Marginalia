import test from 'node:test';
import assert from 'node:assert/strict';
import { extractSignals } from '../lib/extract.mjs';

const valid = () => ({ institutions: 'not reported', model_tested: 'not reported', participants: 'n/a', population: 'n/a',
  study_type: 'position-paper', task_setting: 'n/a', theme: 'supervision', secondary_themes: [], tags: ['delegation'],
  finding: 'The paper described a supervision interface.', notes: '' });

test('invalid vocabulary is re-extracted from the original paper once', async () => {
  const prompts = [];
  const responses = [{ ...valid(), theme: 'delegation' }, valid()];
  const result = await extractSignals('ORIGINAL FULL TEXT', { title: 'A paper' }, { callModel: async prompt => {
    prompts.push(prompt); return JSON.stringify(responses.shift());
  } });
  assert.equal(result.ok, true);
  assert.equal(prompts.length, 2);
  assert.match(prompts[1], /ORIGINAL FULL TEXT/);
  assert.match(prompts[1], /previous extraction failed validation/);
  assert.match(result.data.repairs.join(' '), /re-extracted/);
});

test('repeated vocabulary failure is rejected rather than guessed', async () => {
  let calls = 0;
  const result = await extractSignals('Full text', {}, { callModel: async () => { calls++; return JSON.stringify({ ...valid(), theme: 'delegation' }); } });
  assert.equal(calls, 2);
  assert.equal(result.ok, false);
});

test('an overlong finding still failing shortening is rejected before writing', async () => {
  let calls = 0;
  const finding = Array.from({ length: 45 }, () => 'word').join(' ');
  const result = await extractSignals('Full text', {}, { callModel: async () => {
    calls++; return JSON.stringify(calls === 1 ? { ...valid(), finding } : { finding });
  } });
  assert.equal(calls, 2);
  assert.equal(result.ok, false);
  assert.match(result.errors[0], /shortening retry/);
});
