// POST /api/pages { folder: "daily-blog", date }  -> create (or open) a blog post for a date from the template
import { json, guardSession, readJson } from '../../../lib/http';
import * as store from '../../../lib/store';
const V = require('../../../lib/validate');
const T = require('../../../lib/template');
export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function POST(req) {
  const g = guardSession(req); if (g) return g;
  const b = await readJson(req, 5000); if (b.error) return json(400, { ok: false, error: b.error });
  if (store.folderOfSlug(b.value.folder) !== 'blog') return json(400, { ok: false, error: 'only daily-blog pages are created by hand' });
  const date = V.validDate(b.value.date) ? b.value.date : V.localDate(Date.now(), process.env.APP_TIMEZONE || 'Asia/Kolkata');
  const existing = await store.getPage('blog', 'blog_' + date);
  if (existing && !existing.deleted) return json(200, { ok: true, id: existing.id, existed: true });
  const r = await store.upsertBlog({ date, title: T.defaultTitle(date), sections: {} }, 'web', {});
  if (r.status === 'gone') return json(409, { ok: false, error: 'a post for this date was deleted' });
  return json(201, { ok: true, id: r.page.id });
}
