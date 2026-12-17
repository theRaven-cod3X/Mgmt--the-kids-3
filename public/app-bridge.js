// Signing in from the Android app, through the phone's browser. Google does not let its sign-in run inside an app
// (it answers "disallowed_useragent"), so the app opens the website's page app-sign-in.html in the browser, the player
// signs in there however they like, and the browser hands the app a code that works once, for two minutes. The code is
// worth something only together with the verifier made here, which never leaves the app (PKCE, as in server/app-link.js).
//
//   inApp()                   true inside the Android app (Tauri), false in a browser tab
//   signInThroughBrowser()    opens the browser and resolves with the sign-in (api.js SignIn), as the other ways do
//   resumeSignIn(playerId)    after PIN unlock: finishes a sign-in interrupted when Android closed the app
//
// Errors carry a reason: 'not-in-app', 'cancelled' (the player said no on the page), 'timeout' (ten minutes went by),
// 'replaced' (a newer sign-in started) or 'failed' (the server refused the code: it ran out or was used).
/// <reference path="./types.d.ts" />
import { IN_APP, SITE_URL } from './config.js';
import { api } from './api.js';
import { store } from './store.js';
import { isAdult } from './gate.js';

/** @typedef {Error & { reason: 'not-in-app' | 'cancelled' | 'timeout' | 'replaced' | 'failed', status?: number }} AppSignInError */
/** @typedef {{ state: string, verifier: string, until: number, playerId: string }} Pending */

export const RETURN_PATH = '/app/return';
const WAIT_MS = 10 * 60_000; // how long the app waits for the player to come back
const KEY = 'app.signIn'; // this sign-in, kept on the device until it ends, in case Android closes the app meanwhile
const STATE = /^[A-Za-z0-9_-]{16,128}$/, CODE = /^[A-Za-z0-9_-]{43}$/;

/** Inside the Android app? */
export const inApp = () => IN_APP;

/** @param {Uint8Array} bytes */
const base64url = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
/** @param {number} n random bytes, in base64url */
const random = (n) => base64url(crypto.getRandomValues(new Uint8Array(n)));
/** The PKCE challenge of a verifier: base64url(SHA-256(verifier)). @param {string} verifier */
export const challengeOf = async (verifier) => base64url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))));
/** @param {string} a @param {string} b */
const same = (a, b) => { let d = a.length ^ b.length; for (let i = 0; i < Math.max(a.length, b.length); i++) d |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0); return d === 0; };
/** @param {AppSignInError['reason']} reason @param {number} [status] @returns {AppSignInError} */
const failure = (reason, status) => Object.assign(new Error(reason), { reason, ...(status ? { status } : {}) });

/**
 * The page the app opens in the browser.
 * @param {string} state @param {string} challenge @param {string | null} [human] a bot-check verdict, handed on at registration
 */
export const signInPage = (state, challenge, human = null) => `${SITE_URL}/app-sign-in.html?${new URLSearchParams({ state, challenge, ...(human ? { human } : {}) })}`;

/**
 * What a link that opened the app says about this sign-in: { code }, { cancelled: true }, or null when it is not about
 * this sign-in at all (another site, another path, another state).
 * @param {string} link @param {string} state
 * @returns {{ code: string } | { cancelled: true } | null}
 */
export function readReturn(link, state) {
  let url;
  try { url = new URL(link); } catch { return null; }
  const theirs = url.searchParams.get('state') || '';
  if (url.origin !== SITE_URL || url.pathname !== RETURN_PATH || !STATE.test(theirs) || !same(theirs, state)) return null;
  const code = url.searchParams.get('code') || '';
  if (CODE.test(code)) return { code };
  return url.searchParams.get('error') ? { cancelled: true } : null;
}

// The local player ID never enters the browser handoff or the redemption request.
/** @param {string} playerId */
function unlocked(playerId) {
  const p = store.current();
  return !!p && !!playerId && p.id === playerId && !!p.pin && isAdult(p);
}

