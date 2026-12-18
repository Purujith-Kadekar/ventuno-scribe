// /api/v1/blog/<blog_YYYY-MM-DD or YYYY-MM-DD>   GET | DELETE
import { json, guardDevice } from '../../../../../lib/http';
import * as store from '../../../../../lib/store';
export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const pid = (id) => (id.startsWith('blog_') ? id : 'blog_' + id);

export async function GET(req, { params }) {
  const g = guardDevice(req); if (g) return g;
  const p = await store.getPage('blog', pid(params.id));
  if (!p) return json(404, { ok: false, error: 'not found' });
  return p.deleted ? json(410, { ok: false, deleted: true }) : json(200, { ok: true, page: p });
}

export async function DELETE(req, { params }) {
  const g = guardDevice(req); if (g) return g;
  const cur = await store.getPage('blog', pid(params.id));
  if (cur && !cur.deleted && cur.blog && cur.blog.status === 'published') return json(409, { ok: false, error: 'published posts are removed from the web app only' });
  const r = await store.deletePage('blog', pid(params.id), 'device');
  return r.status === 'notfound' ? json(404, { ok: false, error: 'not found' }) : json(200, { ok: true, status: r.status });
}
