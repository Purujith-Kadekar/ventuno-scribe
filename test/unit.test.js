const test = require('node:test');
const assert = require('node:assert/strict');
const os = require('os'), path = require('path'), fs = require('fs');

process.env.MOCK_STORE_FILE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'scribe-')), 'store.json');
delete process.env.VERCEL; delete process.env.FIREBASE_SERVICE_ACCOUNT;

const M = require('../lib/markdown');
const V = require('../lib/validate');
const T = require('../lib/template');
const A = require('../lib/auth');
const store = require('../lib/store');

test('markdown: unsafe links and html never become elements', () => {
  const tree = JSON.stringify(M.parseMarkdown('[x](javascript:alert(1)) [ok](https://example.com) <script>alert(1)</script> [m](mailto:a@b.co)'));
  assert.ok(!tree.includes('"href":"javascript'));
  assert.ok(tree.includes('"href":"https://example.com"') && tree.includes('"href":"mailto:a@b.co"'));
  assert.ok(!tree.includes('"t":"html"'));
});

test('markdown: blocks', () => {
  const t = M.parseMarkdown('# H\n\n- [x] done\n- [ ] todo\n\n1. a\n2. b\n\n> quote\n\n```js\ncode\n```\n\n---');
  assert.deepEqual(t.map((b) => b.t), ['heading', 'list', 'list', 'quote', 'codeblock', 'hr']);
  assert.equal(t[1].items[0].checked, true);
  assert.equal(t[1].items[1].checked, false);
});

test('validate', () => {
  assert.ok(V.validDate('2026-12-06') && V.validDate('2028-02-29'));
  assert.ok(!V.validDate('2026-02-29') && !V.validDate('2026-13-01') && !V.validDate('hello') && !V.validDate('2026-12-6'));
  assert.deepEqual(V.cleanTags(['Idea', 'bad tag!', 'idea', 'x'.repeat(40)]), ['idea']);
  assert.equal(V.cleanText('a\u0000b\u0007c\nd', 10), 'abc\nd');
  assert.equal(V.localDate(Date.UTC(2026, 11, 6, 20, 0), 'Asia/Kolkata'), '2026-12-07');   // 20:00 UTC is already the 7th in India
  assert.equal(V.parseTimeMs('2026-12-06T10:00:00+05:30'), Date.parse('2026-12-06T04:30:00Z'));
  assert.equal(V.parseTimeMs('nonsense'), null);
});

test('template renders every section and survives empty input', () => {
  const md = T.renderBody({ worked_on: 'Op amps', got_done: '', learned: 'Gain', pending: 'Quiz' }, { focused_h: 3.25 });
  for (const s of T.SECTIONS) assert.ok(md.includes('## ' + s.heading));
  assert.ok(md.includes('_Nothing recorded._'));
  assert.match(md, /Focused study time today: 3\.[23] h/);
  assert.equal(T.defaultTitle('2026-12-06'), 'Sunday 6 December 2026');
  assert.equal(T.defaultTitle('2028-02-29'), 'Tuesday 29 February 2028');
});

test('auth: passcode, totp, session', () => {
  const h = A.hashPasscode('correct horse battery');
  assert.ok(A.verifyPasscode('correct horse battery', h) && !A.verifyPasscode('wrong horse battery', h) && !A.verifyPasscode('x', 'garbage'));
  assert.throws(() => A.hashPasscode('short'));
  assert.equal(A.totpAt('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ', 59000), '287082');
  assert.ok(A.verifyTotp('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ', '287082', 59000) && !A.verifyTotp('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ', '000000', 59000));
  const secret = 's'.repeat(40), tok = A.signSession(secret, 60000);
  assert.ok(A.verifySession(secret, tok));
  assert.ok(!A.verifySession(secret, tok.slice(0, -2) + 'xx') && !A.verifySession('t'.repeat(40), tok) && !A.verifySession(secret, ''));
  assert.ok(!A.verifySession(secret, A.signSession(secret, -1000)), 'expired');
  assert.throws(() => A.signSession('short'));
});

test('store: voice notes are idempotent, never duplicate, never overwrite web edits', async () => {
  const input = { client_id: '1796310457', transcript: 'remind me to revise networks tomorrow morning', transcript_raw: 'remind me to revise networks tomorrow morning um', duration_s: 7.2, device: 'watch', recorded_at: '2026-12-06T10:00:00+05:30', tags: ['Watch'] };
  const a = await store.upsertVoice(input, 'device');
  assert.equal(a.status, 'created'); assert.equal(a.page.id, 'vn_1796310457'); assert.equal(a.page.title, 'Remind me to revise networks tomorrow morning');
  assert.equal((await store.upsertVoice(input, 'device')).status, 'unchanged');
  assert.equal((await store.listPages('voice')).length, 1);
  await store.patchPage('voice', a.page.id, { title: 'Networks plan', body: 'My edited text' }, 'web');
  const again = await store.upsertVoice({ ...input, transcript: 'DIFFERENT TEXT', task_id: 'V6639ad72cd0' }, 'device');
  assert.equal(again.page.body, 'My edited text'); assert.equal(again.page.title, 'Networks plan'); assert.equal(again.page.voice.task_id, 'V6639ad72cd0');
});

