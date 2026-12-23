// The page the Android app opens in the phone's browser to sign in (public/app-bridge.js, server/app-link.js). Google does
// not let its sign-in run inside an app, so the player signs in here, as on the website: with Google, or with a name and
// a password (MetaMask is not on phones). Then the game hands out a code that works once, for two minutes, and only for
// the app that opened this page (it holds the secret behind the challenge in the address). The green button takes the
// player back into the app with it. A session made here is ended as soon as the code is out.
import { safeNickname } from './nickname.js';
import { handleFor } from './handle.js';
import { api } from './api.js';
import { googleButton, firebaseCredential } from './security.js';
import { store } from './store.js';
import { reusableSession } from './gate.js';
import { SITE_URL } from './config.js';

const APP_ID = 'digital.gameoflife.violentnight', RETURN_PATH = '/app/return';
const ask = new URLSearchParams(location.search);
const state = ask.get('state') || '', challenge = ask.get('challenge') || '', humanAsk = ask.get('human') || '';
const valid = /^[A-Za-z0-9_-]{16,128}$/.test(state) && /^[A-Za-z0-9_-]{43}$/.test(challenge);
const human = /^[a-z-]{2,20}\.\d{10,15}\.[A-Za-z0-9_-]{20,64}$/.test(humanAsk) ? humanAsk : null; // the app's signed bot-check verdict
const android = /android/i.test(navigator.userAgent);

/** @param {string} id */
const byId = (id) => /** @type {HTMLElement} */ (document.getElementById(id));
/**
 * @param {string} tag @param {Record<string, string | ((e: Event) => void)>} [attrs] @param {(Node | string)[]} [kids]
 * @returns {HTMLElement}
 */
function h(tag, attrs = {}, kids = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) { if (typeof v === 'function') node.addEventListener(k.replace(/^on/, ''), v); else if (k === 'text') node.textContent = v; else node.setAttribute(k, v); }
  node.append(...kids);
  return node;
}
const card = byId('app-card'), lead = byId('app-lead');
/** @param {1 | 2} n */
const step = (n) => byId('app-steps').querySelectorAll('li').forEach((li, i) => { li.className = i + 1 < n ? 'done' : i + 1 === n ? 'now' : ''; });

/**
 * The way back into the app. On Android an explicit intent: Chrome keeps a link to the same site inside the browser,
 * so the plain App Link would stay here. Without the app, the browser lands on /app/return, which explains.
 * @param {Record<string, string>} what
 */
function back(what) {
  const query = new URLSearchParams({ ...what, state }).toString(), https = `${SITE_URL}${RETURN_PATH}?${query}`;
  return android ? `intent://${new URL(SITE_URL).host}${RETURN_PATH}?${query}#Intent;scheme=https;package=${APP_ID};S.browser_fallback_url=${encodeURIComponent(https)};end` : https;
}
const cancel = () => h('a', { class: 'btn clay', href: back({ error: 'cancelled' }), text: 'Cancel, back to the app' });

function main() {
  if (!valid) {
    byId('app-steps').hidden = true;
    lead.textContent = 'This page is opened by the PIP the Bot LLM app. Open the app and choose Sign in there.';
    card.replaceChildren(h('p', { class: 'office-row' }, [h('a', { class: 'btn primary', href: './', text: 'Play in the browser instead' })]));
    return;
  }
  // A return address does not tell us who is using this browser. Keep Google and account fields off this step.
  lead.textContent = 'Sign-in is for players aged 18 and over.';
  card.replaceChildren(h('p', { class: 'office-row' }, [
    h('button', { type: 'button', class: 'btn primary', text: 'I am 18 or older', 'data-tip': 'Continue to sign in', onclick: signInOptions }), cancel(),
  ]));
}

