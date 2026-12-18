// lib/auth.js - owner login (passcode + optional authenticator code), signed session cookie, device key.
// Rules: fail closed; never trust forwarded or Sec-Fetch headers for authorisation (Mnemosyne's same-origin
// shortcut can be forged by any non-browser client, so it is deliberately NOT used here).
const crypto = require('crypto');

const COOKIE = 'scribe_session';
const SESSION_MS = 12 * 3600 * 1000;
const b64u = (buf) => Buffer.from(buf).toString('base64url');

// ---------- passcode (scrypt) ----------
function hashPasscode(passcode) {
  if (String(passcode).length < 10) throw new Error('passcode must be at least 10 characters');
  const salt = crypto.randomBytes(16), N = 16384, r = 8, p = 1;
  const dk = crypto.scryptSync(passcode, salt, 32, { N, r, p });
  return ['scrypt', N, r, p, salt.toString('base64'), dk.toString('base64')].join('$');
}
function verifyPasscode(passcode, stored) {
  try {
    const [scheme, N, r, p, saltB64, dkB64] = String(stored || '').split('$');
    if (scheme !== 'scrypt') return false;
    const expect = Buffer.from(dkB64, 'base64');
    const dk = crypto.scryptSync(String(passcode), Buffer.from(saltB64, 'base64'), expect.length, { N: +N, r: +r, p: +p });
    return dk.length === expect.length && crypto.timingSafeEqual(dk, expect);
  } catch { return false; }
}

// ---------- TOTP (RFC 6238) ----------
function base32decode(s) {
  const alpha = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'; let bits = '';
  for (const c of String(s).toUpperCase().replace(/=+$/, '')) { const v = alpha.indexOf(c); if (v < 0) throw new Error('bad base32'); bits += v.toString(2).padStart(5, '0'); }
  const bytes = []; for (let i = 0; i + 8 <= bits.length; i += 8) bytes.push(parseInt(bits.slice(i, i + 8), 2));
  return Buffer.from(bytes);
}
function totpAt(secretB32, tMs) {
  const counter = Buffer.alloc(8); counter.writeBigUInt64BE(BigInt(Math.floor(tMs / 30000)));
  const h = crypto.createHmac('sha1', base32decode(secretB32)).update(counter).digest();
  const off = h[h.length - 1] & 0xf;
  return String((h.readUInt32BE(off) & 0x7fffffff) % 1000000).padStart(6, '0');
}
function verifyTotp(secretB32, code, tMs) {
  const t = tMs === undefined ? Date.now() : tMs, c = String(code || '').trim();
  return [-1, 0, 1].some((d) => { const a = Buffer.from(totpAt(secretB32, t + d * 30000)), b = Buffer.from(c); return a.length === b.length && crypto.timingSafeEqual(a, b); });
}

// ---------- session cookie: base64url(payload).base64url(hmac) ----------
function secretOk(secret) { return typeof secret === 'string' && secret.length >= 32; }
function signSession(secret, ttlMs) {
  if (!secretOk(secret)) throw new Error('SESSION_SECRET must be at least 32 characters');
  const payload = b64u(JSON.stringify({ exp: Date.now() + (ttlMs || SESSION_MS), n: crypto.randomBytes(8).toString('hex') }));
  return payload + '.' + b64u(crypto.createHmac('sha256', secret).update(payload).digest());
}
function verifySession(secret, token) {
  try {
    if (!secretOk(secret) || !token) return false;
    const [payload, sig] = String(token).split('.');
    const good = crypto.createHmac('sha256', secret).update(payload).digest();
    const got = Buffer.from(sig, 'base64url');
    if (got.length !== good.length || !crypto.timingSafeEqual(got, good)) return false;
    return JSON.parse(Buffer.from(payload, 'base64url').toString()).exp > Date.now();
  } catch { return false; }
}
function cookieHeader(token, maxAgeS) {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  return `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAgeS}${secure}`;
}
function cookieFromRequest(req) {
  const h = req.headers.get('cookie') || '';
  const m = h.split(/;\s*/).map((x) => x.split('=')).find(([k]) => k === COOKIE);
  return m ? m.slice(1).join('=') : '';
}
function sessionOk(req) { return verifySession(process.env.SESSION_SECRET, cookieFromRequest(req)); }

// A state-changing browser request must come from this site. Browsers always send Origin on these.
function sameOrigin(req) {
  const origin = req.headers.get('origin'), host = req.headers.get('host');
  if (!origin || !host) return false;
  try { return new URL(origin).host === host; } catch { return false; }
}

// ---------- device key (Ventuno Q) ----------
function deviceState(req) {
  const key = process.env.VENTUNO_API_KEY;
  if (!key || key.length < 32) return 'unconfigured';
  const auth = req.headers.get('authorization') || '';
  if (!/^bearer /i.test(auth)) return 'denied';
  const a = crypto.createHash('sha256').update(auth.slice(7).trim()).digest();
  const b = crypto.createHash('sha256').update(key).digest();
  return crypto.timingSafeEqual(a, b) ? 'ok' : 'denied';
}

module.exports = { COOKIE, SESSION_MS, hashPasscode, verifyPasscode, totpAt, verifyTotp, signSession, verifySession, cookieHeader,
  cookieFromRequest, sessionOk, sameOrigin, deviceState, secretOk };
