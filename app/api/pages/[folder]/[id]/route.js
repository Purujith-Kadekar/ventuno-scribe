// Owner (browser) access to one page. folder = voice-notes | daily-blog
import { json, guardSession, readJson } from '../../../../../lib/http';
import * as store from '../../../../../lib/store';
export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const folderOf = (p) => store.folderOfSlug(p.folder);

export async function GET(req, { params }) {
  const g = guardSession(req); if (g) return g;
  const f = folderOf(params); if (!f) return json(404, { ok: false, error: 'unknown folder' });
  const page = await store.getPage(f, params.id);
  return page && !page.deleted ? json(200, { ok: true, page }) : json(404, { ok: false, error: 'not found' });
}

export async function PATCH(req, { params }) {
  const g = guardSession(req); if (g) return g;
  const f = folderOf(params); if (!f) return json(404, { ok: false, error: 'unknown folder' });
  const b = await readJson(req); if (b.error) return json(400, { ok: false, error: b.error });
  const r = await store.patchPage(f, params.id, b.value, 'web', {});
  return r.status === 'notfound' ? json(404, { ok: false, error: 'not found' }) : json(200, { ok: true, status: r.status, page: r.page });
}

export async function DELETE(req, { params }) {
  const g = guardSession(req); if (g) return g;
  const f = folderOf(params); if (!f) return json(404, { ok: false, error: 'unknown folder' });
  const r = await store.deletePage(f, params.id, 'web');
  return r.status === 'notfound' ? json(404, { ok: false, error: 'not found' }) : json(200, { ok: true, status: r.status });
}
