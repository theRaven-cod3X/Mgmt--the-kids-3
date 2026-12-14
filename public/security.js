// The player's own lock and the two outside services used at registration.
//
// PIN: every player on a shared device sets a 4-digit PIN. It is kept on this device only, as a PBKDF2-SHA-256 hash
// with a random salt (never the digits). It stops brothers, sisters and friends from playing as each other; it is not a
// defence against someone who can read the device's storage, which is why games are kept on our server only for
// players who also sign in with Google (and Google's two-step verification protects that account).
// After 5 wrong tries the player is locked for 1 minute, then twice as long after each further wrong try.
const ITERATIONS = 210_000;
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const unhex = (text) => new Uint8Array(text.match(/../g).map((h) => parseInt(h, 16)));
export const isPin = (text) => /^\d{4}$/.test(String(text));

async function derive(pin, salt, iterations) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, 256));
}
export async function makePin(pin) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return { salt: hex(salt), hash: await derive(pin, salt, ITERATIONS), iterations: ITERATIONS };
}
// { ok } or { ok: false, lockedFor: ms }. Updates the player's try counter; the caller saves the player.
export async function checkPin(player, pin, now = Date.now()) {
  const lock = player.pinLock || { fails: 0, until: 0 };
  if (lock.until > now) return { ok: false, lockedFor: lock.until - now };
  const ok = !!player.pin && isPin(pin) && (await derive(pin, unhex(player.pin.salt), player.pin.iterations)) === player.pin.hash;
  if (ok) { player.pinLock = { fails: 0, until: 0 }; return { ok: true }; }
  const fails = lock.fails + 1;
  player.pinLock = { fails, until: fails >= 5 ? now + 60_000 * 2 ** (fails - 5) : 0 };
  return { ok: false, lockedFor: Math.max(0, player.pinLock.until - now) };
}

// ---------- outside scripts, loaded only on the screens that need them ----------
const loaded = new Map();
function script(src) {
  if (!loaded.has(src)) loaded.set(src, new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = src; s.async = true; s.onload = resolve; s.onerror = () => { loaded.delete(src); reject(new Error('blocked')); };
    document.head.append(s);
  }));
  return loaded.get(src);
}
// Cloudflare Turnstile: calls back with a token, or with null when the check fails or cannot run.
export async function turnstile(box, siteKey, done, { dark = false, language = 'auto' } = {}) {
  await script('https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit');
  window.turnstile.render(box, { sitekey: siteKey, theme: dark ? 'dark' : 'light', language, callback: (token) => done(token), 'error-callback': () => done(null), 'expired-callback': () => done(null) });
}
// Google sign-in: renders Google's own button and calls back with the ID token Google issues.
export async function googleButton(box, clientId, done, { language = 'en' } = {}) {
  await script('https://accounts.google.com/gsi/client');
  window.google.accounts.id.initialize({ client_id: clientId, callback: (r) => done(r.credential), ux_mode: 'popup', use_fedcm_for_prompt: true });
  window.google.accounts.id.renderButton(box, { theme: 'outline', size: 'large', text: 'continue_with', shape: 'pill', locale: language });
}
