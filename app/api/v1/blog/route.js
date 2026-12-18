// POST /api/v1/blog - create or update the daily post for a date (one post per date).
//   { date, title?, sections: { worked_on, got_done, learned, pending }, stats?: { focused_h }, tags?, publish? }
// Posts from the board arrive as DRAFTS. publish:true only works when ALLOW_DEVICE_PUBLISH=1 on the server.
// A post that is already published is locked against board edits (409).
import { json, guardDevice, readJson, allowPublish } from '../../../../lib/http';
import * as store from '../../../../lib/store';
export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function POST(req) {
  const g = guardDevice(req); if (g) return g;
  const b = await readJson(req); if (b.error) return json(400, { ok: false, error: b.error });
  const r = await store.upsertBlog(b.value, 'device', { allowDevicePublish: allowPublish() });
  if (r.status === 'invalid') return json(400, { ok: false, error: r.error });
  if (r.status === 'gone') return json(410, { ok: false, deleted: true, error: 'this post was deleted' });
  if (r.status === 'locked') return json(409, { ok: false, error: 'post is already published; edit it in the web app' });
  const note = b.value.publish === true && !allowPublish() ? 'publish ignored: device publishing is off' : undefined;
  return json(r.status === 'created' ? 201 : 200, { ok: true, status: r.status, id: r.page.id, url: `${new URL(req.url).origin}/daily-blog/${r.page.id}`,
    published: r.page.blog.status === 'published', note, page: r.page });
}

export async function GET(req) {
  const g = guardDevice(req); if (g) return g;
  const date = new URL(req.url).searchParams.get('date');
  if (date) {
    const p = await store.getPage('blog', 'blog_' + date);
    return p && !p.deleted ? json(200, { ok: true, page: p }) : json(404, { ok: false, error: 'not found' });
  }
  const pages = await store.listPages('blog', 60);
  return json(200, { ok: true, posts: pages.map((p) => ({ id: p.id, date: p.date, title: p.title, status: p.blog.status })) });
}
