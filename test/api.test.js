// Runs the production build for real and talks to it over HTTP. Run `npm run build` first.
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('child_process');
const os = require('os'), path = require('path'), fs = require('fs');
const A = require('../lib/auth');

const PORT = 3900 + Math.floor(Math.random() * 90);
const BASE = `http://127.0.0.1:${PORT}`;
const HOST = `127.0.0.1:${PORT}`;
const PASS = 'correct horse battery';
const KEY = 'k'.repeat(48);
const SECRET = 's'.repeat(48);
let server, cookie = '';

const dev = { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' };
const web = () => ({ Cookie: cookie, Origin: BASE, 'Content-Type': 'application/json' });
const post = (p, body, h) => fetch(BASE + p, { method: 'POST', headers: h || dev, body: JSON.stringify(body), redirect: 'manual' });

test.before(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'scribe-api-'));
  server = spawn(process.execPath, [path.join(__dirname, '..', 'node_modules', 'next', 'dist', 'bin', 'next'), 'start', '-p', String(PORT), '-H', '127.0.0.1'], {
    cwd: path.join(__dirname, '..'),
    env: { ...process.env, NODE_ENV: 'production', SESSION_SECRET: SECRET, VENTUNO_API_KEY: KEY, OWNER_PASSCODE_HASH: A.hashPasscode(PASS),
      MOCK_STORE_FILE: path.join(dir, 'store.json'), VERCEL: '', FIREBASE_SERVICE_ACCOUNT: '', PUBLIC_BLOG_ENABLED: '1' },
    stdio: 'ignore',
  });
  for (let i = 0; i < 60; i++) { try { await fetch(BASE + '/login'); return; } catch { await new Promise((r) => setTimeout(r, 500)); } }
  throw new Error('server did not start');
});
test.after(() => { if (server) server.kill(); });

test('nothing private is reachable without a session', async () => {
  for (const p of ['/', '/voice-notes/vn_x', '/daily-blog/blog_2026-12-06']) {
    const r = await fetch(BASE + p, { redirect: 'manual' });
    assert.ok([302, 307].includes(r.status) && new URL(r.headers.get('location'), BASE).pathname === '/login', `${p} -> ${r.status}`);
  }
  assert.equal((await fetch(BASE + '/api/search?q=hello')).status, 401);
  assert.equal((await post('/api/pages', { folder: 'daily-blog' }, { 'Content-Type': 'application/json' })).status, 401);
  assert.equal((await fetch(BASE + '/api/pages/voice-notes/vn_x')).status, 401);
});

test('forged browser headers do not authenticate (unlike a same-origin shortcut)', async () => {
  const h = { 'Sec-Fetch-Site': 'same-origin', Origin: BASE, Host: HOST, 'Content-Type': 'application/json' };
  assert.equal((await post('/api/pages', { folder: 'daily-blog' }, h)).status, 401);
  assert.equal((await fetch(BASE + '/api/v1/health', { headers: { 'Sec-Fetch-Site': 'same-origin', Origin: BASE } })).status, 401);
});

test('device API needs the key; wrong, missing and look-alike keys are refused', async () => {
  for (const h of [{}, { Authorization: 'Bearer nope' }, { Authorization: `Bearer ${KEY}x` }, { Authorization: KEY }, { 'X-Api-Key': KEY }]) {
    assert.equal((await fetch(BASE + '/api/v1/health', { headers: h })).status, 401, JSON.stringify(h));
  }
  const ok = await fetch(BASE + '/api/v1/health', { headers: dev });
  assert.equal(ok.status, 200);
  const body = await ok.json();
  assert.equal(body.store.mode, 'memory (mock)'); assert.equal(body.device_publish, false);
});

test('a session cookie does not open the device API, and the device key does not open the owner API', async () => {
  const login = await post('/api/auth/login', { passcode: PASS }, { Origin: BASE, 'Content-Type': 'application/json' });
  assert.equal(login.status, 200);
  cookie = login.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
  const sc = login.headers.getSetCookie().join(' ').toLowerCase();
  assert.ok(sc.includes('httponly') && sc.includes('samesite=strict') && sc.includes('secure'));
  assert.equal((await fetch(BASE + '/api/v1/health', { headers: { Cookie: cookie } })).status, 401);
  assert.equal((await fetch(BASE + '/api/search?q=hello', { headers: { Authorization: `Bearer ${KEY}` } })).status, 401);
});

test('login refuses cross-site requests', async () => {
  assert.equal((await post('/api/auth/login', { passcode: PASS }, { Origin: 'https://evil.example', 'Content-Type': 'application/json' })).status, 403);
  assert.equal((await post('/api/auth/login', { passcode: PASS }, { 'Content-Type': 'application/json' })).status, 403);
});

