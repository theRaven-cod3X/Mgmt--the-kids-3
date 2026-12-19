// The Android app signs in through the phone's browser. Google does not let its sign-in run inside an app's web view
// (it answers "disallowed_useragent"), so the app (public/app-bridge.js) sends the player to the website instead:
//
//   1. The app makes a random verifier and its S256 challenge (PKCE, RFC 7636), and a random state. It opens
//      https://<site>/app-sign-in.html?state=…&challenge=… in the phone's browser. The verifier never leaves the app.
//   2. The player signs in there as on the website (Google, or a name and a password). The page asks
//      POST /api/app/handoff with that session and the challenge, and gets a one-time code: 32 random bytes, good once,
//      for two minutes, bound to the account and the challenge.
//   3. The page sends the player to https://<site>/app/return?code=…&state=…, an Android App Link: Android opens the app,
//      which checks the state and sends the code with its verifier to POST /api/app/redeem. The answer is a session of
//      the app's own, in the same shape as every other sign-in.
//
// A code seen on the way (a browser's history, another app) is worth nothing without the verifier. Codes live in memory
// only, kept under their SHA-256, never as themselves, and the first try uses one up, right or wrong. The two files that
// make Android trust the link are here too: /.well-known/assetlinks.json, from ANDROID_CERT_SHA256 (the SHA-256
// fingerprints of the keys the app is signed with), and the small page /app/return shows when the app is not there.
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

/** @typedef {import('node:http').IncomingMessage} ServerRequest */
/** @typedef {import('node:http').ServerResponse} ServerReply */
/** @typedef {{ accountId: string, challenge: string, expires: number }} Handoff */

export const APP_ID = 'digital.gameoflife.violentnight'; // the app's identifier on Google Play (src-tauri/tauri.conf.json)
export const RETURN_PATH = '/app/return';
export const CODE_MS = 120_000;
const MOST = 10_000; // codes kept at once; past that the oldest goes
const CODE = /^[A-Za-z0-9_-]{43}$/; // 32 bytes in base64url
const CHALLENGE = /^[A-Za-z0-9_-]{43}$/; // SHA-256 in base64url
const VERIFIER = /^[A-Za-z0-9._~-]{43,128}$/; // RFC 7636, section 4.1
const STATE = /^[A-Za-z0-9_-]{16,128}$/;
const PLAY_URL = `https://play.google.com/store/apps/details?id=${APP_ID}`;

/** The PKCE challenge of a verifier: base64url(SHA-256(verifier)). @param {string} verifier */
export const s256 = (verifier) => createHash('sha256').update(verifier).digest('base64url');
/** @param {string} code */
const keyOf = (code) => createHash('sha256').update(code).digest('hex');
/** @param {string} a @param {string} b */
const same = (a, b) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y); };

/**
 * ANDROID_CERT_SHA256 as Android wants it: 32 bytes as upper-case hex pairs joined by colons. Anything else is left out.
 * @param {string | undefined} text comma-separated, with or without colons
 * @returns {string[]}
 */
export function fingerprintsFrom(text) {
  const out = String(text || '').split(',').map((f) => f.trim().replace(/:/g, '').toUpperCase()).filter((f) => /^[0-9A-F]{64}$/.test(f))
    .map((f) => /** @type {string[]} */ (f.match(/../g)).join(':'));
  return [...new Set(out)];
}
/** The Digital Asset Links statement: these keys sign the app that may open this site's links. @param {string[]} fingerprints */
export const assetLinks = (fingerprints) => [{
  relation: ['delegate_permission/common.handle_all_urls'],
  target: { namespace: 'android_app', package_name: APP_ID, sha256_cert_fingerprints: fingerprints },
}];
/** @param {string} text */
const esc = (text) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
/**
 * A link that opens the app on Android, with the website as the way back when the app is not installed. Chrome keeps a
 * link to the same site inside the browser, so the explicit intent is what reliably reaches the app from a page here.
 * @param {string} host @param {string} query @param {string} fallback
 */
export const intentLink = (host, query, fallback) => `intent://${host}${RETURN_PATH}?${query}#Intent;scheme=https;package=${APP_ID};S.browser_fallback_url=${encodeURIComponent(fallback)};end`;

