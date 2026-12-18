// /api/v1/voice-notes/<id or client_id>   GET | PATCH { task_id, tags } | DELETE (watch voice.delete)
import { json, guardDevice, readJson } from '../../../../../lib/http';
import * as store from '../../../../../lib/store';
export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const pid = (id) => (id.startsWith('vn_') ? id : 'vn_' + id);

export async function GET(req, { params }) {
  const g = guardDevice(req); if (g) return g;
  const p = await store.getPage('voice', pid(params.id));
  if (!p) return json(404, { ok: false, error: 'not found' });
  return p.deleted ? json(410, { ok: false, deleted: true }) : json(200, { ok: true, page: p });
}

export async function PATCH(req, { params }) {
  const g = guardDevice(req); if (g) return g;
  const b = await readJson(req); if (b.error) return json(400, { ok: false, error: b.error });
  const r = await store.patchPage('voice', pid(params.id), { task_id: b.value.task_id, tags: b.value.tags }, 'device', {});
  if (r.status === 'invalid') return json(400, { ok: false, error: 'task_id is not a Mnemosyne id' });
  return r.status === 'notfound' ? json(404, { ok: false, error: 'not found' }) : json(200, { ok: true, status: r.status, page: r.page });
}

export async function DELETE(req, { params }) {
  const g = guardDevice(req); if (g) return g;
  const r = await store.deletePage('voice', pid(params.id), 'device');
  return r.status === 'notfound' ? json(404, { ok: false, error: 'not found' }) : json(200, { ok: true, status: r.status, task_id: r.task_id });
}