test('voice notes: create, retry, link the watch stub, list', async () => {
  const note = { client_id: '1796310457', transcript: 'Remind me to revise networks tomorrow morning.', transcript_raw: 'remind me to revise networks tomorrow morning', duration_s: 6.5, device: 'watch', recorded_at: '2026-12-06T10:00:00+05:30', tags: ['watch'] };
  const a = await post('/api/v1/voice-notes', note); const ja = await a.json();
  assert.equal(a.status, 201); assert.equal(ja.id, 'vn_1796310457'); assert.match(ja.url, /\/voice-notes\/vn_1796310457$/);
  const b = await post('/api/v1/voice-notes', note); assert.equal(b.status, 200); assert.equal((await b.json()).status, 'unchanged');
  const link = await fetch(BASE + '/api/v1/voice-notes/1796310457', { method: 'PATCH', headers: dev, body: JSON.stringify({ task_id: 'V6639ad72cd0' }) });
  assert.equal(link.status, 200); assert.equal((await link.json()).page.voice.task_id, 'V6639ad72cd0');
  assert.equal((await fetch(BASE + '/api/v1/voice-notes/1796310457', { method: 'PATCH', headers: dev, body: JSON.stringify({ task_id: 'bogus' }) })).status, 400);
  const list = await (await fetch(BASE + '/api/v1/voice-notes', { headers: dev })).json();
  assert.equal(list.notes.length, 1); assert.equal(list.notes[0].task_id, 'V6639ad72cd0');
});

test('voice notes: bad input is rejected cleanly', async () => {
  assert.equal((await post('/api/v1/voice-notes', { client_id: '../etc', transcript: 'x' })).status, 400);
  assert.equal((await post('/api/v1/voice-notes', { client_id: 'c1', transcript: '' })).status, 400);
  assert.equal((await post('/api/v1/voice-notes', { client_id: 'c2', transcript: 'x'.repeat(400000) })).status, 400);
  const r = await fetch(BASE + '/api/v1/voice-notes', { method: 'POST', headers: dev, body: '{not json' }); assert.equal(r.status, 400);
  const arr = await fetch(BASE + '/api/v1/voice-notes', { method: 'POST', headers: dev, body: '[1]' }); assert.equal(arr.status, 400);
});

test('owner pages render, edits need a same-origin request, and a web edit is not overwritten by the board', async () => {
  const home = await fetch(BASE + '/', { headers: { Cookie: cookie } });
  assert.equal(home.status, 200); const html = await home.text(); assert.ok(html.includes('Scribe') && html.includes('Voice notes') && html.includes('Daily blog'));
  const page = await fetch(BASE + '/voice-notes/vn_1796310457', { headers: { Cookie: cookie } });
  assert.equal(page.status, 200); assert.ok((await page.text()).includes('Remind me to revise networks'));
  const url = '/api/pages/voice-notes/vn_1796310457';
  assert.equal((await fetch(BASE + url, { method: 'PATCH', headers: { Cookie: cookie, 'Content-Type': 'application/json' }, body: '{"title":"x"}' })).status, 403, 'no Origin');
  assert.equal((await fetch(BASE + url, { method: 'PATCH', headers: { Cookie: cookie, Origin: 'https://evil.example', 'Content-Type': 'application/json' }, body: '{"title":"x"}' })).status, 403, 'foreign Origin');
  const ok = await fetch(BASE + url, { method: 'PATCH', headers: web(), body: JSON.stringify({ title: 'Networks plan', body: 'My own words' }) });
  assert.equal(ok.status, 200);
  const again = await (await post('/api/v1/voice-notes', { client_id: '1796310457', transcript: 'BOARD TRIES TO OVERWRITE' })).json();
  assert.equal(again.page.body, 'My own words'); assert.equal(again.page.title, 'Networks plan');
});

test('search finds notes', async () => {
  const r = await (await fetch(BASE + '/api/search?q=own%20words', { headers: { Cookie: cookie } })).json();
  assert.ok(r.results.some((x) => x.id === 'vn_1796310457'));
});

test('deleting in the web app erases the text, tells the board, and blocks resurrection', async () => {
  await post('/api/v1/voice-notes', { client_id: 'del1', transcript: 'a private thought', task_id: 'Vde1' });
  const t0 = Date.now() - 1000;
  const del = await fetch(BASE + '/api/pages/voice-notes/vn_del1', { method: 'DELETE', headers: web() });
  assert.equal(del.status, 200);
  assert.equal((await fetch(BASE + '/voice-notes/vn_del1', { headers: { Cookie: cookie } })).status, 404);
  const feed = await (await fetch(BASE + `/api/v1/changes?since=${t0}`, { headers: dev })).json();
  const item = feed.items.find((i) => i.id === 'vn_del1');
  assert.ok(item && item.deleted === true && item.task_id === 'Vde1' && item.by === 'web' && !('body' in item));
  assert.equal((await post('/api/v1/voice-notes', { client_id: 'del1', transcript: 'a private thought' })).status, 410);
  assert.equal((await fetch(BASE + '/api/v1/voice-notes/del1', { headers: dev })).status, 410);
  const all = JSON.stringify(await (await fetch(BASE + '/api/v1/changes?since=0', { headers: dev })).json());
  assert.ok(!all.includes('a private thought'));
});