/** @returns {Pending | null} */
function recall() {
  try {
    const p = /** @type {Pending} */ (JSON.parse(localStorage.getItem(KEY) || 'null'));
    if (p && typeof p.playerId === 'string' && p.playerId && typeof p.state === 'string' && STATE.test(p.state)
      && typeof p.verifier === 'string' && CODE.test(p.verifier)
      && Number.isFinite(p.until) && p.until > Date.now()) return p;
    if (p) localStorage.removeItem(KEY); // expired, or saved before the handoff was bound to its player
    return null;
  } catch { return null; }
}
/** @param {Pending | null} p */
const keep = (p) => { try { if (p) localStorage.setItem(KEY, JSON.stringify(p)); else localStorage.removeItem(KEY); } catch {} };

/** @type {((error: AppSignInError) => void) | null} */
let stopWaiting = null;
let attempt = 0;

/**
 * Signs in through the phone's browser. Resolves with the new session for the current player (store it as any other
 * sign-in), or rejects with an AppSignInError.
 * @param {{ playerId: string, human?: string | null }} options human: the player's signed bot-check verdict, if they have one
 * @returns {Promise<import('./api.js').SignIn>}
 */
export async function signInThroughBrowser({ playerId, human = null }) {
  const tauri = window.__TAURI__;
  if (!IN_APP || !tauri || !tauri.opener || !tauri.deepLink) throw failure('not-in-app');
  if (!unlocked(playerId)) throw failure('cancelled');
  const { opener, deepLink } = tauri;
  const mine = ++attempt;
  if (stopWaiting) stopWaiting(failure('replaced'));
  const verifier = random(32), state = random(16), challenge = await challengeOf(verifier);
  if (mine !== attempt) throw failure('replaced');
  if (!unlocked(playerId)) throw failure('cancelled');
  keep({ state, verifier, playerId, until: Date.now() + WAIT_MS });
  return new Promise((resolve, reject) => {
    let settled = false, redeeming = false, unlisten = () => {};
    /** @param {AppSignInError | null} error @param {import('./api.js').SignIn} [result] */
    const end = (error, result) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (stopWaiting === stop) stopWaiting = null;
      try { unlisten(); } catch {}
      keep(null);
      if (error) reject(error);
      else if (!unlocked(playerId)) reject(failure('cancelled'));
      else resolve(/** @type {import('./api.js').SignIn} */ (result));
    };
    /** @param {AppSignInError} error */
    const stop = (error) => end(error);
    stopWaiting = stop;
    const timer = setTimeout(() => end(failure('timeout')), WAIT_MS);
    deepLink.onOpenUrl((urls) => {
      for (const link of urls || []) {
        const back = readReturn(link, state);
        if (!back || settled || redeeming) continue;
        if ('cancelled' in back || !unlocked(playerId)) return end(failure('cancelled'));
        redeeming = true;
        api.appRedeem(back.code, verifier).then((r) => end(null, r), (e) => end(failure('failed', /** @type {import('./api.js').ApiError} */ (e).status)));
        return;
      }
    }).then((off) => {
      if (settled) off(); else unlisten = off;
      if (!unlocked(playerId)) return end(failure('cancelled'));
      return settled ? undefined : opener.openUrl(signInPage(state, challenge, human));
    }).catch(() => end(failure('not-in-app')));
  });
}

/**
 * A cold start has no current player. Only the original player's PIN unlock can resume this sign-in.
 * @param {string} playerId
 * @returns {Promise<import('./api.js').SignIn | null>}
 */
export async function resumeSignIn(playerId) {
  const tauri = window.__TAURI__;
  if (!IN_APP || !tauri?.deepLink || stopWaiting || !unlocked(playerId)) return null;
  const pending = recall();
  if (!pending || pending.playerId !== playerId) return null;
  const mine = ++attempt;
  const links = (await tauri.deepLink.getCurrent().catch(() => null)) || [];
  if (mine !== attempt || !unlocked(playerId) || recall()?.state !== pending.state) return null;
  for (const link of links) {
    const back = readReturn(link, pending.state);
    if (!back) continue;
    keep(null);
    if ('cancelled' in back) return null;
    const result = await api.appRedeem(back.code, pending.verifier);
    return mine === attempt && unlocked(playerId) ? result : null;
  }
  return null;
}
