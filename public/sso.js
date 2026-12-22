// The yes-or-no page of the game's sign-in for the forum and the wiki (server/oidc.js). The site sent the player here
// with its request in the address. A player of this device who is signed in to the game picks themselves (with their
// PIN) and reviews the alias. Only a yes sends a code to the site.
import { store } from './store.js';
import { reusableSession } from './gate.js';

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
const ask = new URLSearchParams(location.search);
const card = byId('sso-card');
let site = '';
/** @param {string} text */
const fail = (text) => { byId('sso-lead').textContent = text; card.replaceChildren(h('p', {}, [h('a', { class: 'btn go', href: './', text: 'Go to the game' })])); };

async function main() {
  const client = await fetch(`/api/oidc/client?${new URLSearchParams({ client_id: ask.get('client_id') || '', redirect_uri: ask.get('redirect_uri') || '' })}`).then((r) => (r.ok ? r.json() : null), () => null);
  if (!client) return fail('This sign-in request did not come from one of the game’s own sites, so nothing happens.');
  site = client.host;
  byId('sso-lead').textContent = `${client.name} (${site}) asks to use your adult game account. Review what this site will see before signing in.`;
  card.replaceChildren(h('p', { class: 'office-row' }, [
    h('button', { type: 'button', class: 'btn primary', text: 'Choose player', onclick: showPlayers }), cancel(),
  ]));
}
// A shared device can have both signed-in and signed-out adults. Only an
// explicit trip to the game should send a later sign-in back to this site.
function gameSignIn() {
  return h('button', { type: 'button', class: 'btn primary', text: 'Sign in to the game', onclick: () => {
    sessionStorage.setItem('sso.return', location.href);
    location.href = './#players';
  } });
}
function showPlayers() {
  const players = store.list().filter(reusableSession);
  if (!players.length) {
    card.replaceChildren(h('h2', { text: 'Sign in to the game first' }),
      h('p', { text: 'Choose your player in the game and sign in. You’ll come back here to review the request.' }),
      h('p', { class: 'office-row' }, [gameSignIn(), cancel()]));
    return;
  }
  card.replaceChildren(h('h2', { text: 'Who are you?' }), h('div', { class: 'office-row' }, players.map((p) => h('button', { class: 'btn', type: 'button', text: p.name || 'Player', onclick: () => choose(p) }))),
    h('p', { text: 'If your player is missing, sign in to the game first.' }),
    h('p', { class: 'office-row' }, [gameSignIn(), cancel()]));
  card.querySelector('button')?.focus();
}
/** The site hears that the player said no. */
function cancel() {
  const back = new URL(String(ask.get('redirect_uri')));
  back.searchParams.set('error', 'access_denied');
  if (ask.get('state')) back.searchParams.set('state', String(ask.get('state')));
  return h('a', { class: 'btn clay', href: back.toString(), text: 'No, go back',
    onclick: () => sessionStorage.removeItem('sso.return') });
}
/** @param {import('./store.js').Player} p */
function choose(p) {
  if (!store.list().includes(p) || !reusableSession(p)) return main();
  const input = /** @type {HTMLInputElement} */ (h('input', { class: 'pin-input', type: 'password', inputmode: 'numeric', maxlength: '4', autocomplete: 'off', 'aria-label': 'PIN' }));
  const note = h('p', { class: 'office-note', role: 'status' });
  card.replaceChildren(h('form', { class: 'pin-card', onsubmit: async (event) => {
    event.preventDefault();
    if (input.disabled) return;
    input.disabled = true;
    const r = await store.checkPin(p, input.value);
    if (!input.isConnected) return;
    if (!store.list().includes(p) || !reusableSession(p)) return showPlayers();
    if (r.ok) return submit(p);
    input.value = '';
    input.disabled = false;
    input.focus();
    note.textContent = r.lockedFor ? `Too many wrong tries. Try again in ${Math.ceil(r.lockedFor / 1000)} seconds.` : 'That is not the PIN.';
    note.classList.add('bad');
  } }, [h('h2', { text: `Hi ${p.name || 'Player'}, your PIN` }), input, note,
    h('p', { class: 'office-row' }, [h('button', { class: 'btn primary', type: 'submit', text: 'Review sign-in' }), cancel()])]));
  input.focus();
}
/** A missing decision only previews the alias. Neither the URL nor a previous player supplies the choice.
 * @param {import('./store.js').Player} p @param {boolean} [badge] */
async function submit(p, badge) {
  const session = p.session;
  const current = () => store.list().includes(p) && reusableSession(p) && p.session === session;
  if (!current()) return showPlayers();
  const review = badge === undefined;
  card.replaceChildren(h('p', { text: review ? 'Checking your alias…' : 'Signing you in…' }));
  /** @type {Record<string, string | boolean | null>} */
  const body = Object.fromEntries(['client_id', 'redirect_uri', 'response_type', 'scope', 'state', 'nonce', 'code_challenge', 'code_challenge_method'].filter((k) => ask.has(k)).map((k) => [k, ask.get(k)]));
  body.adult = true;
  if (!review) body.show_dao = badge;
  const r = await fetch(review ? '/api/oidc/preview' : '/api/oidc/authorize', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${session}` }, body: JSON.stringify(body) }).catch(() => null);
  if (!r) return fail('Could not reach the game. Please try signing in again.');
  const data = await r.json().catch(() => ({}));
  if (leaving) return;
  if (!current()) return showPlayers();
  if (review && r.ok && typeof data.alias === 'string') {
    const heading = h('h2', { class: 'pick-title', tabindex: '-1', text: `Sign in to ${site}?` });
    const showDao = /** @type {HTMLInputElement} */ (h('input', { type: 'checkbox', autocomplete: 'off', id: 'sso-dao', 'aria-describedby': 'sso-badge-note' }));
    card.replaceChildren(heading,
      h('p', {}, ['Your alias here is ', h('strong', { text: data.alias }), '. This site also receives a unique account number and a placeholder email address. Your game name, real email and wallet stay private.']),
      h('p', { class: 'soft', text: 'An existing account may keep its old display name.' }),
      h('label', { class: 'office-row', for: 'sso-dao' }, [showDao, 'Show that I am a DAO member on this site']),
      h('p', { id: 'sso-badge-note', class: 'soft', text: 'Your badge can be public here. Choose separately at each sign-in.' }),
      h('p', { class: 'office-row' }, [h('button', { type: 'button', class: 'btn primary', text: 'Sign in', onclick: () => {
        if (showDao.isConnected && current()) return submit(p, showDao.checked);
        showPlayers();
      } }), cancel(), h('button', { type: 'button', class: 'btn', text: 'Choose another player', onclick: showPlayers })]));
    heading.focus();
  } else if (!review && r.ok && typeof data.redirect === 'string') location.href = data.redirect;
  else if (r.status === 401) {
    card.replaceChildren(h('p', { text: 'Your game sign-in has expired. If the game still shows you as signed in, sign out and sign in again.' }),
      h('p', { class: 'office-row' }, [gameSignIn(), cancel()]));
  } else fail(String(data.error || 'That did not work.'));
}
// Leave no names, PIN inputs or one-time return links in the back/forward cache.
let leaving = false;
addEventListener('pagehide', () => { leaving = true; card.replaceChildren(); });
addEventListener('pageshow', (e) => { if (e.persisted) location.reload(); });
main();
