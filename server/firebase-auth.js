// Exchange a fresh Firebase sign-in for a local session. Only the UID leaves this module.
// The project and Google's key location are fixed here. Never use a token-supplied key URL.
import { createPublicKey, verify as verifySignature } from 'node:crypto';

const PROJECT = 'pip-the-bot-dbd88';
const CERTS = 'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';
const LOOKUP = 'https://identitytoolkit.googleapis.com/v1/accounts:lookup';

/** @typedef {{sub: string, aud: string, iss: string, auth_time: number, iat: number, exp: number,
 *   user_id?: string, tenant_id?: string, email_verified?: boolean, phone_number?: string,
 *   firebase: { sign_in_provider: string, tenant?: string }}} Claims */
/** @typedef {{ localId?: string, disabled?: boolean, validSince?: string, tenantId?: string }} Account */

/** @param {Claims} c @param {number} seconds */
function current(c, seconds) {
  return [c.auth_time, c.iat, c.exp, seconds].every(Number.isSafeInteger) &&
    seconds - 300 <= c.auth_time && c.auth_time <= c.iat && c.iat <= seconds &&
    seconds < c.exp && c.exp <= c.iat + 3600;
}

/** @param {Claims} c @param {boolean} removing */
function allowed(c, removing) {
  if (c.aud !== PROJECT || c.iss !== 'https://securetoken.google.com/' + PROJECT ||
      typeof c.sub !== 'string' || !c.sub.trim() || c.sub.length > 128 || /[\p{Cc}\p{Cs}]/u.test(c.sub) ||
      (c.user_id !== undefined && c.user_id !== c.sub) || c.tenant_id !== undefined ||
      !c.firebase || c.firebase.tenant !== undefined) return false;
  switch (c.firebase.sign_in_provider) {
    case 'google.com': return c.email_verified === true;
    // A user can remove an unverified registration, but cannot open a game account with it.
    case 'password': return removing || c.email_verified === true;
    case 'phone': return typeof c.phone_number === 'string' && /^\+[1-9]\d{6,14}$/.test(c.phone_number);
    default: return false;
  }
}

/** @param {{projectId: string, apiKey: string, appId: string, fetchFn?: typeof fetch, now?: () => Date}} options */
export function createFirebaseAuth({ projectId, apiKey, appId, fetchFn = fetch, now = () => new Date() }) {
  const configured = projectId === PROJECT && typeof apiKey === 'string' && /^[\w-]+$/.test(apiKey) &&
    typeof appId === 'string' && /^1:\d+:web:[\w-]+$/.test(appId);
  const seconds = () => Math.floor(now().getTime() / 1000);
  /** @type {Map<string, import('node:crypto').KeyObject>} */
  let keys = new Map();
  let expires = 0, refreshAfter = 0;
  /** @type {Promise<void> | null} */
  let loading = null;

  async function loadKeys() {
    const response = await fetchFn(CERTS, { redirect: 'error', signal: AbortSignal.timeout(8000) });
    if (!response.ok) throw new Error();
    const certs = /** @type {Record<string, unknown>} */ (await response.json());
    const control = response.headers.get('cache-control') || '';
    const lifetime = /\bno-(?:cache|store)\b/i.test(control) ? 0 : Number(/\bmax-age=(\d+)/i.exec(control)?.[1] || 0);
    const age = Number(response.headers.get('age') || 0);
    /** @type {typeof keys} */
    const next = new Map();
    for (const [id, pem] of Object.entries(certs)) {
      if (typeof pem !== 'string') continue;
      const key = createPublicKey(pem);
      if (key.asymmetricKeyType === 'rsa') next.set(id, key);
    }
    keys = next;
    expires = seconds() + (Number.isFinite(age) && age >= 0 ? Math.min(lifetime - age, 21_600) : 0);
  }

  /** @param {string} url @param {string} credential */
  function request(url, credential) {
    return fetchFn(url, {
      method: 'POST', redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(8000),
      headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey, 'x-firebase-gmpid': appId },
      body: JSON.stringify({ idToken: credential }),
    });
  }

  return {
    // Firebase deletes only the identity represented by this verified user token. No admin credentials.
    /** @param {string} credential */
    async remove(credential) {
      try {
        if (!configured) return false;
        const response = await request('https://identitytoolkit.googleapis.com/v1/accounts:delete', credential);
        return response.ok;
      } catch { return false; }
    },
    /**
     * @param {unknown} credential
     * @param {{removing?: boolean, reserve?: (uid: string) => boolean}} [options]
     * @returns {Promise<string | null>}
     */
    async verify(credential, { removing = false, reserve } = {}) {
      try {
        if (!configured || typeof credential !== 'string' || credential.length > 16384) return null;
        const parts = credential.split('.');
        if (parts.length !== 3 || parts.some(p => !/^[\w-]+$/.test(p) || Buffer.from(p, 'base64url').toString('base64url') !== p)) return null;
        const [header, payload, signature] = parts;
        const { alg, kid, crit } = /** @type {{alg?: string, kid?: string, crit?: unknown}} */ (JSON.parse(Buffer.from(header, 'base64url').toString()));
        if (alg !== 'RS256' || typeof kid !== 'string' || !kid || kid.length > 128 || crit !== undefined) return null;
        const claims = /** @type {Claims} */ (JSON.parse(Buffer.from(payload, 'base64url').toString()));
        if (!allowed(claims, removing === true) || !current(claims, seconds())) return null;
        // Share concurrent fetches. An unknown key can trigger early rotation at most once per minute.
        if (seconds() >= expires || (!keys.has(kid) && seconds() >= refreshAfter)) {
          if (!loading) {
            refreshAfter = seconds() + 60;
            loading = loadKeys().finally(() => { loading = null; });
          }
          await loading;
        }
        const key = keys.get(kid);
        if (!key || !verifySignature('RSA-SHA256', Buffer.from(header + '.' + payload), key, Buffer.from(signature, 'base64url'))) return null;

        // A signature alone outlives revocation. Check the exact UID and its valid-since time on each exchange.
        if (reserve && !reserve(claims.sub)) return null;
        const response = await request(LOOKUP, credential);
        if (!response.ok) return null;
        const { users } = /** @type {{users?: Account[]}} */ (await response.json());
        if (!Array.isArray(users) || users.length !== 1) return null;
        const user = users[0];
        if (user.localId !== claims.sub || user.tenantId !== undefined ||
            (user.disabled !== undefined && user.disabled !== false)) return null;
        // First-time Google and SMS accounts can have no revocation timestamp.
        if (user.validSince !== undefined || claims.firebase.sign_in_provider === 'password') {
          if (typeof user.validSince !== 'string' || !/^\d{1,12}$/.test(user.validSince) ||
              Number(user.validSince) > claims.auth_time) return null;
        }
        return current(claims, seconds()) ? claims.sub : null;
      } catch {
        // Provider errors can contain credentials and personal information.
        return null;
      }
    },
  };
}