test('store: validation', async () => {
  assert.equal((await store.upsertVoice({ client_id: 'bad id!', transcript: 'x' }, 'device')).status, 'invalid');
  assert.equal((await store.upsertVoice({ client_id: 'ok1', transcript: '   ' }, 'device')).status, 'invalid');
  assert.equal((await store.upsertVoice({ client_id: 'ok2', transcript: 'x', task_id: 'nope' }, 'device')).status, 'invalid');
  assert.equal((await store.upsertBlog({ date: '2026-02-30', sections: {} }, 'device', {})).status, 'invalid');
  assert.equal((await store.upsertBlog({ date: '2026-12-06' }, 'device', {})).status, 'invalid');
});

test('store: delete erases the content and blocks resurrection', async () => {
  await store.upsertVoice({ client_id: 'gone1', transcript: 'secret thought', task_id: 'Vabc123' }, 'device');
  const r = await store.deletePage('voice', 'vn_gone1', 'web');
  assert.equal(r.status, 'deleted'); assert.equal(r.task_id, 'Vabc123');
  const raw = JSON.stringify(await store._backend.get('scribe_voice', 'vn_gone1'));
  assert.ok(!raw.includes('secret thought'));
  assert.equal((await store.upsertVoice({ client_id: 'gone1', transcript: 'secret thought' }, 'device')).status, 'gone');
  assert.ok(!(await store.listPages('voice')).some((p) => p.id === 'vn_gone1'));
  assert.equal((await store.deletePage('voice', 'vn_gone1', 'web')).status, 'already');
});

test('store: changes feed reports web edits and deletions with the stub task id', async () => {
  await store.upsertVoice({ client_id: 'feed1', transcript: 'hello world', task_id: 'Vfeed1' }, 'device');
  const t0 = Date.now() - 1;
  await new Promise((r) => setTimeout(r, 5));
  await store.deletePage('voice', 'vn_feed1', 'web');
  const items = await store.changes(t0, 50);
  const hit = items.find((i) => i.id === 'vn_feed1');
  assert.ok(hit && hit.deleted && hit.task_id === 'Vfeed1' && hit.by === 'web');
  assert.ok(!('body' in hit));
});

test('store: blog rules (draft by default, device cannot edit a published post, device publish is opt-in)', async () => {
  const sec = { worked_on: 'Amplifiers', got_done: 'Chapter 3', learned: 'Biasing', pending: 'Quiz prep' };
  const a = await store.upsertBlog({ date: '2026-12-06', sections: sec, publish: true }, 'device', { allowDevicePublish: false });
  assert.equal(a.status, 'created'); assert.equal(a.page.blog.status, 'draft');
  assert.ok(a.page.body.includes('## What I got done\n\nChapter 3'));
  const b = await store.upsertBlog({ date: '2026-12-06', sections: { ...sec, learned: 'More' } }, 'device', {});
  assert.equal(b.status, 'updated');
  await store.patchPage('blog', 'blog_2026-12-06', { publish: true }, 'web');
  assert.equal((await store.upsertBlog({ date: '2026-12-06', sections: sec }, 'device', {})).status, 'locked');
  assert.equal((await store.listPublished()).length, 1);
  await store.patchPage('blog', 'blog_2026-12-06', { publish: false }, 'web');
  assert.equal((await store.listPublished()).length, 0);
  const c = await store.upsertBlog({ date: '2026-12-07', sections: sec, publish: true }, 'device', { allowDevicePublish: true });
  assert.equal(c.page.blog.status, 'published');
});

test('store: search finds text in both folders', async () => {
  await store.upsertVoice({ client_id: 'srch1', transcript: 'the quick brown fox jumps' }, 'device');
  const r = await store.search('brown fox');
  assert.ok(r.some((x) => x.id === 'vn_srch1' && x.slug === 'voice-notes'));
  assert.deepEqual(await store.search('x'), []);
});

test('mock store is refused on Vercel unless explicitly allowed', async () => {
  process.env.VERCEL = '1';
  await assert.rejects(() => store.listPages('voice'), /refusing to use the temporary mock store/);
  delete process.env.VERCEL;
});
