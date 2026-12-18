'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';

function Folder({ label, slug, icon, items, open, setOpen, onNew, pathname }) {
  return (
    <div>
      <button className="sb-label" onClick={() => setOpen(!open)} aria-expanded={open}>
        <span className={'chev' + (open ? ' open' : '')}>▶</span><span>{icon} {label}</span>
        <span className="sb-count">{items.length}</span>
        {onNew && <span role="button" tabIndex={0} className="sb-new" title="New page" onClick={(e) => { e.stopPropagation(); onNew(); }} onKeyDown={(e) => { if (e.key === 'Enter') { e.stopPropagation(); onNew(); } }}>+</span>}
      </button>
      {open && items.map((p) => {
        const href = `/${slug}/${p.id}`;
        return (
          <Link key={p.id} href={href} className={'sb-item' + (pathname === href ? ' active' : '')}>
            <span className="t">{p.title || 'Untitled'}</span>
            {p.published && <span className="dot" title="Published" />}
            <span className="sb-date">{p.short}</span>
          </Link>
        );
      })}
      {open && items.length === 0 && <div className="sb-item" style={{ color: 'var(--faint)' }}>Empty</div>}
    </div>
  );
}

export default function Sidebar({ blog, voice, plannerUrl, mobileOpen, closeMobile }) {
  const pathname = usePathname();
  const router = useRouter();
  const [openBlog, setOpenBlog] = useState(true);
  const [openVoice, setOpenVoice] = useState(true);
  const [q, setQ] = useState('');
  const [results, setResults] = useState(null);
  const timer = useRef(null);

  useEffect(() => { closeMobile && closeMobile(); }, [pathname]);   // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    clearTimeout(timer.current);
    if (q.trim().length < 2) { setResults(null); return undefined; }
    timer.current = setTimeout(async () => {
      try { const r = await fetch('/api/search?q=' + encodeURIComponent(q.trim())); const d = await r.json(); setResults(d.results || []); } catch { setResults([]); }
    }, 250);
    return () => clearTimeout(timer.current);
  }, [q]);

  async function newPost() {
    const res = await fetch('/api/pages', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ folder: 'daily-blog' }) });
    const d = await res.json();
    if (d.id) { router.push(`/daily-blog/${d.id}`); router.refresh(); }
  }

  async function logout() {
    await fetch('/api/auth/logout', { method: 'POST' });
    window.location.href = '/login';
  }

  return (
    <aside className={'sidebar' + (mobileOpen ? ' open' : '')}>
      <div className="sb-head"><span className="logo" />Scribe</div>
      <div className="sb-search"><input placeholder="Search…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search" /></div>
      <div className="sb-scroll">
        {results ? (
          <div className="results">
            {results.length === 0 && <div className="sb-item" style={{ paddingLeft: 10, color: 'var(--faint)' }}>No matches</div>}
            {results.map((r) => (<Link key={r.slug + r.id} href={`/${r.slug}/${r.id}`} className="result" onClick={() => setQ('')}>{r.title}<small>{r.snippet}</small></Link>))}
          </div>
        ) : (<>
          <Folder label="Daily blog" slug="daily-blog" icon="📝" items={blog} open={openBlog} setOpen={setOpenBlog} onNew={newPost} pathname={pathname} />
          <Folder label="Voice notes" slug="voice-notes" icon="🎙️" items={voice} open={openVoice} setOpen={setOpenVoice} pathname={pathname} />
        </>)}
      </div>
      <div className="sb-foot">
        {plannerUrl && <a className="linkbtn" href={plannerUrl} target="_blank" rel="noopener noreferrer">Planner ↗</a>}
        <a className="linkbtn" href="/blog" target="_blank" rel="noopener noreferrer">Public blog ↗</a>
        <button className="linkbtn" onClick={logout}>Log out</button>
      </div>
    </aside>
  );
}
