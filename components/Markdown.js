// Renders the tree from lib/markdown.js as React elements. There is no dangerouslySetInnerHTML anywhere.
import { parseMarkdown } from '../lib/markdown';

function Inline({ nodes }) {
  return nodes.map((n, i) => {
    if (n.t === 'text') return n.v;
    if (n.t === 'code') return <code key={i}>{n.v}</code>;
    if (n.t === 'strong') return <strong key={i}><Inline nodes={n.c} /></strong>;
    if (n.t === 'em') return <em key={i}><Inline nodes={n.c} /></em>;
    if (n.t === 'del') return <del key={i}><Inline nodes={n.c} /></del>;
    if (n.t === 'link') return <a key={i} href={n.href} target="_blank" rel="noopener noreferrer nofollow"><Inline nodes={n.c} /></a>;
    return null;
  });
}

export default function Markdown({ source }) {
  const blocks = parseMarkdown(source);
  return (
    <div className="md">
      {blocks.map((b, i) => {
        if (b.t === 'heading') { const H = 'h' + b.level; return <H key={i}><Inline nodes={b.c} /></H>; }
        if (b.t === 'p') return <p key={i}><Inline nodes={b.c} /></p>;
        if (b.t === 'quote') return <blockquote key={i}><Inline nodes={b.c} /></blockquote>;
        if (b.t === 'hr') return <hr key={i} />;
        if (b.t === 'codeblock') return <pre key={i}><code>{b.v}</code></pre>;
        if (b.t === 'list') {
          const L = b.ordered ? 'ol' : 'ul';
          return (<L key={i}>{b.items.map((it, j) => (
            <li key={j} className={it.checked === null ? undefined : 'task'}>
              {it.checked !== null && <input type="checkbox" checked={it.checked} readOnly />}<Inline nodes={it.c} />
            </li>))}</L>);
        }
        return null;
      })}
    </div>
  );
}
