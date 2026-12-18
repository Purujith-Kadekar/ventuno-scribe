import { json } from '../../../../lib/http';
const A = require('../../../../lib/auth');
export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function POST(req) {
  if (!A.sameOrigin(req)) return json(403, { ok: false, error: 'cross-site request refused' });
  const res = json(200, { ok: true });
  res.headers.append('Set-Cookie', A.cookieHeader('', 0));
  return res;
}
