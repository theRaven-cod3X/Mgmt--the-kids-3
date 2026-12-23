// More ways for a player to sign in, next to Google (server.js): MetaMask, and a name with a password.
// All three end the same way: one account, a player tag and number, a 30-day session. What is kept is the least
// that works:
//   MetaMask    a keyed hash of the address. The address itself is not kept, so it does not show who the player is.
//   name        a keyed hash of the name, and scrypt hashes of the password and of a recovery code. No e-mail is
//               asked, so nothing can be sent anywhere: the recovery code, shown once, is the only way back.
// The forum and the wiki sign in through the game as well (server/oidc.js), so one account works everywhere.
import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { checksumAddress, siweMessage, verifyEthSignature } from './eth.js';

/** @typedef {import('node:http').IncomingMessage} ServerRequest */
/** @typedef {import('node:http').ServerResponse} ServerReply */

export const PASSWORD_MIN = 10;
export const PASSWORD_MAX = 200;
// A sign-in name: 3 to 32 letters or digits of any script, with . _ - inside. It is never shown to anyone.
export const NAME = /^[\p{L}\p{N}](?:[\p{L}\p{N}._-]{1,30})[\p{L}\p{N}]$/u;
const CHALLENGE_MS = 5 * 60_000;
const TRIES = 10; // wrong passwords for one name in a quarter of an hour; then that name waits
const RECOVERY_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
// Each scrypt takes 16 MB and real CPU (a request runs its scrypts one after another): only so many run at once, and only so many wait, so a flood of password
// requests from many addresses cannot run the server out of memory. The rest are told to try again.
export const SCRYPT_AT_ONCE = 4;
export const SCRYPT_WAITING = 64;

/**
 * At most `most` jobs at once, at most `waiting` in line; past that, enter() answers null at once.
 * @param {number} most @param {number} waiting
 */
export function createGate(most, waiting) {
  let running = 0;
  /** @type {(() => void)[]} */
  const line = [];
  const release = () => { const next = line.shift(); if (next) next(); else running--; };
  return {
    /** @returns {Promise<(() => void) | null>} the way out, or null when the line is full */
    async enter() {
      if (running < most) { running++; return release; }
      if (line.length >= waiting) return null;
      await new Promise((resolve) => line.push(() => resolve(undefined)));
      return release;
    },
  };
}

/** The name as it is compared: Unicode-normalised, in lower case. @param {unknown} text @returns {string | null} */
export const nameKey = (text) => { const n = typeof text === 'string' ? text.normalize('NFKC').trim() : ''; return NAME.test(n) ? n.toLowerCase() : null; };
/** A recovery code: 20 characters that read out safely, in groups of five. */
export const newRecoveryCode = () => [...randomBytes(20)].map((b, i) => (i && i % 5 === 0 ? '-' : '') + RECOVERY_LETTERS[b % RECOVERY_LETTERS.length]).join('');
/** @param {unknown} text */
const recoveryKey = (text) => String(text || '').toUpperCase().replace(/[^A-Z0-9]/g, '');

