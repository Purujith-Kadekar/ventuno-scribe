// lib/store.js - pages for the two folders. One document per page, so a note is a "file".
//   collection scribe_voice  -> Voice notes     (doc id vn_<client_id>)
//   collection scribe_blog   -> Daily blog      (doc id blog_<YYYY-MM-DD>)
//   scribe_meta/auth         -> login failure counter
// Default is a local mock (memory + JSON file) with identical behaviour; set FIREBASE_SERVICE_ACCOUNT for Firestore.
const fs = require('fs');
const path = require('path');
const { getFirestoreDb, firestoreActive } = require('./firebase');
const V = require('./validate');
const T = require('./template');

const COLS = { voice: 'scribe_voice', blog: 'scribe_blog' };
const TOMBSTONE_MS = 30 * 24 * 3600 * 1000;
const MAX_BODY = 100000;
const TZ = process.env.APP_TIMEZONE || 'Asia/Kolkata';

// ---------------------------------------------------------------- mock backend
const MOCK_FILE = process.env.MOCK_STORE_FILE || path.join('/tmp', 'scribe-mock-store.json');
let mock = null;
function loadMock() {
  if (mock) return mock;
  try { mock = JSON.parse(fs.readFileSync(MOCK_FILE, 'utf8')); } catch { mock = {}; }
  for (const k of [...Object.values(COLS), 'scribe_meta']) mock[k] = mock[k] || {};
  return mock;
}
function saveMock() { try { fs.writeFileSync(MOCK_FILE, JSON.stringify(mock)); } catch { /* dev only */ } }

// one interface over both backends
const backend = {
  async get(col, id) {
    if (firestoreActive()) { const s = await getFirestoreDb().collection(col).doc(id).get(); return s.exists ? s.data() : null; }
    const d = loadMock()[col][id]; return d ? JSON.parse(JSON.stringify(d)) : null;
  },
  async set(col, id, doc) {
    if (firestoreActive()) { await getFirestoreDb().collection(col).doc(id).set(doc); return; }
    loadMock()[col][id] = JSON.parse(JSON.stringify(doc)); saveMock();
  },
  // read-modify-write; the callback may return undefined to leave the document untouched
  async update(col, id, fn) {
    if (firestoreActive()) {
      const db = getFirestoreDb(); const ref = db.collection(col).doc(id);
      return db.runTransaction(async (tx) => {
        const s = await tx.get(ref); const cur = s.exists ? s.data() : null;
        const r = fn(cur);
        if (r && r.doc) tx.set(ref, r.doc);
        return r;
      });
    }
    const cur = await this.get(col, id); const r = fn(cur);
    if (r && r.doc) await this.set(col, id, r.doc);
    return r;
  },
  async list(col, orderField, limit) {
    if (firestoreActive()) {
      const s = await getFirestoreDb().collection(col).orderBy(orderField, 'desc').limit(limit).get();
      return s.docs.map((d) => d.data());
    }
    return Object.values(loadMock()[col]).sort((a, b) => (b[orderField] || 0) - (a[orderField] || 0)).slice(0, limit).map((d) => JSON.parse(JSON.stringify(d)));
  },
  async changed(col, since, limit) {
    if (firestoreActive()) {
      const s = await getFirestoreDb().collection(col).where('updated_at', '>', since).orderBy('updated_at').limit(limit).get();
      return s.docs.map((d) => d.data());
    }
    return Object.values(loadMock()[col]).filter((d) => d.updated_at > since).sort((a, b) => a.updated_at - b.updated_at).slice(0, limit).map((d) => JSON.parse(JSON.stringify(d)));
  },
  async remove(col, id) {
    if (firestoreActive()) { await getFirestoreDb().collection(col).doc(id).delete(); return; }
    delete loadMock()[col][id]; saveMock();
  },
};

// ---------------------------------------------------------------- helpers
const now = () => Date.now();
const colOf = (folder) => COLS[folder] || null;
const folderOfSlug = (slug) => ({ 'voice-notes': 'voice', 'daily-blog': 'blog' }[slug] || null);
const slugOfFolder = (folder) => ({ voice: 'voice-notes', blog: 'daily-blog' }[folder]);

