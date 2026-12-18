// lib/validate.js - every value that enters the store goes through here.
const ID_RE = /^[A-Za-z0-9_-]{1,40}$/;
const TASK_ID_RE = /^[VL][0-9a-f]{1,11}$/;       // Mnemosyne ids
const TAG_RE = /^[a-z0-9-]{1,24}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function validDate(s) {
  if (typeof s !== 'string' || !DATE_RE.test(s)) return false;
  const y = +s.slice(0, 4), m = +s.slice(5, 7), d = +s.slice(8, 10);
  if (y < 2021 || y > 2099 || m < 1 || m > 12 || d < 1) return false;
  const dim = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  let max = dim[m - 1];
  if (m === 2 && ((y % 4 === 0 && y % 100 !== 0) || y % 400 === 0)) max = 29;
  return d <= max;
}

// printable text only: strip control characters except newline and tab
function cleanText(s, max) {
  return String(s == null ? '' : s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').slice(0, max);
}
const cleanLine = (s, max) => cleanText(s, max).replace(/[\r\n\t]+/g, ' ').trim();

function cleanTags(a) {
  if (!Array.isArray(a)) return [];
  const out = [];
  for (const t of a) {
    const v = String(t).toLowerCase().trim();
    if (TAG_RE.test(v) && !out.includes(v)) out.push(v);
    if (out.length >= 10) break;
  }
  return out;
}

function localDate(ms, tz) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: tz || 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(ms));
  const g = (t) => parts.find((p) => p.type === t).value;
  return `${g('year')}-${g('month')}-${g('day')}`;
}

function parseTimeMs(v) {
  if (v === undefined || v === null || v === '') return null;
  const ms = typeof v === 'number' ? v : Date.parse(String(v));
  return Number.isFinite(ms) && ms > 1.6e12 && ms < 4.2e12 ? Math.floor(ms) : null;
}

module.exports = { ID_RE, TASK_ID_RE, validDate, cleanText, cleanLine, cleanTags, localDate, parseTimeMs };
