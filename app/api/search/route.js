import { json, guardSession } from '../../../lib/http';
import * as store from '../../../lib/store';
export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(req) {
  const g = guardSession(req); if (g) return g;
  const q = new URL(req.url).searchParams.get('q') || '';
  return json(200, { ok: true, results: await store.search(q.slice(0, 80)) });
}
