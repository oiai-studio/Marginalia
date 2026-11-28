import test from 'node:test';
import assert from 'node:assert/strict';
import { validateOverview } from './overview-validation.mjs';
import { writeOverview } from './overviews.mjs';

const paragraph = 'The team explored how designers could inspect an agent before delegating work. They built an interface around the decisions a person needed to make, examining the tension between providing useful control and adding more work.';

test('overviews remain a short single paragraph', () => {
  assert.equal(validateOverview(paragraph), paragraph);
  assert.throws(() => validateOverview('Too short.'), /25 to 80/);
  assert.throws(() => validateOverview(Array(81).fill('word').join(' ')), /25 to 80/);
  assert.throws(() => validateOverview(paragraph + '\n\n' + paragraph), /one paragraph/);
});

test('a failed overview gets one retry grounded in the original full text', async () => {
  const prompts = [];
  const result = await writeOverview('ORIGINAL PAPER FULL TEXT', { title: 'A paper', finding: 'Existing finding.' }, {
    callModel: async prompt => { prompts.push(prompt); return JSON.stringify({ overview: prompts.length === 1 ? 'Too short.' : paragraph }); },
  });
  assert.equal(result, paragraph);
  assert.equal(prompts.length, 2);
  assert.match(prompts[1], /ORIGINAL PAPER FULL TEXT/);
});
