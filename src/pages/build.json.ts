// Public deployment provenance, used by the weekly publisher to verify rollout.
export function GET() {
  return new Response(JSON.stringify({ commit: process.env.VERCEL_GIT_COMMIT_SHA || 'local' }), {
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-cache' },
  });
}
