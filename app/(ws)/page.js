import Link from 'next/link';
import * as store from '../../lib/store';
export const dynamic = 'force-dynamic';

export default async function Home() {
  const [blog, voice] = await Promise.all([store.listPages('blog', 5), store.listPages('voice', 5)]);
  const nothing = blog.length === 0 && voice.length === 0;
  return (
    <div className="page">
      <div className="title" style={{ cursor: 'default' }}>Welcome back</div>
      {nothing && <div className="empty">Nothing here yet. Voice notes from your watch and daily posts from the Ventuno Q will appear in the sidebar.</div>}
      {voice.length > 0 && (<><h3 style={{ color: 'var(--mut)', fontSize: 14 }}>Latest voice notes</h3>
        {voice.map((p) => <Link key={p.id} className="sb-item" style={{ paddingLeft: 8 }} href={`/voice-notes/${p.id}`}><span className="t">{p.title}</span><span className="sb-date">{p.date}</span></Link>)}</>)}
      {blog.length > 0 && (<><h3 style={{ color: 'var(--mut)', fontSize: 14, marginTop: 24 }}>Latest daily posts</h3>
        {blog.map((p) => <Link key={p.id} className="sb-item" style={{ paddingLeft: 8 }} href={`/daily-blog/${p.id}`}><span className="t">{p.title}</span><span className="sb-date">{p.blog.status}</span></Link>)}</>)}
    </div>
  );
}
