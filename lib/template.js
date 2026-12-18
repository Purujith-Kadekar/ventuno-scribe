// lib/template.js - the pre-built daily blog template. The Ventuno Q fetches it from /api/v1/template
// so the board and the web editor always agree on the sections.
const SECTIONS = [
  { key: 'worked_on', heading: 'What I worked on' },
  { key: 'got_done', heading: 'What I got done' },
  { key: 'learned', heading: 'What I learned' },
  { key: 'pending', heading: 'Still pending and next' },
];

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

// Built by hand so the title never depends on the ICU version of the server.
function longDate(date) {
  const d = new Date(date + 'T12:00:00Z');
  return `${DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

function defaultTitle(date) { return longDate(date); }

// sections: { worked_on, got_done, learned, pending } (strings, may be empty); stats: { focused_h } optional
function renderBody(sections, stats) {
  const s = sections || {};
  const out = [];
  for (const sec of SECTIONS) {
    const text = String(s[sec.key] || '').trim();
    out.push(`## ${sec.heading}\n\n${text || '_Nothing recorded._'}`);
  }
  if (stats && Number.isFinite(stats.focused_h)) out.push(`> Focused study time today: ${stats.focused_h.toFixed(1)} h`);
  return out.join('\n\n') + '\n';
}

function skeleton(date) {
  return { date, title: defaultTitle(date), sections: SECTIONS, markdown: renderBody({}, null) };
}

module.exports = { SECTIONS, defaultTitle, renderBody, skeleton, longDate };
