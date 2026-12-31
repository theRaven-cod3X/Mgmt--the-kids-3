// Pip's passport on two sites. The introduction on malign.io makes it, and its page lives on malign.me/makers/ with the
// music, the artists and the heroes. A browser keeps each site's storage apart, so the two copies are made one again by a
// short trip: malign.me asks, malign.io answers, both keep every stamp of both (oneBook in passport-store.js).
//
// What travels stands after the # of an address, which no server receives. But a browser remembers addresses, and some
// copy that list to a person's other devices. So a passport is sealed first, with keys that never leave the site that
// made them (ECDH P-256, then AES-GCM): the address on its own opens nothing. Nothing is taken away from either site,
// except a passport that its pilot forgot and a journey that has arrived.
import { HOME, isPassportHome, toUrl, tripStart } from './navigation.js';
import { dropTrip, keepBook, keepTrip, keptBook, keptTrip, moveJourney, oneBook, safeBook, sealedJourney } from './passport-store.js';

const MARS = 'https://malign.io', EARTH = new URL(HOME).origin, PAGE = 'passport-trip.html';
/** @typedef {import('./passport-store.js').Box} Box */

const bytes = (/** @type {string} */ text) => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (one) => one.charCodeAt(0));
/** @param {ArrayBuffer | Uint8Array} raw */
const text = (raw) => { let all = ''; for (const one of new Uint8Array(raw)) all += String.fromCharCode(one); return toUrl(all); };
const randomWord = () => text(crypto.getRandomValues(new Uint8Array(12)));
const CURVE = { name: 'ECDH', namedCurve: 'P-256' };

/** This site's own key pair, made once. @returns {Promise<{ open: string, shut: JsonWebKey }>} */
async function newKeys() {
  const pair = await crypto.subtle.generateKey(CURVE, true, ['deriveKey']);
  return { open: text(await crypto.subtle.exportKey('raw', pair.publicKey)), shut: await crypto.subtle.exportKey('jwk', pair.privateKey) };
}
/** @param {JsonWebKey} shut @param {string} open */
async function shared(shut, open) {
  const own = await crypto.subtle.importKey('jwk', shut, CURVE, false, ['deriveKey']), other = await crypto.subtle.importKey('raw', bytes(open), CURVE, false, []);
  return crypto.subtle.deriveKey({ name: 'ECDH', public: other }, own, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
/** @param {unknown} what @param {JsonWebKey} shut @param {string} open the other site's key @returns {Promise<string>} */
export async function sealBook(what, shut, open) {
  const iv = crypto.getRandomValues(new Uint8Array(12)), locked = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await shared(shut, open), new TextEncoder().encode(JSON.stringify(what)));
  return text(iv) + '.' + text(locked);
}
/** @param {unknown} box @param {JsonWebKey} shut @param {string} open @returns {Promise<any>} null when it is not for this site, or broken */
export async function openBook(box, shut, open) {
  try {
    const [iv, locked] = String(box).split('.');
    return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes(iv) }, await shared(shut, open), bytes(locked))));
  } catch { return null; }
}

/** Where a trip may end: a page of one of the two sites, and nothing else. @param {unknown} to @returns {string} the address, or '' */
export function safeStop(to) {
  if (typeof to !== 'string' || to.length > 300) return '';
  let url;
  try { url = new URL(to); } catch { return ''; }
  const known = url.origin === MARS ? /^\/(?:[a-z]{2}\/)?(?:[\w-]+\.html)?$/ : url.origin === EARTH ? /^\/(?:[a-z]{2}\/)?makers\/[\w-]+\.html$/ : null;
  if (!known?.test(url.pathname) || url.pathname.endsWith('/' + PAGE) || url.username || url.password) return '';
  return url.origin + url.pathname + (url.searchParams.get('slow') === '1' ? '?slow=1' : '') + (/^#[\w-]{1,80}$/.test(url.hash) ? url.hash : '');
}

const KIND = /^#(go|ask|box)-([\w-]+)$/;
/** @param {'ask' | 'box'} kind @param {Record<string, unknown>} what */
const pack = (kind, what) => `#${kind}-${toUrl(JSON.stringify(what))}`;
/** @param {string} hash @returns {{ kind: string, what: Record<string, any> } | null} */
function unpack(hash) {
  const found = KIND.exec(hash);
  try { const what = found && JSON.parse(new TextDecoder().decode(bytes(found[2]))); return what && typeof what === 'object' ? { kind: /** @type {string} */ (found?.[1]), what } : null; } catch { return null; }
}

/** @param {string} site */
const pageOf = (site) => (site === MARS ? MARS + '/' : HOME) + PAGE;
/** A short word for what the two sites share, to see whether something changed since they met. It is no secret and no lock.
 * @param {Box | null} [box] */
export function bookPrint(box) {
  let sum = 5381;
  for (const letter of JSON.stringify([keptBook(box), sealedJourney(box).length])) sum = (sum * 33 ^ letter.charCodeAt(0)) >>> 0;
  return sum.toString(36);
}

const sha = async (/** @type {string} */ sealed) => sealed ? text(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(sealed))) : '';

/** What the trip page does with the address it was opened at: the next address, always one of the two sites'.
 * @param {string} site this site's origin @param {string} hash @param {Box | null} [box] @returns {Promise<string>} */