function signInOptions() {
  lead.textContent = 'Sign in here, then one tap takes you back to the app. The app gets a key that works once, for two minutes. This page does not stay signed in.';
  const parts = [];
  // Reveal names only after an explicit request to choose a local player.
  const here = store.list().filter(reusableSession);
  if (here.length) {
    const row = h('div', { class: 'office-row' });
    row.append(h('button', { class: 'btn', type: 'button', text: 'Choose player', onclick: () => {
      row.replaceChildren(...store.list().filter(reusableSession).map((p) =>
        h('button', { class: 'btn', type: 'button', text: safeNickname(p.name) || handleFor(p.tag), onclick: () => choose(p) })));
      row.querySelector('button')?.focus();
    } }));
    parts.push(row);
  }
  // Google.
  const box = h('div', { class: 'google-box' }), note = h('p', { class: 'office-note', role: 'status' }), form = passwordForm();
  parts.push(h('h2', { text: here.length ? 'Or sign in' : 'Sign in' }), box, note);
  /** No Google here: the name and the password come open. @param {string} text */
  const without = (text) => { box.hidden = true; note.textContent = text; form.setAttribute('open', ''); };
  api.config().then((c) => {
    if (c.firebaseAuth) {
      const current = () => card.contains(firebase);
      const firebase = h('button', { type: 'button', class: 'btn primary', text: 'Sign in · Firebase', onclick: async () => {
        if (firebase.hasAttribute('disabled')) return;
        firebase.setAttribute('disabled', '');
        fireNote.textContent = '';
        try {
          const token = await firebaseCredential(current, false);
          if (!token || !current()) return;
          const result = await api.signInWithFirebase(token, human);
          if (current()) { twoAccounts = !!c.googleClientId; await finish(result, true); }
          else await api.signOut(result.session).catch(() => {});
        } catch (error) {
          const { status, message } = /** @type {import('./api.js').ApiError} */ (error);
          fireNote.textContent = message === 'Window unavailable' ? 'The sign-in window was blocked. Allow pop-ups for this page, then try again.'
            : status === 429 || status === 423 ? 'Too many tries. Wait a minute, then try again.'
            : status === 404 ? 'This sign-in is switched off right now. Try again later or use another way.' : 'Sign-in was cancelled or failed. Try again.';
        }
        finally { firebase.removeAttribute('disabled'); }
      } });
      const fireNote = h('p', { class: 'office-note', role: 'status' });
      // Two ways can mean Google and they open different accounts, so each says whose games it holds.
      if (c.googleClientId) {
        box.before(h('p', { class: 'soft', text: 'The first two ways open different accounts, even with the same Google address. Games saved with one do not appear with the other.' }),
          h('h3', { text: 'Original Google sign-in' }), h('p', { class: 'soft', text: 'For games you already saved with Google.' }));
      }
      note.after(h('h3', { text: 'Email or Google' }), h('p', { class: 'soft', text: 'A separate account. For new players, or if you used it before.' }), firebase, fireNote);
      if (!c.googleClientId) { box.hidden = true; return; }
    }
    if (!c.googleClientId) return without('Google sign-in is not switched on yet. Use a name and a password.');
    return googleButton(box, c.googleClientId, async (credential) => {
      note.textContent = 'Signing in…';
      try { const result = await api.signInWithGoogle(credential, human); twoAccounts = !!c.firebaseAuth; await finish(result, true); } catch { note.textContent = 'Google sign-in did not work. Try again.'; }
    }, { language: 'en' });
  }).catch(() => without('Google sign-in could not load. Check the connection, or use a name and a password.'));
  parts.push(form, h('p', { class: 'office-row' }, [cancel()]));
  card.replaceChildren(...parts);
  lead.tabIndex = -1; lead.focus();
}

/** A name and a password, with no e-mail; the same accounts as in the game. */
function passwordForm() {
  const name = /** @type {HTMLInputElement} */ (h('input', { id: 'app-name', type: 'text', autocomplete: 'username', maxlength: '32', spellcheck: 'false' }));
  const password = /** @type {HTMLInputElement} */ (h('input', { id: 'app-password', type: 'password', autocomplete: 'current-password', maxlength: '200' }));
  const code = /** @type {HTMLInputElement} */ (h('input', { id: 'app-code', type: 'text', autocomplete: 'off', maxlength: '30', spellcheck: 'false' }));
  const note = h('p', { class: 'office-note', role: 'status' });
  /** @param {string} text */
  const say = (text) => { note.textContent = text; note.classList.add('bad'); };
  /** @param {unknown} error */
  const why = (error) => { const s = /** @type {import('./api.js').ApiError} */ (error).status; return s === 409 ? 'That name is taken.' : s === 401 ? 'That name and password do not match.' : s === 429 ? 'Too many wrong tries. Try again in a quarter of an hour.' : 'That did not work. Try again.'; };
  const typed = () => name.value.normalize('NFKC').trim();
  const wrong = () => (!/^[\p{L}\p{N}][\p{L}\p{N}._-]{1,30}[\p{L}\p{N}]$/u.test(typed()) ? 'A name of 3 to 32 letters or digits.' : password.value.length < 10 ? 'A password of at least 10 characters.' : null);
  /** @param {() => Promise<import('./api.js').SignIn & { recoveryCode?: string }>} attempt */
  const run = async (attempt) => {
    const problem = wrong();
    if (problem) return say(problem);
    note.classList.remove('bad');
    note.textContent = 'Signing in…';
    let r;
    try { r = await attempt(); } catch (error) { return say(why(error)); }
    await finish(r, true);
  };
  return h('details', { class: 'account-password' }, [h('summary', { text: 'A name and a password, with no e-mail' }),
    h('label', { for: 'app-name', text: 'Username' }), name, h('label', { for: 'app-password', text: 'Password' }), password,
    h('div', { class: 'office-row' }, [
      h('button', { class: 'btn primary', type: 'button', text: 'Sign in', onclick: () => run(() => api.signInWithPassword(typed(), password.value, false, human)) }),
      h('button', { class: 'btn', type: 'button', text: 'Make an account', onclick: () => run(() => api.signInWithPassword(typed(), password.value, true, human)) })]),
    h('details', {}, [h('summary', { text: 'Forgot the password?' }), h('label', { for: 'app-code', text: 'Recovery code' }), code,
      h('p', { class: 'soft', text: 'Type the new password in the box above.' }),
      h('div', { class: 'office-row' }, [h('button', { class: 'btn', type: 'button', text: 'Set the new password', onclick: () => run(() => api.recoverPassword(typed(), code.value, password.value, human)) })])]),
    note]);
}