/** The page /app/return shows in a browser: the app was not opened, so a button that opens it, and where to get it. @param {string} host @param {URL} url */
function returnPage(host, url) {
  const code = url.searchParams.get('code') || '', state = url.searchParams.get('state') || '', error = url.searchParams.get('error');
  const valid = STATE.test(state) && (CODE.test(code) || error === 'cancelled');
  const query = valid ? new URLSearchParams(error === 'cancelled' ? { error: 'cancelled', state } : { code, state }).toString() : '';
  const lead = !valid ? 'This link belongs to the PIP the Bot LLM app. Open the app and choose Sign in there.'
    : error ? 'Sign-in was cancelled. Go back to the app to try again.'
    : 'You are signed in. Open PIP the Bot LLM to carry on: this link works once, for two minutes.';
  const button = valid ? `<p class="office-row"><a class="btn go big" href="${esc(intentLink(host, query, PLAY_URL))}">Open PIP the Bot LLM</a></p>` : '';
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Back to PIP the Bot LLM</title>
<meta name="robots" content="noindex, nofollow">
<meta name="theme-color" content="#1E2A44">
<link rel="icon" href="/icons/favicon-32.png" type="image/png">
<link rel="stylesheet" href="/styles.css">
<link rel="stylesheet" href="/office.css">
</head>
<body class="office-body">
<main class="office">
  <header class="office-head">
    <a class="office-home" href="/">← PIP the Bot LLM</a>
    <svg class="office-purse" viewBox="0 0 64 64" aria-hidden="true"><rect x="16" y="4" width="32" height="56" rx="7" fill="#FBF6EA" stroke="#1E2A44" stroke-width="4"/><path d="M26 34h14M34 27l7 7-7 7" fill="none" stroke="#1F7A45" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><circle cx="32" cy="52" r="2.5" fill="#1E2A44"/></svg>
    <h1>Back to the app</h1>
    <p class="soft">${esc(lead)}</p>
  </header>
  <section class="card">
    ${button}
    <p>No app on this phone? <a href="${PLAY_URL}">Get PIP the Bot LLM on Google Play</a>, or <a href="/">play in the browser</a>.</p>
  </section>
</main>
</body>
</html>
`;
}

/**
 * @param {object} o
 * @param {(req: ServerRequest) => Promise<{ account: import('./types.js').Account } | null>} o.fromRequest
 * @param {(id: string) => Promise<import('./types.js').Account | null>} o.getAccount
 * @param {(accountId: string) => Promise<{ token: string, expiresAt: string }>} o.startSession
 * @param {(res: ServerReply, status: number, body?: unknown) => void} o.send
 * @param {(req: ServerRequest, res: ServerReply) => Promise<Record<string, unknown> | null>} o.bodyOf
 * @param {(req: ServerRequest, units?: number) => boolean} o.tooMany
 * @param {() => Date} o.now
 * @param {string} o.host the site's host name, where the app's links point
 * @param {string} [o.certs] ANDROID_CERT_SHA256
 */
export function createAppLink({ fromRequest, getAccount, startSession, send, bodyOf, tooMany, now, host, certs = process.env.ANDROID_CERT_SHA256 }) {
  /** @type {Map<string, Handoff>} */
  const codes = new Map();
  const fingerprints = fingerprintsFrom(certs);
  const links = fingerprints.length ? JSON.stringify(assetLinks(fingerprints), null, 2) : null;

  /** The API: POST /api/app/handoff and POST /api/app/redeem. @param {ServerRequest} req @param {ServerReply} res @param {string[]} parts @returns {Promise<boolean>} */
  async function handle(req, res, parts) {
    if (parts[1] !== 'app' || parts.length !== 3 || req.method !== 'POST' || (parts[2] !== 'handoff' && parts[2] !== 'redeem')) return false;
    if (tooMany(req)) { send(res, 429, { error: 'Too many requests. Try again in a minute.' }); return true; }
    // The browser, signed in: a code for the app that holds the verifier behind this challenge.
    if (parts[2] === 'handoff') {
      const me = await fromRequest(req);
      if (!me) { send(res, 401, { error: 'Sign in first.' }); return true; }
      const body = await bodyOf(req, res);
      if (!body) return true;
      if (typeof body.challenge !== 'string' || !CHALLENGE.test(body.challenge)) { send(res, 400, { error: 'This sign-in did not come from the app. Open the app and start again.' }); return true; }
      if (codes.size >= MOST) codes.delete(/** @type {string} */ (codes.keys().next().value));
      const code = randomBytes(32).toString('base64url'), expires = now().getTime() + CODE_MS;
      codes.set(keyOf(code), { accountId: me.account.id, challenge: body.challenge, expires });
      send(res, 201, { code, expiresAt: new Date(expires).toISOString() });
      return true;
    }
    // The app: the code and its verifier for a session of its own. The code is used up by this try, whatever its outcome.
    const body = await bodyOf(req, res);
    if (!body) return true;
    const code = typeof body.code === 'string' && CODE.test(body.code) ? body.code : null, verifier = typeof body.verifier === 'string' && VERIFIER.test(body.verifier) ? body.verifier : null;
    const entry = code ? codes.get(keyOf(code)) : undefined;
    if (code) codes.delete(keyOf(code));
    const account = entry && verifier && entry.expires >= now().getTime() && same(s256(verifier), entry.challenge) ? await getAccount(entry.accountId) : null;
    if (!account) { send(res, 400, { error: 'This sign-in ran out or was already used. Sign in again from the app.' }); return true; }
    const session = await startSession(account.id);
    send(res, 200, { session: session.token, expiresAt: session.expiresAt, tag: account.tag, userId: account.userId, human: account.human, created: false, method: account.mfa });
    return true;
  }

  /** Pages outside the API: /.well-known/assetlinks.json and /app/return. @param {ServerRequest} req @param {ServerReply} res @param {URL} url @returns {boolean} */
  function page(req, res, url) {
    if (req.method !== 'GET' && req.method !== 'HEAD') return false;
    if (url.pathname === '/.well-known/assetlinks.json') {
      if (!links) { res.writeHead(404, { 'content-type': 'application/json', 'cache-control': 'no-cache' }); res.end(req.method === 'HEAD' ? undefined : '{"error":"Not found."}'); return true; }
      res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'public, max-age=3600' });
      res.end(req.method === 'HEAD' ? undefined : links);
      return true;
    }
    if (url.pathname === RETURN_PATH) {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
      res.end(req.method === 'HEAD' ? undefined : returnPage(host, url));
      return true;
    }
    return false;
  }

  function sweep() { const at = now().getTime(); for (const [k, v] of codes) if (v.expires < at) codes.delete(k); }
  return { handle, page, sweep };
}