export async function nextStop(site, hash, box) {
  const start = MARS + '/', arrived = unpack(hash), what = arrived?.what || {}, end = safeStop(what.to);
  if (!arrived || (site !== MARS && site !== EARTH)) return start;
  const empty = () => { const { age, pilots, gone } = keptBook(box); return !age && !pilots.length && !gone.length && !sealedJourney(box); };
  let trip = keptTrip(box);
  // Someone who only reads has nothing on either site: no key is made for them on malign.io, and malign.me lets go of its own.
  if (arrived.kind === 'ask' && site === MARS && !trip && !what.has && empty() && typeof what.word === 'string') return pageOf(EARTH) + pack('box', { word: what.word, none: true });
  if (!trip) {
    // A browser that keeps nothing makes no trip.
    trip = { mine: await newKeys(), theirs: '', seat: 0, last: 0, gone: [], word: '', to: '', round: 0, print: '' };
    if (!keepTrip(trip, box)) return arrived.kind === 'go' ? end || HOME + 'passport.html' : start;
  }
  const { mine } = trip;
  const load = async () => ({ ...keptBook(box), journey: site === MARS ? sealedJourney(box) : '', here: site === EARTH ? await sha(sealedJourney(box)) : '' });

  // malign.me sets out.
  /** @param {string} to @param {number} round */
  const ask = async (to, round) => {
    const now = /** @type {import('./passport-store.js').Trip} */ (keptTrip(box)), word = randomWord();
    keepTrip({ ...now, word, to, round, ...(now.theirs ? { print: bookPrint(box) } : {}) }, box);
    return pageOf(MARS) + pack('ask', { key: mine.open, word, to, has: !empty(), ...(now.theirs ? { box: await sealBook(await load(), mine.shut, now.theirs) } : {}) });
  };
  if (arrived.kind === 'go') return site === EARTH ? ask(end || HOME + 'passport.html', 1) : start;

  /** Make the two one, and keep it here. @param {any} came @returns {boolean} */
  const meet = (came) => {
    const theirs = safeBook(came), now = keptTrip(box);
    return Boolean(theirs && now && keepBook(oneBook(keptBook(box), theirs, now.last), box));
  };

  // malign.io answers. It believes a passport only under the key it already knows, and tells it only to malign.me.
  if (arrived.kind === 'ask') {
    if (site !== MARS || typeof what.key !== 'string' || !/^[\w-]{87}$/.test(what.key) || typeof what.word !== 'string') return start;
    const came = what.key === trip.theirs && what.box ? await openBook(what.box, mine.shut, what.key) : null, met = came ? meet(came) : false;
    // The journey is at its new home: the old copy goes.
    if (met && came.here && came.here === await sha(sealedJourney(box))) moveJourney('', box);
    if (what.key !== trip.theirs) keepTrip({ .../** @type {import('./passport-store.js').Trip} */ (keptTrip(box)), theirs: what.key }, box);
    if (met && end.startsWith(MARS)) return end;
    let sealed = '';
    try { sealed = await sealBook(await load(), mine.shut, what.key); } catch { return start; }
    return pageOf(EARTH) + pack('box', { key: mine.open, word: what.word, met, box: sealed });
  }

  // malign.me is back. Only the answer to the trip it made itself counts.
  const to = safeStop(trip.to) || HOME + 'passport.html';
  if (site !== EARTH || !trip.word || what.word !== trip.word) return start;
  if (what.none === true && empty()) { dropTrip(box); return to; }
  if (typeof what.key !== 'string') return to;
  const came = await openBook(what.box, mine.shut, what.key);
  keepTrip({ ...trip, word: '', theirs: came ? what.key : trip.theirs }, box);
  if (!came || !meet(came)) return to;
  const moved = typeof came.journey === 'string' && came.journey !== '' && moveJourney(came.journey, box);
  const now = /** @type {import('./passport-store.js').Trip} */ (keptTrip(box));
  // The first time malign.io could not read what is here. It is told once more, in the same breath.
  const theirs = safeBook(came), says = (/** @type {import('./passport-store.js').Book | null} */ book) => JSON.stringify([book?.age, book?.pilots]), news = !what.met && says(keptBook(box)) !== says(theirs);
  if ((news || moved) && now.round < 2) return ask(to, 2);
  keepTrip({ ...now, to: '', round: 0, print: bookPrint(box) }, box);
  return to;
}

/** On malign.me's side: carry what changed to malign.io now and come back to this page. @returns {boolean} whether the page is leaving */
export function tellMars() {
  if (!isPassportHome(location.hostname, location.pathname) || navigator.onLine === false || !keptTrip()?.theirs) return false;
  location.replace(tripStart(location.origin + location.pathname + location.search));
  return true;
}

/** Links from here back to malign.io take along what changed here, so that Mars shows the same passport. */
export function carryHome() {
  if (!isPassportHome(location.hostname, location.pathname)) return;
  document.addEventListener('click', (event) => {
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button !== 0 || !(event.target instanceof Element)) return;
    const link = event.target.closest('a[href]');
    if (!(link instanceof HTMLAnchorElement) || link.target || navigator.onLine === false) return;
    const to = safeStop(link.href.replace(/^https:\/\/malign\.me\/((?:[a-z]{2}\/)?)makers\/(index|family|map|roadmap|rooftop|community)\.html/, `${MARS}/$1$2.html`)), trip = keptTrip(), book = keptBook();
    // Nothing new since the two sites met, or nothing at all.
    if (!to.startsWith(MARS) || (trip ? trip.print === bookPrint() : !book.age && !book.pilots.length)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    location.assign(tripStart(to));
  }, true);
}
