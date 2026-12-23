// Registration and sign-in for players who want their games kept: a bot check, then Google sign-in.
//
// 1. The bot check is Cloudflare Turnstile. Its verdict is one of: 'possibly-human' (passed), 'unverified' (failed or
//    could not run: still allowed to play), 'ai' (the player pressed "See me as an AI instead"), 'unchecked' (Turnstile
//    is not set up). The server signs the verdict so it can be trusted later, at registration, without storing anything.
// 2. Sign-in is Google's: the browser gets an ID token from Google and the server checks its signature against Google's
//    published keys, its audience (our client ID), issuer and expiry. Two-step verification is handled by Google for the
//    Google account; the token does not say whether it was used, so the game cannot check it.
//    Kept: a keyed hash of Google's account number (sub), never the email, name or photo.
// 3. A session is a random token held by the device; the server keeps only its SHA-256 hash, for 30 days.
import { createHash, createHmac, createPublicKey, randomBytes, timingSafeEqual, verify } from 'node:crypto';

/** @typedef {import('./types.js').Store} Store */
// The claims of a Google ID token that this server checks.
/** @typedef {{ aud: string, iss: string, sub: string, exp: number, iat: number }} GoogleClaims */
/** @typedef {{ kid: string, kty: string, n: string, e: string }} GoogleKey */

export const SESSION_DAYS = 30;
export const VERDICTS = ['possibly-human', 'unverified', 'ai', 'unchecked'];
const VERDICT_MS = 24 * 60 * 60_000; // a signed verdict is good for a day: long enough to finish registering
/** @type {(text: string) => string} */
const sha = (text) => createHash('sha256').update(text).digest('hex');
/** @type {(a: unknown, b: unknown) => boolean} */
const sameText = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && timingSafeEqual(x, y); };

// ---------- Cloudflare Turnstile ----------
/** @param {{ secret?: string, siteKey?: string, fetchImpl?: typeof fetch }} [options] */
export function createTurnstile({ secret = process.env.TURNSTILE_SECRET_KEY, siteKey = process.env.TURNSTILE_SITE_KEY, fetchImpl = fetch } = {}) {
  if (!secret || !siteKey) return null;
  return {
    siteKey,
    // true when Cloudflare says the token is valid. Never throws: a failure is simply not a pass.
    /** @param {unknown} token @returns {Promise<boolean>} */
    async passes(token) {
      if (typeof token !== 'string' || !token || token.length > 2048) return false;
      try {
        const response = await fetchImpl('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
          method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ secret, response: token }), signal: AbortSignal.timeout(8000),
        });
        const data = /** @type {{ success?: unknown }} */ (await response.json());
        return data.success === true;
      } catch { return false; }
    },
  };
}

// A verdict the server signed, so the browser can hand it back at registration: "verdict.time.signature".
/** @param {string} secret @param {string[]} [earlier] keys of secrets that were replaced: their verdicts stand until they run out */
export function verdictSigner(secret, earlier = []) {
  /** @type {(verdict: string, at: number, key?: string) => string} */
  const sign = (verdict, at, key = secret) => createHmac('sha256', key).update(`human:v1:${verdict}:${at}`).digest('base64url');
  return {
    /** @param {string} verdict @param {number} [at] */
    seal(verdict, at = Date.now()) { return `${verdict}.${at}.${sign(verdict, at)}`; },
    /** @param {unknown} proof @param {number} [now] @returns {{ verdict: string, at: string } | null} */
    open(proof, now = Date.now()) {
      // A verdict's exact bytes are also its one-use key. Do not accept
      // alternate spellings of a signed time or extra unsigned components.
      if (typeof proof !== 'string' || proof.length > 96) return null;
      const [verdict, at, mac, extra] = proof.split('.');
      if (extra !== undefined || !VERDICTS.includes(verdict) || !/^[1-9]\d{9,14}$/.test(at || '') || !mac) return null;
      if (![secret, ...earlier].some((key) => sameText(mac, sign(verdict, Number(at), key))) || now - Number(at) > VERDICT_MS || Number(at) > now + 60_000) return null;
      return { verdict, at: new Date(Number(at)).toISOString() };
    },
  };
}

