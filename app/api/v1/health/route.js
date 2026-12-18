// GET /api/v1/health  (device key) - confirms the key works and the store is reachable
import { json, guardDevice, allowPublish } from '../../../../lib/http';
import * as store from '../../../../lib/store';
export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(req) {
  const g = guardDevice(req); if (g) return g;
  const probe = await store.probe();
  return json(probe.ok ? 200 : 503, { ok: probe.ok, app: 'scribe-desk', time: new Date().toISOString(), store: probe, device_publish: allowPublish() });
}
