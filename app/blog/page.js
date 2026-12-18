// Public: only posts you have published. Nothing else is reachable without logging in.
import Link from 'next/link';
import { notFound } from 'next/navigation';
import * as store from '../../lib/store';
const M = require('../../lib/markdown');
export const dynamic = 'force-dynamic';

export function generateMetadata() {
  return { title: 'Daily blog', robots: process.env.BLOG_NOINDEX === '0' ? undefined : { index: false, follow: false } };
}

export default async function BlogIndex() {
  if (process.env.PUBLIC_BLOG_ENABLED === '0') notFound();
  const posts = await store.listPublished(100);
  return (
    <div className="pub">
      <h1>Daily blog</h1><div className="meta">{posts.length} {posts.length === 1 ? 'post' : 'posts'}</div>
      <div className="pub-list">
        {posts.map((p) => (<Link key={p.id} href={`/blog/${p.blog.slug}`}><h2>{p.title}</h2><p>{M.plainText(p.body, 140)}</p></Link>))}
        {posts.length === 0 && <div className="empty">Nothing published yet.</div>}
      </div>
    </div>
  );
}
