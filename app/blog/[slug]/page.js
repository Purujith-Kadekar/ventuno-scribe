import Link from 'next/link';
import { notFound } from 'next/navigation';
import * as store from '../../../lib/store';
import Markdown from '../../../components/Markdown';
const V = require('../../../lib/validate');
export const dynamic = 'force-dynamic';

async function load(slug) {
  if (process.env.PUBLIC_BLOG_ENABLED === '0' || !V.validDate(slug)) return null;
  const p = await store.getPage('blog', 'blog_' + slug);
  return p && !p.deleted && p.blog && p.blog.status === 'published' ? p : null;
}

export async function generateMetadata({ params }) {
  const p = await load(params.slug);
  return { title: p ? p.title : 'Not found', robots: process.env.BLOG_NOINDEX === '0' ? undefined : { index: false, follow: false } };
}

export default async function Post({ params }) {
  const p = await load(params.slug);
  if (!p) notFound();
  return (
    <article className="pub">
      <Link href="/blog" style={{ color: 'var(--mut)', textDecoration: 'none', fontSize: 14 }}>← All posts</Link>
      <h1>{p.title}</h1><div className="meta">{p.date}</div>
      <Markdown source={p.body} />
    </article>
  );
}
