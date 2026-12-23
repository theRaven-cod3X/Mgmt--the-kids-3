// A public page must not reveal a game's precise time, even in a continuation
// link. Authenticate the position too, so arbitrary cutoffs cannot probe it.
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto';
import { pagePosition } from './game-pages.js';

/** @param {string} secret @param {() => number} [clock] @param {string[]} [earlier] keys of replaced secrets: their page links still open */
export function galleryCursor(secret, clock = Date.now, earlier = []) {
  // Older installed clients reject a whole page if next exceeds 40 characters.
  // Limit compatibility handles by count and lifetime. Keep no visitor details.
  /** @type {Map<string, { token: string, expires: number }>} */
  const handles = new Map();
  const [key, ...before] = [secret, ...earlier].map((text) => Buffer.from(hkdfSync('sha256', text, '', 'violet-night/gallery-cursor/v1', 32)));
  // 12-byte nonce, 14-byte ciphertext (six bytes of epoch milliseconds and
  // eight ASCII game ID characters), 16-byte tag = 56 URL-safe characters.
  /** @param {string | null} position @param {boolean} [legacy] */
  function seal(position, legacy = false) {
    if (position === null) return null;
    const after = pagePosition(position)?.after;
    if (!after) throw new Error('Invalid gallery position.');
    const payload = Buffer.alloc(14);
    payload.writeUIntBE(Date.parse(after.createdAt), 0, 6);
    payload.write(after.id, 6, 'ascii');
    const nonce = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', key, nonce);
    const token = Buffer.concat([nonce, cipher.update(payload), cipher.final(), cipher.getAuthTag()]).toString('base64url');
    if (!legacy) return token;
    const now = clock();
    for (const [handle, entry] of handles) {
      if (handles.size < 4096 && entry.expires > now) break;
      handles.delete(handle);
    }
    const handle = randomBytes(18).toString('base64url');
    handles.set(handle, { token, expires: now + 15 * 60_000 });
    return handle;
  }

  /** @param {string} value */
  function open(value) {
    if (value.length === 24) {
      const entry = handles.get(value);
      if (!entry || entry.expires <= clock()) return null;
      value = entry.token;
    }
    if (!/^[\w-]{56}$/.test(value)) return null;
    const bytes = Buffer.from(value, 'base64url');
    for (const k of [key, ...before]) {
      try {
        const decipher = createDecipheriv('aes-256-gcm', k, bytes.subarray(0, 12));
        decipher.setAuthTag(bytes.subarray(26));
        const payload = Buffer.concat([decipher.update(bytes.subarray(12, 26)), decipher.final()]);
        const createdAt = new Date(payload.readUIntBE(0, 6)).toISOString();
        return pagePosition(createdAt + '~' + payload.toString('ascii', 6));
      } catch { /* not this key */ }
    }
    return null;
  }
  return { seal, open };
}
