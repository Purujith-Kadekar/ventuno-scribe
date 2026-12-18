'use client';
import { useState } from 'react';

export default function Login() {
  const [passcode, setPasscode] = useState('');
  const [code, setCode] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true); setErr('');
    try {
      const res = await fetch('/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ passcode, code }) });
      const data = await res.json().catch(() => ({}));
      if (res.ok) { window.location.href = '/'; return; }
      setErr(data.error || 'Login failed.');
    } catch { setErr('Network error.'); }
    setBusy(false);
  }

  return (
    <div className="center"><form className="card" onSubmit={submit}>
      <h1>Scribe</h1><p>Private workspace. Sign in to continue.</p>
      {err && <div className="err">{err}</div>}
      <input type="password" placeholder="Passcode" autoComplete="current-password" value={passcode} onChange={(e) => setPasscode(e.target.value)} autoFocus required />
      <input inputMode="numeric" placeholder="Authenticator code (if enabled)" autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value)} />
      <button className="btn primary" style={{ width: '100%' }} disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
    </form></div>
  );
}
