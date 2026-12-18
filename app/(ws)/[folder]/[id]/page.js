import { notFound } from 'next/navigation';
import * as store from '../../../../lib/store';
import PageEditor from '../../../../components/PageEditor';
export const dynamic = 'force-dynamic';

const IST = 'Asia/Kolkata';
const when = (ms) => new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: IST }).format(new Date(ms));

export default async function PageView({ params }) {
  const folder = store.folderOfSlug(params.folder);
  if (!folder) notFound();
  const page = await store.getPage(folder, params.id);
  if (!page || page.deleted) notFound();
  const props = {
    slug: params.folder, id: page.id, folder, title: page.title, body: page.body, bodyRaw: page.body_raw, date: page.date,
    created: when(page.created_at), updated: when(page.updated_at), by: page.by, tags: page.tags,
    voice: page.voice ? { duration: Math.round(page.voice.duration_s), device: page.voice.device, onWatch: !!page.voice.task_id } : null,
    blog: page.blog ? { status: page.blog.status, slug: page.blog.slug } : null,
  };
  return <PageEditor {...props} />;
}
