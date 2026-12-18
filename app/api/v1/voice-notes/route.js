// POST /api/v1/voice-notes  - create or update a voice note (idempotent on client_id; retries never duplicate)
// GET  /api/v1/voice-notes?limit=50
import { json, guardDevice, readJson } from '../../../../lib/http';
import * as store from '../../../../lib/store';
export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const url = (req, p) => `${new URL(req.url).origin}/voice-notes/${p.id}`;

export async function POST(req) {
  const g = guardDevice(req); if (g) return g;
  const b = await readJson(req); if (b.error) return json(400, { ok: false, error: b.error });
  const r = await store.upsertVoice(b.value, 'device');
  if (r.status === 'invalid') return json(400, { ok: false, error: r.error });
  if (r.status === 'gone') return json(410, { ok: false, deleted: true, error: 'this note was deleted; it will not be recreated' });
  return json(r.status === 'created' ? 201 : 200, { ok: true, status: r.status, id: r.page.id, url: url(req, r.page), page: r.page });
}

export async function GET(req) {
  const g = guardDevice(req); if (g) return g;
  const limit = Math.min(200, Math.max(1, parseInt(new URL(req.url).searchParams.get('limit') || '50', 10) || 50));
  const pages = await store.listPages('voice', limit);
  return json(200, { ok: true, notes: pages.map((p) => ({ id: p.id, title: p.title, date: p.date, created_at: p.created_at, task_id: p.voice ? p.voice.task_id : '', web_edited: p.web_edited })) });
}