// ---------- Google sign-in ----------
const GOOGLE_ISSUERS = ['accounts.google.com', 'https://accounts.google.com'];
/** @param {{ clientId?: string, fetchImpl?: typeof fetch, now?: () => number }} [options] */
export function createGoogleVerifier({ clientId = process.env.GOOGLE_CLIENT_ID, fetchImpl = fetch, now = () => Date.now() } = {}) {
  if (!clientId) return null;
  /** @typedef {GoogleKey & { alg?: string, use?: string }} SigningKey */
  /** @type {SigningKey[] | null} */
  let keys = null, keysUntil = 0, refetched = 0;
  /** @type {Promise<SigningKey[]> | null} */
  let loading = null;
  async function fetchKeys() {
    const response = await fetchImpl('https://www.googleapis.com/oauth2/v3/certs', { signal: AbortSignal.timeout(8000) });
    if (!response.ok) throw new Error('Google keys unavailable');
    const { keys: next } = /** @type {{ keys?: SigningKey[] }} */ (await response.json());
    if (!Array.isArray(next) || !next.length || next.some(k => !k || typeof k.kid !== 'string')) throw new Error('Invalid Google keys');
    keys = next;
    keysUntil = now() + 60 * 60_000;
    return next;
  }
  /** @param {boolean} [fresh] */
  async function loadKeys(fresh = false) {
    if (keys && now() < keysUntil && !fresh) return keys;
    loading ??= fetchKeys().finally(() => { loading = null; });
    return loading;
  }
  /** @param {GoogleClaims} claims */
  function current({ iat, exp }) {
    const seconds = Math.floor(now() / 1000);
    return Number.isSafeInteger(iat) && Number.isSafeInteger(exp) && iat > 0 && iat <= seconds + 300 && exp > iat && exp > seconds;
  }
  const utf8 = new TextDecoder('utf-8', { fatal: true });
  return {
    clientId,
    /** @param {unknown} token @returns {Promise<GoogleClaims | null>} */
    async verify(token) {
      if (typeof token !== 'string' || token.length > 4096) return null;
      const parts = token.split('.');
      if (parts.length !== 3 || parts.some(p => !/^[\w-]+$/.test(p) || Buffer.from(p, 'base64url').toString('base64url') !== p)) return null;
      try {
        const [header, payload, signature] = parts;
        const h = /** @type {{alg?: unknown, kid?: unknown, crit?: unknown, b64?: unknown, typ?: unknown}} */ (JSON.parse(utf8.decode(Buffer.from(header, 'base64url'))));
        if (!h || h.alg !== 'RS256' || typeof h.kid !== 'string' || !/^[\w.-]{1,128}$/.test(h.kid) ||
            h.crit !== undefined || h.b64 !== undefined || (h.typ !== undefined && h.typ !== 'JWT')) return null;
        const c = /** @type {GoogleClaims & {azp?: unknown}} */ (JSON.parse(utf8.decode(Buffer.from(payload, 'base64url'))));
        // A Google subject must stay separate from the prefixed password, wallet and Firebase namespaces.
        if (!c || c.aud !== clientId || (c.azp !== undefined && c.azp !== clientId) || !GOOGLE_ISSUERS.includes(c.iss) ||
            typeof c.sub !== 'string' || !/^[\w.-]{1,255}$/.test(c.sub) || !current(c)) return null;
        let jwk = (await loadKeys()).find(k => k.kid === h.kid);
        // Google replaces its keys now and then. Look up an unknown key at most once a minute.
        if (!jwk && now() - refetched > 60_000) { refetched = now(); jwk = (await loadKeys(true)).find(k => k.kid === h.kid); }
        if (!jwk || jwk.kty !== 'RSA' || (jwk.alg !== undefined && jwk.alg !== 'RS256') ||
            (jwk.use !== undefined && jwk.use !== 'sig')) return null;
        const key = createPublicKey({ key: jwk, format: 'jwk' });
        if (key.asymmetricKeyType !== 'rsa' || (key.asymmetricKeyDetails?.modulusLength ?? 0) < 2048 ||
            !verify('RSA-SHA256', Buffer.from(header + '.' + payload), key, Buffer.from(signature, 'base64url')) || !current(c)) return null;
        // Discard contact details and other provider fields at the verifier boundary.
        return { sub: c.sub, iss: c.iss, aud: c.aud, iat: c.iat, exp: c.exp };
      } catch { return null; }
    },
  };
}

// ---------- accounts and sessions ----------
/** @param {{ store: Store, secret: string, earlier?: string[], now?: () => Date }} options */
export function createAccounts({ store, secret, earlier = [], now = () => new Date() }) {
  /** @type {(sub: string) => string} */
  const subHash = (sub) => createHmac('sha256', secret).update(`google-sub:v1:${sub}`).digest('hex');
  return {
    subHash,
    /** The same hash as earlier secrets made it, newest first: where an account not yet written again is found. @param {string} sub */
    earlierSubHashes: (sub) => earlier.map((key) => createHmac('sha256', key).update(`google-sub:v1:${sub}`).digest('hex')),
    /** @param {string} accountId */
    async startSession(accountId) {
      const token = randomBytes(32).toString('base64url');
      const expiresAt = new Date(now().getTime() + SESSION_DAYS * 86_400_000).toISOString();
      await store.saveSession({ hash: sha(token), accountId, expiresAt });
      return { token, expiresAt };
    },
    // The account behind "Authorization: Bearer <token>", or null.
    /** @param {import('node:http').IncomingMessage} req */
    async fromRequest(req) {
      const m = /^Bearer ([A-Za-z0-9_-]{40,60})$/.exec(String(req.headers.authorization || ''));
      if (!m) return null;
      const session = await store.getSession(sha(m[1]));
      if (!session) return null;
      if (session.expiresAt < now().toISOString()) { await store.deleteSession(session.hash); return null; }
      const account = await store.getAccount(session.accountId);
      return account ? { account, sessionHash: session.hash } : null;
    },
  };
}
