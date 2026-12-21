// The game as the one sign-in for the forum and the wiki: a small OpenID Connect provider (authorization code flow,
// with PKCE when the client sends it). The forum (Discourse's built-in OpenID Connect) and the wiki (PluggableAuth
// with OpenIDConnect) send the player here; the player is signed in to the game however they like (Google,
// MetaMask, a name and a password), says yes on /sso.html, and comes back signed in.
//
// Each site gets its own alias, subject and placeholder email address (…@users.<game>, required by Discourse).
// The game name, leaderboard number, wallet, sign-in details and age stay private. Codes and access tokens live
// in memory for a minute and ten minutes.
//
// One thing more, only when the player asks for it on /sso.html: `groups: ["dao-member"]` while the account's wallet
// is in the DAO, so the forum and the wiki can put the player in their DAO members' group. The wallet's address is
// never sent. Without the tick, or out of the DAO, `groups` is empty: the sites cannot tell the two apart.
//
// Switched on by OIDC_KEY_FILE (an RSA private key, made by deploy/community-setup.sh) and OIDC_CLIENTS
// ([{"id":"forum","secret":"…","name":"The forum","redirects":["https://forum…/auth/oidc/callback"]}, …]).
import { createHash, createHmac, createPrivateKey, createPublicKey, randomBytes, sign, timingSafeEqual } from 'node:crypto';

/** @typedef {import('node:http').IncomingMessage} ServerRequest */
/** @typedef {import('node:http').ServerResponse} ServerReply */
/** @typedef {{ id: string, secret: string, name: string, redirects: string[] }} OidcClient */
/** @typedef {{ accountId: string, clientId: string, redirectUri: string, nonce: string | null, challenge: string | null, showDao: boolean, expires: number, authTime: number }} Code */

/** The one group a site can learn, and only when the player asked for it. */
export const DAO_GROUP = 'dao-member';

const CODE_MS = 60_000;
const TOKEN_MS = 10 * 60_000;
const ID_TOKEN_S = 10 * 60;

/** Clients from OIDC_CLIENTS; anything malformed is left out. @param {string | undefined} text @returns {OidcClient[]} */
export function clientsFrom(text) {
  if (!text) return [];
  try {
    const list = /** @type {unknown} */ (JSON.parse(text));
    if (!Array.isArray(list)) return [];
    return list.filter((c) => c && typeof c.id === 'string' && /^[a-z0-9-]{2,40}$/.test(c.id) && typeof c.secret === 'string' && c.secret.length >= 32
      && Array.isArray(c.redirects) && c.redirects.length && c.redirects.every((/** @type {unknown} */ r) => typeof r === 'string' && /^https:\/\/[^\s/]+\/\S*$/.test(r)))
      .map((c) => ({ id: c.id, secret: c.secret, name: typeof c.name === 'string' ? c.name.slice(0, 60) : c.id, redirects: c.redirects }));
  } catch { return []; }
}
/** @param {unknown} a @param {unknown} b */
const same = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && timingSafeEqual(x, y); };
/** @param {unknown} value */
const b64 = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');

/**
 * @param {object} o
 * @param {string} o.issuer e.g. https://gameoflife.digital
 * @param {OidcClient[]} o.clients
 * @param {string} o.privateKeyPem
 * @param {string} o.secret keys the numbers each site gets for a player
 * @param {(req: ServerRequest) => Promise<{ account: import('./types.js').Account } | null>} o.fromRequest
 * @param {(id: string) => Promise<import('./types.js').Account | null>} o.getAccount
 * @param {(account: import('./types.js').Account) => Promise<boolean>} [o.isDaoMember] whether the account's wallet is in the DAO now
 * @param {(res: ServerReply, status: number, body?: unknown) => void} o.send
 * @param {(req: ServerRequest, res: ServerReply) => Promise<Record<string, unknown> | null>} o.bodyOf
 * @param {() => Date} o.now
 */
