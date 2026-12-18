// Everything needs a valid session cookie except: the login page and endpoint, the public blog, and /api/v1
// (which has its own device-key check). If SESSION_SECRET is missing or short, nothing private is served.
import { NextResponse } from 'next/server';

const COOKIE = 'scribe_session';
const enc = new TextEncoder();

function fromB64u(s) {
  const b = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4));
  return Uint8Array.from(b, (c) => c.charCodeAt(0));
}

async function validSession(token, secret) {
  try {
    if (!token || !secret || secret.length < 32) return false;
    const [payload, sig] = token.split('.');
    const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
    if (!(await crypto.subtle.verify('HMAC', key, fromB64u(sig), enc.encode(payload)))) return false;
    return JSON.parse(new TextDecoder().decode(fromB64u(payload))).exp > Date.now();
  } catch { return false; }
}

export async function middleware(req) {
  const { pathname } = req.nextUrl;
  const open = pathname === '/login' || pathname === '/api/auth/login' || pathname === '/api/auth/logout' || pathname === '/blog' || pathname.startsWith('/blog/')
    || pathname.startsWith('/api/v1/') || pathname === '/favicon.ico' || pathname === '/icon.svg';
  if (open) return NextResponse.next();
  const ok = await validSession(req.cookies.get(COOKIE)?.value, process.env.SESSION_SECRET);
  if (ok) return NextResponse.next();
  if (pathname.startsWith('/api/')) return NextResponse.json({ ok: false, error: 'login required' }, { status: 401 });
  const url = req.nextUrl.clone();
  url.pathname = '/login'; url.search = '';
  return NextResponse.redirect(url);
}

export const config = { matcher: ['/((?!_next/static|_next/image).*)'] };
