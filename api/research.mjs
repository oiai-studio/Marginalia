import { createHash, timingSafeEqual } from 'node:crypto';
import { getModels } from '../scripts/research/core.mjs';
import { runResearchSearch } from '../scripts/research/search.mjs';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  const reply = (status, value) => res.status(status).json(value);
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return reply(405, { error: 'Use POST.' });
  }
  const expected = process.env.MARGINALIA_RESEARCH_PASSWORD;
  if (!expected) return reply(503, { error: 'Set MARGINALIA_RESEARCH_PASSWORD on the server first.' });
  const hash = value => createHash('sha256').update(value).digest();
  const supplied = req.headers.authorization?.replace(/^Bearer /, '') || '';
  if (!timingSafeEqual(hash(expected), hash(supplied))) return reply(401, { error: 'Incorrect research password.' });
  let body;
  try {
    body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
    if (!body || typeof body !== 'object') throw new Error();
  } catch {
    return reply(400, { error: 'Send a JSON request.' });
  }
  try {
    const models = await getModels();
    if (body.action === 'models') return reply(200, { models, defaultModel: 'openai/gpt-6.2-astra' });
    if (body.action !== 'search') return reply(400, { error: 'Unknown action.' });
    if (typeof body.prompt !== 'string' || !body.prompt.trim() || body.prompt.length > 12000) {
      return reply(400, { error: 'Enter a prompt between 1 and 12,000 characters.' });
    }
    if (!models.some(model => model.id === body.model)) return reply(400, { error: 'Choose a tool-capable model from the current catalogue.' });
    return reply(200, await runResearchSearch({ model: body.model, prompt: body.prompt }));
  } catch (error) {
    // Never return provider request bodies, tokens, or raw tool errors to the client.
    const timeout = error?.name === 'TimeoutError' || error?.name === 'AbortError';
    console.error('Research request failed', { name: error?.name, statusCode: error?.statusCode });
    return reply(timeout ? 504 : 502, { error: timeout
      ? 'The search reached its time limit. Try a narrower prompt or another model.'
      : 'Gateway request failed. Check Vercel logs, Gateway access and credits, or try another model.' });
  }
}