// scrypt, as Node has it, with a 16-byte salt and a 32-byte key. N = 2^14, r = 8, p = 5 is one of the settings OWASP's
// Password Storage Cheat Sheet gives as the minimum (read 22 Dec 2026); it stays at 16 MB a try, so the gate above
// still bounds the memory, and takes about five times the work of the p = 1 this game began with.
export const SCRYPT = Object.freeze({ N: 16384, r: 8, p: 5 });
/** @param {string} secret @param {Buffer} salt @param {number} length @param {{ N: number, r: number, p: number }} cost @returns {Promise<Buffer>} */
const derive = (secret, salt, length, cost) => new Promise((resolve, reject) => scrypt(secret.normalize('NFKC'), salt, length, cost, (e, k) => (e ? reject(e) : resolve(k))));
/** The settings a stored hash carries, or null when it is not one of ours. @param {string} stored */
const settingsOf = (stored) => {
  const [kind, n, r, p, salt, key] = stored.split('$');
  return kind === 'scrypt' && salt && key ? { N: Number(n), r: Number(r), p: Number(p), salt: Buffer.from(salt, 'base64url'), key: Buffer.from(key, 'base64url') } : null;
};
/** @param {string} secret @returns {Promise<string>} */
export async function hashSecret(secret) {
  const salt = randomBytes(16);
  const key = await derive(secret, salt, 32, SCRYPT);
  return `scrypt$${SCRYPT.N}$${SCRYPT.r}$${SCRYPT.p}$${salt.toString('base64url')}$${key.toString('base64url')}`;
}
/** Whether a stored hash was made with other settings than today's, so it is made again at the next sign-in. @param {string} stored */
export const hashIsOld = (stored) => { const h = settingsOf(stored); return !!h && (h.N !== SCRYPT.N || h.r !== SCRYPT.r || h.p !== SCRYPT.p); };
// A hash made with lighter settings is checked with those, and then the difference is worked off as well, right or
// wrong: every check costs what today's settings cost, so its speed does not tell an old account from a new one
// or from a name nobody has.
/** @param {string} secret @param {string} stored @returns {Promise<boolean>} */
export async function secretMatches(secret, stored) {
  const h = settingsOf(stored);
  if (!h) return false;
  const got = await derive(secret, h.salt, h.key.length, { N: h.N, r: h.r, p: h.p });
  const short = Math.ceil((SCRYPT.N * SCRYPT.r * SCRYPT.p - h.N * h.r * h.p) / (SCRYPT.N * SCRYPT.r));
  if (short > 0) await derive(secret, h.salt, 32, { N: SCRYPT.N, r: SCRYPT.r, p: short });
  return got.length === h.key.length && timingSafeEqual(got, h.key);
}

/**
 * @param {object} o
 * @param {import('./office.js').Office} o.office
 * @param {(sub: string) => string} o.subHash the accounts' keyed hash
 * @param {(sub: string) => string[]} [o.earlierSubHashes] the same hash as replaced secrets made it
 * @param {(subHash: string, human: unknown, mfa: string, earlier?: string[]) => Promise<{ account: import('./types.js').Account, created: boolean }>} o.enter finds or makes the account
 * @param {(accountId: string) => Promise<{ token: string, expiresAt: string }>} o.startSession
 * @param {(req: ServerRequest) => Promise<{ account: import('./types.js').Account, sessionHash: string } | null>} o.fromRequest
 * @param {(accountId: string, keep: string | null) => Promise<void>} o.endSessions ends an account's other sessions
 * @param {(res: ServerReply, status: number, body?: unknown) => void} o.send
 * @param {(req: ServerRequest, res: ServerReply) => Promise<Record<string, unknown> | null>} o.bodyOf
 * @param {(req: ServerRequest, units?: number) => boolean} o.tooMany
 * @param {string} o.domain
 * @param {() => Date} o.now
 */
