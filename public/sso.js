// The yes-or-no page of the game's sign-in for the forum and the wiki (server/oidc.js). The site sent the player here
// with its request in the address. A player of this device who is signed in to the game picks themselves (with their
// PIN) and says yes; the game then sends them back with a code. Nothing is sent before the yes.
import { store } from './store.js';
import { reusableSession } from './gate.js';
import { safeNickname } from './nickname.js';
import { handleFor } from './handle.js';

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
const scope = (ask.get('scope') || '').split(' ');
const card = byId('sso-card');
/** @param {import('./store.js').Player} player */
const playerLabel = player => safeNickname(player.name) || handleFor(player.tag);
// Off unless the player ticks it: the site then learns that this account is in the DAO, never which wallet.
const showDao = /** @type {HTMLInputElement} */ (h('input', { type: 'checkbox', id: 'sso-dao' }));
/** @param {string} text */
const fail = (text) => { byId('sso-lead').textContent = text; card.replaceChildren(h('p', {}, [h('a', { class: 'btn', href: './', text: 'Go to the game' })])); };

async function main() {
  const client = await fetch(`/api/oidc/client?${new URLSearchParams({ client_id: ask.get('client_id') || '', redirect_uri: ask.get('redirect_uri') || '' })}`).then((r) => (r.ok ? r.json() : null), () => null);
  if (!client) return fail('This sign-in request did not come from one of the game’s own sites, so nothing happens.');
  byId('sso-lead').textContent = [
    `${client.name} (${client.host}) asks to sign you in with your Violet Night account. It gets an ID just for this site.`,
    scope.includes('profile') ? 'The site gets its own generated nickname. You can also show your DAO membership.' : '',
    scope.includes('email') ? 'It gets a placeholder email address that cannot receive messages.' : '',
    'Your game nickname, player number, wallet and contact details stay private.',
  ].filter(Boolean).join(' ');
  card.replaceChildren(h('p', { class: 'office-row' }, [
    h('button', { type: 'button', class: 'btn primary', text: 'Choose player', onclick: showPlayers }), cancel(),
  ]));
}
function showPlayers() {
  const players = store.list().filter(reusableSession);
  if (!players.length) {
    sessionStorage.setItem('sso.return', location.href);
    card.replaceChildren(h('h2', { text: 'Sign in to the game first' }),
      h('p', { text: 'Open the game, choose your player and sign in. You will return here afterwards.' }),
      h('p', { class: 'office-row' }, [h('a', { class: 'btn primary', href: './#players', text: 'Sign in to the game' }), cancel()]));
    return;
  }
  showDao.checked = false;
  card.replaceChildren(h('h2', { text: 'Who are you?' }), h('div', { class: 'office-row' }, players.map((p) => h('button', { class: 'btn', type: 'button', text: playerLabel(p), onclick: () => choose(p) }))),
    ...(scope.includes('profile') ? [h('p', {}, [showDao, ' ', h('label', { for: 'sso-dao', text: 'Show my DAO membership. Everyone on the site may see a badge next to my generated nickname.' })])] : []),
    h('p', { class: 'office-row' }, [cancel()]));
}
/** The site hears that the player said no. */
function cancel() {
  const back = new URL(String(ask.get('redirect_uri')));
  back.searchParams.set('error', 'access_denied');
  if (ask.get('state')) back.searchParams.set('state', String(ask.get('state')));
  return h('a', { class: 'btn clay', href: back.toString(), text: 'No, go back' });
}
/** @param {import('./store.js').Player} p */
function choose(p) {
  if (!store.list().includes(p) || !reusableSession(p)) return main();
  const input = /** @type {HTMLInputElement} */ (h('input', { type: 'password', inputmode: 'numeric', maxlength: '4', autocomplete: 'off', 'aria-label': 'PIN' }));
  const note = h('p', { class: 'office-note', role: 'status' });
  card.replaceChildren(h('h2', { text: `Hi ${playerLabel(p)}, your PIN` }), input, note,
    h('p', { class: 'office-row' }, [h('button', { class: 'btn primary', type: 'button', text: 'Continue', onclick: async () => {
      const r = await store.checkPin(p, input.value);
      if (!input.isConnected || !reusableSession(p)) return;
      if (r.ok) return yes(p);
      note.textContent = r.lockedFor ? `Too many wrong tries. Try again in ${Math.ceil(r.lockedFor / 1000)} seconds.` : 'That is not the PIN.';
      note.classList.add('bad');
    } }), cancel()]));
  input.focus();
}
/** @param {import('./store.js').Player} p */
async function yes(p) {
  card.replaceChildren(h('p', { text: 'Signing you in…' }));
  /** @type {Record<string, string | boolean | null>} */
  const body = Object.fromEntries(['client_id', 'redirect_uri', 'response_type', 'scope', 'state', 'nonce', 'code_challenge', 'code_challenge_method'].filter((k) => ask.has(k)).map((k) => [k, ask.get(k)]));
  body.show_dao = scope.includes('profile') && showDao.checked;
  const r = await fetch('/api/oidc/authorize', { method: 'POST', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer', cache: 'no-store', headers: { 'content-type': 'application/json', authorization: `Bearer ${p.session}` }, body: JSON.stringify(body) });
  const data = await r.json().catch(() => ({}));
  if (leaving) return;
  if (r.ok && typeof data.redirect === 'string') location.href = data.redirect;
  else fail(r.status === 401 ? 'Your game sign-in has run out. Sign in to the game again, then come back.' : String(data.error || 'That did not work.'));
}
// Leave no names, PIN inputs or one-time return links in the back/forward cache.
let leaving = false;
addEventListener('pagehide', () => { leaving = true; card.replaceChildren(); });
addEventListener('pageshow', (e) => { if (e.persisted) location.reload(); });
main();
