// POST /api/auth/login  { passcode, code? }  -> sets the session cookie
import { json, readJson } from '../../../../lib/http';
import * as store from '../../../../lib/store';
const A = require('../../../../lib/auth');

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function POST(req) {
  if (!A.sameOrigin(req)) return json(403, { ok: false, error: 'cross-site request refused' });
  if (!process.env.OWNER_PASSCODE_HASH || !A.secretOk(process.env.SESSION_SECRET)) {
    return json(503, { ok: false, error: 'login is not configured (OWNER_PASSCODE_HASH, SESSION_SECRET)' });
  }
  const body = await readJson(req, 2000);
  if (body.error) return json(400, { ok: false, error: body.error });
  try {
    if (await store.loginLocked()) return json(429, { ok: false, error: 'Too many attempts. Wait ten minutes.' });
    let ok = A.verifyPasscode(String(body.value.passcode || ''), process.env.OWNER_PASSCODE_HASH);
    if (process.env.OWNER_TOTP_SECRET) ok = A.verifyTotp(process.env.OWNER_TOTP_SECRET, body.value.code) && ok;
    if (!ok) { await store.loginFailed(); return json(401, { ok: false, error: 'Wrong passcode or code.' }); }
    await store.loginOk();
  } catch (e) { return json(500, { ok: false, error: 'login store unavailable' }); }
  const res = json(200, { ok: true });
  res.headers.append('Set-Cookie', A.cookieHeader(A.signSession(process.env.SESSION_SECRET), A.SESSION_MS / 1000));
  return res;
}
