'use client';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Markdown from './Markdown';

export default function PageEditor(p) {
  const router = useRouter();
  const [title, setTitle] = useState(p.title);
  const [body, setBody] = useState(p.body);
  const [editing, setEditing] = useState(false);
  const [tab, setTab] = useState('clean');
  const [status, setStatus] = useState('');
  const [published, setPublished] = useState(p.blog ? p.blog.status === 'published' : false);
  const dirty = useRef(false);
  const timer = useRef(null);
  const latest = useRef({ title, body });
  latest.current = { title, body };
  const api = `/api/pages/${p.slug}/${p.id}`;

  async function save() {
    setStatus('Saving…');
    try {
      const res = await fetch(api, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(latest.current) });
      if (res.status === 401) { window.location.href = '/login'; return; }
      setStatus(res.ok ? 'Saved' : 'Could not save');
      if (res.ok) { dirty.current = false; router.refresh(); }
    } catch { setStatus('Offline: not saved'); }
  }
  function touch() { dirty.current = true; setStatus('Editing…'); clearTimeout(timer.current); timer.current = setTimeout(save, 900); }

  useEffect(() => {
    const warn = (e) => { if (dirty.current) { e.preventDefault(); e.returnValue = ''; } };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, []);

  async function togglePublish() {
    if (dirty.current) await save();
    const next = !published;
    if (next && !window.confirm('Publish this post? Anyone with the link can read it at /blog/' + p.blog.slug)) return;
    const res = await fetch(api, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ publish: next }) });
    if (res.ok) { setPublished(next); setStatus(next ? 'Published' : 'Unpublished'); router.refresh(); }
  }
  async function remove() {
    if (!window.confirm('Delete this page for good? The text is erased from the server.')) return;
    const res = await fetch(api, { method: 'DELETE' });
    if (res.ok) { router.push('/'); router.refresh(); }
  }

  return (
    <div className="page">
      <textarea className="title" rows={1} value={title} placeholder="Untitled" aria-label="Title"
        onChange={(e) => { setTitle(e.target.value.replace(/\n/g, ' ')); touch(); e.target.style.height = 'auto'; e.target.style.height = e.target.scrollHeight + 'px'; }} />
      <dl className="props">
        <dt>Date</dt><dd>{p.date}</dd>
        {p.voice && (<><dt>Recorded</dt><dd>{p.created}{p.voice.duration ? ` · ${p.voice.duration}s` : ''} · from {p.voice.device}</dd>
          <dt>On watch</dt><dd>{p.voice.onWatch ? <span className="chip green">shown as a task</span> : <span className="chip gray">not linked</span>}</dd></>)}
        {p.blog && (<><dt>Status</dt><dd><span className={'chip ' + (published ? 'green' : 'gray')}>{published ? 'Published' : 'Draft'}</span>{published && <a href={`/blog/${p.blog.slug}`} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--blue)' }}>/blog/{p.blog.slug}</a>}</dd></>)}
        {p.tags.length > 0 && (<><dt>Tags</dt><dd>{p.tags.map((t) => <span key={t} className="chip gray">{t}</span>)}</dd></>)}
        <dt>Last change</dt><dd>{p.updated} <span style={{ color: 'var(--faint)' }}>by {p.by === 'device' ? 'Ventuno Q' : 'you'}</span></dd>
      </dl>
      <div className="actions">
        {p.blog && <button className="btn primary" onClick={togglePublish}>{published ? 'Unpublish' : 'Publish'}</button>}
        <button className="btn" onClick={() => setEditing(!editing)}>{editing ? 'Done' : 'Edit text'}</button>
        <button className="btn danger" onClick={remove}>Delete</button>
        <span style={{ marginLeft: 'auto', color: 'var(--mut)', fontSize: 13, alignSelf: 'center' }}>{status}</span>
      </div>
      {p.voice && p.bodyRaw && (
        <div className="tabs"><button className={'tab' + (tab === 'clean' ? ' on' : '')} onClick={() => setTab('clean')}>Cleaned</button>
          <button className={'tab' + (tab === 'raw' ? ' on' : '')} onClick={() => setTab('raw')}>Original transcript</button></div>
      )}
      {tab === 'raw' ? <div className="md"><p>{p.bodyRaw}</p></div> : editing ? (
        <textarea className="editor" value={body} autoFocus aria-label="Page text" spellCheck
          onChange={(e) => { setBody(e.target.value); touch(); e.target.style.height = 'auto'; e.target.style.height = Math.max(340, e.target.scrollHeight) + 'px'; }} />
      ) : (
        <div className="body" role="button" tabIndex={0} onClick={() => setEditing(true)} onKeyDown={(e) => { if (e.key === 'Enter') setEditing(true); }}>
          {body.trim() ? <Markdown source={body} /> : <div style={{ color: 'var(--faint)' }}>Click to write…</div>}
        </div>
      )}
    </div>
  );
}