test('watch voice.delete reaches the web app as a deletion', async () => {
  await post('/api/v1/voice-notes', { client_id: 'wd1', transcript: 'delete me from the watch' });
  assert.equal((await fetch(BASE + '/api/v1/voice-notes/wd1', { method: 'DELETE', headers: dev })).status, 200);
  assert.equal((await fetch(BASE + '/voice-notes/vn_wd1', { headers: { Cookie: cookie } })).status, 404);
});

test('daily blog: template, draft, publish by owner only, lock, unpublish', async () => {
  const tpl = await (await fetch(BASE + '/api/v1/template?date=2026-12-06', { headers: dev })).json();
  assert.deepEqual(tpl.template.sections.map((s) => s.key), ['worked_on', 'got_done', 'learned', 'pending']);
  assert.equal(tpl.template.title, 'Sunday 6 December 2026');
  const sec = { worked_on: 'Amplifier design', got_done: 'Finished chapter 3', learned: 'Biasing matters', pending: 'Quiz revision' };
  const a = await post('/api/v1/blog', { date: '2026-12-06', sections: sec, stats: { focused_h: 3.5 }, publish: true });
  const ja = await a.json();
  assert.equal(a.status, 201); assert.equal(ja.published, false); assert.match(ja.note, /device publishing is off/);
  assert.equal((await fetch(BASE + '/blog/2026-12-06')).status, 404, 'draft is not public');
  assert.ok(!(await (await fetch(BASE + '/blog')).text()).includes('Amplifier'));
  const pub = await fetch(BASE + '/api/pages/daily-blog/blog_2026-12-06', { method: 'PATCH', headers: web(), body: JSON.stringify({ publish: true }) });
  assert.equal(pub.status, 200);
  const pubPage = await fetch(BASE + '/blog/2026-12-06');
  assert.equal(pubPage.status, 200); const ph = await pubPage.text();
  assert.ok(ph.includes('Sunday 6 December 2026') && ph.includes('Finished chapter 3') && ph.includes('noindex'));
  assert.ok((await (await fetch(BASE + '/blog')).text()).includes('Sunday 6 December 2026'));
  assert.equal((await post('/api/v1/blog', { date: '2026-12-06', sections: sec })).status, 409, 'published posts are locked against the board');
  assert.equal((await fetch(BASE + '/api/v1/blog/2026-12-06', { method: 'DELETE', headers: dev })).status, 409);
  await fetch(BASE + '/api/pages/daily-blog/blog_2026-12-06', { method: 'PATCH', headers: web(), body: JSON.stringify({ publish: false }) });
  assert.equal((await fetch(BASE + '/blog/2026-12-06')).status, 404);
});

test('public blog never renders script or javascript: links', async () => {
  await post('/api/v1/blog', { date: '2026-12-08', body: 'Hello <script>alert(1)</script> <img src=x onerror=alert(2)> [bad](javascript:alert(3)) [good](https://example.com)' });
  await fetch(BASE + '/api/pages/daily-blog/blog_2026-12-08', { method: 'PATCH', headers: web(), body: JSON.stringify({ publish: true }) });
  const html = await (await fetch(BASE + '/blog/2026-12-08')).text();
  assert.ok(!/<script>alert/.test(html) && !/<img src=x/.test(html) && !/href="javascript:/i.test(html));
  assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;') && html.includes('href="https://example.com"'));
});

test('a blog post for one date is created once; the web app can create one for today', async () => {
  const r = await fetch(BASE + '/api/pages', { method: 'POST', headers: web(), body: JSON.stringify({ folder: 'daily-blog', date: '2026-12-09' }) });
  assert.equal(r.status, 201); const id = (await r.json()).id; assert.equal(id, 'blog_2026-12-09');
  const again = await fetch(BASE + '/api/pages', { method: 'POST', headers: web(), body: JSON.stringify({ folder: 'daily-blog', date: '2026-12-09' }) });
  assert.equal(again.status, 200); assert.equal((await again.json()).existed, true);
  assert.equal((await fetch(BASE + '/daily-blog/' + id, { headers: { Cookie: cookie } })).status, 200);
});

test('security headers and a tampered session cookie', async () => {
  const r = await fetch(BASE + '/login');
  assert.equal(r.headers.get('x-frame-options'), 'DENY'); assert.equal(r.headers.get('x-content-type-options'), 'nosniff'); assert.equal(r.headers.get('referrer-policy'), 'no-referrer');
  assert.equal(r.headers.get('x-powered-by'), null);
  const bad = await fetch(BASE + '/', { headers: { Cookie: cookie.slice(0, -3) + 'abc' }, redirect: 'manual' });
  assert.ok([302, 307].includes(bad.status));
});

test('logout clears the cookie; repeated wrong passcodes lock login even for the right one', async () => {
  const out = await post('/api/auth/logout', {}, { Origin: BASE, 'Content-Type': 'application/json' });
  assert.ok(out.headers.getSetCookie().join(' ').includes('Max-Age=0'));
  for (let i = 0; i < 5; i++) assert.equal((await post('/api/auth/login', { passcode: 'wrong passcode ' + i }, { Origin: BASE, 'Content-Type': 'application/json' })).status, 401);
  assert.equal((await post('/api/auth/login', { passcode: PASS }, { Origin: BASE, 'Content-Type': 'application/json' })).status, 429);
});
