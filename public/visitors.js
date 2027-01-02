// The visitors' board, for grown-ups (server/visitors-board.js). The ticked facts of a passport arrive after the # of the
// address, which no server receives, and wait in this tab while the visitor signs in. Nothing is sent before Publish: the
// visitor picks a player who is signed in, types that player's PIN, says "I am 18 or older" and sees the card first.
import { adultAnswer } from './age-door.js';
import { LANGUAGES, RTL_LANGUAGES, VISITORS_PLACE } from './config.js';
import { el } from './elements.js';
import { addressLanguage, inLanguage } from './flags.js';
import { reusableSession } from './gate.js';
import { isAnimal, loadLanguage, plain, setLanguage, translateMenus } from './speak.js';
import { store } from './store.js';
import { VISITOR_ANIMALS, VISITOR_STAMPS, factsFrom, readFacts, visitorLabel, visitorName } from './visitor-card.js';

/** @typedef {import('./store.js').Player} Player */
/** @typedef {import('./visitor-card.js').VisitorCard} VisitorCard */
/** @typedef {import('./visitor-card.js').VisitorFacts} VisitorFacts */
/** @typedef {{ ok: boolean, status: number, body: Record<string, unknown> }} Answer */

const place = (/** @type {string} */ id) => /** @type {HTMLElement} */ (document.getElementById(id));
const mine = place('visitors-mine'), all = place('visitors-all'), note = place('visitors-note');
const KEEP = 'visitors.card';

/** The address's language, else the one chosen in the game, else the browser's, else English. */
function firstLanguage() {
  let saved = '';
  try { saved = JSON.parse(localStorage.getItem('gol.lang') || '""'); } catch { /* the browser's language will do */ }
  return [addressLanguage(), saved, navigator.language.slice(0, 2).toLowerCase()].find((one) => Object.hasOwn(LANGUAGES, one) && !isAnimal(one)) || 'en';
}
let code = firstLanguage();
if (!await loadLanguage(code).catch(() => false)) code = 'en';
setLanguage(code);
document.documentElement.lang = code;
document.documentElement.dir = RTL_LANGUAGES.includes(code) ? 'rtl' : 'ltr';
for (const node of document.querySelectorAll('#visitors [data-say]')) node.textContent = plain(node.textContent || '');
document.title = plain('The visitors’ board') + ' · PIP the Bot LLM · 18+';
translateMenus('.pip-sites');

/** @type {[string, string][]} */
const REASONS = [['personal-data', plain('Personal data')], ['hateful', plain('Hateful')], ['sexual', plain('Sexual')], ['illegal', plain('Illegal')], ['spam', plain('Spam')], ['young', plain('Someone under 18')], ['other', plain('Something else')]];
const LETTERS = plain('Use 3 to 16 letters or numbers, and not your real name.');
/** @type {Record<string, string>} */
const REFUSED = {
  shape: LETTERS, long: LETTERS, short: LETTERS, young: plain('That username sounds like someone under 18, and this board is for adults only.'),
  contact: plain('Leave out phone numbers, addresses and other contact details.'), reserved: plain('That username would look like the game or its staff.'),
  reported: plain('That username was reported and is not shown.'),
};

/** @param {string} text @param {boolean} [bad] */
const say = (text, bad = false) => { note.textContent = text; note.classList.toggle('bad', bad); };
/** @param {string} text @param {() => unknown} onclick @param {string} [cls] */
const button = (text, onclick, cls = 'btn') => el('button', { type: 'button', class: cls, text, 'data-tip': text, onclick });
/** @param {import('./elements.js').Child[]} parts @param {boolean} [focus] */
function show(parts, focus = true) {
  say('');
  mine.replaceChildren(.../** @type {Node[]} */ (parts.filter(Boolean)));
  if (focus) /** @type {HTMLElement | null} */ (mine.querySelector('input:not([disabled]), button'))?.focus();
}

