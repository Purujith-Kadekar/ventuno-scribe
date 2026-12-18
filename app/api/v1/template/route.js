// GET /api/v1/template?date=YYYY-MM-DD - the daily blog template (sections the board must fill)
import { json, guardDevice } from '../../../../lib/http';
const V = require('../../../../lib/validate');
const T = require('../../../../lib/template');
export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(req) {
  const g = guardDevice(req); if (g) return g;
  const d = new URL(req.url).searchParams.get('date');
  const date = V.validDate(d) ? d : V.localDate(Date.now(), process.env.APP_TIMEZONE || 'Asia/Kolkata');
  return json(200, { ok: true, template: T.skeleton(date) });
}