function firstWords(text, n) {
  const w = String(text || '').trim().split(/\s+/).filter(Boolean).slice(0, n).join(' ');
  return w ? w.charAt(0).toUpperCase() + w.slice(1) : 'Voice note';
}

function publicView(d) {
  if (!d) return null;
  return {
    id: d.id, folder: d.folder, title: d.title, body: d.body, body_raw: d.body_raw || '', date: d.date,
    created_at: d.created_at, updated_at: d.updated_at, by: d.by, web_edited: !!d.web_edited, deleted: !!d.deleted,
    tags: d.tags || [], voice: d.voice || null, blog: d.blog || null,
  };
}

function tombstone(d, by, t) {
  return { id: d.id, folder: d.folder, title: '', body: '', body_raw: '', date: d.date, created_at: d.created_at, updated_at: t, by,
    web_edited: false, deleted: true, deleted_at: t, tags: [],
    voice: d.voice ? { client_id: d.voice.client_id, task_id: d.voice.task_id || '', duration_s: 0, device: d.voice.device || '' } : null,
    blog: d.blog ? { status: 'draft', slug: d.blog.slug, published_at: 0, sections: {} } : null };
}

// ---------------------------------------------------------------- reads
async function getPage(folder, id) {
  const col = colOf(folder); if (!col) return null;
  return publicView(await backend.get(col, id));
}

async function listPages(folder, limit = 300) {
  const col = colOf(folder); if (!col) return [];
  const rows = await backend.list(col, folder === 'blog' ? 'date_key' : 'created_at', limit + 20);
  return rows.filter((d) => !d.deleted).slice(0, limit).map(publicView);
}

async function listPublished(limit = 100) {
  const rows = await listPages('blog', 400);
  return rows.filter((d) => d.blog && d.blog.status === 'published').slice(0, limit);
}

async function search(q, limit = 20) {
  const needle = String(q || '').toLowerCase().trim();
  if (needle.length < 2) return [];
  const hits = [];
  for (const folder of ['voice', 'blog']) {
    for (const p of await listPages(folder, 300)) {
      const hay = `${p.title}\n${p.body}\n${p.body_raw}`.toLowerCase();
      const at = hay.indexOf(needle);
      if (at >= 0) hits.push({ folder, slug: slugOfFolder(folder), id: p.id, title: p.title || '(untitled)', date: p.date,
        snippet: hay.slice(Math.max(0, at - 30), at + 90).replace(/\s+/g, ' ') });
    }
  }
  return hits.slice(0, limit);
}

// ---------------------------------------------------------------- voice notes
// input: { client_id, transcript, transcript_raw, title, date, recorded_at, duration_s, device, task_id, tags }
async function upsertVoice(input, by) {
  const clientId = String(input.client_id || '');
  if (!V.ID_RE.test(clientId)) return { status: 'invalid', error: 'client_id must be 1-40 letters, digits, - or _' };
  const text = V.cleanText(input.transcript, MAX_BODY);
  const raw = V.cleanText(input.transcript_raw, MAX_BODY);
  if (!text.trim() && !raw.trim()) return { status: 'invalid', error: 'transcript is empty' };
  if (input.task_id && !V.TASK_ID_RE.test(String(input.task_id))) return { status: 'invalid', error: 'task_id is not a Mnemosyne id' };
  const rec = V.parseTimeMs(input.recorded_at) || now();
  const date = V.validDate(input.date) ? input.date : V.localDate(rec, TZ);
  const id = 'vn_' + clientId, t = now();
  const r = await backend.update(COLS.voice, id, (cur) => {
    if (cur && cur.deleted) return { status: 'gone' };
    if (!cur) {
      const body = text.trim() ? text : raw;
      const doc = { id, folder: 'voice', title: V.cleanLine(input.title, 120) || firstWords(body, 7), body, body_raw: raw && raw !== body ? raw : '',
        date, date_key: date, created_at: rec, updated_at: t, by, web_edited: false, deleted: false, tags: V.cleanTags(input.tags),
        voice: { client_id: clientId, duration_s: Math.max(0, Math.min(3600, Number(input.duration_s) || 0)), device: V.cleanLine(input.device, 24) || 'watch',
                 task_id: input.task_id || '', recorded_at: rec }, blog: null };
      return { status: 'created', doc };
    }
    const next = JSON.parse(JSON.stringify(cur));
    if (!cur.web_edited) {                                  // never overwrite what you edited in the web app
      if (text.trim()) next.body = text;
      if (raw.trim() && raw !== next.body) next.body_raw = raw;
      if (input.title) next.title = V.cleanLine(input.title, 120) || next.title;
    }
    if (input.task_id) next.voice.task_id = input.task_id;
    if (input.tags) next.tags = Array.from(new Set([...(next.tags || []), ...V.cleanTags(input.tags)])).slice(0, 10);
    if (JSON.stringify(next) === JSON.stringify(cur)) return { status: 'unchanged', doc: null, cur };
    next.updated_at = t; next.by = by;
    return { status: 'updated', doc: next };
  });
  if (r.status === 'gone' || r.status === 'invalid') return { status: r.status };
  return { status: r.status, page: publicView(r.doc || r.cur || (await backend.get(COLS.voice, id))) };
}