/** @param {string} path @param {{ method?: string, session?: string | null, body?: object }} [how] @returns {Promise<Answer>} */
async function ask(path, { method = 'GET', session, body } = {}) {
  try {
    const r = await fetch('/api/' + path, { method, cache: 'no-store', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer',
      headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...(session ? { authorization: 'Bearer ' + session } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const answer = await r.json().catch(() => null);
    return { ok: r.ok, status: r.status, body: answer && typeof answer === 'object' ? answer : {} };
  } catch { return { ok: false, status: 0, body: {} }; }
}
/** @param {Answer} answer */
const trouble = ({ status }) => plain(status === 404 ? 'The board is not open.' : status === 429 ? 'Too many tries. Wait a minute, then try again.' : status === 423 ? 'Please wait a minute and try again.' : 'That did not work. Try again.');

/** A card from the server, or null when it is not one. @param {unknown} value @returns {VisitorCard | null} */
function cardFrom(value) {
  if (!value || typeof value !== 'object') return null;
  const { name, number, ...rest } = /** @type {Record<string, unknown>} */ (value), facts = readFacts(rest);
  if (!facts || !Number.isInteger(number) || (name !== null && !visitorName(name))) return null;
  return { name: name === null ? null : visitorName(name), number: Number(number), ...facts };
}
/** The card as everyone sees it. @param {VisitorFacts} facts @param {string} label */
function picture(facts, label) {
  const line = (/** @type {string} */ icons, /** @type {string} */ words) => el('span', { role: 'img', 'aria-label': words, text: icons });
  const animal = facts.animal === undefined ? null : VISITOR_ANIMALS[facts.animal];
  return el('p', { class: 'visitors-card' }, [el('b', { text: label, translate: 'no', dir: 'auto' }),
    animal && line(animal[0], plain(animal[1])),
    facts.stamps && line(facts.stamps.map((s) => VISITOR_STAMPS[s][0]).join(' ') || '–', `${plain('Stamps')} (${facts.stamps.length}): ${facts.stamps.map((s) => plain(VISITOR_STAMPS[s][1])).join(', ')}`),
    facts.stars !== undefined && line(`★ ${facts.stars}`, `${plain('Hidden stars')}: ${facts.stars}`)]);
}

// ---------- everyone's cards ----------
async function drawAll() {
  const answer = await ask('visitors');
  if (!answer.ok || !Array.isArray(answer.body.cards)) return all.replaceChildren(el('p', { text: trouble(answer) }));
  const cards = answer.body.cards.map(cardFrom).filter((card) => card !== null);
  all.replaceChildren(cards.length ? el('ol', { class: 'visitors-list' }, cards.map(row)) : el('p', { text: plain('No cards yet. Yours could be the first.') }));
}
/** @param {VisitorCard} card */
function row(card) {
  const item = el('li', {}, [picture(card, visitorLabel(card))]);
  // Only a username is somebody's own words. An anonymous card has none, so there is nothing to report.
  if (card.name !== null) {
    const open = button(plain('Report'), () => { open.remove(); item.append(report(card)); item.querySelector('select')?.focus(); });
    open.setAttribute('aria-label', plain('Report') + ' ' + visitorLabel(card));
    item.append(open);
  }
  return item;
}
/** The game's own notice (public/reports.js): a reason, a word of good faith and a receipt. @param {VisitorCard} card */
function report(card) {
  const reason = /** @type {HTMLSelectElement} */ (el('select', { 'aria-label': plain('Reason') }, REASONS.map(([value, words]) => new Option(words, value))));
  const said = el('p', { role: 'status' });
  const form = el('form', { class: 'visitors-report', onsubmit: async (/** @type {Event} */ event) => {
    event.preventDefault();
    send.setAttribute('disabled', '');
    const { ok, status, body } = await ask('reports', { method: 'POST', body: { kind: 'name', visitor: visitorLabel(card), ...(reason.value === 'young' ? { reason: 'other', note: 'Someone under 18' } : { reason: reason.value }), goodFaith: true } });
    if (ok) { form.replaceChildren(said); said.textContent = plain('Your report {ref} has arrived.', { ref: body.ref }); return; }
    send.removeAttribute('disabled');
    said.textContent = trouble({ ok, status, body });
  } }, [reason, el('label', { class: 'visitors-tick' }, [el('input', { type: 'checkbox', required: true }), el('span', { text: plain('I report this in good faith: as far as I know, what I say is true.') })]), said]);
  const send = el('button', { type: 'submit', class: 'btn', text: plain('Send the report'), 'data-tip': plain('Send the report') });
  form.insertBefore(send, said);
  return form;
}

// ---------- your card ----------
/** @type {VisitorFacts | null} what the passport page sent along */
let brought = null;
const signIn = () => button(plain('Sign in'), () => { sessionStorage.setItem('sso.return', location.origin + VISITORS_PLACE); location.href = './#players'; }, 'btn primary');

function start(focus = false) {
  show([el('p', { text: plain(brought ? 'Your passport’s card has arrived. Sign in to see it and publish it.' : 'Sign in to publish, change or delete your card.') }), button(plain('Choose player'), players, 'btn primary')], focus);
}
function players() {
  const ready = store.list().filter(reusableSession);
  if (!ready.length) return show([el('p', { text: plain('Sign in to the game first. Then you come back here.') }), signIn()]);
  show([el('p', { text: plain('Whose card is it?') }), el('div', { class: 'actions' }, [...ready.map((p) => button(p.name || plain('Player'), () => pin(p))), signIn()])]);
}
/** @param {Player} p */
function pin(p) {
  const input = /** @type {HTMLInputElement} */ (el('input', { class: 'pin-input', type: 'password', inputmode: 'numeric', maxlength: 4, autocomplete: 'off', 'aria-label': 'PIN', required: true }));
  const adult = /** @type {HTMLInputElement} */ (el('input', { type: 'checkbox', required: true }));
  show([el('form', { onsubmit: async (/** @type {Event} */ event) => {
    event.preventDefault();
    if (input.disabled || !adult.checked) return;
    input.disabled = true;
    const r = await store.checkPin(p, input.value);
    if (!input.isConnected) return;
    if (!store.list().includes(p) || !reusableSession(p)) return players();
    if (r.ok) return desk(p);
    input.value = '';
    input.disabled = false;
    input.focus();
    say(r.lockedFor ? plain('Too many wrong tries. Try again in {s} seconds.', { s: Math.ceil(r.lockedFor / 1000) }) : plain('That is not the PIN. Try again.'), true);
  } }, [el('p', { text: plain('Hi {name}, enter your PIN', { name: p.name || plain('Player') }) }), input, el('label', { class: 'visitors-tick' }, [adult, el('span', { text: plain('I am 18 or older') })]),
    el('p', { class: 'actions' }, [el('button', { type: 'submit', class: 'btn primary', text: plain('Go on'), 'data-tip': plain('Go on') }), button(plain('Back'), players)])])]);
}
/** Whether this is still the same signed-in player. @param {Player} p @param {string | null | undefined} session */
const still = (p, session) => store.list().includes(p) && reusableSession(p) && p.session === session;

/** @param {Player} p @param {string} [done] what to say once the desk is drawn */
async function desk(p, done = '') {
  const session = p.session;
  show([el('p', { text: plain('Looking for your card…') })], false);
  const answer = await ask('visitors/mine', { session });
  if (!still(p, session)) return players();
  if (answer.status === 401) { show([el('p', { text: plain('Your session has ended. Sign in again.') }), signIn()]); return; }
  if (!answer.ok) { show([button(plain('Try again'), () => desk(p), 'btn primary')]); return say(trouble(answer), true); }
  const card = cardFrom(answer.body.card);
  if (card && !brought) {
    show([picture(card, visitorLabel(card)), el('p', { class: 'actions' }, [button(plain('Change my card'), () => edit(p, card), 'btn primary'), button(plain('Delete my card'), () => sure(p, card), 'btn clay')])], false);
    mine.querySelector('button')?.focus();
  } else edit(p, card);
  say(done);
}

/** @param {Player} p @param {VisitorCard | null} card the one on the board now */
function edit(p, card) {
  const session = p.session;
  const { name: _name, number: _number, ...kept } = card ?? { name: null, number: 0 };
  const has = /** @type {VisitorFacts} */ (brought ?? kept);
  const input = /** @type {HTMLInputElement} */ (el('input', { type: 'text', maxlength: 64, autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', id: 'visitors-name', 'aria-describedby': 'visitors-hint', value: card?.name ?? '' }));
  const named = /** @type {HTMLInputElement} */ (el('input', { type: 'radio', name: 'who', value: 'named', checked: !!card?.name }));
  const nobody = /** @type {HTMLInputElement} */ (el('input', { type: 'radio', name: 'who', value: 'nobody', checked: !card?.name })); // the private answer is the one picked to begin with
  /** @type {[keyof VisitorFacts, string, HTMLInputElement][]} */
  const ticks = /** @type {[keyof VisitorFacts, string][]} */ ([['animal', 'My animal'], ['stamps', 'My stamps'], ['stars', 'Hidden stars']]).filter(([key]) => has[key] !== undefined)
    .map(([key, words]) => [key, plain(words), /** @type {HTMLInputElement} */ (el('input', { type: 'checkbox', checked: true }))]);
  const nameBox = el('div', {}, [el('label', { for: 'visitors-name', text: plain('Username') }), input, el('p', { class: 'soft', id: 'visitors-hint', text: LETTERS + ' ' + plain('Our rules check the username before it is shown, and OpenAI’s ChatGPT may check it too.') })]);
  const view = el('div', { 'aria-live': 'polite' });
  const publish = el('button', { type: 'submit', class: 'btn primary', text: plain('Publish my card'), 'data-tip': plain('Publish my card') });
  const facts = () => /** @type {VisitorFacts} */ (Object.fromEntries(ticks.filter(([, , tick]) => tick.checked).map(([key]) => [key, has[key]])));
  function draw() {
    nameBox.hidden = !named.checked;
    const name = named.checked ? visitorName(input.value) : null, ready = named.checked ? !!name : Object.keys(facts()).length > 0;
    input.setAttribute('aria-invalid', String(named.checked && !name && input.value.trim() !== ''));
    publish.toggleAttribute('disabled', !ready);
    view.replaceChildren(ready ? picture(facts(), (name ?? 'Visitor') + '#····') : el('p', { class: 'soft', text: named.checked ? plain('Type a username to see your card.') : plain('An anonymous card needs something to show.') }));
  }
  const form = el('form', { oninput: draw, onsubmit: async (/** @type {Event} */ event) => {
    event.preventDefault();
    if (publish.hasAttribute('disabled')) return;
    if (!still(p, session)) return players();
    publish.setAttribute('disabled', '');
    say(plain('Publishing…'));
    const answer = await ask('visitors', { method: 'PUT', session, body: { adult: true, name: named.checked ? visitorName(input.value) : null, ...facts() } });
    if (!form.isConnected) return;
    if (answer.ok) { brought = null; sessionStorage.removeItem(KEEP); drawAll(); return desk(p, plain('Your card is on the board.')); }
    draw();
    if (answer.status === 401) return players();
    if (answer.status !== 422) return say(trouble(answer), true);
    say(`${REFUSED[String(answer.body.reason)] ?? plain('Please choose a kinder username.')} ${plain('How about {name}?', { name: answer.body.suggestion })}`, true);
    input.focus();
  } }, [
    el('fieldset', {}, [el('legend', { text: plain('How should your card be signed?') }),
      el('label', { class: 'visitors-tick' }, [nobody, el('span', { text: plain('Anonymous: “Visitor” and a number') })]), el('label', { class: 'visitors-tick' }, [named, el('span', { text: plain('With a username I choose') })]), nameBox]),
    ticks.length ? el('fieldset', {}, [el('legend', { text: plain('What should it show?') }), ...ticks.map(([, words, tick]) => el('label', { class: 'visitors-tick' }, [tick, words]))])
      : el('p', {}, [el('a', { href: inLanguage('https://malign.io/passport.html', code), rel: 'noreferrer', text: plain('To show your animal, stamps or stars, start from your passport.') })]),
    view, el('p', { class: 'soft', text: plain('Everyone who opens this page can see your card. The board keeps no date, age or element with it. You can delete it here at any time.') }),
    el('p', { class: 'actions' }, [publish, card && button(plain('Delete my card'), () => sure(p, card), 'btn clay')])]);
  show([form], false);
  draw();
  (named.checked ? named : nobody).focus();
}
/** @param {Player} p @param {VisitorCard} card */
function sure(p, card) {
  const session = p.session;
  show([el('p', { text: plain('Delete {name} from the board? It leaves the board at once.', { name: visitorLabel(card) }) }), el('p', { class: 'actions' }, [button(plain('Keep my card'), () => desk(p), 'btn primary'),
    button(plain('Yes, delete it'), async () => {
      if (!still(p, session)) return players();
      const answer = await ask('visitors', { method: 'DELETE', session });
      if (!answer.ok) return answer.status === 401 ? players() : say(trouble(answer), true);
      drawAll();
      desk(p, plain('Your card is deleted.'));
    }, 'btn clay')])]);
}

function begin() {
  // A device that Pip knows as a child's or a teenager's goes back to Mars, as on the game's front page (boot.js).
  let age = null;
  try { age = localStorage.getItem('pip.age'); } catch { /* a browser that keeps nothing */ }
  if (age === 'kids' || age === 'teens') { mine.replaceChildren(); all.replaceChildren(); location.replace('https://malign.io/'); return; }
  try {
    const arrived = factsFrom(location.hash);
    if (arrived) sessionStorage.setItem(KEEP, JSON.stringify(arrived));
    if (location.hash.startsWith('#card-')) history.replaceState(null, '', location.pathname + location.search);
    brought = readFacts(JSON.parse(sessionStorage.getItem(KEEP) || 'null'));
  } catch { brought = factsFrom(location.hash); }
  // Nothing is asked of the server before the visitor has told their birth year at the door.
  adultAnswer.addEventListener('click', () => { start(); drawAll(); });
}
// Leave no name or PIN box in the back/forward cache.
addEventListener('pagehide', () => mine.replaceChildren());
addEventListener('pageshow', (event) => { if (event.persisted) location.reload(); });
begin();