export function createSignIn({ office, subHash, earlierSubHashes = () => [], enter, startSession, fromRequest, endSessions, send, bodyOf, tooMany, domain, now }) {
  /** @type {Map<string, { address: string, message: string, expires: number }>} */
  const challenges = new Map();
  /** @type {Map<string, { count: number, until: number }>} */
  const wrong = new Map();
  /** @param {string} key */
  const lockedOut = (key) => { const w = wrong.get(key); return !!w && w.until > now().getTime() && w.count >= TRIES; };
  /** @param {string} key */
  const missed = (key) => {
    const at = now().getTime(), w = wrong.get(key);
    if (!w || w.until < at) wrong.set(key, { count: 1, until: at + 15 * 60_000 }); else w.count++;
    if (wrong.size > 100_000) wrong.delete(/** @type {string} */ (wrong.keys().next().value));
  };
  // A name nobody has is checked against this, so a wrong name takes as long as a wrong password: the answer's
  // speed does not tell whether a name exists.
  const decoy = hashSecret(randomBytes(16).toString('hex'));
  /** @param {string} secret @param {string | undefined} stored */
  const matches = async (secret, stored) => { const ok = await secretMatches(secret, stored ?? await decoy); return !!stored && ok; };
  /** What every way of signing in answers with. @param {import('./types.js').Account} account @param {boolean} created @param {Record<string, unknown>} [extra] */
  const signedIn = async (account, created, extra = {}) => {
    const session = await startSession(account.id);
    return { session: session.token, expiresAt: session.expiresAt, tag: account.tag, userId: account.userId, human: account.human, created, ...extra };
  };

  // A name's sign-in, under today's hash of the name or under one a replaced secret made.
  /** @param {string} hash @param {string[]} before */
  const keptUnder = (hash, before) => { for (const h of [hash, ...before]) { const stored = office.credentials.get(h); if (stored) return { hash: h, stored }; } return null; };
  const scryptGate = createGate(SCRYPT_AT_ONCE, SCRYPT_WAITING);
  /** @param {ServerRequest} req @param {ServerReply} res @param {string[]} parts @returns {Promise<boolean>} */
  async function handle(req, res, parts) {
    if (parts[1] !== 'account' || req.method !== 'POST' && req.method !== 'PUT') return false;
    if (parts[2] !== 'password') return handleOne(req, res, parts);
    const leave = await scryptGate.enter();
    if (!leave) { send(res, 503, { error: 'Many people are signing in right now. Try again in a minute.', reason: 'busy' }); return true; }
    try { return await handleOne(req, res, parts); } finally { leave(); }
  }
  /** @param {ServerRequest} req @param {ServerReply} res @param {string[]} parts @returns {Promise<boolean>} */
  async function handleOne(req, res, parts) {
    // ---------- MetaMask: Sign-In with Ethereum ----------
    if (parts[2] === 'wallet' && parts[3] === 'challenge' && parts.length === 4 && req.method === 'POST') {
      if (tooMany(req)) { send(res, 429, { error: 'Too many requests. Try again in a minute.' }); return true; }
      const body = await bodyOf(req, res);
      if (!body) return true;
      const address = checksumAddress(body.address);
      if (!address) { send(res, 400, { error: 'Not an Ethereum address.' }); return true; }
      if (challenges.size >= 5000) challenges.delete(/** @type {string} */ (challenges.keys().next().value));
      const nonce = randomBytes(12).toString('hex'), at = now(), expires = at.getTime() + CHALLENGE_MS;
      const message = siweMessage({ domain, address, statement: 'Sign in to PIP the Bot LLM. Signing costs nothing and moves no funds.', uri: `https://${domain}/`,
        nonce, issuedAt: at.toISOString(), expiresAt: new Date(expires).toISOString() });
      challenges.set(nonce, { address: address.toLowerCase(), message, expires });
      send(res, 200, { nonce, message, expiresAt: new Date(expires).toISOString() });
      return true;
    }
    if (parts[2] === 'wallet' && parts.length === 3 && req.method === 'POST') {
      if (tooMany(req)) { send(res, 429, { error: 'Too many requests. Try again in a minute.' }); return true; }
      const body = await bodyOf(req, res);
      if (!body) return true;
      const c = challenges.get(String(body.nonce || ''));
      challenges.delete(String(body.nonce || ''));
      if (!c || c.expires < now().getTime() || !verifyEthSignature({ address: c.address, message: c.message, signature: body.signature })) {
        send(res, 403, { error: 'The signature did not match. Try again.' });
        return true;
      }
      const { account, created } = await enter(subHash(`eth:${c.address}`), body.human, 'metamask', earlierSubHashes(`eth:${c.address}`));
      send(res, created ? 201 : 200, await signedIn(account, created));
      return true;
    }
    // ---------- a name and a password ----------
    if (parts[2] === 'password' && parts.length === 3 && req.method === 'POST') {
      if (tooMany(req)) { send(res, 429, { error: 'Too many requests. Try again in a minute.' }); return true; }
      const body = await bodyOf(req, res);
      if (!body) return true;
      const key = nameKey(body.name), password = typeof body.password === 'string' ? body.password : '';
      if (!key || password.length < PASSWORD_MIN || password.length > PASSWORD_MAX) { send(res, 400, { error: 'name', reason: !key ? 'name' : 'password' }); return true; }
      if (lockedOut(key)) { send(res, 429, { error: 'Too many wrong passwords for this name. Try again in a quarter of an hour.', reason: 'wait' }); return true; }
      const hash = subHash(`name:${key}`), before = earlierSubHashes(`name:${key}`);
      if (body.create === true) {
        const recoveryCode = newRecoveryCode();
        // a name still kept under a replaced secret is taken as well
        if (before.some((old) => office.credentials.get(old)) || !office.credentials.add(hash, await hashSecret(password), await hashSecret(recoveryKey(recoveryCode)))) { send(res, 409, { error: 'That name is taken.', reason: 'taken' }); return true; }
        // The password is in the back office's database, the account in the games' one: if the account cannot be made,
        // the password goes again, so the name is free for the next try and no one is left holding it.
        let entered;
        try { entered = await enter(hash, body.human, 'password'); } catch (error) { office.credentials.remove(hash); throw error; }
        const { account, created } = entered;
        send(res, 201, await signedIn(account, created, { recoveryCode }));
        return true;
      }
      const kept = keptUnder(hash, before), stored = kept?.stored;
      if (!(await matches(password, stored?.password)) || !stored || !kept) { missed(key); send(res, 401, { error: 'That name and password do not match.', reason: 'wrong' }); return true; }
      wrong.delete(key);
      // The right password is in hand only now: a hash made with older settings is made again with today's. The
      // recovery code's hash follows when the player next changes the password or uses the code.
      if (hashIsOld(stored.password)) office.credentials.upgrade(kept.hash, stored.password, await hashSecret(password));
      const { account, created } = await enter(hash, body.human, 'password', before);
      if (kept.hash !== hash) office.credentials.rekey(kept.hash, hash); // after the account, so the two never point apart for long
      send(res, 200, await signedIn(account, created));
      return true;
    }
    // A new password with the recovery code; a new recovery code comes with it.
    if (parts[2] === 'password' && parts[3] === 'recover' && parts.length === 4 && req.method === 'POST') {
      if (tooMany(req)) { send(res, 429, { error: 'Too many requests. Try again in a minute.' }); return true; }
      const body = await bodyOf(req, res);
      if (!body) return true;
      const key = nameKey(body.name), password = typeof body.password === 'string' ? body.password : '';
      if (!key || password.length < PASSWORD_MIN || password.length > PASSWORD_MAX) { send(res, 400, { error: 'name', reason: !key ? 'name' : 'password' }); return true; }
      if (lockedOut(key)) { send(res, 429, { error: 'Too many wrong tries for this name. Try again in a quarter of an hour.', reason: 'wait' }); return true; }
      const hash = subHash(`name:${key}`), before = earlierSubHashes(`name:${key}`), kept = keptUnder(hash, before), stored = kept?.stored;
      if (!(await matches(recoveryKey(body.recoveryCode), stored?.recovery)) || !stored || !kept) { missed(key); send(res, 401, { error: 'That name and recovery code do not match.', reason: 'wrong' }); return true; }
      const recoveryCode = newRecoveryCode();
      office.credentials.change(kept.hash, await hashSecret(password), await hashSecret(recoveryKey(recoveryCode)));
      wrong.delete(key);
      const { account, created } = await enter(hash, body.human, 'password', before);
      if (kept.hash !== hash) office.credentials.rekey(kept.hash, hash);
      await endSessions(account.id, null); // whoever was signed in before the recovery is signed out
      send(res, 200, await signedIn(account, created, { recoveryCode }));
      return true;
    }
    // A signed-in name player changes their password: with the one they have now, so a session alone (a device left
    // open) cannot take the account. Every other session of the account ends.
    if (parts[2] === 'password' && parts.length === 3 && req.method === 'PUT') {
      const me = await fromRequest(req);
      if (!me) { send(res, 401, { error: 'Not signed in.' }); return true; }
      const body = await bodyOf(req, res);
      if (!body) return true;
      const password = typeof body.password === 'string' ? body.password : '';
      const stored = office.credentials.get(me.account.subHash);
      if (!stored) { send(res, 400, { error: 'This account signs in another way.' }); return true; }
      if (password.length < PASSWORD_MIN || password.length > PASSWORD_MAX) { send(res, 400, { error: 'password', reason: 'password' }); return true; }
      const lock = `account:${me.account.id}`;
      if (lockedOut(lock)) { send(res, 429, { error: 'Too many wrong tries. Try again in a quarter of an hour.', reason: 'wait' }); return true; }
      if (typeof body.current !== 'string' || !(await secretMatches(body.current, stored.password))) { missed(lock); send(res, 403, { error: 'The password you have now is not right.', reason: 'wrong' }); return true; }
      wrong.delete(lock);
      const recoveryCode = newRecoveryCode();
      office.credentials.change(me.account.subHash, await hashSecret(password), await hashSecret(recoveryKey(recoveryCode)));
      await endSessions(me.account.id, me.sessionHash);
      send(res, 200, { recoveryCode });
      return true;
    }
    return false;
  }
  function sweep() { const at = now().getTime(); for (const [k, c] of challenges) if (c.expires < at) challenges.delete(k); for (const [k, w] of wrong) if (w.until < at) wrong.delete(k); }
  return { handle, sweep };
}
