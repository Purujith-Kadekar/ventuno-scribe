// lib/http.js - small helpers shared by the route handlers.
const A = require('./auth');
const json = (status, body) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

// Device routes: returns a Response when the caller must stop, otherwise null.
function guardDevice(req) {
  const s = A.deviceState(req);
  if (s === 'ok') return null;
  if (s === 'unconfigured') return json(503, { ok: false, error: 'device API is not configured (VENTUNO_API_KEY)' });
  return json(401, { ok: false, error: 'unauthorized' });
}
// Owner routes (browser). State-changing methods must also be same-origin.
function guardSession(req) {
  if (!A.sessionOk(req)) return json(401, { ok: false, error: 'login required' });
  if (!['GET', 'HEAD'].includes(req.method) && !A.sameOrigin(req)) return json(403, { ok: false, error: 'cross-site request refused' });
  return null;
}
async function readJson(req, maxBytes) {
  const text = await req.text();
  if (text.length > (maxBytes || 300000)) return { error: 'body too large' };
  try { const v = JSON.parse(text || '{}'); return v && typeof v === 'object' && !Array.isArray(v) ? { value: v } : { error: 'JSON object expected' }; }
  catch { return { error: 'invalid JSON' }; }
}
const allowPublish = () => process.env.ALLOW_DEVICE_PUBLISH === '1';
module.exports = { json, guardDevice, guardSession, readJson, allowPublish };