/** A player signed in here already, with their PIN. @param {import('./store.js').Player} p */
function choose(p) {
  if (!store.list().includes(p) || !reusableSession(p)) return main();
  const input = /** @type {HTMLInputElement} */ (h('input', { type: 'password', inputmode: 'numeric', maxlength: '4', autocomplete: 'off', 'aria-label': 'PIN' }));
  const note = h('p', { class: 'office-note', role: 'status' });
  card.replaceChildren(h('h2', { text: `Hi ${safeNickname(p.name) || handleFor(p.tag)}, your PIN` }), input, note,
    h('p', { class: 'office-row' }, [h('button', { class: 'btn primary', type: 'button', text: 'Continue', onclick: async () => {
      const r = await store.checkPin(p, input.value);
      if (!input.isConnected || !reusableSession(p)) return;
      if (r.ok) return finish({ session: /** @type {string} */ (p.session) }, false);
      note.textContent = r.lockedFor ? `Too many wrong tries. Try again in ${Math.ceil(r.lockedFor / 1000)} seconds.` : 'That is not the PIN.';
      note.classList.add('bad');
    } }), cancel()]));
  input.focus();
}

/**
 * Signed in: first the recovery code of a new name account (shown once, before anything else), then the key for the
 * app, then the way back. A session made on this page ends here.
 * @param {{ session: string, recoveryCode?: string, created?: boolean }} r @param {boolean} ours whether this page made the session
 */
async function finish(r, ours) {
  if (leaving) return;
  if (r.recoveryCode) {
    const code = r.recoveryCode;
    card.replaceChildren(h('h2', { text: 'Your recovery code' }), h('p', { class: 'mono big', text: code }),
      h('p', { text: 'Write it down. It is the only way to set a new password, because the game keeps no e-mail. It is shown once.' }),
      h('p', { class: 'office-row' }, [h('button', { class: 'btn primary', type: 'button', text: 'I wrote it down', onclick: () => finish({ session: r.session }, ours) })]));
    return;
  }
  card.replaceChildren(h('p', { text: 'Making the key for the app…' }));
  let key;
  try { key = await api.appHandoff(r.session, challenge); } catch (error) {
    const status = /** @type {import('./api.js').ApiError} */ (error).status;
    card.replaceChildren(h('p', { class: 'office-note bad', text: status === 401 ? 'Your sign-in here has run out. Sign in again.' : 'The key could not be made. Try again in a minute.' }),
      h('p', { class: 'office-row' }, [h('button', { class: 'btn primary', type: 'button', text: 'Sign in again', onclick: () => location.reload() }), cancel()]));
    return;
  }
  if (ours) api.signOut(r.session).catch(() => {});
  if (leaving) return;
  step(2);
  lead.textContent = 'You are signed in. One tap takes you back to the app.';
  const left = h('p', { class: 'soft', role: 'timer' });
  const go = h('a', { class: 'btn go big', href: back({ code: key.code }), text: 'Open PIP the Bot LLM' });
  card.replaceChildren(h('h2', { text: 'Back to the app' }), go, left,
    ...(ours && r.created && twoAccounts ? [h('p', { class: 'soft', text: 'This is a new account, so it has no games yet. If you expected your earlier games, sign in again the other way.' }),
      h('p', { class: 'office-row' }, [h('button', { class: 'btn', type: 'button', text: 'Sign in another way', onclick: () => location.reload() })])] : []), h('p', { class: 'office-row' }, [cancel()]));
  const until = Date.parse(key.expiresAt);
  const tick = () => {
    const s = Math.max(0, Math.ceil((until - Date.now()) / 1000));
    left.textContent = s ? `The key works once, for ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} more.` : 'The key ran out.';
    if (s) return;
    clearInterval(timer);
    go.replaceWith(h('button', { class: 'btn primary', type: 'button', text: 'Sign in again', onclick: () => location.reload() }));
  };
  const timer = setInterval(tick, 1000);
  tick();
}

// Leave no names, PIN inputs or one-time return links in the back/forward cache.
let leaving = false;
let twoAccounts = false; // did the player choose between the two that can mean Google?
addEventListener('pagehide', () => { leaving = true; card.replaceChildren(); });
addEventListener('pageshow', (e) => { if (e.persisted) location.reload(); });
main();