export function createOidc({ issuer, clients, privateKeyPem, secret, fromRequest, getAccount, isDaoMember = async () => false, send, bodyOf, now }) {
  const key = createPrivateKey(privateKeyPem), publicJwk = /** @type {Record<string, string>} */ (createPublicKey(key).export({ format: 'jwk' }));
  const kid = createHash('sha256').update(publicJwk.n).digest('base64url').slice(0, 16);
  const host = new URL(issuer).host;
  /** @type {Map<string, Code>} */
  const codes = new Map();
  /** @type {Map<string, { accountId: string, clientId: string, showDao: boolean, expires: number }>} */
  const tokens = new Map();
  /** @param {unknown} id */
  const clientOf = (id) => clients.find((c) => c.id === id) || null;
  /** The number that means this player to this site only. @param {string} clientId @param {string} accountId */
  const subjectFor = (clientId, accountId) => createHmac('sha256', secret).update(`oidc:v1:${clientId}:${accountId}`).digest('hex').slice(0, 32);
  // Keep the existing subject and placeholder email stable for sign-in and forum erasure. The public alias
  // has its own derivation so it exposes neither of those values. Both services accept 20 ASCII characters.
  /** @param {string} clientId @param {string} accountId */
  const aliasFor = (clientId, accountId) => {
    const prefix = clientId === 'forum' ? 'Forum' : clientId === 'wiki' ? 'Wiki' : 'Site';
    return prefix + createHmac('sha256', secret).update(`oidc:alias:v1:${clientId}:${accountId}`).digest('hex').slice(0, 15);
  };
  /** Membership is looked up when the site asks, so a player who left the DAO is no longer shown in it.
   * @param {import('./types.js').Account} account @param {string} clientId @param {boolean} showDao */
  const claimsFor = async (account, clientId, showDao) => {
    const sub = subjectFor(clientId, account.id);
    const username = aliasFor(clientId, account.id);
    const groups = showDao && await isDaoMember(account) ? [DAO_GROUP] : [];
    return { sub, preferred_username: username, name: username, email: `${sub.slice(0, 20)}@users.${host}`, email_verified: true, groups };
  };
  const discovery = () => ({
    issuer, authorization_endpoint: `${issuer}/sso.html`, token_endpoint: `${issuer}/api/oidc/token`, userinfo_endpoint: `${issuer}/api/oidc/userinfo`,
    jwks_uri: `${issuer}/api/oidc/jwks`, response_types_supported: ['code'], grant_types_supported: ['authorization_code'], subject_types_supported: ['pairwise'],
    id_token_signing_alg_values_supported: ['RS256'], scopes_supported: ['openid', 'profile', 'email'], token_endpoint_auth_methods_supported: ['client_secret_basic', 'client_secret_post'],
    claims_supported: ['sub', 'preferred_username', 'name', 'email', 'email_verified', 'groups'], code_challenge_methods_supported: ['S256'],
  });
  /** @param {Record<string, unknown>} claims */
  const idToken = (claims) => {
    const head = b64({ alg: 'RS256', typ: 'JWT', kid }), body = b64(claims);
    return `${head}.${body}.${sign('RSA-SHA256', Buffer.from(`${head}.${body}`), key).toString('base64url')}`;
  };
  /** A form body (application/x-www-form-urlencoded), as the token endpoint receives it. @param {ServerRequest} req @returns {Promise<URLSearchParams | null>} */
  const formOf = (req) => new Promise((resolve) => {
    let text = '';
    req.on('data', (/** @type {Buffer} */ d) => { text += d; if (text.length > 8000) { resolve(null); req.destroy(); } });
    req.on('end', () => resolve(new URLSearchParams(text)));
    req.on('error', () => resolve(null));
  });

  /** @param {ServerRequest} req @param {ServerReply} res @param {URL} url @returns {Promise<boolean>} */
  async function handle(req, res, url) {
    if (url.pathname === '/.well-known/openid-configuration' && req.method === 'GET') { send(res, 200, discovery()); return true; }
    const parts = url.pathname.split('/').filter(Boolean);
    if (parts[0] !== 'api' || parts[1] !== 'oidc') return false;
    if (parts[2] === 'jwks' && req.method === 'GET') { send(res, 200, { keys: [{ kty: 'RSA', n: publicJwk.n, e: publicJwk.e, kid, alg: 'RS256', use: 'sig' }] }); return true; }
    // Which site is asking, for the yes-or-no page. Only a registered site with one of its own return addresses.
    if (parts[2] === 'client' && req.method === 'GET') {
      const c = clientOf(url.searchParams.get('client_id'));
      if (!c || !c.redirects.includes(String(url.searchParams.get('redirect_uri')))) { send(res, 400, { error: 'This site may not sign players in through the game.' }); return true; }
      send(res, 200, { id: c.id, name: c.name, host: new URL(String(url.searchParams.get('redirect_uri'))).host });
      return true;
    }
    // Both steps check the same account and registered destination. Preview never issues a code or checks membership.
    if ((parts[2] === 'preview' || parts[2] === 'authorize') && req.method === 'POST') {
      const me = await fromRequest(req);
      if (!me) { send(res, 401, { error: 'Sign in to the game first.' }); return true; }
      const body = await bodyOf(req, res);
      if (!body) return true;
      const c = clientOf(body.client_id), redirect = String(body.redirect_uri || '');
      if (!c || !c.redirects.includes(redirect) || body.response_type !== 'code' || !String(body.scope || '').split(' ').includes('openid')) { send(res, 400, { error: 'This sign-in request is not one the game accepts.' }); return true; }
      if (parts[2] === 'preview') { send(res, 200, { alias: aliasFor(c.id, me.account.id) }); return true; }
      // An S256 challenge is always 43 characters. A half-sent or unsupported challenge is refused, never dropped.
      const challenge = typeof body.code_challenge === 'string' && /^[A-Za-z0-9_-]{43}$/.test(body.code_challenge) &&
        body.code_challenge_method === 'S256' ? body.code_challenge : null;
      if (!challenge && (Object.hasOwn(body, 'code_challenge') || Object.hasOwn(body, 'code_challenge_method'))) {
        send(res, 400, { error: 'Invalid authorization challenge.' });
        return true;
      }
      if (codes.size >= 10_000) codes.delete(/** @type {string} */ (codes.keys().next().value));
      const code = randomBytes(24).toString('base64url');
      codes.set(code, { accountId: me.account.id, clientId: c.id, redirectUri: redirect, nonce: typeof body.nonce === 'string' ? body.nonce.slice(0, 200) : null, challenge, showDao: body.show_dao === true, expires: now().getTime() + CODE_MS,
        authTime: Math.floor(now().getTime() / 1000) });
      const back = new URL(redirect);
      back.searchParams.set('code', code);
      if (typeof body.state === 'string') back.searchParams.set('state', body.state.slice(0, 500));
      back.searchParams.set('iss', issuer);
      send(res, 200, { redirect: back.toString() });
      return true;
    }
    // The site, server to server: the code for an ID token and an access token.
    if (parts[2] === 'token' && req.method === 'POST') {
      const form = await formOf(req);
      if (!form) { send(res, 400, { error: 'invalid_request' }); return true; }
      let id = form.get('client_id'), given = form.get('client_secret');
      const basic = /^Basic (.+)$/.exec(String(req.headers.authorization || ''));
      if (basic) {
        // RFC 6749 2.3.1: the id and the secret are form-encoded before base64. A stray % is a bad client, not a crash.
        const text = Buffer.from(basic[1], 'base64').toString('utf8'), colon = text.indexOf(':');
        try { id = decodeURIComponent(colon < 0 ? text : text.slice(0, colon)); given = decodeURIComponent(colon < 0 ? '' : text.slice(colon + 1)); }
        catch { send(res, 401, { error: 'invalid_client' }); return true; }
      }
      const c = clientOf(id);
      if (!c || !same(given, c.secret)) { send(res, 401, { error: 'invalid_client' }); return true; }
      const entry = codes.get(String(form.get('code') || ''));
      codes.delete(String(form.get('code') || ''));
      const verifier = form.get('code_verifier');
      const pkce = !entry || !entry.challenge || (!!verifier && /^[A-Za-z0-9._~-]{43,128}$/.test(verifier) && createHash('sha256').update(verifier).digest('base64url') === entry.challenge);
      if (form.get('grant_type') !== 'authorization_code' || !entry || entry.expires < now().getTime() || entry.clientId !== c.id || entry.redirectUri !== form.get('redirect_uri') || !pkce) {
        send(res, 400, { error: 'invalid_grant' });
        return true;
      }
      const account = await getAccount(entry.accountId);
      if (!account) { send(res, 400, { error: 'invalid_grant' }); return true; }
      const access = randomBytes(32).toString('base64url'), seconds = Math.floor(now().getTime() / 1000);
      if (tokens.size >= 50_000) tokens.delete(/** @type {string} */ (tokens.keys().next().value));
      tokens.set(access, { accountId: account.id, clientId: c.id, showDao: entry.showDao, expires: now().getTime() + TOKEN_MS });
      const claims = await claimsFor(account, c.id, entry.showDao);
      send(res, 200, { access_token: access, token_type: 'Bearer', expires_in: TOKEN_MS / 1000, scope: 'openid profile email',
        id_token: idToken({ iss: issuer, aud: c.id, iat: seconds, exp: seconds + ID_TOKEN_S, auth_time: entry.authTime, ...(entry.nonce ? { nonce: entry.nonce } : {}), ...claims }) });
      return true;
    }
    if (parts[2] === 'userinfo' && (req.method === 'GET' || req.method === 'POST')) {
      const m = /^Bearer (\S+)$/.exec(String(req.headers.authorization || ''));
      const t = m ? tokens.get(m[1]) : null;
      const account = t && t.expires > now().getTime() ? await getAccount(t.accountId) : null;
      if (!t || !account) { send(res, 401, { error: 'invalid_token' }); return true; }
      send(res, 200, await claimsFor(account, t.clientId, t.showDao));
      return true;
    }
    send(res, 404, { error: 'Not found.' });
    return true;
  }
  function sweep() { const at = now().getTime(); for (const [k, v] of codes) if (v.expires < at) codes.delete(k); for (const [k, v] of tokens) if (v.expires < at) tokens.delete(k); }
  return { handle, sweep, discovery, subjectFor };
}