// ---------------------------------------------------------------- daily blog
// input: { date, title, sections:{worked_on,got_done,learned,pending}, body, stats:{focused_h}, tags, publish }
async function upsertBlog(input, by, opts) {
  const o = opts || {};
  if (!V.validDate(input.date)) return { status: 'invalid', error: 'date must be a real YYYY-MM-DD' };
  const date = input.date, id = 'blog_' + date, t = now();
  let body = null;
  if (input.sections && typeof input.sections === 'object') {
    const s = {};
    for (const sec of T.SECTIONS) s[sec.key] = V.cleanText(input.sections[sec.key], 20000);
    body = T.renderBody(s, input.stats && Number.isFinite(Number(input.stats.focused_h)) ? { focused_h: Number(input.stats.focused_h) } : null);
  } else if (typeof input.body === 'string') body = V.cleanText(input.body, MAX_BODY);
  if (body === null) return { status: 'invalid', error: 'send sections or body' };
  const wantPublish = input.publish === true && o.allowDevicePublish === true;
  const r = await backend.update(COLS.blog, id, (cur) => {
    if (cur && cur.deleted) return { status: 'gone' };
    if (cur && cur.blog && cur.blog.status === 'published' && by === 'device') return { status: 'locked' };   // never silently change public text
    const next = cur ? JSON.parse(JSON.stringify(cur)) : { id, folder: 'blog', title: '', body: '', body_raw: '', date, date_key: date, created_at: t,
      by, web_edited: false, deleted: false, tags: [], voice: null, blog: { status: 'draft', slug: date, published_at: 0, sections: {} } };
    next.title = V.cleanLine(input.title, 140) || next.title || T.defaultTitle(date);
    next.body = body;
    if (input.tags) next.tags = V.cleanTags(input.tags);
    if (input.sections) next.blog.sections = input.sections && Object.fromEntries(T.SECTIONS.map((s) => [s.key, V.cleanText(input.sections[s.key], 20000)]));
    if (wantPublish) { next.blog.status = 'published'; next.blog.published_at = t; }
    if (cur && JSON.stringify(next) === JSON.stringify(cur)) return { status: 'unchanged', doc: null, cur };
    next.updated_at = t; next.by = by;
    return { status: cur ? 'updated' : 'created', doc: next };
  });
  if (r.status === 'gone' || r.status === 'locked') return { status: r.status };
  return { status: r.status, page: publicView(r.doc || r.cur) };
}

