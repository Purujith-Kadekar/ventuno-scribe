// GET /api/v1/changes?since=<ms>&limit=100
// What changed in the web app (edits, deletions) since the board last asked. Bodies are NOT included.
import { json, guardDevice } from '../../../../lib/http';
import * as store from '../../../../lib/store';
export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(req) {
  const g = guardDevice(req); if (g) return g;
  const q = new URL(req.url).searchParams;
  const since = Math.max(0, parseInt(q.get('since') || '0', 10) || 0);
  const items = await store.changes(since, parseInt(q.get('limit') || '100', 10));
  const cursor = items.length ? items[items.length - 1].updated_at : since;
  return json(200, { ok: true, cursor, items });
}
