// lib/firebase.js - Firestore access shared by every route.
// The credential-parsing helpers are the ones already proven in Mnemosyne (they repair the common
// Vercel paste mistakes: flattened newlines, stripped PEM headers, quoted or base64 JSON).
const crypto = require('crypto');

let firestore = null;
let storeError = null;
let retryAt = 0;
const RETRY_MS = 15_000;

// PEM repair. The most common Vercel paste mistakes are:
//   - the private_key newlines were replaced by spaces (the whole JSON
//     became one line and the key body became one long line)
//   - the header/footer were stripped, leaving only the base64 body
//   - the value still contains literal backslash-n sequences
// All three are recoverable: rebuild a canonical PEM, then verify it with
// node:crypto before handing it to firebase-admin. If it is truncated or
// genuinely wrong, the original is returned and cert() reports the error.
function normalizePrivateKey(pk) {
  let s = String(pk || '').trim();
  if ((s[0] === '"' && s[s.length - 1] === '"') ||
      (s[0] === "'" && s[s.length - 1] === "'")) {
    s = s.slice(1, -1).trim();
  }
  s = s.replace(/\\n/g, '\n').replace(/\r\n/g, '\n');
  const wrap = (body) => (body.match(/.{1,64}/g) || []).join('\n');
  const m = s.match(/-----BEGIN ([A-Z0-9 ]+)-----([\s\S]*?)-----END \1-----/);
  if (m) {
    const pem = `-----BEGIN ${m[1]}-----\n${wrap(m[2].replace(/\s+/g, ''))}\n-----END ${m[1]}-----\n`;
    try { crypto.createPrivateKey(pem); return pem; } catch { /* keep original */ }
  } else {
    const body = s.replace(/\s+/g, '');
    if (/^[A-Za-z0-9+/=]+$/.test(body) && body.length > 100) {
      for (const label of ['PRIVATE KEY', 'RSA PRIVATE KEY']) {
        const pem = `-----BEGIN ${label}-----\n${wrap(body)}\n-----END ${label}-----\n`;
        try { crypto.createPrivateKey(pem); return pem; } catch { /* next */ }
      }
    }
  }
  return s;
}

// Safe, non-secret summary used only when cert() rejects the key.
function privateKeyShape(pk) {
  const s = String(pk || '');
  return {
    length: s.length,
    newlines: (s.match(/\n/g) || []).length,
    literalBackslashN: (s.match(/\\n/g) || []).length,
    hasBegin: s.includes('-----BEGIN PRIVATE KEY-----'),
    hasEnd: s.includes('-----END PRIVATE KEY-----'),
    hasRsaBegin: s.includes('-----BEGIN RSA PRIVATE KEY-----'),
  };
}

// Accept every shape people actually paste into Vercel:
//   {"project_id":...}                     plain JSON
//   "{\"project_id\":...}"                 quoted JSON
//   {\\"project_id\\":...}                  escaped JSON string
//   eyJwcm9qZWN0X2lkIjoi...                base64 of the JSON
//   {"private_key":"...\n..."}             raw newlines inside private_key
function parseServiceAccount(raw) {
  if (!raw) return null;
  let s = String(raw).trim().replace(/^\uFEFF/, '');
  if ((s[0] === '"' && s[s.length - 1] === '"') ||
      (s[0] === "'" && s[s.length - 1] === "'")) {
    s = s.slice(1, -1).trim();
  }
  const repair = (text) => text.replace(
    /("private_key"\s*:\s*")([\s\S]*?)("\s*[,}])/g,
    (m, a, b, c) => a + b.replace(/\r?\n/g, '\\n') + c
  );
  const attempts = [s, repair(s)];
  if (/^[A-Za-z0-9+/=\s]+$/.test(s) && s.length > 100) {
    try { attempts.push(Buffer.from(s, 'base64').toString('utf8')); } catch { /* not base64 */ }
  }
  if (s.includes('\\"')) {
    try { attempts.push(JSON.parse('"' + s + '"')); } catch { /* not a quoted string */ }
  }
  for (const text of attempts) {
    try {
      let obj = JSON.parse(text);
      if (typeof obj === 'string') obj = JSON.parse(obj);
      if (!obj || typeof obj !== 'object') continue;
      const acct = obj.service_account && typeof obj.service_account === 'object'
        ? obj.service_account : obj;
      if (typeof acct.private_key === 'string') {
        acct.private_key = normalizePrivateKey(acct.private_key);
      }
      if (typeof acct.project_id === 'string' && typeof acct.private_key === 'string') {
        return acct;
      }
    } catch { /* try the next shape */ }
  }
  throw new Error('FIREBASE_SERVICE_ACCOUNT is not a service-account JSON ' +
    '(plain, quoted, escaped, or base64)');
}


function getFirestoreDb() {
  if (firestore) return firestore;
  if (storeError && Date.now() < retryAt) throw new Error(storeError);
  try {
    if (!process.env.FIREBASE_SERVICE_ACCOUNT) throw new Error('FIREBASE_SERVICE_ACCOUNT env var missing');
    const account = parseServiceAccount(process.env.FIREBASE_SERVICE_ACCOUNT);
    const { getApps, initializeApp, cert } = require('firebase-admin/app');
    const { getFirestore } = require('firebase-admin/firestore');
    let credential;
    try { credential = cert(account); } catch (err) {
      throw new Error(`${err.message} (private_key: ${JSON.stringify(privateKeyShape(account.private_key))}). ` +
        'Re-paste FIREBASE_SERVICE_ACCOUNT from the downloaded service-account JSON without removing the newlines inside private_key.');
    }
    const app = getApps().length ? getApps()[0] : initializeApp({ credential });
    const db = getFirestore(app);
    try { db.settings({ ignoreUndefinedProperties: true }); } catch { /* already set */ }
    firestore = db;
    storeError = null;
    return db;
  } catch (err) {
    storeError = String((err && err.message) || err);
    retryAt = Date.now() + RETRY_MS;
    throw err;
  }
}

// true = Firestore, false = local mock. On Vercel the mock would silently lose data, so refuse it.
function firestoreActive() {
  if (process.env.FIREBASE_SERVICE_ACCOUNT) return true;
  if (process.env.VERCEL && process.env.ALLOW_MOCK_ON_VERCEL !== '1') {
    throw new Error('FIREBASE_SERVICE_ACCOUNT is not set in Vercel env vars - refusing to use the temporary mock store');
  }
  return false;
}

function lastError() { return storeError; }

module.exports = { getFirestoreDb, firestoreActive, parseServiceAccount, lastError };
