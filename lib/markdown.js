// lib/markdown.js - a small, safe Markdown parser. It returns a tree; components/Markdown.js turns the
// tree into React elements, so nothing is ever injected as raw HTML.
function safeHref(href) {
  const h = String(href || '').trim();
  return /^(https?:|mailto:)/i.test(h) ? h : null;
}

function parseInline(text) {
  const out = [];
  let i = 0, buf = '';
  const flush = () => { if (buf) { out.push({ t: 'text', v: buf }); buf = ''; } };
  while (i < text.length) {
    const rest = text.slice(i);
    let m;
    if ((m = /^`([^`\n]+)`/.exec(rest))) { flush(); out.push({ t: 'code', v: m[1] }); i += m[0].length; continue; }
    if ((m = /^\*\*([^\n]+?)\*\*/.exec(rest)) || (m = /^__([^\n]+?)__/.exec(rest))) { flush(); out.push({ t: 'strong', c: parseInline(m[1]) }); i += m[0].length; continue; }
    if ((m = /^~~([^\n]+?)~~/.exec(rest))) { flush(); out.push({ t: 'del', c: parseInline(m[1]) }); i += m[0].length; continue; }
    if ((m = /^\*([^*\n]+?)\*/.exec(rest)) || (m = /^_([^_\n]+?)_(?![A-Za-z0-9])/.exec(rest))) { flush(); out.push({ t: 'em', c: parseInline(m[1]) }); i += m[0].length; continue; }
    if ((m = /^\[([^\]\n]+)\]\(([^)\s]+)\)/.exec(rest))) {
      const href = safeHref(m[2]);
      flush();
      out.push(href ? { t: 'link', href, c: parseInline(m[1]) } : { t: 'text', v: m[1] });   // unsafe scheme: keep the label only
      i += m[0].length; continue;
    }
    buf += text[i]; i++;
  }
  flush();
  return out;
}

function parseMarkdown(src) {
  const lines = String(src || '').replace(/\r\n/g, '\n').split('\n');
  const blocks = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) { i++; continue; }
    let m;
    if ((m = /^```(\w*)\s*$/.exec(line))) {
      const code = []; i++;
      while (i < lines.length && !/^```\s*$/.test(lines[i])) code.push(lines[i++]);
      i++;
      blocks.push({ t: 'codeblock', lang: m[1], v: code.join('\n') });
      continue;
    }
    if ((m = /^(#{1,3})\s+(.*)$/.exec(line))) { blocks.push({ t: 'heading', level: m[1].length, c: parseInline(m[2]) }); i++; continue; }
    if (/^(-{3,}|\*{3,})\s*$/.test(line)) { blocks.push({ t: 'hr' }); i++; continue; }
    if (/^>\s?/.test(line)) {
      const q = [];
      while (i < lines.length && /^>\s?/.test(lines[i])) q.push(lines[i++].replace(/^>\s?/, ''));
      blocks.push({ t: 'quote', c: parseInline(q.join(' ')) });
      continue;
    }
    if (/^\s*([-*])\s+/.test(line) || /^\s*\d+\.\s+/.test(line)) {
      const ordered = /^\s*\d+\.\s+/.test(line);
      const items = [];
      while (i < lines.length && (ordered ? /^\s*\d+\.\s+/.test(lines[i]) : /^\s*([-*])\s+/.test(lines[i]))) {
        let text = lines[i].replace(ordered ? /^\s*\d+\.\s+/ : /^\s*[-*]\s+/, '');
        let checked = null;
        const cb = /^\[( |x|X)\]\s+(.*)$/.exec(text);
        if (cb && !ordered) { checked = cb[1].toLowerCase() === 'x'; text = cb[2]; }
        items.push({ checked, c: parseInline(text) });
        i++;
      }
      blocks.push({ t: 'list', ordered, items });
      continue;
    }
    const para = [];
    while (i < lines.length && lines[i].trim() && !/^(#{1,3}\s|```|>\s?|\s*[-*]\s+|\s*\d+\.\s+|-{3,}\s*$)/.test(lines[i])) para.push(lines[i++]);
    blocks.push({ t: 'p', c: parseInline(para.join('\n')) });
  }
  return blocks;
}

function plainText(src, max) {
  const s = String(src || '').replace(/```[\s\S]*?```/g, ' ').replace(/[#>*_`~\[\]()-]/g, ' ').replace(/\s+/g, ' ').trim();
  return s.slice(0, max || 160);
}

module.exports = { parseMarkdown, parseInline, safeHref, plainText };