// ---------------------------------------------------------------- edit / delete
// patch: { title, body, tags, publish: true|false, task_id }   by: 'web' | 'device'
async function patchPage(folder, id, patch, by, opts) {
  const col = colOf(folder); if (!col) return { status: 'notfound' };
  const t = now();
  const r = await backend.update(col, id, (cur) => {
    if (!cur || cur.deleted) return { status: 'notfound' };
    const next = JSON.parse(JSON.stringify(cur));
    if (by === 'web') {
      if (typeof patch.title === 'string') next.title = V.cleanLine(patch.title, 140);
      if (typeof patch.body === 'string') next.body = V.cleanText(patch.body, MAX_BODY);
      if (typeof patch.body_raw === 'string' && folder === 'voice') next.body_raw = V.cleanText(patch.body_raw, MAX_BODY);
      if (Array.isArray(patch.tags)) next.tags = V.cleanTags(patch.tags);
      if (folder === 'blog' && typeof patch.publish === 'boolean') {
        next.blog.status = patch.publish ? 'published' : 'draft';
        if (patch.publish && !cur.blog.published_at) next.blog.published_at = t;
      }
      if (typeof patch.title === 'string' || typeof patch.body === 'string') next.web_edited = true;
    } else {
      if (folder === 'voice' && patch.task_id !== undefined) {
        if (patch.task_id && !V.TASK_ID_RE.test(String(patch.task_id))) return { status: 'invalid' };
        next.voice.task_id = patch.task_id || '';
      }
      if (Array.isArray(patch.tags)) next.tags = V.cleanTags(patch.tags);
      if (folder === 'blog' && patch.publish === true && opts && opts.allowDevicePublish) { next.blog.status = 'published'; if (!next.blog.published_at) next.blog.published_at = t; }
    }
    if (JSON.stringify(next) === JSON.stringify(cur)) return { status: 'unchanged', doc: null, cur };
    next.updated_at = t; next.by = by;
    return { status: 'updated', doc: next };
  });
  if (r.status === 'notfound' || r.status === 'invalid') return { status: r.status };
  return { status: r.status, page: publicView(r.doc || r.cur) };
}

// the content is erased; only a small tombstone stays so the Ventuno Q can learn about the deletion
async function deletePage(folder, id, by) {
  const col = colOf(folder); if (!col) return { status: 'notfound' };
  const t = now();
  const r = await backend.update(col, id, (cur) => {
    if (!cur) return { status: 'notfound' };
    if (cur.deleted) return { status: 'already' };
    return { status: 'deleted', doc: tombstone(cur, by, t), task_id: cur.voice ? cur.voice.task_id : '' };
  });
  purgeOldTombstones().catch(() => {});
  return { status: r.status, task_id: r.task_id || '' };
}

async function purgeOldTombstones() {
  const cutoff = now() - TOMBSTONE_MS;
  for (const folder of ['voice', 'blog']) {
    for (const d of await backend.changed(COLS[folder], 0, 200)) if (d.deleted && d.updated_at < cutoff) await backend.remove(COLS[folder], d.id);
  }
}

// ---------------------------------------------------------------- change feed for the Ventuno Q
async function changes(since, limit) {
  const lim = Math.max(1, Math.min(200, limit || 100));
  const rows = [];
  for (const folder of ['voice', 'blog']) rows.push(...(await backend.changed(COLS[folder], since, lim)));
  rows.sort((a, b) => a.updated_at - b.updated_at);
  return rows.slice(0, lim).map((d) => ({ folder: d.folder, id: d.id, title: d.title, date: d.date, deleted: !!d.deleted, by: d.by, updated_at: d.updated_at,
    task_id: d.voice ? d.voice.task_id || '' : '', status: d.blog ? d.blog.status : '' }));
}

// ---------------------------------------------------------------- login throttle (stateless serverless => stored)
const LOCK_WINDOW_MS = 10 * 60 * 1000, LOCK_MAX = 5;
async function loginLocked() {
  const d = (await backend.get('scribe_meta', 'auth')) || { fails: [] };
  return d.fails.filter((x) => x > now() - LOCK_WINDOW_MS).length >= LOCK_MAX;
}
async function loginFailed() {
  const d = (await backend.get('scribe_meta', 'auth')) || { fails: [] };
  await backend.set('scribe_meta', 'auth', { fails: [...d.fails.filter((x) => x > now() - LOCK_WINDOW_MS), now()] });
}
async function loginOk() { await backend.set('scribe_meta', 'auth', { fails: [] }); }

async function probe() {
  try {
    const active = firestoreActive();
    await backend.get('scribe_meta', 'auth');
    return { ok: true, mode: active ? 'firestore' : 'memory (mock)' };
  } catch (e) { return { ok: false, error: String((e && e.message) || e) }; }
}

module.exports = { getPage, listPages, listPublished, search, upsertVoice, upsertBlog, patchPage, deletePage, changes,
  loginLocked, loginFailed, loginOk, probe, folderOfSlug, slugOfFolder, firstWords, _backend: backend };
