import { N, TEAMS, step, place, population, createWorld, createPreview, mosaic, newGameId, placeContinued, sizes, generationLimit, replayCap, MAX_LEVEL, colorOf, fromDigits, endState, shrinkLevels } from './life.js';
import { nextSquare, zoomBoard } from './zoomboard.js';
import { MOODS, moodOf, faceEl } from './faces.js';
import { startTour, endTour, installTips, say, unsay, setAside, touring } from './popups.js';
import { handbookText } from './handbook.js';
import { BOOK } from './book.js';
import { startPlatform, installKind, install, onInstallChange } from './platform.js';
import { checkNickname, suggestNickname, safeNickname } from './nickname.js';
import { snakeRing } from './snakes.js';
import { ageDestination, ageGroupFor, ageRoute, isAdult, reusableSession, setupRoute } from './gate.js';
import { setupFlights, youthDestination } from './views.js';
import { store } from './store.js';
import { profileKinds, disclosure, canLinkWallet, revokeSharing, bindAccount, endSession, deviceTotals } from './player-profile.js';
import { gameShelf, sceneGames, openSceneGame } from './scene-games.js';
import { launchArcade, closeArcade, resetArcade, launchInvitedRound } from './arcade-profile.js';
import { mountFilm } from './film.js';
import { HEROES, artSvg } from './hero-art.js';
import { filmArt } from './film-art.js';
import { icon, groupNavigation, locationLabel, paintMusic, showPersistence, trapTab } from './stage.js';
import { mountPractice } from './practice.js';
import { sound } from './sound.js';
import { publicIdentity, eligible, publication, shareMessage, reviewDialog } from './share.js';
import { handleFor, safePlayerNumber } from './handle.js';
import { api } from './api.js';
import { availableWallets, connectWallet, shortAddress, signMessage, WALLETS } from './wallet.js';
import { isCosmosAddress } from './bech32.js';
import { pipLine } from './pip-lines.js';
import { christmasScene, pipFace, planetScene, sketch, paintBlob } from './scenes.js';
import { invitePage } from './invite.js';
import { invitationFromHash, inviteBoard, seededGame } from './invite-code.js';
import { worldFacts, BADGES } from './traits.js';
import { inbox, pipName } from './inbox.js';
import { makePin, turnstile, googleButton, firebaseCredential } from './security.js';
import { pipTopic, PIP_FAQ, PIP_VOICELESS } from './pip-chat.js';
import { createPipClient } from './pip-the-bot.js';
import { t, plain, setLanguage, language, baseLanguage, isAnimal } from './i18n.js';
import { API_URL, SITE_URL, REPO_URL, STORE_URL, FUNDING, GAME_STARS, LANGUAGES, LANGUAGE_GROUPS, LANGUAGES_WANTED, RTL_LANGUAGES, PLAYER_KINDS, VALUES, PRESET_WORLD, AI_NAME, AI_BOARDS, TEAM_COLORS, MILESTONE, PIP_FRIENDS, HOSTING_REFERRAL, MIN_AGE, SITES, COMMUNITY_OPEN, PRIVACY_CONTACT } from './config.js';
import { REPORT_REASONS, REPORT_NOTE_MAX } from './reports.js';
import { STATIONS, phaseOf, stationWords, stationsMet, addToBook, seasonWords } from './stations.js';
import { STATION } from './season.js';
import { inApp, signInThroughBrowser, resumeSignIn } from './app-bridge.js';
// Pip's voice: when its money is spent, he says so once per pause (see PIP_VOICELESS) and names the day it comes back.
const voiceless = { said: /** @type {string | null | undefined} */ (undefined), turn: 0 };
/** The day Pip's voice comes back, in the player's language: "16 December". @param {string | null} day YYYY-MM-DD, or null (tomorrow) */
function voiceDay(day) {
  const at = day ? Date.parse(day) : Date.now() + 86_400_000;
  try { return new Intl.DateTimeFormat(baseLanguage(), { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(at); } catch { return new Date(at).toISOString().slice(0, 10); }
}

// The shapes this file works with. A player and the games they played are kept by store.js on this device; a game
// from the server's gallery comes as api.js describes it. Every field below is one the code here already relies on.
/**
 * @typedef {import('./store.js').Player} Player
 * @typedef {import('./store.js').GameRecord} GameRecord a finished game as a player keeps it on this device
 * @typedef {'lives' | 'dies'} Guess
 * @typedef {ReturnType<typeof createWorld>} World a world that runs one generation at a time (life.js)
 * @typedef {ReturnType<typeof createPreview>} Preview a drawing running on its own (life.js)
 * @typedef {ReturnType<typeof setTimeout>} Timer
 */
/**
 * The game just finished, as the result screen shows it: the record, plus what is only shown and never stored.
 * @typedef {GameRecord & { record: GameRecord, shareState?: string, pip: string | null, fullLevels: string, facts?: import('./traits.js').Facts | null, stickers?: string[] }} LastGame
 */
/**
 * Any game a picture can be made of: one from this device or one from the gallery. Only `id` is always there.
 * @typedef {object} Mosaic
 * @property {string} id
 * @property {string} [levels]
 * @property {boolean} right
 * @property {Guess | null} [guess]
 * @property {number} [generations]
 * @property {string | null} [name]
 * @property {string} [at] games kept on this device carry 'at'
 * @property {string} [createdAt] the gallery's carry 'createdAt'
 * @property {string} [small]
 * @property {string} [big]
 * @property {number} [level]
 * @property {number} [size]
 * @property {string | null} [team]
 * @property {string | null} [parent]
 * @property {boolean} [parentPublic]
 * @property {boolean} [shared]
 * @property {boolean} [preview] a public thumbnail without its full drawings
 * @property {string | null} [end]
 * @property {string} [proof]
 * @property {boolean} [alive]
 * @property {boolean} [crypto]
 * @property {boolean} [versus]
 */
/**
 * What el() takes. Attributes: `text` and `html` fill the element, `on…` are listeners, false and null are left out.
 * @typedef {Node | string | null | undefined | false} Child
 * @typedef {(event: Event) => unknown} Listener
 * @typedef {string | number | boolean | null | undefined | Listener} AttrValue
 */

const WIN = ['#EFE6D2', '#BFD6EE', '#7FAEDD', '#1F5FA8', '#12305C'];
const LOSE = ['#EFE6D2', '#F1C9B8', '#E08E6F', '#C8553D', '#6E2415'];
const SPEED = 20; // generations per second while the result plays out
const motion = matchMedia('(prefers-reduced-motion: reduce)');
// Bigger and slower (for seniors, and anyone who likes it calm): bigger words and squares, worlds that run slower, and
// calm mode on. A setting kept on this device; https://gameoflife.digital/?slow=1 switches it on (and ?slow=0 off).
{
  const asked = new URLSearchParams(location.search).get('slow');
  if (asked === '1' || asked === '0') {
    store.setSlow(asked === '1');
    try { const u = new URL(location.href); u.searchParams.delete('slow'); history.replaceState(history.state, '', u.pathname + u.search + u.hash); } catch { /* not allowed here */ }
  }
}
let calm = motion.matches || store.slow(); // calm mode: no motion. The system's wish, or Bigger and slower.
const slowFactor = () => (store.slow() ? 2.5 : 1); // how much slower worlds run in Bigger and slower
const applySlow = () => {
  calm = motion.matches || store.slow();
  document.documentElement.classList.toggle('slow', store.slow());
  document.documentElement.classList.toggle('calm', calm);
};
applySlow();
motion.addEventListener('change', applySlow);
const invite = new URLSearchParams(location.search).get('invite');
/** @typedef {import('./invite-code.js').InviteBoard} InviteBoard */
/** @typedef {import('./invite-code.js').Invitation} Invitation */
/** @type {{board?:InviteBoard,incoming?:Invitation|'invalid',showPip?:boolean,createPrivate?:boolean}|null} */
let nextInvite=null;
/** @type {typeof nextInvite | {board:InviteBoard,createPrivate:boolean,incoming?:Invitation}} */
let afterInviteLogin=null;

// Keep the incoming fragment out of subsequent history entries, reports, and account URLs.
// It supplies neither a player nor an age, and opening it makes no invitation API request.
function takeInvite() {
  if (!location.hash.startsWith('#join-')) return;
  afterInviteLogin=null;
  nextInvite={incoming:invitationFromHash(location.hash) || 'invalid'};
  try { history.replaceState(history.state,'','#invite'); }
  catch { nextInvite=null; }
}

// The page's own elements (index.html) are always there. The few made later (Pip, the play button, the player's menu)
// are checked where they are looked up.
/** @param {string} id @returns {HTMLElement} */
const $ = (id) => /** @type {HTMLElement} */ (document.getElementById(id));
const view = $('view');
/**
 * @param {string} tag
 * @param {Record<string, AttrValue>} [attrs]
 * @param {Child | Child[]} [children]
 * @returns {HTMLElement}
 */
const el = (tag, attrs = {}, children = []) => {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'text') node.textContent = /** @type {string} */ (v);
    else if (k === 'html') node.innerHTML = /** @type {string} */ (v);
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), /** @type {Listener} */ (v));
    else if (v !== false && v != null) node.setAttribute(k, v === true ? '' : /** @type {string} */ (v)); // numbers are written as text
  }
  node.append(.../** @type {(Node | string)[]} */ (/** @type {Child[]} */ ([]).concat(children).filter(Boolean)));
  return node;
};
/** @param {string} label @param {Listener} onclick @param {string} [kind] */
const button = (label, onclick, kind = '') => el('button', { class: `btn ${kind}`, type: 'button', text: label, onclick });
/** @param {string} label @param {string} href @param {string} [kind] */
const link = (label, href, kind = '') => el('a', { class: `btn ${kind}`, href, text: label });
// The bottom bar of a game works like a music player, the same in every round: back on the left (orange), play or
// stop in the middle (the round button), forward on the right (green). `where` names the step an arrow leads to; it is
// read out and shown when a finger or the mouse rests on it. A forward arrow that is not ready yet (`locked`) shows a
// padlock and stays tappable: tapping it says what to do first, and the play button wiggles.
const ARROW_ICON = {
  prev: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 4 7 12l8 8" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  next: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 4 8 8-8 8" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  skip: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5.5v13l9.5-6.5z" fill="currentColor"/><rect x="16" y="5.5" width="3.2" height="13" rx="1.4" fill="currentColor"/></svg>',
  grid: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="7" height="7" rx="1.6" fill="currentColor"/><rect x="13" y="4" width="7" height="7" rx="1.6" fill="currentColor"/><rect x="4" y="13" width="7" height="7" rx="1.6" fill="currentColor"/><rect x="13" y="13" width="7" height="7" rx="1.6" fill="currentColor"/></svg>',
  lock: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10.5" width="14" height="10" rx="2.6" fill="currentColor"/><path d="M8.2 10.5V8a3.8 3.8 0 0 1 7.6 0v2.5" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>',
  check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.6 4.6L19 7.5" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.2v13.6L19 12z" fill="currentColor"/></svg>',
};
// A word of ten letters or more gets slightly smaller letters, so it stays in one piece on a narrow button.
// (Scripts written without spaces break between any two letters anyway.)
/** @param {string} label */
const hasLongWord = (label) => !/[\u0E00-\u0E7F\u3040-\u30FF\u4E00-\u9FFF]/.test(label) && label.split(/\s+/).some((w) => w.length >= 10);
/**
 * @param {'prev' | 'next'} dir
 * @param {string} label
 * @param {() => unknown} onclick
 * @param {{ where?: string, disabled?: boolean | null, icon?: keyof typeof ARROW_ICON, locked?: string, ready?: boolean }} [options]
 */
const arrow = (dir, label, onclick, { where = '', disabled = false, icon = dir, locked = '', ready = false } = {}) => el('button', {
  class: `btn arrow ${dir}` + (locked ? ' locked' : '') + (ready ? ' ready' : '') + (hasLongWord(label) ? ' long' : ''), type: 'button', disabled, 'aria-disabled': locked ? 'true' : null,
  'aria-label': locked ? `${label}: ${locked}` : where ? `${label}: ${where}` : label, 'data-tip': locked || where || label,
  onclick: locked ? () => { buzz([30, 40, 30]); say(locked); nudgePad(); } : () => { head(dir === 'prev' ? 'back' : 'forward'); onclick(); },
}, [el('span', { class: 'arrow-icon', html: ARROW_ICON[locked ? 'lock' : icon] }), el('span', { class: 'arrow-label', text: label })]);
// The round button in the middle of the bar. kind: 'go' (green: this is the thing to do now), 'busy' (orange: it is
// running, press to stop or pause) or 'quiet' (plain: you may, but the green arrow is the way on).
const PAD_ICON = {
  play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.2v13.6L19 12z" fill="currentColor"/></svg>',
  pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="5" width="4.2" height="14" rx="1.6" fill="currentColor"/><rect x="13.8" y="5" width="4.2" height="14" rx="1.6" fill="currentColor"/></svg>',
  stop: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2.4" fill="currentColor"/></svg>',
};
/**
 * What the round button shows: its icon, its name and its colour.
 * @typedef {{ icon: keyof typeof PAD_ICON, label: string, kind?: 'go' | 'busy' | 'quiet' }} PadFace
 * @typedef {HTMLElement & { set: (now: PadFace) => void }} PlayPad
 */
/** @param {PadFace & { onclick: (pad: PlayPad) => unknown }} face @returns {PlayPad} */
function playPad({ icon, label, kind = 'go', onclick }) {
  const pad = /** @type {PlayPad} */ (el('button', { class: 'btn main playpad', type: 'button', 'data-focus': 'playpad', onclick: () => { buzz(10); onclick(pad); } }));
  pad.set = (now) => {
    pad.className = `btn main playpad ${now.kind || 'go'}`;
    pad.replaceChildren(el('span', { class: 'pad-icon', html: PAD_ICON[now.icon] }), el('span', { class: 'pad-label', text: now.label }));
    pad.setAttribute('aria-label', now.label);
    const tip = HUD_TIPS()[now.label]; if (tip) pad.setAttribute('data-tip', tip); else pad.removeAttribute('data-tip');
  };
  pad.set({ icon, label, kind });
  return pad;
}
const nudgePad = () => { const pad = /** @type {HTMLElement | null} */ (document.querySelector('.playpad')); if (!pad) return; pad.classList.remove('nudge'); void pad.offsetWidth; pad.classList.add('nudge'); };
// Leaving a game is one small red button at the top of every round, away from the thumbs.
const quitButton = () => el('button', { class: 'quit', type: 'button', 'data-tip': HUD_TIPS()[t('End game')], onclick: endGame }, [el('span', { 'aria-hidden': 'true', text: '✕' }), el('span', { text: t('End game') })]);
/** @param {Node} first */
const roundHead = (first) => el('div', { class: 'round-head' }, [first, quitButton()]);
// The drawing tools sit right under the board they change.
/** @param {string} icon @param {string} label @param {Listener} onclick @param {string} [focus] a name that keeps the keyboard on it when the page is drawn again */
const toolButton = (icon, label, onclick, focus) => el('button', { class: 'btn tool', type: 'button', 'data-tip': HUD_TIPS()[label] || label, 'data-focus': focus, onclick }, [el('span', { 'aria-hidden': 'true', text: icon }), el('span', { text: label })]);
/** @param {string} text */
const kicker = (text) => el('p', { class: 'kicker', text });
// Where the player is in a game: three rounds, the current one highlighted.
/** @param {number} n @param {string} label */
const stepper = (n, label) => el('p', { class: 'kicker stepper' }, [
  el('span', { class: 'dots', 'aria-hidden': 'true' }, [1, 2, 3].map((i) => el('span', { class: i < n ? 'done' : i === n ? 'now' : '' }))), el('span', { text: label })]);
// A short buzz on phones that can, for the feel of the board. Never in calm mode.
/** @param {number | number[]} pattern */
const buzz = (pattern) => { if (!calm && navigator.vibrate) try { navigator.vibrate(pattern); } catch {} };
/** @type {HTMLElement[]} */
let hudActions = []; // the game's own buttons for the current step; render() puts them in the bar at the bottom
/** @param {HTMLElement | null | (HTMLElement | null)[]} buttons */
const setHud = (buttons) => { hudActions = /** @type {HTMLElement[]} */ (/** @type {(HTMLElement | null)[]} */ ([]).concat(buttons).filter(Boolean)); };

// ---------- questions: the pieces every question on the way into a game is made of ----------
// One question a screen, the same frame every time: where you are at the top, a drawing, the question, the answer,
// and the game's own bar at the bottom: orange back on the left, green forward on the right.
// A choice the player can see: a drawing, a name and, when it helps, one short line of words.
/**
 * @typedef {object} PickOption
 * @property {string} value
 * @property {string} [art] the name of a drawing in scenes.js
 * @property {string} [picture] a drawing ready to show
 * @property {string} [emoji]
 * @property {string} title
 * @property {string} [text]
 * @property {string} [note]
 * @property {string} [tag]
 * @property {boolean} [disabled]
 */
/** @param {PickOption} option */
function pickCard({ value, art, picture, emoji, title, text = '', note = '', tag = '', disabled = false }) {
  const drawing = picture || (art ? sketch(art) : '');
  return el('button', { class: 'pick', type: 'button', 'data-value': value, disabled }, [
    drawing ? el('span', { class: 'pick-art', html: drawing }) : emoji ? el('span', { class: 'pick-art emoji', 'aria-hidden': 'true', text: emoji }) : null,
    el('span', { class: 'pick-words' }, [tag ? el('span', { class: 'pick-tag', text: tag }) : null, el('span', { class: 'pick-title', text: title }), text ? el('span', { class: 'pick-text', text }) : null, note ? el('span', { class: 'pick-note', text: note }) : null]),
    el('span', { class: 'pick-mark', 'aria-hidden': 'true' }),
  ]);
}
// A set of such choices. One answer by default: it gets a tick. With `max` above one, up to that many, numbered in the
// order they were picked, like every several-answer question in the game: the first green, the second orange, the
// third red. `tiles` lays them out as a grid of pictures instead of a list.
/**
 * @typedef {{ label: string, options: PickOption[], tiles?: boolean }} PickSettings
 * @typedef {HTMLElement & { pick: (v: string | string[] | null) => void }} PickGroup
 */
/**
 * One answer: `onChange` gets the value picked.
 * @template {string} V
 * @overload
 * @param {PickSettings & { value?: V | null, max?: 1, onChange?: (picked: V) => void }} settings
 * @returns {PickGroup}
 */
/**
 * Up to `max` answers: `onChange` gets them all, in the order they were picked.
 * @overload
 * @param {PickSettings & { values: string[], max: number, onChange?: (picked: string[]) => void }} settings
 * @returns {PickGroup}
 */
/**
 * @param {PickSettings & { value?: string | null, values?: string[], max?: number, onChange?: (picked: string | string[] | null) => void }} settings
 * @returns {PickGroup}
 */
function pickGroup({ label, options, value = null, values = [], max = 1, tiles = false, onChange = () => {} }) {
  const many = max > 1;
  // A list of values when several may be picked, otherwise one value (or null before the first pick).
  /** @type {string | string[] | null} */
  let picked = many ? values.filter((v) => options.some((o) => o.value === v && !o.disabled)) : value;
  const group = /** @type {PickGroup} */ (el('div', { class: 'picks' + (tiles ? ' tiles' : '') + (many ? ' many' : ''), role: 'group', 'aria-label': label }));
  const paint = () => /** @type {NodeListOf<HTMLElement>} */ (group.querySelectorAll('.pick')).forEach((b) => {
    const at = many ? /** @type {string[]} */ (picked).indexOf(/** @type {string} */ (b.dataset.value)) : picked === b.dataset.value ? 0 : -1;
    b.classList.remove('pick-1', 'pick-2', 'pick-3');
    b.classList.toggle('picked', at >= 0);
    if (many && at >= 0) b.classList.add(`pick-${at + 1}`);
    b.setAttribute('aria-pressed', String(at >= 0));
    /** @type {HTMLElement} */ (b.querySelector('.pick-mark')).textContent = at < 0 ? '' : many ? String(at + 1) : '✓';
  });
  for (const o of options) {
    const card = pickCard(o);
    card.addEventListener('click', () => {
      if (!many) picked = o.value;
      else if (/** @type {string[]} */ (picked).includes(o.value)) picked = /** @type {string[]} */ (picked).filter((v) => v !== o.value);
      else if (/** @type {string[]} */ (picked).length < max) picked = [.../** @type {string[]} */ (picked), o.value];
      else { buzz([30, 40, 30]); return; } // full: let one go first
      buzz(10); paint(); onChange(picked);
    });
    group.append(card);
  }
  group.pick = (v) => { picked = v; paint(); };
  paint();
  return group;
}
// Four digits, each one clicked out like a digital clock: seven bars to a square, each bar on (1) or off (0), and the
// square reads as the digit its lit bars draw (1 is the two right bars, 9 is six). The owner asked for it on 15 Dec
// 2026: every PIN and every code is drawn, not typed. One ordinary field still sits under the squares, unseen, so a
// keyboard, pasting and screen readers work as anywhere; digits typed there light the bars too.
// The bars, top first: a top, b top right, c bottom right, d bottom, e bottom left, f top left, g middle.
const BARS = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
/** @type {Record<string, string>} lit bars (sorted) → digit; the usual shapes, and the common other 6, 7 and 9 */
const SHAPES = { abcdef: '0', bc: '1', abdeg: '2', abcdg: '3', bcfg: '4', acdfg: '5', acdefg: '6', cdefg: '6', abc: '7', abcf: '7', abcdefg: '8', abcdfg: '9', abcfg: '9' };
/** @type {Record<string, string>} digit → its bars */
const DRAWN = { 0: 'abcdef', 1: 'bc', 2: 'abdeg', 3: 'abcdg', 4: 'bcfg', 5: 'acdfg', 6: 'acdefg', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg' };
/** @param {Set<string>} lit */
const readBars = (lit) => SHAPES[[...lit].sort().join('')] ?? null;
/**
 * @param {{ id: string, label: string, masked?: boolean, fresh?: boolean, first?: boolean, value?: string,
 *   onChange?: (digits: string) => void, onFull?: (digits: string) => unknown, onEnter?: (() => void) | null }} settings
 */
function digitBoxes({ id, label, masked = false, fresh = true, first = false, value = '', onChange = () => {}, onFull = () => {}, onEnter = null }) {
  const input = /** @type {HTMLInputElement} */ (el('input', { id, class: 'digits-input' + (masked ? ' pin-input' : ''), type: masked ? 'password' : 'text', inputmode: 'numeric', pattern: '[0-9]*', maxlength: 4,
    autocomplete: masked && fresh ? 'new-password' : 'off', 'aria-label': label, value, 'data-first': first ? '' : null }));
  /** @type {Set<string>[]} */
  const lit = [0, 1, 2, 3].map((i) => new Set(DRAWN[value[i]] ? DRAWN[value[i]].split('') : []));
  let at = Math.min(value.length, 3);
  const done = el('button', { class: 'btn digits-done', type: 'button', text: t('Done'), hidden: true, onclick: () => { const v = read(); if (v.length === 4) { done.hidden = true; onFull(v); } } });
  const squares = [0, 1, 2, 3].map((i) => el('span', { class: 'digit-box' }, BARS.map((bar) => el('button', { class: 'bar bar-' + bar, type: 'button', tabindex: '-1',
    onclick: () => {
      if (at !== i) { at = i; if (masked && readBars(lit[i]) !== null) { paint(); return; } }
      if (lit[i].has(bar)) lit[i].delete(bar); else lit[i].add(bar);
      sync(true);
    } }))));
  // the digits drawn so far, from the first square, while each square reads as a digit
  const read = () => { let v = ''; for (const set of lit) { const d = readBars(set); if (d === null) break; v += d; } return v; };
  const wrap = el('div', { class: 'digits' + (masked ? ' masked' : ''), dir: 'ltr' }, [el('div', { class: 'digit-row', 'aria-hidden': 'true' }, squares), input,
    el('p', { class: 'soft small digits-hint', text: t('Tap the bars to draw each digit, like a digital clock.') }),
    // Typing works too: this opens the phone's number keyboard on the same field.
    el('button', { class: 'linklike digits-type', type: 'button', text: t('Or type the digits'), onclick: () => input.focus() }), done]);
  const paint = () => squares.forEach((b, i) => {
    const d = readBars(lit[i]);
    b.className = 'digit-box' + (lit[i].size ? ' filled' : '') + (i === at ? ' now' : '') + (masked && d !== null && i !== at ? ' hide' : '') + (lit[i].size && d === null ? ' unsure' : '');
    [...b.children].forEach((bar, k) => bar.classList.toggle('on', lit[i].has(BARS[k])));
  });
  // From the bars: mirror the digits into the field, and show Done once all four squares read as digits.
  /** @param {boolean} fromBars */
  const sync = (fromBars) => {
    const v = read();
    if (fromBars) input.value = v;
    wrap.classList.remove('wrong', 'right'); paint(); onChange(v);
    done.hidden = !(fromBars && v.length === 4);
  };
  input.addEventListener('input', () => {
    const clean = input.value.replace(/\D/g, '').slice(0, 4);
    if (clean !== input.value) input.value = clean;
    lit.forEach((set, i) => { set.clear(); if (clean[i]) DRAWN[clean[i]].split('').forEach((b) => set.add(b)); });
    at = Math.min(clean.length, 3);
    sync(false);
    if (clean.length === 4) onFull(clean);
  });
  if (onEnter) input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); onEnter(); } });
  paint();
  return { el: wrap, input, value: () => input.value, clear() { input.value = ''; lit.forEach((set) => set.clear()); at = 0; done.hidden = true; paint(); }, focus() { input.focus({ preventScroll: true }); },
    wrong() { wrap.classList.remove('wrong', 'right'); void wrap.offsetWidth; wrap.classList.add('wrong'); buzz([60, 40, 60]); }, right() { wrap.classList.remove('wrong'); wrap.classList.add('right'); } };
}
// Every question a new player answers, in order. The numbers at the top of a question come from here.
const SIGNUP = ['who', 'born', 'colour', 'remember', 'name', 'person', 'pin', 'matters', 'share', 'keep'];
// The top of a question: "Step 3 of 10", a way out, and a row of segments: green behind you, orange where you are.
/** @param {string} key @param {() => void} leave */
function stepHead(key, leave) {
  const n = SIGNUP.indexOf(key) + 1;
  return el('div', { class: 'step-head' }, [
    el('div', { class: 'round-head' }, [el('p', { class: 'kicker', text: t('Step {n} of {m}', { n, m: SIGNUP.length }) }),
      el('button', { class: 'quit', type: 'button', 'data-tip': t(handbookText('step.cancel')), onclick: () => { head('jump'); leave(); } }, [el('span', { 'aria-hidden': 'true', text: '✕' }), el('span', { text: t('Cancel') })])]),
    el('div', { class: 'step-track', 'aria-hidden': 'true' }, SIGNUP.map((_, i) => el('span', { class: i + 1 < n ? 'done' : i + 1 === n ? 'now' : '' }))),
  ]);
}
// A whole question. `step` names it in SIGNUP while a player is being made; without it the page stands alone
// (a player changing one answer later) and `kicker` says where it belongs.
/** @param {{ step?: string | null, leave?: () => void, kicker?: string, art?: string, title: string | Node, help?: string, body?: Child | Child[] }} settings */
function question({ step = null, leave = () => go('home'), kicker: over = '', art = '', title, help = '', body = [] }) {
  return column([
    step ? stepHead(step, leave) : over ? kicker(over) : null,
    art ? el('div', { class: 'step-art', html: sketch(art) }) : null,
    title instanceof Node ? title : el('h1', { text: title }),
    help ? el('p', { class: 'soft step-help', text: help }) : null,
    .../** @type {Child[]} */ ([]).concat(body),
  ], 'narrow step');
}
// The bar under a question. The way forward stays locked, with a padlock that says why when it is tapped, until the
// question is answered; then it turns green. `skip` adds a small way past a question that may be left unanswered.
/**
 * @param {{ back?: (() => unknown) | null, backWhere?: string, next?: (() => unknown) | null, nextLabel?: string, nextWhere?: string,
 *   nextIcon?: keyof typeof ARROW_ICON, locked?: string, skip?: (() => unknown) | null }} settings
 */
function stepBar({ back = null, backWhere = '', next = null, nextLabel = t('Next'), nextWhere = '', nextIcon = 'next', locked = '', skip = null }) {
  const forward = next ? arrow('next', nextLabel, next, { locked, ready: !locked, icon: nextIcon, where: nextWhere }) : null;
  if (forward && !locked && !nextWhere && nextLabel === t('Next')) forward.setAttribute('data-tip', t(handbookText('step.next'))); // a tip, not read out with the name
  setHud([arrow('prev', t('Back'), back || (() => {}), { disabled: !back, where: backWhere }),
    skip ? el('button', { class: 'btn skip', type: 'button', 'data-tip': t(handbookText('step.skip')), text: t('Skip'), onclick: skip }) : null,
    forward]);
}
// The play button: one round button floating above the bottom bar whenever a board can play, to watch it come alive and pause it.
// Not on the prophecy screen, where it would give the answer away.
/** @typedef {{ playing: () => boolean, play: () => void, pause: () => void }} Playback */
/** @type {Playback | null} */
let player = null; // { playing(), play(), pause() }
/** @type {Timer | undefined} */
let galleryTimer; // a gallery game playing in its detail view
/** @param {Playback | null} p */
const setPlayer = (p) => { player = p; drawFab(); };

// ---------- Pip the Bot ----------
// Pip opens the chat only for an adult player. Pip himself stays white; only the ring around him changes with the game:
// a quiet silver ring while nobody plays (or when Beep keeps winning), a ring in the player's team colour most of the
// time, and a turning rainbow ring when the player has just won or wins nearly always.
/** @type {Record<string, string>} */
const TEAM_TINTS = { red: '#F4C4C4', green: '#B4E2C6', blue: '#B5CFEE' };
const canChat = () => !!store.current()?.pin && isAdult(store.current()) && !youngDoor && !['new', 'who', 'pip'].includes(currentRoute());
function pipLook() {
  const me = store.current();
  if (!me || me.gate !== 'ok' || !me.team) return { look: 'white', why: t('Pip is waiting for a player with a team.') };
  const { wins, games } = score(me), mood = moodOf(wins, games);
  const won = location.hash === '#play' && game.screen === 'result' && game.last && !game.last.versus && game.last.right;
  if (won || mood >= 5) return { look: 'rainbow', why: won ? t('Pip is celebrating your win.') : t('Pip is thrilled with how you play.') };
  if (mood <= 1) return { look: 'white', why: t('Pip has gone pale: Beep keeps winning.') };
  return { look: 'colour', why: t('Pip wears your team’s colour.') };
}
function drawPipBot() {
  let bot = $('pipbot');
  const me = store.current();
  if (!me || !canChat() || ['credits', 'finale'].includes(currentRoute())) { closeChat(); bot?.remove(); return; }
  if (!bot) { bot = el('button', { id: 'pipbot', class: 'pipbot', type: 'button', onclick: () => (chat ? closeChat() : openChat()) }); document.body.append(bot); }
  const { look, why } = pipLook(), unread = inbox.unread(me.id);
  bot.className = `pipbot pip-ring look-${look}`;
  const team = look === 'colour' && me && TEAM_COLORS[/** @type {string} */ (me.team)] ? me.team : null; // only this look wears the team's colours
  bot.style.setProperty('--ring-a', team ? TEAM_COLORS[team] : '');
  bot.style.setProperty('--ring-b', team ? TEAM_TINTS[team] : '');
  const label = `${t('Pip the Bot')} (${pipName()}). ${why}` + (unread ? ' ' + t('{n} new messages', { n: unread }) : '');
  bot.setAttribute('aria-label', label); bot.setAttribute('data-tip', why);
  bot.replaceChildren(el('span', { class: 'pipbot-face', html: pipFace(label, '#FFFFFF') }), unread ? el('span', { class: 'badge', 'aria-hidden': 'true', text: String(Math.min(unread, 9)) }) : '');
  const badge = /** @type {HTMLElement | null} */ (document.querySelector('#nav .inbox-badge'));
  if (badge) { badge.textContent = unread ? String(Math.min(unread, 99)) : ''; badge.hidden = !unread; }
}

// The inbox stores the visible thread locally. Only an unlocked adult's current
// conversation can supply reviewed context to a new live question.
/** @param {string} who @param {boolean} [page] */
function chatBox(who, page = false) {
  const me = /** @type {Player} */ (store.current());
  inbox.once(who, 'welcome', t('Hi! I am Pip the Bot. Ask me about the game, the teams or the rules of Life.'));
  let thinking = false;
  const list = el('ol', { class: 'chat-list' + (page ? ' page' : ''), 'aria-live': 'polite', 'aria-label': t('Messages') });
  const paint = () => {
    list.replaceChildren(...inbox.thread(who).map((m) => el('li', { class: 'msg from-' + m.from }, [el('span', { class: 'who', text: m.from === 'pip' ? pipName() : t('You') }), el('p', { text: m.text })])),
      thinking ? el('li', { class: 'msg from-pip thinking' }, el('p', { text: t('Pip is thinking…') })) : '');
    list.scrollTop = list.scrollHeight;
    inbox.markRead(who);
  };
  // Repaint on every change while the list is on screen; stop listening once it has been shown and then removed.
  let shown = false;
  const stop = inbox.onChange(() => { if (list.isConnected) { shown = true; paint(); } else if (shown) stop(); });
  const input = /** @type {HTMLInputElement} */ (el('input', { type: 'text', maxlength: 500, autocomplete: 'off', enterkeyhint: 'send', placeholder: t('Write to Pip…'), 'aria-label': t('Your message to Pip') }));
  const client = createPipClient(me, () => list.isConnected && canChat() && store.current() === me && me.id === who);
  const balance = el('div', { class: 'chat-balance', role: 'status', 'aria-atomic': 'true' });
  /** @param {boolean} quiz */
  const walletLink = (quiz, label = quiz ? t('Take the quiz') : t('Sign in')) => el('a', { class: 'chat-all', href: '#wallet', text: label, onclick: () => {
    keepOpen = quiz ? 'wallet' : 'google';
    closeChat();
    if (currentRoute() === 'wallet') render();
  } });
  /** @param {string} [walletId] */
  const refresh = async (walletId) => {
    if (!client.open()) return;
    const pending = client.refresh(walletId);
    showBalance();
    await pending;
    if (client.open()) showBalance();
  };
  function showBalance() {
    const state = client.state();
    const handbook = t('Pip can answer questions from the handbook. Try one of the prepared questions.');
    if (state === 'sign-in') balance.replaceChildren(t('Sign in to ask Pip a new question. Prepared questions are always free.'), walletLink(false));
    else if (state === 'quiz') balance.replaceChildren(handbook, walletLink(true));
    else if (state === 'checking') balance.replaceChildren(t('Pip is thinking…'));
    else if (state === 'unavailable') balance.replaceChildren(t('Live chat is unavailable. Try a prepared question.'), button(t('Try again'), () => refresh()));
    else if (state === 'verify') {
      const wallets = availableWallets();
      const controls = wallets.length ? wallets.map(w => button(w.name, () => refresh(w.id)))
        : [walletLink(true, t('Cosmos wallet'))];
      balance.replaceChildren(el('details', { open: !!client.notice }, [
        el('summary', { text: t('Verify testnet grant') + ' · Neutron' }),
        el('p', { text: 'pion-1 · ' + plain('One test dukát unlocks five new answers today. Signing sends no funds.') }),
        el('p', { text: plain('The testnet service receives your public wallet address. The transfer is public and permanent.') }),
        el('p', { text: plain('We never ask for your secret words.') }),
        el('div', { class: 'chat-wallets' }, controls),
      ]), client.notice);
    } else balance.replaceChildren(t('New answers left today: {n}', { n: client.remaining }), state === 'empty' ? handbook : '');
  }
  queueMicrotask(() => { shown = list.isConnected; if (shown) void refresh(); else stop(); });
  const suggestion = el('button', { type: 'button', class: 'chat-suggestion' });
  const suggest = (/** @type {unknown} */ id) => {
    const topic = pipTopic(id) || PIP_FAQ[0];
    const question = t(topic.question);
    suggestion.replaceChildren(el('span', { text: t('Ask Pip') }), el('strong', { text: question }));
    suggestion.onclick = () => { void talk(question); };
  };
  suggest(inbox.thread(who).at(-1)?.next);
  /** @param {string} raw */
  const talk = async (raw) => {
    if (thinking || !client.open()) return;
    const text = raw.replace(/\s+/g, ' ').trim().slice(0, 500);
    if (!text) return;
    const turn = inbox.add(who, 'you', text);
    const stillHere = () => inbox.thread(who).some(m => m.id === turn.id);
    thinking = true; sendButton.disabled = true; suggestion.setAttribute('aria-disabled', 'true'); paint();
    const result = await client.ask(text, stillHere);
    thinking = false; sendButton.disabled = false; suggestion.removeAttribute('aria-disabled');
    if (!client.open()) return;
    if (!result || !stillHere()) { paint(); showBalance(); return; }
    const { resting, next, answer } = result;
    if (resting !== undefined && voiceless.said !== resting) {
      voiceless.said = resting;
      inbox.add(who, 'pip', t(PIP_VOICELESS[voiceless.turn++ % PIP_VOICELESS.length], { date: voiceDay(resting) }));
    }
    suggest(next);
    const reply = inbox.add(who, 'pip', answer, { next });
    void result.suggestion?.then(id => {
      if (client.open() && inbox.thread(who).at(-1)?.id === reply.id) suggest(id);
    });
    showBalance();
  };
  // While Pip is answering, Send waits; what you type stays in the box.
  const sendButton = /** @type {HTMLButtonElement} */ (el('button', { class: 'btn primary', type: 'submit', text: t('Send') }));
  const form = el('form', { class: 'chat-form', onsubmit: (e) => { e.preventDefault(); if (thinking) return; const v = input.value; input.value = ''; talk(v); } }, [input, sendButton]);
  paint();
  // Pip says who speaks for him before anyone writes to him (the AI Act's transparency, Art. 50).
  return { el: [el('p', { class: 'chat-note chat-ai', text: t('Pip speaks through ChatGPT for now; one day he hopes to have his own voice, trained on the DAO’s nodes.') }), list,
    suggestion, balance,
    el('p', { class: 'chat-note', text: t('ChatGPT answers through OpenAI. Your recent messages may be sent there. Pip remembers only prepared questions and answers in Firebase. Never share personal details.') }), form], focus: () => suggestion.focus() };
}
/** @type {HTMLElement | null} */
let chat = null;
function openChat() {
  closeChat();
  const me = store.current();
  if (!me || !canChat()) return;
  const { look } = pipLook(), box = chatBox(me.id);
  const sheet = el('section', { class: 'card pipchat', role: 'dialog', 'aria-label': t('Chat with Pip the Bot'), onkeydown: (e) => { if (/** @type {KeyboardEvent} */ (e).key === 'Escape') closeChat(true); } }, [
    el('header', { class: 'chat-head' }, [
      el('span', { class: `chat-face pip-ring look-${look}`, style: look === 'colour' && me && TEAM_COLORS[/** @type {string} */ (me.team)] ? `--ring-a:${TEAM_COLORS[/** @type {string} */ (me.team)]};--ring-b:${TEAM_TINTS[/** @type {string} */ (me.team)]}` : null }, el('span', { class: 'pipbot-face', html: pipFace(pipName(), '#FFFFFF') })),
      el('div', { class: 'chat-title' }, [el('strong', { text: pipName() }), el('small', { text: t('Pip the Bot is coming.') })]),
      el('button', { class: 'theme', type: 'button', 'aria-label': t('Close'), text: '×', onclick: () => closeChat(true) }),
    ]),
    ...box.el,
    el('p', { class: 'chat-links' }, [
      el('a', { class: 'chat-all', href: '#games', text: t('Help Pip land on Earth') + ' 🎮', onclick: () => closeChat() }),
      el('button', { type:'button', class:'chat-all', text:t('Share Pip'), onclick:()=>{closeChat();inviteToGame('pip');} }),
      el('a', { class: 'chat-all', href: '#inbox', text: t('All messages'), onclick: () => closeChat() }),
    ]),
  ]);
  document.body.append(sheet);
  chat = sheet;
  $('pipbot')?.setAttribute('aria-expanded', 'true');
  box.focus();
}
function closeChat(returnFocus = false) {
  if (!chat) return;
  chat.remove(); chat = null;
  const bot = $('pipbot');
  bot?.setAttribute('aria-expanded', 'false');
  if (returnFocus) bot?.focus();
}
// Pip leaves a note in the inbox at moments that matter: the first game, a change of face, the first world grown.
/** @param {Player} me @param {{ wins: number, games: number }} before @param {GameRecord} record */
function pipNotes(me, before, record) {
  const after = score(me), was = moodOf(before.wins, before.games), now = moodOf(after.wins, after.games);
  if (after.games === 1) inbox.add(me.id, 'pip', record.right ? t('Your first game, and you beat Beep! Team {team} is proud.', { team: t(TEAM_LABEL[/** @type {string} */ (me.team)] || 'Blue') }) : t('Your first game is done. Beep won this time, but every prophecy teaches something.'));
  else if (now !== was) inbox.add(me.id, 'pip', now > was ? t('Your face just got happier: {face}. Keep going!', { face: MOODS[now].face || '😇' }) : t('Your face got a little sadder: {face}. Want a tip? Ask me.', { face: MOODS[now].face || '😇' }));
  if (record.level === 1 && !me.games.slice(1).some((g) => g.level)) inbox.add(me.id, 'pip', t('You grew your first world. It is twice as big now. Try growing it once more.'));
}
/** @type {Record<string, string>} */
const TEAM_LABEL = { red: 'Red', green: 'Green', blue: 'Blue' };
// The world's facts after a game: its badges as small stickers, and one line of numbers. About the world only.
/** @param {import('./traits.js').Facts} f */
function factsView(f) {
  return el('div', { class: 'world-facts' }, [
    el('ul', { class: 'badges', 'aria-label': t('What this world did') }, f.badges.map((b) => el('li', { class: 'badge-' + b, text: t(BADGES[b]) }))),
    el('p', { class: 'soft small', text: t('At its busiest, {n} cells were alive, in generation {g}. It touched {p}% of the board.', { n: f.peakCells, g: f.peakAt, p: f.territoryShare }) }),
  ]);
}

// ---------- the player's PIN, the bot check and the account ----------
// What the server offers (the bot check's and Google sign-in's public keys). Asked once per visit.
/** @typedef {import('./api.js').ServerConfig} ServerConfig */
/** @type {Promise<Partial<ServerConfig>> | null} */
let serverConfig = null;
/** @type {ServerConfig | null} */
let serverFacts = null; // the answer itself, once it has come
/** @returns {Promise<Partial<ServerConfig>>} */
const remoteConfig = () => serverConfig || (serverConfig = api.config().then((c) => (serverFacts = c), () => { serverConfig = null; return {}; }));
// A player is still being made until the four things asked after the nickname are done: the person-or-AI check,
// the PIN, what matters most, and how the player is kept. `onward` is the first of them still to do.
/** @param {Player | null} p */
const signingUp = (p) => !!p && p.gate === 'ok' && !(p.humanCheck && p.pin && p.valueAsked && (p.wallet || p.walletSkipped));
/** @param {Player} p */
const onward = (p) => (!p.humanCheck ? 'human' : !p.pin ? 'pin' : !p.valueAsked ? 'matters' : !(p.wallet || p.walletSkipped) ? 'wallet' : 'play');
// One main game, the Game of Life against Beep, is for every player and stays on the device. Playing online, against
// boards from the whole world drawn by other people or by AI players, is for players who registered along the way
// (signed in) and agreed to share their games. Boards drawn on this same device are not online: the family plays them.
/** @param {Player | null} p */
const playsOnline = (p) => !!p && !!p.session && !!p.share;
// Pip's heart (the one from the first screen's picture) and the star of a hero who is remembered.
const HERO_HEART = '<svg viewBox="-15 -15 30 24" aria-hidden="true"><path d="M0 7C-13-3-6-13 0-6C6-13 13-3 0 7Z" stroke-width="1.8" stroke-linejoin="round"/></svg>';
const HERO_STAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 2.6 2.8 6 6.5.8-4.8 4.5 1.3 6.5L12 17.2l-5.800 3.200 1.300-6.500L2.700 9.400l6.500-.8Z" stroke-width="1.6" stroke-linejoin="round"/></svg>';
// The drawing that stands for a player: what they said they are, or a robot for a player who is an AI.
/** @param {{ declaredAi?: boolean, kind: string }} p */
const faceOf = (p) => (p.declaredAi ? 'ai' : PLAYER_KINDS.includes(p.kind) ? p.kind : 'human');
// Before anyone plays as a player who has a PIN, the PIN is asked: four squares, checked at the fourth digit, the way
// a phone's lock is. Wrong tries lock the player for a while.
let shutPin = () => {}; // closes the PIN dialog that is open, if one is: a page that changes under it takes it away
/** @param {Player} player @param {() => unknown} then */
function unlock(player, then) {
  if (!store.list().includes(player)) return;
  if (!player.pin) return then();
  shutPin();
  const note = el('p', { class: 'error', role: 'alert', hidden: true });
  let busy = false, release = () => {};
  const opener = document.activeElement;
  const close = () => {
    veil.remove(); release(); shutPin = () => {};
    if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
  };
  /** @param {string} digits */
  const tryIt = async (digits) => {
    if (busy) return;
    busy = true;
    const r = await store.checkPin(player, digits);
    busy = false;
    // A cancelled or replaced check can still update lockout counters, but can never unlock a profile.
    if (!veil.isConnected || shutPin !== close || youngDoor) return;
    if (r.ok) { close(); return then(); }
    note.textContent = r.lockedFor ? t('Too many wrong tries. Try again in {s} seconds.', { s: Math.ceil(r.lockedFor / 1000) }) : t('That is not the PIN. Try again.');
    note.hidden = false; boxes.wrong(); boxes.clear(); boxes.focus();
  };
  const boxes = digitBoxes({ id: 'unlock-pin', label: t('PIN'), masked: true, fresh: false, onChange: (v) => { if (v) note.hidden = true; }, onFull: tryIt });
  const veil = el('div', { class: 'pin-veil', role: 'dialog', 'aria-modal': 'true', 'aria-label': t('Enter your PIN'), onkeydown: (e) => { if (/** @type {KeyboardEvent} */ (e).key === 'Escape') close(); } },
    el('form', { class: 'card pin-card', onsubmit: (e) => { e.preventDefault(); if (boxes.value().length === 4) tryIt(boxes.value()); } }, [
      el('span', { class: 'pin-face', style: `--team:${player.color}`, html: sketch(faceOf(player)) }),
      el('h2', { text: t('Hi {name}, enter your PIN', { name: playerLabel(player) }) }),
      boxes.el, note,
      el('button', { class: 'quit', type: 'button', onclick: close }, [el('span', { 'aria-hidden': 'true', text: '✕' }), el('span', { text: t('Cancel') })]),
      el('details', {}, [el('summary', { text: t('Forgot it?') }),
        el('p', { text: t('Only this player knows the PIN, and nobody can read it or reset it. Make a new player instead; a player signed in with Google gets their shared games back by signing in again.') })]),
    ]));
  document.body.append(veil);
  release = setAside(veil);
  shutPin = close;
  boxes.focus();
}
// Playing as a player kept on this device: their PIN first, then the game (or Pip's page, for the youngest).
/** @param {Player} p */
const enterAs = (p) => unlock(p, () => {
  if (store.current() && /** @type {Player} */ (store.current()).id !== p.id) { settleRun(); resetGame(); }
  if (youngDoor || store.signIn(p.id, p) !== p) return;
  // Only resume a pending browser return after the initiating player has unlocked this visit.
  if (p.pin && isAdult(p) && inApp()) {
    resumeSignIn(p.id).then((r) => { if (r) signedIn(p, r, howSignedIn(r)); }).catch(() => {});
  }
  if (isAdult(p) && signingUp(p)) welcoming = p;
  if (afterInviteLogin && p.pin && isAdult(p) && !signingUp(p)) {
    if (reusableSession(p)) return resumeInvite();
    keepOpen='google'; go('wallet'); return;
  }
  go(isAdult(p) ? 'play' : 'pip');
});
// Each provider has its own identity. An existing Google account is never silently linked by e-mail.
// Firebase uses the browser with a separate 18+ check. The other options are Google (password and two-step
// verification), MetaMask (the wallet signs a plain message), or a name and a password with no e-mail. The server
// keeps a keyed hash of the Google number, the address or the name, the player's tag and number, and the bot-check
// verdict. Never an e-mail, a real name or a photo. The same account opens the forum and the wiki (sso.html).
/**
 * Reject late provider callbacks and revoke the unused session. One local
 * player cannot silently become another account by selecting another provider.
 * @param {Player} me @param {import('./api.js').SignIn} r
 * @param {NonNullable<Player['signedInWith']>} how @param {HTMLElement} [origin]
 * @param {boolean} [showCode] */
function signedIn(me, r, how, origin, showCode = false) {
  const active = (!origin || origin.isConnected) && store.list().includes(me) && unlockedPlayer() === me && !youngDoor;
  if (!active || !bindAccount(me, r, how)) {
    if (r.session !== me.session) void api.signOut(r.session).catch(() => {});
    if (active && !me.session) say(plain('This account belongs to another player. Choose a different player or create one.'));
    return false;
  }
  store.save();
  if (!showCode) finishSignIn();
  return true;
}
function finishSignIn() {
  // Sent here by the forum or the wiki to sign in first: back to where they asked.
  const back = sessionStorage.getItem('sso.return');
  if (back && back.startsWith(location.origin + '/sso.html')) { sessionStorage.removeItem('sso.return'); location.href = back; return; }
  if (afterInviteLogin && unlockedPlayer()) return resumeInvite();
  render();
}
/** A failed request may belong to a closed panel or even a previous login.
 * @param {Player} me @param {Player['session']} session @param {unknown} error */
function expiredLogin(me, session, error) {
  if (/** @type {import('./api.js').ApiError} */ (error).status !== 401 || !session ||
      me.session !== session || unlockedPlayer() !== me || youngDoor) return false;
  endSession(me); store.save(); render();
  say(plain('Your session ended. Sign in again to share.'));
  return true;
}
// No fetch until an unlocked adult opens the panel. Discard both the view and
// any pending response when the person closes it or hands the device over.
/** @param {Player} me */
function sharedWorlds(me) {
  const panel = el('details', { class: 'shared-worlds' }, el('summary', { text: t('Shared world details') }));
  const body = el('div', {});
  panel.append(body);
  let reading = new AbortController();
  disposePage = () => reading.abort();
  const load = async () => {
    reading.abort();
    reading = new AbortController();
    const { signal } = reading, session = me.session;
    const active = () => !signal.aborted && panel.isConnected && panel.hasAttribute('open') &&
      store.current() === me && me.session === session && !youngDoor && isAdult(me);
    body.replaceChildren();
    if (!session || !active()) return;
    body.append(el('p', { role: 'status', text: t('Loading the gallery…') }));
    try {
      const page = await api.accountWorlds(session, undefined, signal);
      const { worlds } = page;
      if (!active()) return;
      if (!worlds.length) {
        body.replaceChildren(el('p', { role: 'status', text: t('No saved world details yet.') }));
        return;
      }
      let at = 0, cursor = page.next;
      const card = el('div', { 'aria-live': 'polite', 'aria-atomic': 'true' });
      const back = button(t('Back'), () => show(at - 1));
      const next = button(t('Next'), async () => {
        if (!active() || next.hasAttribute('disabled')) return;
        if (at + 1 < worlds.length) return show(at + 1);
        if (!cursor) return;
        // Read older facts only on request. Leave the current world in place on failure.
        next.setAttribute('disabled', '');
        back.setAttribute('disabled', '');
        next.textContent = t('Loading the gallery…');
        try {
          const older = await api.accountWorlds(session, cursor, signal);
          if (!active()) return;
          if (older.next && older.next >= cursor) throw new Error('Invalid continuation.');
          cursor = older.next;
          worlds.push(...older.worlds);
          show(Math.min(at + 1, worlds.length - 1));
        } catch (error) {
          if (!active() || expiredLogin(me, session, error)) return;
          show(at);
          next.textContent = t('Try again');
        }
      });
      function show(/** @type {number} */ n) {
        if (!active() || n < 0 || n >= worlds.length) return;
        at = n;
        const { id, facts, root } = worlds[at];
        card.replaceChildren(el('p', { class: 'progress', text: id + ' · ' + (at + 1) + ' / ' + worlds.length + (cursor ? '+' : '') }), factsView(facts));
        if (root) card.append(el('p', { class: 'soft', text: '◈ ' + root + ' · ' + t('Wallet preview only. Nothing was minted.') }));
        back.toggleAttribute('disabled', at === 0);
        next.textContent = t('Next');
        next.toggleAttribute('disabled', at + 1 === worlds.length && !cursor);
      }
      body.replaceChildren(card);
      if (worlds.length > 1 || cursor) body.append(el('div', { class: 'actions' }, [back, next]));
      show(0);
    } catch (error) { if (active() && !expiredLogin(me, session, error)) body.replaceChildren(button(t('Try again'), load)); }
  };
  panel.addEventListener('toggle', load);
  return panel;
}

/** @param {Player} me */
function accountOptions(me) {
  if (me.session) {
    const session = me.session;
    const google = !me.signedInWith || me.signedInWith === 'google';
    return [el('p', { class: 'unlocked', 'aria-hidden': 'true' }, [el('span', { class: 'key-art', html: keyArt(KEY_COLOURS[me.signedInWith || 'google']) }), el('span', { class: 'stamp', text: t('Unlocked!') })]),
      el('p', { class: 'hint', text: google ? t('Signed in with Google. Your shared games are kept as player {id}.', { id: me.userId || '…' }) : t('Signed in. Your shared games are kept as player {id}.', { id: me.userId || '…' }) }),
      el('p', { class: 'soft', text: t('Bot check: {v}.', { v: VERDICT_TEXT()[(me.humanCheck && me.humanCheck.verdict) || 'unchecked'] }) }),
      sharedWorlds(me),
      el('div', { class: 'actions' }, button(google ? t('Sign out of Google') : t('Sign out'), () => {
        if (unlockedPlayer() !== me || me.session !== session) return;
        endSession(me); store.save(); render();
        void api.signOut(session).catch(() => {});
      }, 'clay'))];
  }
  const human = () => me.humanCheck && me.humanCheck.proof;
  const firebase = el('div', { hidden: true });
  const current = () => firebase.isConnected && store.current() === me && !me.session && isAdult(me) && !!me.pin && !youngDoor;
  remoteConfig().then(c => {
    if (!c.firebaseAuth || !current()) return;
    const message = el('p', { class: 'soft', role: 'status' });
    const sign = button(t('Sign in') + ' · Firebase', async () => {
      if (!current() || sign.hasAttribute('disabled')) return;
      sign.setAttribute('disabled', '');
      message.textContent = t('Signing in…');
      try {
        if (inApp()) {
          const result = await signInThroughBrowser({ human: human(), playerId: me.id });
          signedIn(me, result, howSignedIn(result), firebase);
          return;
        }
        const token = await firebaseCredential(current, store.slow());
        if (!token || !current()) { message.textContent = ''; return; }
        const result = await api.signInWithFirebase(token, human());
        signedIn(me, result, 'firebase', firebase);
      } catch {
        message.textContent = t('Sign-in was cancelled or failed. Try again.');
      } finally { sign.removeAttribute('disabled'); }
    }, 'primary');
    firebase.append(el('div', { class: 'actions' }, sign),
      el('small', { class: 'soft', text: [t('Email'), 'Google', t('Phone')].join(' · ') }), message);
    firebase.hidden = false;
  });
  const box = el('div', { class: 'google-box' }), note = el('p', { class: 'soft', role: 'status' });
  if (inApp()) {
    // In the Android app Google refuses its button (a WebView), so the phone's own browser signs in and hands the app
    // a one-time code (public/app-bridge.js, server/app-link.js). The browser page also offers a name and a password.
    box.append(button(t('Sign in with Google'), async () => {
      note.textContent = t('Signing in…');
      try { const r = await signInThroughBrowser({ human: human(), playerId: me.id }); signedIn(me, r, howSignedIn(r), box); }
      catch (error) { note.textContent = /** @type {{ reason?: string }} */ (error).reason === 'cancelled' ? '' : t('Google sign-in did not work. Try again later.'); }
    }, 'primary'));
  } else remoteConfig().then((c) => {
    if (!box.isConnected) return;
    if (!c.googleClientId) { note.textContent = t('Coming soon'); return; }
    googleButton(box, c.googleClientId, async (credential) => {
      note.textContent = t('Signing in…');
      if (!current()) return;
      try { signedIn(me, await api.signInWithGoogle(credential, human()), 'google', box); } catch { note.textContent = t('Google sign-in did not work. Try again later.'); }
    }, { language: baseLanguage() }).catch(() => { note.textContent = t('Google sign-in could not load here.'); });
  });
  // MetaMask: Sign-In with Ethereum. Nothing is paid, nothing moves; the wallet shows the words before it signs.
  const walletNote = el('p', { class: 'soft', role: 'status' });
  const metamask = async () => {
    const eth = /** @type {{ request: (a: { method: string, params?: unknown[] }) => Promise<unknown> } | undefined} */ (/** @type {Record<string, unknown>} */ (/** @type {unknown} */ (window)).ethereum);
    if (!eth) { walletNote.textContent = t('MetaMask was not found in this browser.'); return; }
    try {
      walletNote.textContent = t('Signing in…');
      const [address] = /** @type {string[]} */ (await eth.request({ method: 'eth_requestAccounts' }));
      if (!current()) return;
      const c = await api.walletChallenge(address);
      if (!current()) return;
      const hex = '0x' + [...new TextEncoder().encode(c.message)].map((b) => b.toString(16).padStart(2, '0')).join('');
      const signature = /** @type {string} */ (await eth.request({ method: 'personal_sign', params: [hex, address] }));
      if (current()) signedIn(me, await api.signInWithWallet(c.nonce, signature, human()), 'metamask', walletNote);
    } catch { walletNote.textContent = t('That did not work. Try again.'); }
  };
  // A name and a password. The name is for signing in only: nobody else ever sees it.
  const name = /** @type {HTMLInputElement} */ (el('input', { id: 'account-name', type: 'text', autocomplete: 'username', maxlength: 32, spellcheck: 'false' }));
  const password = /** @type {HTMLInputElement} */ (el('input', { id: 'account-password', type: 'password', autocomplete: 'current-password', maxlength: 200 }));
  const code = /** @type {HTMLInputElement} */ (el('input', { id: 'account-code', type: 'text', autocomplete: 'off', maxlength: 30, spellcheck: 'false' }));
  const passNote = el('p', { class: 'soft', role: 'status' });
  /** @param {unknown} error */
  const why = (error) => { const s = /** @type {import('./api.js').ApiError} */ (error).status; return s === 409 ? t('That name is taken.') : s === 401 ? t('That name and password do not match.') : s === 429 ? t('Too many wrong tries. Try again in a quarter of an hour.') : t('That did not work. Try again.'); };
  /** @returns {string | null} what is wrong with the name and password, before anything is sent */
  const check = () => (!/^[\p{L}\p{N}][\p{L}\p{N}._-]{1,30}[\p{L}\p{N}]$/u.test(name.value.normalize('NFKC').trim()) ? t('A name of 3 to 32 letters or digits.') : password.value.length < 10 ? t('A password of at least 10 characters.') : null);
  /** @param {import('./api.js').SignIn & { recoveryCode?: string }} r */
  const withCode = (r) => {
    if (!signedIn(me, r, 'password', passNote, !!r.recoveryCode) || !r.recoveryCode) return;
    // Show the recovery code only on the initiating player's still-open form.
    passNote.replaceChildren(el('strong', { text: t('Your recovery code: {code}. Write it down: it is the only way to set a new password, because we keep no e-mail.', { code: r.recoveryCode }) }), ' ',
      button(t('Done'), () => { if (unlockedPlayer() === me && me.session === r.session) finishSignIn(); }, 'primary'));
  };
  /** @param {boolean} create */
  const usePassword = async (create) => {
    if (!current()) return;
    const wrong = check();
    if (wrong) { passNote.textContent = wrong; return; }
    passNote.textContent = t('Signing in…');
    try { withCode(await api.signInWithPassword(name.value.normalize('NFKC').trim(), password.value, create, human())); } catch (error) { passNote.textContent = why(error); }
  };
  const recover = async () => {
    if (!current()) return;
    const wrong = check();
    if (wrong) { passNote.textContent = wrong; return; }
    try { withCode(await api.recoverPassword(name.value.normalize('NFKC').trim(), code.value, password.value, human())); } catch (error) { passNote.textContent = why(error); }
  };
  // Pick a key: three keys, one way in each. The chosen key's lock opens below it.
  const panels = {
    google: el('div', { class: 'key-panel' }, [el('p', { class: 'soft', text: t('Sign in with Google to keep your games in the gallery and on the leaderboard. Turn on two-step verification in your Google account: Google then asks for a second step every time.') }), box, note]),
    metamask: el('div', { class: 'key-panel', hidden: true }, [el('div', { class: 'actions' }, button(t('Sign in with MetaMask'), metamask)), walletNote]),
    password: el('div', { class: 'key-panel', hidden: true }),
  };
  /** @param {'google' | 'metamask' | 'password'} which */
  const pick = (which) => {
    for (const [k, panel] of Object.entries(panels)) panel.hidden = k !== which;
    keyRing.querySelectorAll('.key').forEach((b) => b.setAttribute('aria-pressed', String(b.getAttribute('data-key') === which)));
  };
  const keyRing = el('div', { class: 'key-ring', role: 'group', 'aria-label': t('Pick a key') }, /** @type {const} */ (['google', 'metamask', 'password']).map((k) =>
    el('button', { class: 'key', type: 'button', 'data-key': k, 'aria-pressed': String(k === 'google'), onclick: () => pick(k) },
      [el('span', { class: 'key-art', html: keyArt(KEY_COLOURS[k]) }), el('span', { text: k === 'google' ? 'Google' : k === 'metamask' ? 'MetaMask' : t('Name') })])));
  panels.password.append(
    el('div', { class: 'account-password' }, [el('p', { class: 'soft', text: t('Or a name and a password, with no e-mail') }),
      el('label', { for: 'account-name', text: t('Nickname') }), name, el('label', { for: 'account-password', text: t('Password') }), password,
      el('div', { class: 'actions' }, [button(t('Sign in'), () => usePassword(false)), me.userId ? null : button(t('Make an account'), () => usePassword(true))]),
      el('details', {}, [el('summary', { text: t('Forgot the password?') }), el('label', { for: 'account-code', text: t('Recovery code') }), code,
        el('p', { class: 'soft', text: t('Type the new password in the box above.') }), el('div', { class: 'actions' }, button(t('Set the new password'), recover))]),
      passNote]));
  return [el('h3', { class: 'key-title', text: t('Pick a key') }), firebase, keyRing, panels.google, panels.metamask, panels.password];
}
// The three keys, each its own colour; a small drawn key in the game's sticker style.
/** How a sign-in through the phone's browser was made, for the key it shows. @param {import('./api.js').SignIn & { method?: unknown }} r */
const howSignedIn = (r) => (r.method === 'firebase' || r.method === 'metamask' || r.method === 'password' ? r.method : 'google');
const KEY_COLOURS = /** @type {Record<string, string>} */ ({ google: '#1F5FA8', firebase: '#674193', metamask: '#E2761B', password: '#1F7A45' });
/** @param {string} colour */
const keyArt = (colour) => `<svg viewBox="0 0 64 32" aria-hidden="true"><circle cx="14" cy="16" r="11" fill="${colour}" stroke="#1E2A44" stroke-width="3"/><circle cx="14" cy="16" r="4" fill="#FBF6EA" stroke="#1E2A44" stroke-width="2"/><path d="M25 16h33M48 16v8M56 16v6" fill="none" stroke="#1E2A44" stroke-width="5" stroke-linecap="round"/><path d="M25 16h33M48 16v8M56 16v6" fill="none" stroke="${colour}" stroke-width="2.5" stroke-linecap="round"/></svg>`;
/** @returns {Record<string, string>} */
const VERDICT_TEXT = () => ({ 'possibly-human': t('Possibly human'), unverified: t('Not verified'), ai: t('An AI, by its own word'), unchecked: t('Not checked') });
function drawFab() {
  let fab = $('fab');
  if (!fab) {
    fab = el('button', { id: 'fab', class: 'fab', type: 'button', onclick: () => { if (!player) return; buzz(10); if (player.playing()) player.pause(); else player.play(); drawFab(); } });
    document.body.append(fab);
  }
  fab.hidden = !player;
  if (!player) return;
  const playing = player.playing();
  fab.innerHTML = playing ? '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1.5"/><rect x="14" y="5" width="4" height="14" rx="1.5"/></svg>'
    : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z"/></svg>';
  fab.setAttribute('aria-label', playing ? t('Pause') : t('Play'));
  fab.setAttribute('data-tip', playing ? t('Pause') : t('Play: watch the board come alive'));
  fab.classList.toggle('playing', playing);
}
// What each button in the bottom bar does, shown when the pointer rests on it or it has the keyboard focus.
/** @returns {Record<string, string>} */
const HUD_TIPS = () => ({
  [t('New game')]: t('Start a new game from the beginning.'), [t('End game')]: t('Leave this game and go back home.'), [t('Log out')]: t('Leave this player, so someone else can play.'),
  [t('Wake it up')]: t('Run your drawing on its own, to see what it does.'), [t('Next square')]: t('Go on to the bigger square.'), [t('Done drawing')]: t('Put both drawings on the big board.'),
  [t('Back')]: t('Go back one step.'), [t('Random')]: t('Fill the square with random cells.'), [t('Erase')]: t('Clear every cell in this square.'), [t('Cancel')]: t('Stop this game and go home.'),
  [t('Stop')]: t('Stop the run and go back to drawing.'), [t('Life continues')]: t('Your prophecy: life on the board goes on.'), [t('Life dies out')]: t('Your prophecy: every cell will be gone.'),
  [t('Skip to the end')]: t('Jump straight to how the world ends.'), [t('Watch it again')]: t('Play the whole game again from the start.'), [t('Gallery')]: t('See everyone’s mosaics.'),
});
const tipHud = () => { const tips = HUD_TIPS(); $('hud').querySelectorAll('.btn').forEach((b) => { const tip = tips[/** @type {string} */ (b.textContent)]; if (tip) b.setAttribute('data-tip', tip); }); };
// The guided tour for the page in view: the top bar first, then what matters on the page, then Pip and the bottom
// bar. `brief` is the short tour a first drawing gets by itself: the board, the round button, the green arrow and Pip.
const beenToured = () => { try { return !!localStorage.getItem('gol.toured'); } catch { return true; } };
/** @typedef {{ element: string, popover: { title: string, description: string, link?: { label: string, href: string } } }} TourStep */
/** @param {string} route @param {{ brief?: boolean }} [options] */
function runTour(route, { brief = false } = {}) {
  /** @param {string} element @param {string} title @param {string} description @returns {TourStep} */
  const step = (element, title, description) => ({ element, popover: { title, description } });
  /** @param {string} element @param {string} title @param {string} key */
  const guide = (element, title, key) => step(element, title, t(handbookText(key)));
  const drawing = [
    step('.boardwrap', t('The board'), t('Tap squares to bring them to life. On big boards, drag to draw and pinch with two fingers to zoom.')),
    step('.board-tools', t('Round tools'), t('Random fills the square for you. Erase clears it.')),
    step('.playpad', t('Wake it up'), t('Run your drawing on its own, to see what it does before you go on.')),
    guide('.btn.arrow.next', t('Next level'), 'bar.next'),
    guide('.btn.arrow.prev', t('Previous level'), 'bar.prev'),
    guide('.quit', t('End game'), 'bar.end'),
  ];
  const round = route === 'play' && !['opponent', 'pick', 'worlds'].includes(game.screen); // a round explains its own bar, button by button
  const page = /** @type {Record<string, TourStep[]>} */ ({
    home: [
      guide('.home-sky .btn.go', t('Play') + ' · ' + t('Practice'), 'start.practice'),
      guide('.home-games', t('Pip’s games'), 'nav.games'),
      step('.home-players', t('Choose player'), t('Pick your player, or make a new one. Several people can share one device.')),
      guide('.theme.gear', t('Menu'), 'corner.gear'),
    ],
    games: [
      guide('.scene-card', t('Pip’s games'), 'scene.play'),
      step('#hud .arrow.next', t('The Game of Life'), store.current()
        ? t('Start a new game from the beginning.') : t(handbookText('start.practice'))),
    ],
    friends: [guide('.hero-row', t('Unsung Heroes'), 'hero.row'), guide('.playpad', t('Show them again'), 'hero.pad')],
    who: [step('.picks', t('Who is playing?'), t('Pick your player, or make a new one. Several people can share one device.'))],
    play: game.screen === 'opponent' ? [step('.picks', t('Who do you play against?'), t('Beep, the AI, always bets against you. Or take on a board another player drew.'))]
      : game.screen === 'predict' ? [step('.forecast-choices', t('Your prophecy'), t('Choose a prediction, then press Play.')), guide('.btn.arrow.prev', t('Previous level'), 'bar.prev'), guide('.quit', t('End game'), 'bar.end')]
        : game.screen === 'result' && game.run && !game.run.done ? [step('.playpad', t('Pause'), t('Stop the world for a moment, and let it run again.')), guide('.btn.arrow.next', t('Skip to the end'), 'bar.skip'), guide('.quit', t('End game'), 'bar.end')]
          : game.screen === 'result' ? [step('.scoreline, .stats', t('The score'), t('Your wins against Beep, and a face for how it is going.')), guide('#hud', t('After the game'), 'bar.after')]
            : round ? drawing : [],
    leaderboard: [step('.tabs', t('Four boards'), t('Teams, humans, the AI and the game itself. Tap a heading in the table to sort it.'))],
    gallery: [step('.filters', t('Filters'), t('Show games from wallet players, public profiles or this device.')), guide('.tile-play', t('Play'), 'tile.play'), guide('.tile-open', t('Mosaics'), 'tile.open')],
  })[route] || [];
  const pip = guide('#pipbot', t('Pip the Bot'), 'pip.talk');
  const steps = /** @type {TourStep[]} */ (route === 'home' ? page : brief ? [drawing[0], drawing[2], drawing[3], pip] : [
    step('.theme.gear', t('Menu'), t(handbookText('corner.gear'))),
    step('.theme.beep', t('Your player'), t(handbookText('corner.beep'))),
    ...page,
    ...(player ? [step('#fab', t('The play button'), t('Watch a board come alive, and pause it at any time.'))] : []),
    pip,
    round ? guide('#pipbot', t('Pop-ups'), 'pop.hold')
      : $('hud').hidden ? null // the first screen has no bar
        : $('hud').classList.contains('arrows') ? step('#hud', t('The bottom bar'), t('The orange arrow goes back and the green arrow goes on. A padlock means “not yet”: tap it and it tells you what to do first.'))
          : step('#hud', t('The bottom bar'), t('The main step is the big button. Hold a button, or rest the mouse on it, to see what it does.')),
  ].filter(Boolean));
  steps[steps.length - 1].popover.link = route === 'home'
    ? { label: t('How to play'), href: '#howto' }
    : { label: t('Help'), href: '#handbook' };
  startTour(steps, { done: t('Done'), next: t('Next'), back: t('Back'), close: route === 'home' ? t('Skip') : t('Close'),
    onEnd: () => {
      // The welcome tour is part of the opening. It must not consume the first drawing lesson.
      if (route === 'play') { try { localStorage.setItem('gol.toured', '1'); } catch {} }
    } });
}
// A player's very first drawing gets the short tour by itself, once per device.
let tourQueued = false;
function firstTour() {
  if (tourQueued || beenToured()) return;
  tourQueued = true;
  setTimeout(() => {
    tourQueued = false;
    if (beenToured() || touring() || currentRoute() !== 'play' || game.screen !== 'draw8' || game.preview || !$('intro').hidden) return;
    runTour('play', { brief: true });
  }, 700);
}
/** @param {Player} p */
const againstPip = (p) => p.games.filter((g) => !g.versus); // games against humans stay off the score
/** @param {Player} p */
const score = (p) => ({ wins: againstPip(p).filter((g) => g.right).length, games: againstPip(p).length });
/** @param {Child[]} words @param {Child | Child[]} side */
const twoColumns = (words, side) => el('div', { class: 'stage' }, [el('div', { class: 'words' }, words), el('div', { class: 'boardwrap' }, side)]);
/** @param {Child[]} children @param {string} [cls] */
const column = (children, cls = '') => el('div', { class: `column ${cls}` }, children);
// The translations were written when the game was for 16 and over. The age in a sentence follows MIN_AGE, in each
// language's own digits, so the 35 translations stay true without being written again.
/** @param {string} text */
const withAge = (text) => {
  /** @param {string} digits */
  const inDigits = (digits) => [...String(MIN_AGE)].map((d) => digits[Number(d)]).join('');
  return text.replace(/16/g, String(MIN_AGE)).replace(/১৬/g, inDigits('০১২৩৪৫৬৭৮৯')).replace(/۱۶/g, inDigits('۰۱۲۳۴۵۶۷۸۹')).replace(/١٦/g, inDigits('٠١٢٣٤٥٦٧٨٩'));
};
/** @param {Player} me */
function profileControls(me) {
  const section = el('section', { class: 'player-privacy', 'aria-labelledby': 'privacy-title' });
  const session = me.session, name = me.name, wallet = me.wallet, pin = me.pin;
  const active = () => section.isConnected && store.list().includes(me) && unlockedPlayer() === me &&
    !youngDoor && session === me.session && me.pin === pin && me.name === name && me.wallet === wallet;
  const preview = el('p', { class: 'sharing-preview', role: 'status' });
  const status = el('p', { class: 'soft', role: 'status' });
  /** @param {string} id @param {string} label @param {(value: boolean) => void} change */
  const toggle = (id, label, change) => {
    const input = document.createElement('input');
    input.type = 'checkbox'; input.id = id; input.dataset.tip = label;
    section.append(el('label', { class: 'check' }, [input, el('span', { text: label })]));
    input.onchange = () => {
      if (!active()) return render();
      change(input.checked); store.save(); sync();
    };
    return input;
  };
  section.append(el('h2', { id: 'privacy-title', text: plain('How you are remembered') }));
  const share = toggle('share', plain('Allow sharing') + ' · ' + plain('Review each result before sharing it.'), enabled => {
    if (enabled && reusableSession(me)) me.share = true;
    else revokeSharing(me);
  });
  const nickname = toggle('share-nickname', plain('Show my nickname on future shares'), enabled =>
    disclosure(me, enabled && !!safeNickname(me.name), me.linkWallet === true && canLinkWallet(me)));
  section.append(preview, el('p', { class: 'soft', text: plain('Use a nickname only. Never enter your real name, email or phone number.') }));
  if (!safeNickname(me.name)) section.append(link(plain('Nickname and colour'), '#you'));
  const answer = toggle('share-answer', plain('Also sent privately') + ' · ' + plain('Your answer and age group'), enabled => {
    me.shareValue = enabled && !!me.value;
  });
  const walletLink = toggle('link-wallet', plain('Link future shares to my verified wallet'), enabled =>
    disclosure(me, !!publicIdentity(me).nickname, enabled && canLinkWallet(me)));
  const help = el('p', { class: 'soft' }, link(plain('Connect a wallet'), '#wallet'));
  section.append(help, el('p', { class: 'soft', text: plain('Past shares stay public.') }));
  function sync() {
    share.checked = me.share === true && reusableSession(me);
    share.disabled = !reusableSession(me);
    nickname.checked = !!publicIdentity(me).nickname;
    nickname.disabled = !safeNickname(me.name);
    answer.checked = me.shareValue === true && !!me.value;
    answer.disabled = !me.value;
    walletLink.checked = me.linkWallet === true && canLinkWallet(me) && profileKinds(me).includes('crypto');
    walletLink.disabled = !canLinkWallet(me);
    help.hidden = !walletLink.disabled;
    preview.textContent = plain('Shown as {name}', { name: '\u2068' + boardName(me) + '\u2069' });
  }
  sync();
  if (!session || !reusableSession(me)) {
    section.append(el('p', { class: 'soft', text: plain('Only signed-in players can share games. Without it, everything stays on this device.') }),
      link(plain('Sign in'), '#wallet'));
    return section;
  }
  const label = plain('Remove details from shared games');
  const remove = button(label, () => {
    if (!active() || !reusableSession(me)) return;
    const dialog = /** @type {HTMLDialogElement} */ (el('dialog', { class: 'share-review', 'aria-labelledby': 'remove-title', 'aria-describedby': 'remove-description' }));
    const cancel = button(plain('Cancel'), () => dialog.close());
    cancel.autofocus = true;
    const confirm = button(label, async () => {
      if (!active() || !reusableSession(me) || !dialog.open) return;
      dialog.close();
      remove.setAttribute('disabled', '');
      // Stop offering these details on this device even if the server is unreachable.
      revokeSharing(me); store.save(); sync();
      status.textContent = plain('Erasing…');
      try {
        const { changed } = await api.removeGameDetails(session);
        if (!active()) return;
        // Discard any pending or open private wallet preview, too.
        section.parentElement?.querySelectorAll('details.shared-worlds').forEach(p => p.removeAttribute('open'));
        status.textContent = plain('Details removed.') + ' · ' + changed;
      } catch (error) {
        if (active() && !expiredLogin(me, session, error)) status.textContent = plain('That did not work. Try again.');
      } finally {
        remove.removeAttribute('disabled');
      }
    }, 'clay');
    dialog.append(el('h2', { id: 'remove-title', text: label }),
      el('p', { id: 'remove-description', text: plain('Remove nicknames, private answers and wallet links from all shared games? Drawings, scores and DAO membership stay.') }),
      el('div', { class: 'share-actions' }, [cancel, confirm]));
    dialog.onclose = () => dialog.remove();
    section.append(dialog); dialog.showModal();
  });
  remove.dataset.tip = label;
  section.append(remove, status);
  return section;
}

/** Separate local, account and NFT projections. Read each remote panel only
 * when opened and dispose the response on close, navigation or handoff.
 * @param {Player} me */
function privateProfiles(me) {
  const box = el('section', { class: 'private-profiles', 'aria-labelledby': 'gaming-title' },
    el('h2', { id: 'gaming-title', text: plain('Private gaming profile') }));
  const session = me.session;
  /** @param {ReturnType<typeof deviceTotals>} totals */
  const stats = ({ games, wins, generations, badges }) => el('div', { class: 'profile-stats' }, [
    el('p', { text: t('Wins against {ai}: {w} of {n} games.', { ai: AI_NAME, w: wins, n: games }) }),
    el('p', { text: t('Generations') + ' · ' + generations }),
    ...Object.entries(badges).map(([id, n]) => el('span', { text: t(BADGES[/** @type {import('./traits.js').Badge} */ (id)]) + ' × ' + n })),
  ]);
  box.append(el('details', { class: 'shared-worlds' }, [el('summary', { text: plain('This device') }),
    el('p', { class: 'soft', text: t('Games played on this device.') }), stats(deviceTotals(me.games))]));
  if (!session || !reusableSession(me)) return box;
  /** @param {string} label @param {(session: string, signal: AbortSignal) => Promise<HTMLElement>} read */
  function panel(label, read) {
    const details = el('details', { class: 'shared-worlds' }, el('summary', { text: label }));
    const body = el('div', { role: 'status' });
    details.append(body); box.append(details);
    let reading = new AbortController();
    const previous = disposePage;
    disposePage = () => { reading.abort(); previous(); };
    const load = async () => {
      reading.abort();
      reading = new AbortController();
      const { signal } = reading;
      const active = () => !signal.aborted && details.isConnected && details.hasAttribute('open') &&
        store.list().includes(me) && unlockedPlayer() === me && me.session === session && !youngDoor && reusableSession(me);
      body.replaceChildren();
      if (!session || !active()) return;
      body.textContent = t('Loading the gallery…');
      try {
        const content = await read(session, signal);
        if (active()) body.replaceChildren(content);
      } catch (error) { if (active() && !expiredLogin(me, session, error)) body.replaceChildren(button(t('Try again'), load)); }
    };
    details.addEventListener('toggle', load);
  }
  panel(plain('An account') + ' · ' + plain('Gallery'), async (session, signal) => {
    const p = await api.gamingProfile(session, signal);
    const result = stats({ games: p.sharedGames, wins: p.correctPredictions, generations: p.generations, badges: p.badges });
    result.prepend(el('p', { class: 'soft', text: plain('Only shared games count on the public leaderboard.') }));
    if (p.crypto.linked) result.append(el('p', { text: plain('Crypto profile') + ' · ' + p.crypto.linkedGames }));
    return result;
  });
  panel(plain('Private backup'), async (session, signal) => {
    const { summary } = await api.deviceSummary(session, signal);
    const local = deviceTotals(me.games);
    const result = el('div', {}, el('p', { class: 'soft', text: plain('A private backup saves only your totals and badges on your account. You can replace or delete it at any time.') }));
    const saved = el('div', {});
    const message = el('p', { role: 'status' });
    const save = button(plain('Save'), () => change(true), 'primary');
    const erase = button(plain('Erase'), () => change(false), 'clay');
    save.dataset.tip = plain('Replace the private backup with the totals and badges shown here? Only you can see them.');
    erase.dataset.tip = plain('Delete the private backup? Your games stay on this device.');
    const active = () => !signal.aborted && result.isConnected && !!result.closest('details[open]') &&
      store.list().includes(me) && unlockedPlayer() === me && me.session === session && !youngDoor && reusableSession(me);
    /** @param {ReturnType<typeof deviceTotals> | null} summary */
    function paint(summary) {
      erase.hidden = !summary;
      save.hidden = !local.games;
      saved.replaceChildren(el('strong', { text: plain('An account') }),
        summary ? stats(summary) : el('p', { text: plain('No saved world details yet.') }));
    }
    async function change(/** @type {boolean} */ replace) {
      if (!active() || save.hasAttribute('disabled') ||
          !window.confirm(String((replace ? save : erase).dataset.tip)) || !active()) return;
      save.setAttribute('disabled', ''); erase.setAttribute('disabled', '');
      message.textContent = '';
      try {
        const updated = replace ? await api.saveDeviceSummary(session, local) : await api.deleteDeviceSummary(session);
        if (!active()) return;
        paint(updated.summary);
        message.textContent = plain('Done');
      } catch (error) {
        if (active() && !expiredLogin(me, session, error)) message.textContent = plain('That did not work. Try again.');
      } finally {
        save.removeAttribute('disabled'); erase.removeAttribute('disabled');
      }
    }
    paint(summary);
    result.append(saved, el('strong', { text: plain('This device') }), stats(local), el('div', { class: 'actions' }, [save, erase]), message);
    return result;
  });
  panel(plain('Crypto profile') + ' · NFT', async (session, signal) => {
    const { worlds } = await api.nftProfile(session, signal);
    const result = el('div', {}, el('p', { class: 'soft', text: plain('Wallet preview only. Nothing was minted.') }));
    if (!worlds.length) result.append(el('p', { text: plain('No saved world details yet.') }));
    // Show one world at a time even for accounts with a long play history.
    else {
      let at = 0;
      const card = el('div', { class: 'profile-stats' });
      const back = button(t('Back'), () => show(at - 1)), next = button(t('Next'), () => show(at + 1));
      function show(/** @type {number} */ n) {
        if (n < 0 || n >= worlds.length) return;
        at = n;
        const { id, metadata, measurements } = worlds[at];
        const [generations, , rank] = metadata.attributes;
        card.replaceChildren(el('strong', { text: id + ' · ' + (at + 1) + ' / ' + worlds.length }),
          el('p', { text: measurements.size + ' × ' + measurements.size + ' · ' + t('Generations') + ' ' + generations.value + ' · ' + t('Rank') + ' ' + rank.value }),
          ...measurements.badges.map(b => el('span', { text: t(BADGES[b]) })));
        back.toggleAttribute('disabled', at === 0);
        next.toggleAttribute('disabled', at + 1 === worlds.length);
      }
      result.append(card);
      if (worlds.length > 1) result.append(el('div', { class: 'actions' }, [back, next]));
      show(0);
    }
    return result;
  });
  return box;
}

// How a player appears on the leaderboard: their public nickname or made-up name, then their player number.
/** @param {Player} me */
const boardName = (me) => publicIdentity(me).handle;
/** Older local profiles may contain contact details that should never be displayed.
 * @param {Player} p */
const playerLabel = p => safeNickname(p.name) || handleFor(p.tag);
// ---------- state ----------
/**
 * A board on the screen that a running world or drawing is shown on.
 * @typedef {{ el: HTMLElement, show: (g: Uint8Array) => void }} BoardView
 * @typedef {BoardView & { mosaic: (levels: string, right: boolean) => void }} WorldView
 * @typedef {{ view: BoardView, gen?: HTMLElement, status?: HTMLElement }} LiveBoard what the timers repaint while a board runs
 * @typedef {{ alive: Preview['alive'], population: number, gen: number }} Hint what a drawing did on its own
 * @typedef {{ id: string, isPublic: boolean, end: string, level: number, size: number, team: string | null | undefined, name: string | null }} ParentWorld
 * @typedef {{ guess?: Guess | null, from: string, cap: number }} Versus
 */
/**
 * The game in progress: one at a time on this device.
 * @typedef {object} GameState
 * @property {string} screen 'opponent', 'pick', 'worlds', 'draw8', 'draw16', 'predict' or 'result'
 * @property {Versus | null} versus the other player's board and prophecy, when playing against a human
 * @property {boolean | null} lead who was ahead at the last look, while the world runs
 * @property {Uint8Array} small
 * @property {Uint8Array} big
 * @property {Guess | null} guess
 * @property {World | null} run
 * @property {Timer | undefined} timer
 * @property {LiveBoard | null} live
 * @property {LastGame | null} last
 * @property {Record<string, Hint | null>} hint
 * @property {Preview | null} preview
 * @property {number} played
 * @property {boolean} replaying
 * @property {boolean} paused
 * @property {number} level
 * @property {ParentWorld | null} parent
 * @property {string} rival
 */
/** @type {GameState} */
const game = { screen: 'opponent', versus: null, lead: null, small: new Uint8Array(64), big: new Uint8Array(256), guess: null, run: null, timer: undefined, live: null, last: null,
  hint: { draw8: null, draw16: null }, preview: null, played: 0, replaying: false, paused: false,
  level: 0, parent: null, rival: 'beep' }; // level: 0 for a new world, 1 and up for a continued one; parent: the world it grows from; rival: the opponent last chosen
// versus: the other player's finished game when playing against a human, otherwise null (playing Pip) // hint: what each drawing did on its own; preview: the one running now
let boardTab = 'teams'; // which of the four leaderboards is showing
/** @type {string[]} */
let galleryKinds = []; // The gallery and scoreboard share the selected source for this visit.
let firstRun = false; // true while a first-time visitor is choosing a language
/** @type {string | null} */
let langGroup = null; // the language group the visitor has opened on the language page
let choosing = false; // a fragment or a new tab cannot open the list of local players
let practiceAllowed = false; // valid only while this practice page stays open
let disposePage = () => {};
const returning = store.creditsSeen(); // completing the film does not make this a return visit
let bookPage = 0; // the page open in the little book
let shown = 'home'; // the page on the screen. Not always the address: a new player is led to the questions first
// A player who is being made: the answers to the first five questions, kept until the device goes back to the first
// screen. The birth year lives only here; it is used to work out the age group and is never saved.
/**
 * @typedef {object} Draft
 * @property {string} at the question on the screen: 'who', 'born', 'colour', 'remember' or 'name'
 * @property {string} kind
 * @property {string} year the digits typed so far
 * @property {string | null} birthday 'yes' or 'no', asked only when the year alone cannot tell
 * @property {string | null} team
 * @property {string[]} kinds the ways the player is remembered
 * @property {string} name
 * @property {string | null | undefined} nameToken the server's approval of a public nickname
 * @property {string | null} id the player, once made
 * @property {string} [band] the age group, once the year is known
 */
/** @type {Draft | null} */
let draft = null;
/** @type {{ id: string, at: string, picks: string[], share: boolean } | null} */
let answer = null; // "what matters to you most" while it is being answered: the picks, and whether they are shared
/** @type {string | null} */
let keepOpen = null; // which way of keeping a player is unfolded on the last question
/** @type {'kids' | 'teens' | 'both' | null} */
let youngDoor = null; // Pip's place for a player just found too young: the garden under 13, the workshop from 13 to 17. Memory only
const stopTimers = () => { clearInterval(galleryTimer); clearInterval(tileTimer); tileStop = null; };

// ---------- mosaics ----------
/** @param {HTMLCanvasElement} canvas @param {string | null | undefined} levels @param {boolean} right */
function paintLevels(canvas, levels, right) {
  if (!levels) levels = '0'.repeat(N * N); // a game kept without its mosaic shows an empty one
  const size = Math.round(Math.sqrt(levels.length)), palette = right ? WIN : LOSE;
  canvas.width = canvas.height = size;
  const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d'));
  for (let i = 0; i < size * size; i++) { ctx.fillStyle = palette[+levels[i]]; ctx.fillRect(i % size, Math.floor(i / size), 1, 1); }
}
/** @param {string | null | undefined} levels @param {boolean} right @param {string} label @param {string} [cls] */
function mosaicCanvas(levels, right, label, cls = '') {
  const canvas = /** @type {HTMLCanvasElement} */ (el('canvas', { role: 'img', 'aria-label': label, class: cls }));
  paintLevels(canvas, levels, right);
  return canvas;
}
/** @param {{ right: boolean }} m */
const outcomeLabel = (m) => (m.right ? t('The player won') : t('{ai} won', { ai: AI_NAME }));

function paintStorage() {
  const top = document.querySelector('.page > .top');
  if (!(top instanceof HTMLElement)) return;
  document.documentElement.classList.toggle('unsaved', store.persistence() !== 'saved');
  showPersistence(top, !!youngDoor, () => {
    if (store.retrySave()) {
      if (shown === 'play' && game.last) render();
      view.focus({ preventScroll: true });
    } else announce(t('Could not save your changes on this device.'));
  });
}
store.onPersistence(paintStorage);

// ---------- header ----------
// The game's status: the snakes and the line under the name. Cheap, and safe to refresh many times a second.
/** @type {number | null} */
let ringFraction = null;
/** @param {string} route */
function status(route) {
  const me = store.current();
  const playing = route === 'play' && me && me.gate === 'ok';
  const fraction = playing ? /** @type {Record<string, number>} */ ({ opponent: 0.15, pick: 0.25, worlds: 0.25, draw8: 1 / 3, draw16: 2 / 3, predict: 1, result: 1 })[game.screen] : 1;
  const mini = $('mini');
  if (fraction !== ringFraction) { mini.innerHTML = snakeRing(fraction, { label: t('Two snakes in a ring, each biting the other’s tail') }); ringFraction = fraction; }
  let text = playing ? '' : locationLabel(route);
  /** @type {boolean | null} */
  let ahead = null, spinning = false;
  if (playing) {
    text = /** @type {Record<string, string>} */ ({ opponent: t('Opponent'), pick: t('Choose a board'), worlds: t('Choose a board'), draw8: t('Level 1 of 3'), draw16: t('Level 2 of 3'), predict: t('Ready for your prophecy') })[game.screen];
    if (game.screen === 'result') {
      const run = /** @type {World} */ (game.run);
      ahead = run.done ? /** @type {LastGame} */ (game.last).right : (game.guess === 'lives') === population(run.board) > 0;
      text = run.done ? (game.versus ? duel(/** @type {LastGame} */ (game.last)).text : ahead ? t('You won') : t('{ai} won', { ai: AI_NAME })) : ahead ? t('Your prophecy is holding so far') : game.versus ? '' : t('{ai} is ahead so far', { ai: AI_NAME });
      if (!run.done && ahead !== game.lead) { if (game.lead !== null) sound.lead(ahead); game.lead = ahead; } // a beep when the lead changes hands
      spinning = !run.done;
    }
  }
  mini.classList.toggle('spinning', spinning);
  /** @type {Element} */ (mini.querySelector('.snake-smooth')).classList.toggle('faded', ahead === false);
  /** @type {Element} */ (mini.querySelector('.snake-square')).classList.toggle('faded', ahead === true);
  if ($('status').textContent !== text) $('status').textContent = text;
}

// The two bars. Rebuilt when the page changes, never while a board is running, so a press is never lost.
/** @param {string} route */
function chrome(route) {
  const active = store.current();
  const me = active?.pin ? active : null;
  ringFraction = null; // the language may have changed
  status(route);
  paintStorage();
  const brand = document.querySelector('.top .brand');
  const label = brand?.querySelector('.name');
  if (label) label.textContent = route === 'home' || route === 'pip' ? t('Violet Night') : t('Home');
  if (route !== 'pip') {
    brand?.setAttribute('href', '#home');
    brand?.setAttribute('aria-label', route === 'home' ? t('Violet Night') : t('Back to Home'));
  }
  if (route === 'pip') {
    brand?.removeAttribute('aria-label');
    // No game controls or profile names on the children's landing page, including in the keyboard order.
    document.querySelector('.top .brand')?.removeAttribute('href');
    $('nav').replaceChildren(); $('user').replaceChildren(); $('usermenu')?.remove();
    $('hud').replaceChildren(); $('hud').hidden = true;
    drawPipBot(); drawFab();
    document.documentElement.lang = baseLanguage();
    document.documentElement.dir = RTL_LANGUAGES.includes(baseLanguage()) ? 'rtl' : 'ltr';
    document.body.classList.add('night');
    repaintSoup();
    return;
  }

  const items = [['play', t('Play')], ['games', t('Pip’s games')], ['inbox', t('Inbox')], ['gallery', t('Gallery')], ['leaderboard', t('Leaderboard')], ['invite', t('Invite')], ['donate', t('Donate')], ['about', t('About')]];
  // A little picture before every page's name, so the menu reads at a glance.
  /** @type {Record<string, string>} */
  const NAV_ICON = { play: '🎲', games: '🎮', inbox: '💬', gallery: '🖼️', leaderboard: '🏆', invite: '💌', donate: '☕', about: '🔒' };
  const playRoute = me ? 'play' : 'practice';
  $('nav').replaceChildren(...items.filter(([r]) => isAdult(me) || !['inbox', 'donate'].includes(r)).map(([r, label]) => el('a', { href: '#' + (r === 'play' ? playRoute : r), 'aria-current': r === route ? 'page' : null, 'data-tip': t(handbookText('nav.' + r)) }, [el('span', { class: 'nav-icon', 'aria-hidden': 'true', text: NAV_ICON[r] }), label,
    r === 'inbox' ? el('span', { class: 'inbox-badge', hidden: true, 'aria-label': t('new messages') }) : null])),
    // The community: the forum and the guide, on their own page for adults (community.html), with their demos until they run.
    el('a', { href: 'community.html' + (store.slow() ? '?slow=1' : ''), 'data-tip': t(handbookText('nav.community')) }, [el('span', { class: 'nav-icon', 'aria-hidden': 'true', text: '🏛️' }), t('Community')]));
  drawPipBot();
  const night = document.documentElement.dataset.theme === 'night';
  const themeButton = el('button', { class: 'theme', type: 'button', 'aria-label': night ? t('Switch to day') : t('Switch to night'), title: night ? t('Switch to day') : t('Switch to night'),
    html: night ? '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="5" fill="currentColor"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>' : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5Z" fill="currentColor"/></svg>',
    onclick: () => { setTheme(night ? 'day' : 'night', true); chrome(shown); gearButton()?.focus({ preventScroll: true }); } });
  const playing_ = sound.isOn();
  const soundButton = el('button', { class: 'theme', type: 'button', 'aria-label': playing_ ? t('Turn music off') : t('Turn music on'), title: playing_ ? t('Turn music off') : t('Turn music on'),
    html: playing_ ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4Z" fill="currentColor"/><path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>'
      : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4Z" fill="currentColor"/><path d="M17 9.5l5 5M22 9.5l-5 5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
    onclick: toggleMusic });
  // The language switch: shows the language in use and opens a short menu to change it, from any page, at any time.
  const languageMenu = /** @type {HTMLDetailsElement} */ (el('details', { class: 'lang-menu' }, [
    el('summary', { 'aria-label': t('Language') + ': ' + LANGUAGES[language()], title: t('Language') }, [el('span', { class: 'full', text: LANGUAGES[language()] }), el('span', { class: 'short', 'aria-hidden': 'true', text: (isAnimal(language()) ? LANGUAGES[language()] : language()).slice(0, 3).toUpperCase() })]),
    el('div', { class: 'lang-list' }, [
      ...Object.entries(LANGUAGES).map(([code, name]) => el('button', { type: 'button', lang: isAnimal(code) ? 'en' : code, 'aria-pressed': String(code === language()), text: name, onclick: () => chooseLanguage(code) })),
      el('a', { href: '#language', text: t('All languages'), onclick: () => { languageMenu.open = false; } }),
    ]),
  ]));
  const help = el('button', { class: 'theme help', type: 'button', 'aria-label': t('Help: a short tour of this page'), 'data-tip': t(handbookText('corner.help')), text: '?', onclick: () => { shutMenus(); runTour(route); } });
  const tune = el('button', { class: 'theme tune', type: 'button', 'aria-label': t('Settings'), 'data-tip': t(handbookText('corner.settings')), html: TUNE_ICON, onclick: () => { shutMenus(); openSettings(); } });
  for (const [node, key] of /** @type {[HTMLElement, string][]} */ ([[themeButton, 'theme'], [soundButton, 'music'], [languageMenu.querySelector('summary'), 'language']])) { node.removeAttribute('title'); node.setAttribute('data-tip', t(handbookText('corner.' + key))); }
  // The main drawer groups destinations and preferences. Player actions stay in their own menu.
  const nav = $('nav');
  nav.classList.remove('open');
  nav.setAttribute('aria-label', t('Menu'));
  // Who is playing? The same four ages as the switch on Pip's other sites. Kids and teenagers have their own sites
  // (the game never links the other way); adults and seniors are both here, and Seniors is Bigger and slower.
  const slowNow = store.slow();
  const community = nav.querySelector('a[href="community.html"]');
  if (slowNow) community?.setAttribute('href', 'community.html?slow=1');
  const music = el('a', { href: SITES.crossroads + '/music.html#view-' + (slowNow ? 'seniors' : 'adults') },
    [el('span', { class: 'nav-icon', 'aria-hidden': 'true', text: '🎵' }), t('Music')]);
  nav.insertBefore(music, community);
  /** @param {string} icon @param {string} label */
  const ageFace = (icon, label) => [el('span', { class: 'nav-age-icon', 'aria-hidden': 'true', text: icon }), el('span', { text: label })];
  /** @param {boolean} wantSlow */
  const setAge = (wantSlow) => {
    if (store.slow() !== wantSlow) toggleSlow(); else shutMenus();
    const menuButton = /** @type {HTMLElement | null} */ (document.querySelector('.theme.gear'));
    menuButton?.focus({ preventScroll: true });
  };
  const ages = el('div', { class: 'nav-ages', role: 'group', 'aria-label': t('Who is playing?'), 'data-tip': t(handbookText('corner.ages')) }, [
    el('span', { class: 'nav-ages-ask', 'aria-hidden': 'true', text: t('Who is playing?') }),
    el('a', { class: 'nav-age', href: youthDestination(route, 'kids') }, ageFace('🌱', t('Kids'))),
    el('a', { class: 'nav-age', href: youthDestination(route, 'teens') }, ageFace('🔧', t('Teens'))),
    el('button', { class: 'nav-age', type: 'button', 'aria-pressed': String(!slowNow), onclick: () => setAge(false) }, ageFace('🎮', t('Adults'))),
    el('button', { class: 'nav-age', type: 'button', 'aria-pressed': String(slowNow), onclick: () => setAge(true) }, ageFace('🫖', t('Seniors'))),
  ]);
  nav.append(ages, el('div', { class: 'nav-tools' }, [languageMenu, soundButton, themeButton, help, tune]));
  const gear = el('button', { class: 'theme gear', type: 'button', 'data-tip': t(handbookText('corner.gear')), 'aria-label': t('Menu'), 'aria-expanded': 'false', 'aria-controls': 'nav', html: icon('menu'),
    onclick: (e) => { e.stopPropagation(); const open = !nav.classList.contains('open'); shutMenus(); nav.classList.toggle('open', open); gear.setAttribute('aria-expanded', String(open)); if (open) { nav.scrollTop = 0; nav.querySelector('button')?.focus({ preventScroll: true }); } } });
  groupNavigation(nav, route, () => { shutMenus(); gear.focus({ preventScroll: true }); });
  const caption = el('span', { class: 'control-label', text: t('Menu') });
  gear.append(caption);
  let userMenu = $('usermenu');
  if (!userMenu) { userMenu = el('div', { id: 'usermenu', class: 'usermenu' }); /** @type {Element} */ (document.querySelector('.page > .top')).append(userMenu); }
  userMenu.classList.remove('open');
  /** @param {string} href @param {string} label @param {Record<string, AttrValue>} [extra] */
  const link = (href, label, extra = {}) => el('a', { href, text: label, onclick: shutMenus, ...extra });
  userMenu.replaceChildren(...(me ? [
    el('p', { class: 'usermenu-name' }, [el('span', { class: 'dot', style: `background:${me.color}`, 'aria-hidden': 'true' }), el('span', { text: playerLabel(me) })]),
    link('#players', t('Your player'), { 'aria-current': route === 'players' ? 'page' : null }),
    link('#inbox', t('Inbox')),
    el('button', { type: 'button', text: t('Switch player'), 'data-tip': t('Choose player'), onclick: choosePlayer }),
    el('button', { type: 'button', class: 'usermenu-out', text: t('Log out'), onclick: () => { shutMenus(); endGame(); } }),
  ] : [el('button', { type: 'button', text: t('Choose player'), 'data-tip': t('Choose player'), onclick: choosePlayer }), link('#new', t('New player'))]));
  const avatar = el('button', { class: 'theme beep', type: 'button', 'aria-label': me ? `${t('Your player')}: ${playerLabel(me)}` : t('Player'), 'aria-expanded': 'false', 'aria-controls': 'usermenu',
    'data-tip': me ? t(handbookText('corner.player')) : t('Pick or make a player'), html: beepFace(me ? me.color : ''),
    onclick: (e) => { e.stopPropagation(); const open = !userMenu.classList.contains('open'); shutMenus(); userMenu.classList.toggle('open', open); avatar.setAttribute('aria-expanded', String(open)); if (open) /** @type {HTMLElement} */ (userMenu.querySelector('a, button')).focus({ preventScroll: true }); } });
  avatar.append(el('span', { class: 'control-label', text: t('Player') }));
  trapTab(userMenu);
  const musicKey = el('button', { type: 'button', class: 'theme listen', onclick: toggleMusic });
  paintMusic(musicKey);
  const pip = $('pipbot');
  $('user').replaceChildren(...(pip ? [pip] : []), ...(['credits','finale'].includes(route) ? [] : [musicKey]), avatar, gear);

  // The bar at the bottom is the game's own: new game on the left, this step's buttons in the middle, the way out on the right.
  /** @param {HTMLElement} node @param {string} cls */
  const has = (node, cls) => node.classList && node.classList.contains(cls);
  /** @param {HTMLElement} n */
  const isMain = (n) => has(n, 'primary') || has(n, 'main');
  /** @param {HTMLElement} n */
  const isArrow = (n) => has(n, 'arrow');
  // Rounds, the book and every question: arrows at the two ends, one big step and small tools between them.
  if (hudActions.some(isArrow) || ((route === 'play' || route === 'manual') && hudActions.some(isMain))) {
    const prev = hudActions.find((n) => has(n, 'prev')), next = hudActions.find((n) => isArrow(n) && has(n, 'next'));
    const main = hudActions.filter((n) => isMain(n) && !isArrow(n)), tools = hudActions.filter((n) => !isMain(n) && !isArrow(n));
    const centre = /** @type {HTMLElement[]} */ ([main.length ? el('div', { class: 'hud-main' }, main) : null, tools.length ? el('div', { class: 'hud-tools' }, tools) : null].filter(Boolean));
    /** @param {HTMLElement | undefined} a */
    const slot = (a) => a || el('span', { class: 'arrow-slot', 'aria-hidden': 'true' });
    $('hud').className = 'hud round' + (prev || next ? ' arrows' : '');
    // The prediction has a separate Play button in place of a next arrow.
    $('hud').replaceChildren(...(prev || next ? /** @type {HTMLElement[]} */ ([slot(prev), el('div', { class: 'hud-centre' }, centre), next || (prev && route === 'play' && main.length ? null : slot(next))].filter(Boolean)) : centre));
    $('hud').hidden = false;
    tipHud(); drawFab();
    document.documentElement.lang = baseLanguage();
    document.documentElement.dir = RTL_LANGUAGES.includes(baseLanguage()) ? 'rtl' : 'ltr';
    document.body.classList.toggle('night', false);
    repaintSoup();
    return;
  }
  const left = [button(t('New game'), newGame, 'primary'), ...hudActions.filter((n) => has(n, 'primary'))];
  const middle = hudActions.filter((n) => !has(n, 'primary') && !has(n, 'clay'));
  const right = [...hudActions.filter((n) => has(n, 'clay')), me ? button(route === 'play' ? t('End game') : t('Log out'), endGame, 'clay') : null].filter(Boolean);
  const solo = left.length === 1 && !middle.length && !right.length;
  $('hud').className = 'hud' + (solo ? ' solo' : '');
  $('hud').replaceChildren(el('div', { class: 'hud-left' }, left), el('div', { class: 'hud-actions' }, middle), el('div', { class: 'hud-right' }, right));
  $('hud').hidden = ['home', 'credits', 'finale', 'practice', 'invite'].includes(route) || (route === 'language' && firstRun);
  tipHud(); drawFab();
  document.documentElement.lang = baseLanguage();
  document.documentElement.dir = RTL_LANGUAGES.includes(baseLanguage()) ? 'rtl' : 'ltr';
  document.body.classList.remove('night');
  repaintSoup(); // the colours follow day and night
}

// ---------- music and settings ----------
// The music on and off, from the bar or from the settings card. Both show the same state.
async function toggleMusic() {
  const opener = document.activeElement;
  if (sound.isOn()) sound.turnOff();
  else await sound.turnOn();
  chrome(shown);
  paintSettings();
  if (opener instanceof HTMLElement && !opener.isConnected) /** @type {HTMLElement | null} */ (document.querySelector('button.listen'))?.focus({ preventScroll: true });
}
// Bigger and slower on and off. The page is drawn again at once, bigger or back to its usual size; a world already
// running keeps its pace until it is played again.
function toggleSlow() {
  store.setSlow(!store.slow());
  applySlow();
  render();
  paintSettings();
  announce(store.slow() ? t('Bigger and slower is on.') : t('Bigger and slower is off.'));
}
// The settings card is built once and sits outside the bar, so redrawing the bar never closes it.
/** @type {HTMLElement | null} */
let settings = null;
function settingsCard() {
  if (settings) return settings;
  const card = el('section', { class: 'card settings', id: 'settings-card', role: 'dialog', 'aria-labelledby': 'settings-title', hidden: true,
    onkeydown: (e) => { if (/** @type {KeyboardEvent} */ (e).key === 'Escape') closeSettings(true); } }, [
    el('h2', { id: 'settings-title', text: t('Settings') }),
    el('div', { class: 'setting' }, [el('span', { class: 'label', text: t('Music') }), el('button', { class: 'btn', type: 'button', id: 'music-toggle', 'aria-pressed': 'false', onclick: toggleMusic })]),
    el('div', { class: 'setting' }, [
      el('label', { for: 'music-volume', text: t('Music volume') }),
      el('div', { class: 'volume-row' }, [
        el('input', { id: 'music-volume', type: 'range', min: '0', max: '100', step: '1', value: String(store.musicVolume()),
          oninput: (e) => { const v = Number(/** @type {HTMLInputElement} */ (e.target).value); sound.setVolume(v); store.setMusicVolume(v); paintSettings(); } }),
        el('output', { id: 'music-volume-value', for: 'music-volume' }),
      ]),
    ]),
    // Bigger and slower: one switch, kept on this device (also by opening the game with ?slow=1).
    el('div', { class: 'setting' }, [el('span', { class: 'label', text: t('Bigger and slower') }),
      el('button', { class: 'btn', type: 'button', id: 'slow-toggle', 'aria-pressed': 'false', 'aria-describedby': 'slow-note', 'data-tip': t(handbookText('corner.slow')), onclick: toggleSlow }),
      el('small', { id: 'slow-note', text: t('Bigger words and squares, slower worlds, and calm mode. Kept on this device.') })]),
    el('div', { class: 'setting install-row', id: 'install-row', hidden: true }),
    el('p', { class: 'setting-links' }, [
      el('a', { href: '#language', text: t('Language'), onclick: () => closeSettings(false) }),
      el('button', { type: 'button', text: t('Opening film'), 'data-tip': t(handbookText('start.film')), onclick: () => { closeSettings(false); openFilm(false); } }),
      el('a', { href: '#credits', text: t('Credits'), onclick: () => closeSettings(false) }),
      el('a', { href: '#manual', text: t('The little book'), onclick: () => closeSettings(false) }),
      el('a', { href: '#roadmap', text: t('Roadmap'), onclick: () => closeSettings(false) }),
    ]),
    el('div', { class: 'actions' }, button(t('Close'), () => closeSettings(true))),
  ]);
  /** @type {Element} */ (document.querySelector('header.top')).append(card);
  settings = card;
  return card;
}
function paintSettings() {
  if (!settings) return;
  const on = sound.isOn(), toggle = /** @type {HTMLElement} */ (settings.querySelector('#music-toggle'));
  toggle.textContent = on ? t('Turn music off') : t('Turn music on');
  toggle.setAttribute('aria-pressed', String(on));
  const slow = store.slow(), slowToggle = /** @type {HTMLElement} */ (settings.querySelector('#slow-toggle'));
  slowToggle.textContent = slow ? t('Turn it off') : t('Turn it on');
  slowToggle.setAttribute('aria-pressed', String(slow));
  /** @type {HTMLInputElement} */ (settings.querySelector('#music-volume')).value = String(sound.volume());
  /** @type {HTMLElement} */ (settings.querySelector('#music-volume-value')).textContent = `${sound.volume()}%`;
  const row = /** @type {HTMLElement} */ (settings.querySelector('#install-row')), kind = installKind();
  row.hidden = !kind;
  row.replaceChildren(...installOffer(kind));
}
// Installing the game: a button where the browser offers it, a one-line how-to on iPhone and iPad.
/** @param {string | null} kind @returns {HTMLElement[]} */
function installOffer(kind) {
  if (kind === 'prompt') return [button(t('Install the game'), async () => { await install(); paintSettings(); if (currentRoute() === 'home') render(); }, 'primary'),
    el('small', { text: t('Full screen, and it works offline once opened.') })];
  if (kind === 'ios') return [el('small', { text: t('Install the game: tap Share, then Add to Home Screen.') })];
  return [];
}
const gearButton = () => /** @type {HTMLElement | null} */ (document.querySelector('.theme.gear'));
// Closes the two corner menus: the navigation under the gear and the player's menu under Beep.
function shutMenus() {
  document.querySelectorAll('#nav details[open]').forEach((el) => el.removeAttribute('open'));
  for (const [id, sel] of [['nav', '.theme.gear'], ['usermenu', '.theme.beep']]) { const m = $(id), b = document.querySelector(sel); if (m) m.classList.remove('open'); if (b) b.setAttribute('aria-expanded', 'false'); }
}
// Beep, the game's AI: a small square robot face. The antenna light wears the player's colour.
/** @param {string} light */
const beepFace = (light) => `<svg viewBox="0 0 32 32" width="26" height="26" aria-hidden="true"><path d="M16 3v5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="16" cy="3.5" r="2.6" fill="${light || 'currentColor'}"/><rect x="5" y="8" width="22" height="19" rx="5" fill="none" stroke="currentColor" stroke-width="2.4"/><rect x="10" y="14" width="4" height="5" rx="1.2" fill="currentColor"/><rect x="18" y="14" width="4" height="5" rx="1.2" fill="currentColor"/><path d="M11.5 22.5h9" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M2.5 15v6M29.5 15v6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`;
const TUNE_ICON = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2.2"/><circle cx="9" cy="17" r="2.2"/></svg>';
function openSettings() {
  const card = settingsCard();
  paintSettings();
  card.hidden = false;

  /** @type {HTMLElement} */ (card.querySelector('#music-toggle')).focus();
}
/** @param {boolean} returnFocus */
function closeSettings(returnFocus) {
  if (!settings || settings.hidden) return;
  settings.hidden = true;
  const gear = gearButton();
  if (returnFocus) gear?.focus();
}

// ---------- day and night ----------
/** @param {string} name @param {boolean} [remember] */
function setTheme(name, remember = false) {
  document.documentElement.dataset.theme = name;
  if (remember) store.setTheme(name);
}

// ---------- the living background: a game of Life running quietly behind every page ----------
let repaintSoup = () => {};
function startSoup() {
  const canvas = /** @type {HTMLCanvasElement} */ ($('soup')), ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d')), size = 22;
  /** @type {number} */ let cols;
  /** @type {number} */ let rows;
  /** @type {{ n: number, cells: Uint8Array }} */ let grid;
  let age = 0;
  const seed = () => {
    cols = Math.ceil(canvas.clientWidth / size); rows = Math.ceil(canvas.clientHeight / size);
    const n = Math.max(cols, rows, 1);
    canvas.width = cols * size; canvas.height = rows * size;
    grid = { n, cells: Uint8Array.from({ length: n * n }, () => (Math.random() < 0.28 ? 1 : 0)) };
  };
  const draw = () => {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--line').trim() || '#E3D8BF';
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) if (grid.cells[y * grid.n + x]) ctx.fillRect(x * size + 2, y * size + 2, size - 4, size - 4);
  };
  seed(); draw();
  repaintSoup = draw;
  addEventListener('resize', () => { if (Math.ceil(canvas.clientWidth / size) !== cols || Math.ceil(canvas.clientHeight / size) !== rows) { seed(); draw(); } });
  setInterval(() => {
    if (calm || document.hidden || !$('intro').hidden || ['home','credits','finale','play','practice'].includes(shown)) return;
    grid.cells = step(grid.cells, grid.n);
    if (++age > 240) { seed(); age = 0; }
    draw();
  }, 220);
}

// One curtain for an opening or a new player's welcome. Leaving never runs a stale continuation.
let dismissScene = () => {};
/** @type {Player | null} */
let welcoming = null;
/** @param {string} title @param {(node: HTMLElement, close: () => void) => (() => void)} start @param {() => void} [done] */
function present(title, start, done) {
  if (youngDoor) return;
  dismissScene();
  closeChat(); shutMenus();
  document.querySelectorAll('.toast').forEach((n) => n.remove());
  const node = $('intro'), opener = document.activeElement;
  node.hidden = false;
  node.setAttribute('aria-label', title);
  const release = setAside(node);
  let stop = () => {};
  const finish = (completed = false) => {
    if (dismissScene !== finish) return;
    dismissScene = () => {};
    stop(); node.hidden = true; node.removeAttribute('aria-label'); node.replaceChildren(); release();
    if (!completed) return;
    const target = opener instanceof HTMLElement && opener.isConnected && opener !== document.body && !opener.closest('[hidden]') ? opener : view;
    target.focus({ preventScroll: true });
    done?.();
  };
  dismissScene = finish;
  stop = start(node, () => finish(true));
  trapTab(node);
  const initial = node.querySelector('.film-exit') || node.querySelector('button');
  if (initial instanceof HTMLElement) initial.focus({ preventScroll: true });
}
function openFilm(first = false) {
  // Avoid running a second soundtrack or presentation behind a replay.
  if (shown === 'credits' || shown === 'finale') disposePage();
  if (player?.playing()) player.pause();
  present(t('Opening film'), (host, close) => mountFilm(host, 'opening', calm, close), () => {
    if (!first) {
      if (shown === 'credits' || shown === 'finale') render();
      return;
    }
    store.markCreditsSeen();
    if (!store.language()) { firstRun = true; replacePage('language'); }
    else if (shown === 'home') runTour('home');
  });
}
// The film and the first language choice form a single history entry. Returning here
// must never replay them or put an overlay in front of a deep link.
let guideOnArrival = false;
/** @param {string} code */
function chooseLanguage(code) {
  setLanguage(code); store.setLanguage(code);
  if (!firstRun) return render();
  firstRun = false; guideOnArrival = true;
  replacePage('home');
}
/** @param {Player} me */
function welcomePlayer(me) {
  const title = t('Welcome, {name}!', { name: playerLabel(me) });
  present(title, (host, close) => {
    const play = button(t('Play'), close, 'primary');
    play.dataset.tip = t('Play');
    const card = el('div', { class: 'player-welcome', onkeydown: (e) => { if (/** @type {KeyboardEvent} */ (e).key === 'Escape') close(); } }, [
      el('div', { class: 'welcome-planet', html: planetScene(t('A little planet with a smiling face, with presents circling around it')) }),
      el('div', { class: 'welcome-face', style: '--team:' + me.color, html: sketch(faceOf(me)), 'aria-hidden': 'true' }),
      el('h2', { text: title }), el('p', { text: t('Pip the Bot is coming.') }), play,
    ]);
    host.append(card);
    const timer = calm ? undefined : setTimeout(close, 3800);
    return () => clearTimeout(timer);
  });
}
/** @param {'credits' | 'finale'} kind */
function cinemaPage(kind) {
  const page = el('div', { class: 'cinema' });
  disposePage = mountFilm(page, kind, calm,
    () => { head('back'); replacePage(store.current() ? 'play' : 'home'); },
    () => { if (currentRoute() === kind && page.isConnected) replacePage('friends'); });
  return page;
}

/** @param {string} v */
const valueLabel = (v) => /** @type {Record<string, string>} */ ({ parents: t('Parents'), family: t('Family'), friends: t('Friends'), love: t('Love'), animals: t('Animals'), earth: t('Planet Earth'), peace: t('Peace'), health: t('Health'), freedom: t('Freedom'), knowledge: t('Knowledge'), fun: t('Fun'), money: t('Money') })[v];
// Something that is on its way: a dashed orange chip with a big question mark.
/** @param {string} label */
const soonChip = (label) => el('span', { class: 'person soon', title: t('Coming soon') }, [el('span', { class: 'qmark', 'aria-hidden': 'true', text: '?' }), el('span', { text: label }), el('span', { class: 'progress', text: t('Coming soon') })]);
/** @param {string} kind */
const kindLabel = (kind) => /** @type {Record<string, string>} */ ({ human: t('Human'), cat: t('Cat'), dog: t('Dog'), snake: t('Snake'), mouse: t('Mouse') })[kind];

// The year never leaves this question in practice. Profile setup keeps its existing Back behaviour.
/** @param {{year:string, birthday:string|null}} d @param {() => void} leave @param {() => void} back @param {() => void} adult */
function ageQuestion(d, leave, back, adult, practice = false) {
  let bar = () => {};
  const live = () => { bar(); chrome(shown); };
  const thisYear = new Date().getFullYear();
  const verdict = () => { const y = Number(d.year); return d.year.length < 4 ? 'short' : y < thisYear - 120 || y > thisYear ? 'wrong' : ageDestination(y, d.birthday); };
  const error = el('p', { class: 'error', role: 'alert', hidden: true, text: t('Please type a year, like 1998.') });
  const had = pickGroup({ label: t('Have you already had your birthday this year?'), tiles: true, value: d.birthday,
    options: [{ value: 'yes', emoji: '🎂', title: t('Yes') }, { value: 'no', emoji: '⏳', title: t('Not yet') }], onChange: (v) => { d.birthday = v; live(); } });
  had.classList.add('two');
  const birthday = el('div', { class: 'step-more', hidden: true }, [el('p', { class: 'label', text: t('Have you already had your birthday this year?') }), had]);
  const paint = () => {
    const v = verdict(), asked = !birthday.hidden;
    error.hidden = v !== 'wrong'; birthday.hidden = v !== 'ask-birthday' && !d.birthday;
    if (!asked && !birthday.hidden && birthday.isConnected) birthday.scrollIntoView({ block: 'nearest', behavior: calm ? 'auto' : 'smooth' }); // the new question comes into view
  };
  const next = () => {
    const v = verdict();
    if (v === 'kids' || v === 'teens') {
      // No profile, device ID, saved answer or network call. Leave any adult's existing profile unmodified.
      youngDoor = v;
      d.year = ''; d.birthday = null; boxes.clear();
      store.signOut(); resetGame();
      return go('pip');
    }
    if (v !== 'ok') return;
    adult();
  };
  const boxes = digitBoxes({ id: 'year', label: t('What year were you born?'), first: true, value: d.year,
    onChange: (v) => { d.year = v; d.birthday = null; had.pick(null); paint(); live(); },
    // A whole year. On a phone the keys go away, so the green arrow (or the birthday question) shows: the way on
    // takes the focus. With a real keyboard the field keeps it, so a slip is mended with Backspace and Enter goes on.
    onFull: () => {
      const v = verdict();
      if (v === 'wrong') return boxes.wrong();
      if (!matchMedia('(pointer: coarse)').matches) return;
      const on = /** @type {HTMLElement | null} */ (v === 'ask-birthday' ? had.querySelector('.pick') : $('hud').querySelector('.btn.arrow.next'));
      if (on) on.focus({ preventScroll: true }); else boxes.input.blur();
    },
    onEnter: () => { const lock = /** @type {HTMLElement | null} */ ($('hud').querySelector('.btn.arrow.next')); if (lock) lock.click(); } });
  bar = () => { const v = verdict(); stepBar({ back, next,
    locked: v === 'short' || v === 'wrong' ? t('Please type a year, like 1998.') : v === 'ask-birthday' && !d.birthday ? t('Have you already had your birthday this year?') : '' }); };
  paint(); bar();
  return question({ step: practice ? null : 'born', leave, art: 'cake', title: t('What year were you born?'), body: [boxes.el, error, birthday,
    el('small', { text: practice ? t('Nothing is saved.') : t("We don't keep your birth year. This device only remembers your age group and whether you can play.") })] });
}

function resumeInvite() {
  nextInvite=afterInviteLogin; afterInviteLogin=null;
  go('invite');
}
/** @param {string} game @param {number} [seed] */
function inviteToGame(game,seed) {
  nextInvite={board:inviteBoard(game,seed)};
  go('invite');
}
/** @param {InviteBoard} board @param {boolean} pass */
function openInvitedBoard(board,pass) {
  if (youngDoor) return;
  // A shared phone must have nothing personal behind the invited activity.
  shutMenus(); shutPin(); closeChat(); leavePlayer(); sound.turnOff();
  if (board.game==='life') return go('practice');
  if (board.game==='games') return go('games');
  nextInvite={board,showPip:board.game==='pip'};
  render();
  if (seededGame(board.game)) { launchInvitedRound(board.game,board.seed,pass); return; }
  const scene=sceneGames().find(item=>item.id===board.game);
  if (scene) {
    const cleanup=disposePage;
    const stop=openSceneGame(scene,{record:false});
    disposePage=()=>{stop();cleanup();};
  }
}
/** @param {import('./arcade-types.js').ArcadeView} view */
function openGamesArcade(view) {
  const mainScores = () => go('leaderboard');
  launchArcade(view, mainScores, (game, duet) => {
    // Drop the unlocked profile and its entire view before passing the device.
    leavePlayer(); render();
    launchArcade('games', mainScores, undefined, {game, duet});
  },undefined,inviteToGame);
}
function leavePlayer() {
  resetArcade();
  if (store.current()) { settleRun(); resetGame(); }
  store.signOut();
  galleryKinds = []; boardTab = 'teams';
  draft = null; answer = null; keepOpen = null; welcoming = null;
}
function choosePlayer() {
  if (youngDoor) return;
  shutMenus(); shutPin(); closeChat(); leavePlayer();
  choosing = true; go('who');
}

// Resolve each game against the team it was played for. Never aggregate the
// other local players or the private questions they answered.
/** @param {Player} me @returns {import('./api.js').World} */
function deviceStandings(me) {
  const games = againstPip(me);
  const teams = Object.fromEntries(TEAMS.map(k => [k, { games: 0, wins: 0 }]));
  const pip = { betContinues: { games: 0, wins: 0 }, betDiesOut: { games: 0, wins: 0 } };
  let wins = 0;
  for (const game of games) {
    const bet = game.guess === 'dies' ? pip.betContinues : pip.betDiesOut;
    bet.games++;
    if (game.right) wins++;
    else bet.wins++;
    if (game.team && Object.hasOwn(teams, game.team)) {
      teams[game.team].games++;
      if (game.right) teams[game.team].wins++;
    }
  }
  return { games: games.length, worldWins: wins, pipWins: games.length - wins, teams, pip, values: [] };
}

/** @param {number} count @param {number} total @param {string} [color] */
function scoreBar(count, total, color = 'var(--sea)') {
  return el('div', { class: 'bar', 'aria-hidden': 'true' },
    el('div', { style: 'background:' + color + ';width:' + (total ? 100 * count / total : 0) + '%' }));
}

// Sort existing rows, keeping the server rank and the focused heading intact.
/** @param {import('./api.js').LeaderboardRow[]} players @param {string | null} mine */
function rankings(players, mine) {
  const cols = [['rank', t('Rank')], ['handle', t('Player')], ['wins', t('Wins')], ['losses', t('Losses')], ['games', t('Games')]];
  let sort = 'rank', direction = 1;
  const body = el('tbody');
  const headers = cols.map(([key, label]) => {
    const control = el('button', { type: 'button', class: 'linklike quiet', text: label, onclick: () => {
      direction = key === sort ? -direction : (key === 'rank' || key === 'handle' ? 1 : -1);
      sort = key;
      draw();
    } });
    return el('th', { scope: 'col' }, control);
  });
  const rows = players.map((r, i) => {
    const self = mine === r.handle;
    const losses = r.games - r.wins;
    const row = el('tr', { class: (self ? 'me ' : '') + 'align-' + alignment(r.wins, r.games) }, [
      el('td', { text: String(i + 1) }),
      el('td', {}, [faceEl(moodOf(r.wins, r.games), n => t('Mood: {m}', { m: t(n) })),
        ' ', el('bdi', { text: r.handle }), self ? ' (' + t('You') + ')' : '',
        r.named && !self ? el('button', { class: 'report-flag', type: 'button', 'aria-label': t('Report the nickname {name}', { name: r.handle }),
          'data-tip': t(handbookText('world.report')), text: '⚑', onclick: () => openReport({ handle: r.handle }) }) : null]),
      ...[r.wins, losses, r.games].map(n => el('td', { text: String(n) })),
    ]);
    return { row, rank: i + 1, losses, ...r };
  });
  function draw() {
    headers.forEach((th, i) => th.setAttribute('aria-sort', cols[i][0] === sort ? direction > 0 ? 'ascending' : 'descending' : 'none'));
    rows.sort((a, b) => {
      const field = sort === 'games' || sort === 'wins' || sort === 'losses' ? sort : 'rank';
      const compare = sort === 'handle' ? a.handle.localeCompare(b.handle) : a[field] - b[field];
      return compare * direction || a.rank - b.rank;
    });
    body.replaceChildren(...rows.map(entry => entry.row));
  }
  draw();
  const table = el('table', { class: 'board-table', 'aria-label': t('Leaderboard') }, [el('thead', {}, el('tr', {}, headers)), body]);
  return el('div', { class: 'table-scroll', role: 'region', tabindex: '0', 'aria-label': t('Humans') }, table);
}

// ---------- pages ----------
const pages = {
  // The first screen. Nobody is signed in when the page opens, so friends can share one device, and no player's
  // name is shown here. One green button starts everything; under it, the short guides.
  home() {
    afterInviteLogin=null;nextInvite=null;
    leavePlayer();
    const title = el('h1', { class: 'title', text: t('Violet Night') });
    const start = el('div', { class: 'start' }, [
      invite ? el('p', { class: 'invited', text: t('A friend invited you to beat {ai}.', { ai: AI_NAME }) }) : null,
      el('div', { class: 'home-launch' }, [
        el('button', { class: 'btn go big', type: 'button', 'aria-describedby': 'practice-hint',
          'data-tip': t(handbookText('start.practice')), onclick: newGame }, [
          el('span', { 'aria-hidden': 'true', html: ARROW_ICON.play }), el('span', { text: t('Play') }),
        ]),
        el('a', { class: 'home-games', href: '#games', 'data-tip': t(handbookText('nav.games')) }, [
          el('span', { html: icon('gamepad'), 'aria-hidden': 'true' }), t('Pip’s games'),
        ]),
      ]),
      el('small', { class: 'practice-hint', id: 'practice-hint', text: t('Practice') + ' · ' + t('Nothing is saved.') }),
      el('div', { class: 'home-players' }, [
        el('button', { type: 'button', class: 'btn', 'data-tip': t('Choose player'), onclick: choosePlayer }, [el('span', { html: sketch('human'), 'aria-hidden': 'true' }), t('Choose player')]),
        el('button', { type: 'button', class: 'btn', 'data-tip': t(handbookText('start.new')), onclick: () => go('new') }, [el('span', { html: sketch('plus'), 'aria-hidden': 'true' }), t('New player')]),
      ]),
      el('small', { class: 'storage-hint', text: t('Players are kept on this device only.') }),
    ]);
    // How a game goes, in four pictures, for someone who has never played: the whole of "How to play" at a glance.
    // The little book opens at its own "How to play" page for more; every button is explained there too.
    const steps = /** @type {[string, string][]} */ ([['draw', t('Draw on the small square')], ['wake', t('Wake it up')], ['prophecy', t('Make your prophecy')], ['watch', t('Watching it play out')]]);
    const howto = el('section', { class: 'howto', 'aria-labelledby': 'howto-title' }, [
      el('h2', { id: 'howto-title' }, el('a', { href: '#howto', text: t('How to play') })),
      el('ol', { class: 'howto-steps' }, steps.map(([art, words], i) => el('li', {}, [el('span', { class: 'howto-no', 'aria-hidden': 'true', text: String(i + 1) }), el('span', { class: 'howto-art', html: sketch(art) }), el('span', { class: 'howto-words', text: words })]))),
    ]);
    const age = store.slow() ? 'seniors' : 'adults', reading = store.slow() ? '?slow=1' : '';
    /** @param {Parameters<typeof icon>[0]} art @param {string} label @param {string} href */
    const destination = (art, label, href) => el('a', { class: 'how', href, rel: 'noreferrer', 'data-tip': label },
      [el('span', { html: icon(art), 'aria-hidden': 'true' }), label]);
    const guides = el('nav', { class: 'guides', 'aria-label': t('Discover') }, [
      el('section', {}, [
        el('h2', { text: t('Games') }),
        destination('invite', t('Invite a friend'), '#invite'),
        destination('gallery', t('Gallery'), '#gallery'),
        destination('scores', t('Leaderboard'), '#leaderboard'),
        destination('people', t('Community'), 'community.html' + reading),
      ]),
      el('section', {}, [
        el('h2', { text: t('Discover') }),
        destination('note', t('Pip’s music'), SITES.crossroads + '/music.html#view-' + age),
        destination('heart', t('Unsung Heroes'), '#friends'),
        destination('film', t('Credits'), '#credits'),
        destination('compass', t('Map'), SITES.crossroads + '/map.html#' + age),
      ]),
    ]);
    const tour = el('button', { type: 'button', class: 'home-tour', 'data-tip': t(handbookText('start.tour')), onclick: () => runTour('home') },
      [el('span', { html: icon('compass'), 'aria-hidden': 'true' }), t('Take a tour')]);
    const film = el('button', { type: 'button', class: 'home-replay', 'data-tip': t(handbookText('start.film')), onclick: () => openFilm(false) },
      [el('span', { html: icon('film'), 'aria-hidden': 'true' }), t('Opening film')]);
    return el('div', { class: 'arrival' + (returning ? ' again' : '') }, [
      el('div', { class: 'home-sky' }, [
        el('div', { class: 'home-scenery film-still', 'aria-hidden': 'true', html: filmArt('city') }),
        el('div', { class: 'home-words' }, [
          el('p', { class: returning ? 'home-again' : 'home-kicker', text: returning ? t('Welcome back') : t('Pip the Bot is coming.') }),
          title,
          el('p', { class: 'tagline', text: t('Draw two patterns. Will life continue?') }),
          start,
        ]),
        el('div', { class: 'home-caption' }, [
          returning ? el('span', { text: t('Pip the Bot is coming.') }) : null, tour, film,
        ]),
      ]),
      el('div', { class: 'home-library' }, [howto, guides]),
      installKind() === 'prompt' ? el('button', { class: 'btn install', type: 'button', text: t('Install the game'), onclick: async () => { await install(); render(); } }) : null,
      el('p', { class: 'season' }, seasonWords()),
    ]);
  },

  // The same numbered activities as the film, plus the age-gated game and
  // the new arcade and the existing doors to Pip's other sites.
  games() {
    const me = store.current();
    /** @param {string} art @param {string} tag @param {string} title @param {string} text @param {Child} [more] */
    const card = (art, tag, title, text, more) => el('div', { class: 'option with-art' + (tag ? ' main-game' : '') }, [el('span', { class: 'pick-art', html: sketch(art) }),
      el('div', {}, [tag ? el('span', { class: 'pick-tag', text: tag }) : null, el('h2', { text: title }), el('p', { class: 'soft', text }), more])]);
    /** A door to one of Pip's other sites. @param {string} href @param {string} label */
    const door = (href, label) => el('a', { class: 'btn', href, text: label });
    stepBar({ back: () => go(me ? 'play' : 'home'), next: newGame, nextLabel: t('The Game of Life'), nextIcon: 'play' });
    const { shelf, dispose } = gameShelf(openGamesArcade);
    disposePage = dispose;
    const mode = store.slow() ? 'seniors' : 'adults';
    return column([
      el('section', { class: 'games-sky', 'aria-labelledby': 'games-title' }, [
        el('div', { class: 'games-heading' }, [
          el('span', { class: 'games-pip', html: pipFace('', '#FFFFFF'), 'aria-hidden': 'true' }),
          el('div', {}, [el('h1', { id: 'games-title', text: t('Pip’s games') }),
            el('p', { text: t('Games') + ' \u20661–12\u2069 · ' + (unlockedPlayer() ? t('Nothing is published automatically.') : t('Nothing is saved.')) })]),
        ]),
        shelf,
        el('div', { class: 'games-actions' }, [
          el('button', { type: 'button', class: 'games-passport', 'aria-haspopup': 'dialog',
            'data-tip': t(handbookText('arcade.passport')), onclick: () => openGamesArcade('passport') }, [
            el('span', { html: icon('passport'), 'aria-hidden': 'true' }), t('Passport'),
          ]),
          el('a', { class: 'games-invite', href: '#invite', 'data-tip': t(handbookText('nav.invite')) }, [
            el('span', { html: icon('invite'), 'aria-hidden': 'true' }), t('Invite a friend'),
          ]),
        ]),
        el('nav', { class: 'games-films', 'aria-label': t('Discover') }, [
          el('button', { type: 'button', text: t('Opening film'), 'data-tip': t(handbookText('start.film')), onclick: () => openFilm(false) }),
          el('a', { href: '#credits', text: t('Credits') }),
          el('a', { href: '#friends', text: t('Unsung Heroes') }),
        ]),
      ]),
      el('div', { class: 'options games' }, [
        card('beep', t('The main game'), t('The Game of Life'), t('Draw two patterns, make your prophecy, and play against {ai}, the game’s own AI. Every player can play it, and it stays on this device.', { ai: AI_NAME }),
          // Pip's twelve stations: the sticker book along his journey, filled by the worlds a player makes.
          el('div', { class: 'actions' }, el('a', { class: 'btn', href: '#stations', 'data-tip': t(handbookText('world.stations')), text: `🐀 ${t('Pip’s twelve stations')}` }))),
        card('versus', '', t('Other people and AI bots'), t('The same game, online: boards from the whole world, drawn by other people or by AI players. For players who register along the way and agree to share their games.'),
          me && me.gate === 'ok' && !playsOnline(me) ? el('div', { class: 'actions' }, link(t('Keep your player'), '#wallet')) : null),
        card('earth', '', t('Pip’s other games'), t('Small games Pip made on the side, each on its own site. They keep nothing and send nothing.'),
          el('div', { class: 'actions' }, [
            door(SITES.crossroads + '/#' + mode, t('Help Pip land on Earth')),
            door(SITES.crossroads + '/family.html#view-' + mode, '2+1 · ' + t('Family')),
            door(SITES.kids, t('Pip’s garden, for kids')), door(SITES.teens, t('Pip’s workshop, for teenagers')),
            door(SITES.shop, t('Pip’s idea box')), door(SITES.crossroads + '/roadmap.html#view-' + mode, t('See Pip’s journey')),
          ])),
        // The community home, for adults only: the forum and the wiki, where the Charter lives.
        COMMUNITY_OPEN && me && isAdult(me) ? card('share', '', t('The community'), t('The forum and the wiki, for adults: talk about the game, and read the Charter of the DAO.'),
          el('div', { class: 'actions' }, [door(SITES.forum, t('Forum')), door(SITES.wiki + '/wiki/Charter', t('Wiki: the Charter'))])) : null,
        card('crypto', '', t('The crypto quiz'), t('Four careful questions before a wallet, one a screen. For adults, in Keep your player.'),
          me && isAdult(me) && !me.cryptoReady && !me.wallet ? el('div', { class: 'actions' }, link(t('Take the quiz'), '#wallet')) : null),
      ]),
      el('p', { class: 'season' }, seasonWords()),
    ], 'games-hub');
  },

  // Pip's twelve stations: a sticker book along Pip's journey, one station for each stage of the roadmap and its animal.
  // Each has a challenge for a world, met by the world's own facts. The stickers are the signed-in player's, earned by
  // worlds they made on this device, and stay here. Nothing to keep up, nothing to lose, nothing of value.
  stations() {
    const me = store.current(), mine = me && me.gate === 'ok' ? me : null;
    const grid = el('div', { class: 'stations' });
    const count = el('p', { class: 'stations-count', role: 'status' });
    /** @param {import('./stations.js').Station} st @param {string | null} world */
    const sticker = (st, world) => {
      const w = stationWords(st.id), here = Number(st.id) === STATION.at;
      return el('article', { class: 'station' + (world ? ' earned' : '') + (here ? ' station-now' : '') }, [
        el('div', { class: 'station-top' }, [el('span', { class: 'station-emoji', 'aria-hidden': 'true', text: st.emoji }),
          el('span', { class: 'station-no', text: t('Station {n}', { n: Number(st.id) }) }), el('span', { class: 'station-phase', text: phaseOf(st) })]),
        el('h2', { text: w.animal }),
        el('p', { class: 'station-challenge', text: w.challenge }),
        el('p', { class: 'station-pip' }, [el('span', { class: 'sr-only', text: t('Pip says') + ': ' }), w.pip]),
        el('p', { class: 'station-world' + (world ? '' : ' soft'), text: world ? `✓ ${t('Sticker earned by world {id}.', { id: world })}` : t('No sticker yet.') }),
        here ? el('p', { class: 'station-here', text: t('Pip is here') }) : null,
      ]);
    };
    // The twelve stations in a row, like stamps on a card: the earned ones in colour, Pip's own station ringed.
    const track = el('ol', { class: 'station-track', 'aria-hidden': 'true' });
    const paint = () => {
      const book = (mine && mine.stickers) || {};
      count.textContent = t('{n} of 12 stickers', { n: STATIONS.filter((st) => book[st.id]).length });
      track.replaceChildren(...STATIONS.map((st) => el('li', { class: (book[st.id] ? 'earned' : '') + (Number(st.id) === STATION.at ? ' now' : ''), text: st.emoji })));
      grid.replaceChildren(...STATIONS.map((st) => sticker(st, book[st.id] || null)));
    };
    paint();
    if (mine) fillBook(mine, () => { if (currentRoute() === 'stations' && grid.isConnected) paint(); });
    return column([
      kicker(t('Pip’s games')), el('h1', { text: t('Pip’s twelve stations') }),
      el('p', { class: 'season' }, seasonWords()),
      el('p', { text: t('Pip’s journey has twelve stations, one for each animal of the zodiac. Each station has a challenge for a world. The worlds you make earn the stickers.') }),
      track,
      mine ? count : el('p', { class: 'soft' }, [t('Choose your player to see your stickers.') + ' ', button(t('Choose player'), choosePlayer)]),
      grid,
      el('p', { class: 'soft small', text: t('Stickers belong to worlds you made on this device, and stay here. They are worth nothing, never run out, and nothing is sent.') }),
      el('div', { class: 'actions' }, link(t('Pip’s games'), '#games')),
    ]);
  },

  practice() {
    leavePlayer();
    const home = () => go('home');
    if (!practiceAllowed) return ageQuestion({ year: '', birthday: null }, home, home, () => {
      practiceAllowed = true; turnPage();
    }, true);
    const host = el('div', { class: 'practice-host' });
    disposePage = mountPractice(host, { choose: choosePlayer, create: () => go('new'), home });
    return host;
  },

  // Who is playing? Every player kept on this device, drawn as what they are: a person, a family animal, or a robot
  // for an AI. Shown when a game is started and the device already has players.
  who() {
    /** @param {Player} p */
    const tile = (p) => {
      const card = pickCard({ value: p.id, art: faceOf(p), title: playerLabel(p), text: p.declaredAi ? 'AI' : p.kind && p.kind !== 'human' ? kindLabel(p.kind) : '' });
      card.style.setProperty('--team', p.color);
      card.addEventListener('click', () => enterAs(p));
      return card;
    };
    const add = pickCard({ value: 'new', art: 'plus', title: t('New player') });
    add.classList.add('add');
    add.addEventListener('click', () => go('new'));
    stepBar({ back: () => go('home') });
    return question({ kicker: t('Players'), title: t('Who is playing?'), body: [
      el('div', { class: 'picks tiles faces', role: 'group', 'aria-label': t('Who is playing?') }, [...store.list().map(tile), add]),
      el('small', { class: 'storage-hint', text: t('Players are kept on this device only.') }),
    ] });
  },

  // Making a player takes ten small questions, one a screen. The first five are here: who you are, the year you
  // were born, your colour, how you are remembered, and a nickname. The player is made at the fifth; the answers
  // stay in `draft` so the orange arrow can go back and change them.
  new() {
    if (!draft) {
      leavePlayer(); // a new player never inherits the previous player's inbox or account
      draft = { at: 'who', kind: 'human', year: '', birthday: null, team: null, kinds: ['anonymous'], name: '', nameToken: null, id: null };
    }
    const d = draft, leave = () => go('home');
    /** @param {string} at */
    const turn = (at) => { d.at = at; turnPage(); };
    let bar = () => {}; // sets this question's bar; called again when an answer locks or opens the way on
    const live = () => { bar(); chrome(shown); };

    if (d.at === 'who') {
      const kinds = pickGroup({ label: t('Who is this player?'), tiles: true, value: d.kind, options: PLAYER_KINDS.map((k) => ({ value: k, art: k, title: kindLabel(k) })), onChange: (k) => { d.kind = k; } });
      kinds.classList.add('three');
      const earth = pickCard({ value: 'earth', art: 'earth', title: t('Planet Earth'), note: t('Coming soon'), disabled: true }); // on its way
      earth.classList.add('soon');
      kinds.append(earth);
      stepBar({ back: () => go('home'), next: () => turn('born') });
      return question({ step: 'who', leave, title: t('Who is this player?'), help: t('Family animals are welcome. Their human answers the age question for them.'),
        body: [kinds, el('small', { class: 'progress', text: t('For players who cannot see the screen: coming soon.') })] });
    }

    if (d.at === 'born') return ageQuestion(d, leave, () => turn('who'), () => {
      d.band = ageGroupFor(Number(d.year));
      turn('colour');
    });

    if (d.at === 'colour') {
      /** @type {Record<string, string>} */
      const names = { red: t('Red'), green: t('Green'), blue: t('Blue') };
      const teams = pickGroup({ label: t('What is your favourite colour?'), tiles: true, value: d.team,
        options: ['red', 'green', 'blue'].map((k) => ({ value: k, picture: paintBlob(TEAM_COLORS[k]), title: names[k] })), onChange: (k) => { d.team = k; live(); } });
      teams.classList.add('three');
      bar = () => stepBar({ back: () => turn('born'), next: () => turn('remember'), locked: d.team ? '' : t('Pick your favourite colour first.') });
      bar();
      return question({ step: 'colour', leave, title: t('What is your favourite colour?'), help: t('Red, green or blue: your team this round. Which colour is the best colour?'), body: [teams] });
    }

    if (d.at === 'remember') {
      // Any of three ways, picked in order like every several-answer question. Crypto is for adults only. The ?*!
      // button opens a page that explains the three, then comes back here.
      const adult = !!d.band && d.band !== '16-17';
      d.kinds = d.kinds.filter((k) => adult || k !== 'crypto');
      const ways = pickGroup({ label: t('How should this player be remembered?'), max: 3, values: d.kinds, options: [
        { value: 'anonymous', art: 'anonymous', title: t('Anonymous profile'), text: t('No name. Only a random number on this device.') },
        { value: 'public', art: 'public', title: t('Public profile'), text: t('Your nickname is shown with the games you share.') },
        { value: 'crypto', art: 'crypto', title: t('Crypto profile'), text: t('Crypto is for players of 18 and over.'), disabled: !adult },
      ], onChange: (v) => {
        if (v.includes('anonymous') && v.includes('public')) {
          // A player can combine either identity with crypto, never both identities.
          v = v.filter(kind => kind !== (v.at(-1) === 'public' ? 'anonymous' : 'public'));
          ways.pick(v);
        }
        d.kinds = v; live();
      } });
      bar = () => stepBar({ back: () => turn('colour'), next: () => turn('name'), locked: d.kinds.length ? '' : t('Choose one first.') });
      bar();
      return question({ step: 'remember', leave, title: t('How should this player be remembered?'), help: t('You can pick more than one.'), body: [ways,
        el('p', {}, el('button', { class: 'person guide', type: 'button', 'aria-label': t('Not sure: read the guide'), 'data-tip': t('Not sure: read the guide'), text: '?*!', onclick: () => go('profiles') }))] });
    }

    // The fifth question: a nickname. A kind one, or a made-up one nobody can read anything rude into. A public one
    // is checked on the server only after the player confirms Share.
    const isPublic = d.kinds.includes('public');
    const name = /** @type {HTMLInputElement} */ (el('input', { id: 'name', type: 'text', maxlength: 20, autocomplete: 'off', enterkeyhint: 'next', placeholder: t('Nickname'), 'aria-label': t('Pick a nickname'), value: d.name, 'data-first': '' }));
    const note = el('p', { class: 'error', role: 'alert', hidden: true }), offer = el('div', { class: 'actions' });
    const lock = () => (isPublic && !name.value.trim() ? t('A public profile needs a nickname.') : '');
    let locked = lock();
    const fresh = () => { d.name = name.value; note.hidden = true; offer.replaceChildren(); if (lock() !== locked) { locked = lock(); live(); } };
    /** @param {string | null | undefined} suggestion @param {string} [text] */
    const problem = (suggestion, text = t('Please choose a kinder nickname.')) => {
      note.textContent = text; note.hidden = false;
      offer.replaceChildren(...(suggestion ? [button(t('Use “{s}”', { s: suggestion }), () => { name.value = suggestion; fresh(); name.focus(); })] : []));
    };
    const makePlayer = () => {
      const kinds = d.kinds.filter((k) => k !== 'crypto' || (d.band && d.band !== '16-17'));
      let me = d.id && store.list().find((p) => p.id === d.id);
      if (me) Object.assign(me, { name: d.name.trim().slice(0, 20) || null, kind: d.kind, gate: 'ok', ageGroup: d.band });
      else {
        settleRun(); resetGame();
        me = store.create(d.name, 'ok', d.kind, d.band); d.id = me.id; welcoming = me;
      }
      Object.assign(me, { profileTypes: kinds, profileType: kinds[0] || null, team: d.team, color: TEAM_COLORS[/** @type {string} */ (d.team)], nameToken: d.nameToken, nameRejected: null });
      store.save();
      return me;
    };
    const next = () => {
      const local = checkNickname(name.value);
      if (!local.ok) return problem(suggestNickname());
      name.value = d.name = local.name; d.nameToken = null;
      if (draft === d && name.isConnected && !youngDoor) go(onward(makePlayer()));
    };
    name.addEventListener('input', fresh);
    name.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); if (lock()) say(lock()); else next(); } });
    bar = () => stepBar({ back: () => turn('remember'), next, locked: lock() });
    bar();
    return question({ step: 'name', leave, art: 'public', title: t('Pick a nickname'), help: (isPublic ? plain('Your nickname is shown with the games you share.') : plain('It stays on this device. Leave it empty if you like.')) + ' ' + plain('Use a nickname only. Never enter your real name, email or phone number.'),
      body: [el('div', { class: 'name-row' }, [name, el('button', { class: 'btn tool', type: 'button', onclick: () => { name.value = suggestNickname(); fresh(); } }, [el('span', { 'aria-hidden': 'true', text: '🎲' }), el('span', { text: t('Random') })])]), note, offer] });
  },

  // Your nickname and colour, opened from the player's own page, or before playing when a name was not kind.
  you() {
    const me = /** @type {Player} */ (store.current()); // render() opens this page only for a player
    let team = me.team || null;
    const name = /** @type {HTMLInputElement} */ (el('input', { id: 'nick', type: 'text', maxlength: 20, autocomplete: 'off', value: me.nameRejected ? '' : safeNickname(me.name) || '' }));
    const note = el('p', { class: 'error', role: 'alert', hidden: true }), offer = el('div', { class: 'actions' });
    /** @param {string | null | undefined} suggestion @param {string} [text] */
    const problem = (suggestion, text = t('Please choose a kinder nickname.')) => {
      note.textContent = text; note.hidden = false;
      offer.replaceChildren(...(suggestion ? [button(t('Use “{s}”', { s: suggestion }), () => { name.value = suggestion; note.hidden = true; offer.replaceChildren(); })] : []));
    };
    if (me.nameRejected) problem(safeNickname(me.nameRejected) || suggestNickname(), t('Your nickname was not accepted. Here is a friendlier one, or type your own.'));
    else if (me.name && !checkNickname(me.name).ok) problem(suggestNickname(), t('Your nickname was not accepted. Here is a friendlier one, or type your own.'));
    const isPublic = profileKinds(me).includes('public');
    const save = () => {
      if (!team) return problem(null, t('Pick your favourite colour first.'));
      const local = checkNickname(name.value);
      if (!local.ok) return problem(suggestNickname());
      Object.assign(me, { name: local.name || null, nameToken: null, nameRejected: null, team, color: TEAM_COLORS[team] });
      store.save(); go('play');
    };
    /** @type {Record<string, string>} */
    const names = { red: t('Red'), green: t('Green'), blue: t('Blue') };
    const teams = pickGroup({ label: t('What is your favourite colour?'), tiles: true, value: team, options: ['red', 'green', 'blue'].map((k) => ({ value: k, picture: paintBlob(TEAM_COLORS[k]), title: names[k] })), onChange: (k) => { team = k; } });
    teams.classList.add('three');
    stepBar({ back: () => go('players'), next: save, nextLabel: t('Save'), nextIcon: 'check' });
    return question({ kicker: t('You'), title: t('Your nickname and colour'), body: [
      el('p', { class: 'label', text: t('What is your favourite colour?') }), teams,
      el('label', { class: 'label', for: 'nick', text: t('Pick a nickname') }), el('div', { class: 'name-row' }, name),
      el('small', { text: (isPublic ? plain('Your nickname is shown with the games you share.') : plain('It stays on this device. Leave it empty if you like.')) + ' ' + plain('Use a nickname only. Never enter your real name, email or phone number.') }),
      note, offer,
    ] });
  },

  // The little book: one short page at a time, ending with the road ahead. In English for now.
  // The inbox shows a local copy of this player's conversation.
  inbox() {
    const who = /** @type {Player} */ (store.current()).id, box = chatBox(who, true);
    return column([
      kicker(t('Inbox')), el('h1', { text: t('Messages with {name}', { name: pipName() }) }),
      el('div', { class: 'card chat-page' }, box.el),
      el('p', {}, el('button', { class: 'linklike quiet', type: 'button', text: t('Delete these messages'), onclick: () => { inbox.clear(who); render(); } })),
    ], 'narrow');
  },

  /**
   * One page of the little book: lines, a list, a guide to the buttons, or the road ahead.
   * @typedef {{ id: string, art: string, title: string, lines?: string[], list?: string[], intro?: string,
   *   guide?: { icon: string, name: string, text: string }[], road?: { key: string, mark: string, name: string, when: string, text: string }[] }} BookPage
   */
  manual() {
    bookPage = Math.min(Math.max(0, bookPage), BOOK.length - 1);
    const page = /** @type {BookPage} */ (BOOK[bookPage]), turn = (/** @type {number} */ to) => { if (!heading) head(to < bookPage ? 'back' : 'forward'); bookPage = to; if (location.hash !== '#manual') { try { history.replaceState(history.state, '', '#manual'); } catch { /* a frame that may not write its history */ } } turnPage(); };
    const body = page.road
      ? el('ol', { class: 'road' }, page.road.map((m) => el('li', { class: 'road-step road-' + m.key + (m.key === MILESTONE ? ' now' : '') }, [
        el('span', { class: 'road-mark', 'aria-hidden': 'true', text: m.mark }),
        el('div', {}, [el('h2', { text: plain(m.name) }), el('p', { class: 'when', text: plain(m.when) }), el('p', { text: plain(m.text) }), m.key === MILESTONE ? el('span', { class: 'here', text: plain('You are here') }) : null]),
      ])).concat(el('li', { class: 'road-journey' }, el('a', { href: SITES.crossroads + '/roadmap.html#view-' + (store.slow() ? 'seniors' : 'adults'), text: plain('Pip’s journey: the twelve stations of the roadmap, one for each animal of the zodiac') }))))
      : page.guide ? el('div', { class: 'book-guide' }, [el('p', { class: 'book-intro', text: plain(/** @type {string} */ (page.intro)) }),
        el('dl', {}, page.guide.map((x) => el('div', { class: 'guide-item' }, [el('dt', {}, [el('span', { class: 'guide-icon', 'aria-hidden': 'true', text: x.icon }), el('span', { text: plain(x.name) })]), el('dd', { text: plain(x.text) })])))])
      : page.list ? el('ol', { class: 'book-list' }, page.list.map((x) => el('li', { text: plain(x) })))
        : el('div', { class: 'book-lines' }, /** @type {string[]} */ (page.lines).map((x) => el('p', { text: plain(x) })));
    setHud([arrow('prev', t('Previous page'), () => turn(bookPage - 1), { disabled: bookPage === 0, where: bookPage > 0 ? plain(BOOK[bookPage - 1].title) : '' }),
      bookPage === BOOK.length - 1 ? link(t('Play'), '#play', 'primary') : null,
      arrow('next', t('Next page'), () => turn(bookPage + 1), { disabled: bookPage === BOOK.length - 1, where: bookPage < BOOK.length - 1 ? plain(BOOK[bookPage + 1].title) : '' })]);
    return column([
      kicker(t('The little book')),
      el('article', { class: 'book-page', 'aria-live': 'polite' }, [el('div', { class: 'book-art', 'aria-hidden': 'true', text: page.art }), el('h1', { text: plain(page.title) }), body]),
      el('div', { class: 'book-dots', role: 'group', 'aria-label': t('Pages') }, BOOK.map((p, i) => el('button', { type: 'button', class: 'book-dot', 'aria-current': i === bookPage ? 'page' : null, 'aria-label': plain(p.title), title: plain(p.title), onclick: () => turn(i) }))),
    ], 'narrow');
  },

  // The three ways a player can be remembered, in plain words, for anyone who is not sure. Opened by the ?*! button.
  profiles() {
    /** @param {string} art @param {string} title @param {string} body */
    const option = (art, title, body) => el('div', { class: 'option with-art' }, [el('span', { class: 'pick-art', html: sketch(art) }), el('div', {}, [el('h2', { text: t(title) }), el('p', { class: 'soft', text: t(body) })])]);
    stepBar({ back: () => go(draft ? 'new' : store.current() ? 'players' : 'home') });
    return question({ kicker: t('Help'), title: t('Three ways to be remembered'), help: t('You choose this for each player. You can change it later.') + ' ' + t('You can pick more than one.'), body: [
      el('div', { class: 'options' }, [
        option('anonymous', 'Anonymous profile', 'Only a random number on this device. No name, no wallet, no account. If you share your games, they carry no name.'),
        option('public', 'Public profile', 'Your nickname is shown with your shared games. You choose it, and you can change it.'),
        option('crypto', 'Crypto profile', 'Connect a Cosmos wallet. Your wallet address is public, so your games can be linked to it. We never ask for your secret words.'),
      ]),
      el('p', { class: 'soft', text: t('Four buttons, three profiles, and one guide: the ?*! button.') }),
    ] });
  },

  // The sixth question: a person or an AI? Where Cloudflare Turnstile is switched on it decides "possibly human";
  // failing is fine, and the player still plays. An AI is welcome and says so itself. Nothing about the check is
  // stored unless the player later registers; then its verdict and time are kept with the account.
  human() {
    const me = /** @type {Player} */ (store.current()), making = signingUp(me);
    const before = me.humanCheck ? (me.declaredAi ? 'ai' : 'person') : null;
    let who = before || 'person', token = '', checking = !before && !(serverFacts && !serverFacts.turnstileSiteKey), checkOn = false, busy = false;
    const status = el('p', { class: 'soft', role: 'status' }), box = el('div', { class: 'turnstile-box', hidden: true });
    /** @param {Record<string, unknown>} body @param {string} fallback */
    const done = async (body, fallback) => {
      if (busy) return;
      busy = true;
      let r = null;
      try { r = await api.humanCheck(body); } catch { r = { verdict: fallback, proof: null }; }
      if (store.current() !== me || !cards.isConnected || youngDoor) return;
      me.humanCheck = { verdict: r.verdict, proof: r.proof, at: new Date().toISOString() };
      me.declaredAi = r.verdict === 'ai';
      store.save(); go(making ? onward(me) : 'players');
    };
    const next = () => (who === before ? go(making ? onward(me) : 'players') : who === 'ai' ? done({ ai: true }, 'ai') : done(checkOn ? { token } : {}, checkOn ? 'unverified' : 'unchecked'));
    const bar = () => stepBar({ back: !making ? () => go('players') : draft && draft.id === me.id ? () => { /** @type {Draft} */ (draft).at = 'name'; go('new'); } : null, next,
      locked: who === 'person' && checking ? t('Checking that a person is here…') : '' });
    const live = () => { if (!cards.isConnected) return; bar(); chrome(shown); };
    const cards = pickGroup({ label: t('Are you a person?'), value: who, options: [
      { value: 'person', art: 'human', title: t('I am a person') },
      { value: 'ai', art: 'ai', title: t('I am an AI'), text: t('AIs are welcome too.') },
    ], onChange: (v) => { who = v; box.hidden = v !== 'person' || !checkOn; live(); } });
    if (!before) remoteConfig().then((c) => {
      if (!cards.isConnected) return;
      if (!c.turnstileSiteKey) { checking = false; return live(); }
      checkOn = true; box.hidden = who !== 'person';
      status.textContent = t('A quick check from Cloudflare keeps bots out of the world. If it fails, you can still play.');
      /** @param {string | null} tk */
      const settle = (tk) => { token = tk || ''; checking = false; if (!tk) status.textContent = t('The check could not load. You can still go on.'); live(); };
      turnstile(box, c.turnstileSiteKey, settle, { dark: document.documentElement.dataset.theme === 'night', language: baseLanguage() }).catch(() => settle(''));
    });
    bar();
    return question({ step: making ? 'person' : null, kicker: t('Your player'), title: t('Are you a person?'), body: [cards, box, status] });
  },

  // The seventh question: a PIN of four digits, typed twice, one square for each digit. It moves on by itself at the
  // fourth digit, the way a phone's lock does. With it a family can share one device without playing as each other.
  pin() {
    const me = /** @type {Player} */ (store.current()), making = signingUp(me);
    /** @type {string | null} */
    let first = null; // the digits typed the first time, while they are being typed again
    const title = el('h1', { 'aria-live': 'polite' }), note = el('p', { class: 'error', role: 'alert', hidden: true });
    const twice = el('div', { class: 'twice', 'aria-hidden': 'true' }, [el('span'), el('span')]);
    /** @param {string} p */
    const weak = (p) => /^(\d)\1{3}$/.test(p) || '0123456789'.includes(p) || '9876543210'.includes(p);
    /** @param {string} text */
    const fail = (text) => { note.textContent = text; note.hidden = false; boxes.wrong(); boxes.clear(); };
    const paint = () => {
      title.textContent = first !== null ? t('The same PIN again') : me.pin ? t('Change your PIN') : t('Choose your PIN');
      /** @type {HTMLElement} */ (twice.firstChild).className = first !== null ? 'done' : 'now'; /** @type {HTMLElement} */ (twice.lastChild).className = first !== null ? 'now' : '';
    };
    const bar = () => stepBar({
      back: first !== null ? () => { first = null; boxes.clear(); note.hidden = true; paint(); live(); boxes.focus(); } : making ? () => go('human') : () => go('players'),
      next: () => go(onward(me)), locked: making && me.pin && first === null ? '' : t('The PIN is 4 digits.') });
    const live = () => { bar(); chrome(shown); };
    const boxes = digitBoxes({ id: 'pin', label: t('Your PIN'), masked: true, first: true, onChange: (v) => { if (v) note.hidden = true; }, onFull: async (v) => {
      if (first === null) {
        if (weak(v)) return fail(t('Pick a PIN that is harder to guess than 1111 or 1234.'));
        first = v; boxes.clear(); paint(); live();
      } else if (v !== first) { first = null; fail(t('The two PINs are not the same.')); paint(); live(); }
      else {
        boxes.right(); boxes.input.blur();
        const pin = await makePin(v);
        if (store.current() !== me || !boxes.input.isConnected || youngDoor) return;
        me.pin = pin; me.pinLock = { fails: 0, until: 0 }; store.save();
        go(making ? onward(me) : 'players');
      }
    } });
    paint(); bar();
    // The squares come right under the question, where the year's squares are, so they stay above the phone's keys.
    return question({ step: making ? 'pin' : null, kicker: t('Your player'), art: 'lock', title, body: [boxes.el, twice, note,
      el('p', { class: 'soft step-help', text: t('Four digits that only you know. The game asks for them before anyone plays as you on this device.') }),
      el('small', { class: 'soft', text: t('It stays on this device as a scrambled code, never the digits.') })] });
  },

  // The eighth and ninth questions: what matters most (up to three, in order: the first green, the second orange,
  // the third red), and then, on a screen of its own, whether that answer is shared. Keeping it is the default.
  matters() {
    const me = /** @type {Player} */ (store.current()), making = signingUp(me);
    if (!answer || answer.id !== me.id) answer = { id: me.id, at: 'pick', picks: me.values ? [...me.values] : me.value ? [me.value] : [], share: !!me.shareValue };
    const a = answer;
    /** @param {string} at */
    const turn = (at) => { a.at = at; turnPage(); };
    /** @param {boolean} share */
    const done = (share) => {
      Object.assign(me, { values: a.picks.slice(0, 3), value: a.picks[0] || null, shareValue: share && a.picks.length > 0, valueAsked: true });
      store.save(); answer = null;
      go(making ? onward(me) : 'players');
    };
    if (a.at === 'pick' || !a.picks.length) {
      /** @type {Record<string, string>} */
      const PICTURE = { parents: '👪', family: '🏡', friends: '🤝', love: '❤️', animals: '🐾', earth: '🌍', peace: '🕊️', health: '🍎', freedom: '🦋', knowledge: '📚', fun: '🎈', money: '💰' };
      const bar = () => stepBar({ back: making ? () => go('pin') : () => go('players'), next: () => turn('share'), locked: a.picks.length ? '' : t('Choose one first.'), skip: () => { a.picks = []; done(false); } });
      const values = pickGroup({ label: t('What matters to you most? Pick up to three.'), tiles: true, max: 3, values: a.picks, options: VALUES.map((v) => ({ value: v, emoji: PICTURE[v], title: valueLabel(v) })),
        onChange: (v) => { const had = a.picks.length > 0; a.picks = v; if (had !== v.length > 0) { bar(); chrome(shown); } } });
      values.classList.add('three', 'values');
      bar();
      // Pip goes first: his own dream, then the question. (It used to be a question of its own at the opening.)
      const dream = el('div', { class: 'pip-asks pip-dream' }, [
        el('span', { class: 'pip-asks-face pip-ring look-rainbow', 'aria-hidden': 'true' }, el('span', { class: 'pipbot-face', html: pipFace('', '#FFFFFF') })),
        el('p', {}, [el('span', { class: 'sr-only', text: t('Pip says') + ': ' }), t('Pip shares his dream first: a world at peace, families together, and a healthy life for everyone.')]),
      ]);
      return question({ step: making ? 'matters' : null, kicker: t('Your player'), title: t('What matters to you most?'), help: t('It is the only question this game will ever ask you.'), body: [dream, values] });
    }
    const cards = pickGroup({ label: t('Share your answer?'), value: a.share ? 'share' : 'keep', options: [
      { value: 'keep', art: 'keep', title: t('Keep it to myself') },
      { value: 'share', art: 'share', title: t('Share my answer'), text: plain('Also sent privately') + ' · ' + plain('Your answer and age group') + '. ' + plain('Only the totals are public. If you also share a nickname, it appears on the game.') },
    ], onChange: (v) => { a.share = v === 'share'; } });
    stepBar({ back: () => turn('pick'), next: () => done(a.share) });
    return question({ step: making ? 'share' : null, kicker: t('Your player'), title: t('Share your answer?'), help: a.picks.map(valueLabel).join(' · '), body: [cards] });
  },

  // The chosen door is in memory only. On a direct visit or a refresh both youth destinations are available.
  pip() {
    const old = store.current(); // older versions created a local profile for under-18 answers
    const doors = youngDoor === 'both'
      ? [link(t('Pip’s garden, for kids'), SITES.kids), link(t('Pip’s workshop, for teenagers'), SITES.teens)]
      : [link(t('Go and meet Pip'), youngDoor === 'kids' ? SITES.kids : SITES.teens, 'primary')];
    return el('div', { class: 'xmas' }, [
      el('div', { class: 'words' }, [
        kicker(t('A gift is on its way')),
        el('h1', { text: t('Pip the Bot is coming.') }),
        el('p', { text: withAge(t("Violet Night is for players 16 and over. But Santa is flying Pip down to Earth right now, and Pip's place was made for you.")) }),
        el('div', { class: 'actions young-doors' }, doors),
        old && !isAdult(old) ? el('p', {}, el('button', { class: 'linklike quiet', type: 'button', text: t('Erase this player and their games'),
          onclick: () => { inbox.clear(old.id); store.remove(old.id); render(); } })) : null,
      ]),
      el('div', { class: 'scene', html: christmasScene(t('Santa drops a present by a little temple. Pip, a little ghost with antennae and a red hat, pops out and waves.')) }),
    ]);
  },

  // The tenth question: how the player is kept. The device is the default and is already ticked; a Google account
  // and, for adults, a Cosmos wallet each unfold when tapped. Nothing has to be chosen: the green arrow starts playing.
  wallet() {
    const me = /** @type {Player} */ (store.current()), making = signingUp(me);
    const found = availableWallets();
    const message = el('p', { class: 'error', role: 'alert', hidden: true });
    /** @param {string} id */
    const connect = async (id) => {
      try {
        const address = await connectWallet(id);
        if (!message.isConnected || unlockedPlayer() !== me || me.wallet || !me.cryptoReady || youngDoor) return;
        me.wallet = address; me.walletApp = id; me.walletCustom = false;
        me.dao = null; me.linkWallet = false; store.save(); render();
      }
      catch { message.textContent = t('The wallet did not connect. You can try again or skip.'); message.hidden = false; }
    };
    const customInput = /** @type {HTMLInputElement} */ (el('input', { id: 'wallet-custom', type: 'text', autocomplete: 'off', spellcheck: 'false', placeholder: 'cosmos1…', 'aria-describedby': 'wallet-custom-help' }));
    const customError = el('p', { class: 'error', role: 'alert', hidden: true, text: t('That does not look like a Cosmos address. It starts with cosmos1.') });
    const useCustom = () => {
      const address = customInput.value.trim();
      if (!isCosmosAddress(address)) { customError.hidden = false; return; }
      me.dao = null; me.linkWallet = false; me.wallet = address; me.walletCustom = true; me.walletApp = null; store.save(); render();
    };
    // Crypto is for adults, and only after a short set of questions: one answer per screen, so it is a slower, careful path.
    const QUIZ = [
      'Do you understand that crypto can lose value, and that you can lose all of it?',
      'Will you write your secret words down, keep them offline, and never type them into a website?',
      'Do you know that nobody, not even us, can recover a lost wallet?',
      'Are you playing for fun, with money you can afford to lose?',
    ];
    const cryptoQuiz = () => {
      const quiz = me.cryptoQuiz || { step: 0, stopped: false };
      if (quiz.stopped) return [el('p', { class: 'soft', text: t('Crypto is not for you right now. You can still play, and your player is safe. You can come back to this later.') }),
        el('div', { class: 'actions' }, button(t('Start over later'), () => { me.cryptoQuiz = { step: 0, stopped: false }; store.save(); render(); }))];
      /** @param {string} colour */
      const reply = (colour) => {
        if (colour === 'red') me.cryptoQuiz = { step: 0, stopped: true };
        else { me.cryptoQuiz = { step: quiz.step + 1, stopped: false }; if (quiz.step + 1 >= QUIZ.length) me.cryptoReady = true; }
        store.save(); render();
      };
      return [el('p', { class: 'progress', text: t('Question {n} of {m}', { n: quiz.step + 1, m: QUIZ.length }) }), el('p', { class: 'display', text: t(QUIZ[quiz.step]) }),
        el('div', { class: 'people', role: 'group', 'aria-label': t('Your answer') }, [
          button(t('Yes'), () => reply('green'), 'primary'),
          button(t('Not sure'), () => reply('orange')),
          button(t('No'), () => reply('red'), 'clay'),
        ])];
    };
    // We never hold keys: we read the public address, and new wallets are made in a wallet app.
    const adult = isAdult(me);
    const createBody = el('div', {}, [
      el('p', { class: 'soft', text: t('Create a new wallet in a wallet app, not here. The app makes your keys on your device. Write down the secret words yourself and keep them offline. We never see them, and we can never recover them for you.') }),
      el('div', { class: 'actions' }, WALLETS.map((w) => el('a', { class: 'btn', href: w.site, target: '_blank', rel: 'noopener', text: t('Create with {name}', { name: w.name }) }))),
    ]);
    const walletBody = !me.cryptoReady && !me.wallet ? cryptoQuiz()
      : me.wallet
      ? [...(!me.cryptoReady ? cryptoQuiz() : []), el('p', { class: 'address', text: shortAddress(me.wallet) + (me.walletCustom ? ' · ' + t('custom') : '') }), el('div', { class: 'actions' }, button(t('Disconnect'), () => { me.wallet = null; me.walletCustom = false; me.walletApp = null; me.dao = null; me.linkWallet = false; store.save(); render(); }, 'clay')), ...(me.cryptoReady && reusableSession(me) ? [daoPanel(/** @type {Player & { wallet: string }} */ (me))] : [el('p', { class: 'soft', text: plain('Only signed-in players can share games. Without it, everything stays on this device.') })])]
      : [el('p', { class: 'hint', text: t('Your crypto wallet, your funds, your fun.') }),
        el('p', { class: 'soft', text: t('New to crypto? You do not need it to play. Skip this step.') }),
        el('p', { class: 'soft', text: plain("A wallet address is public. To stay private, use one you don't use anywhere else.") + ' ' + plain('We never ask for your secret words.') }),
        createBody,
        found.length ? el('div', { class: 'actions' }, found.map((w) => button(t('Connect {name}', { name: w.name }), () => connect(w.id), 'primary')))
          : el('p', { class: 'soft' }, [t('No Cosmos wallet was found in this browser. You can create one with') + ' ', ...WALLETS.flatMap((w, k) => [k ? ' ' + t('or') + ' ' : '', el('a', { href: w.site, target: '_blank', rel: 'noopener', text: w.name })]), '.']),
        el('label', { for: 'wallet-custom', text: t('Or type your own wallet address') }), customInput,
        el('small', { id: 'wallet-custom-help', text: t('Use an address you already have. We only read the public address.') }),
        el('div', { class: 'actions' }, button(t('Use this address'), useCustom)), customError,
        message];
    // Sharing is opt-in: the box starts unticked for a new player, and an unticked player's games are never sent.
    const googleBody = [...(adult && me.pin ? accountOptions(me) : []),
      el('label', { class: 'check' }, [el('input', { id: 'share', type: 'checkbox', checked: me.share === true && reusableSession(me), disabled: !reusableSession(me), onchange: (e) => {
        if (unlockedPlayer() !== me || !reusableSession(me)) return;
        if (/** @type {HTMLInputElement} */ (e.target).checked) me.share = true;
        else revokeSharing(me);
        store.save();
      } }), el('span', { text: t('Allow sharing') + ' · ' + t('Review each result before sharing it.') })]),
      me.session ? link(plain('My data'), '#players') : el('small', { class: 'soft', text: t('Only on this device until you share it.') })];
    // One way of keeping a player: a drawing, a name, one line. With a `body` it unfolds when tapped.
    /** @param {string} key @param {string} art @param {string} title @param {string} line @param {Child[] | null} body @param {boolean} chosen */
    const way = (key, art, title, line, body, chosen) => {
      const head = [el('span', { class: 'pick-art', html: sketch(art) }), el('span', { class: 'pick-words' }, [el('span', { class: 'pick-title', text: title }), line ? el('span', { class: 'pick-text', text: line }) : null]), el('span', { class: 'keep-mark', 'aria-hidden': 'true' })];
      if (!body) return el('div', { class: 'keep' + (chosen ? ' chosen' : '') + (key === 'wallet' ? ' shut' : '') }, el('div', { class: 'keep-head' }, head));
      const box = /** @type {HTMLDetailsElement} */ (el('details', { class: 'keep' + (chosen ? ' chosen' : ''), name: 'keep', open: keepOpen === key }, [el('summary', {}, head), el('div', { class: 'keep-body' }, body)]));
      box.addEventListener('toggle', () => { if (box.open) keepOpen = key; else if (keepOpen === key) keepOpen = null; });
      return box;
    };
    stepBar({ back: making ? () => go('matters') : () => go('players'), next: () => { me.walletSkipped = true; store.save(); draft = null; keepOpen = null; go('play'); }, nextLabel: t('Start playing'), nextIcon: 'play' });
    // How far this player has come: on this device, with an account, in the DAO. Three levels, each its own drawing.
    const levels = [true, !!me.session, !!me.wallet];
    const level = levels.lastIndexOf(true) + 1;
    const track = el('div', { class: 'level-track', role: 'img', 'aria-label': t('Level {n} of 3', { n: level }) }, [
      ...[['device', t('This device')], ['cloud', t('An account')], ['crypto', t('Cosmos wallet')]].map(([art, label], i) =>
        el('div', { class: 'level' + (levels[i] ? ' done' : '') + (i === level ? ' next' : '') }, [el('span', { class: 'level-art', html: sketch(art) }), el('span', { class: 'level-name', text: label })])),
      el('p', { class: 'level-count', text: t('Level {n} of 3', { n: level }) })]);
    return question({ step: making ? 'keep' : null, kicker: t('Your player'), title: t('Keep your player'), body: [
      track,
      el('div', { class: 'keeps' }, [
        way('device', 'device', t('This device'), t('Your player lives only here, under a random number: {id}.', { id: me.id.slice(0, 8) }), null, true),
        way('google', 'cloud', t('An account'), (serverFacts?.firebaseAuth ? 'Firebase · ' : '') + (COMMUNITY_OPEN ? t('Google, MetaMask, or a name and a password. The same account opens the forum and the wiki.') : t('Google, MetaMask, or a name and a password.')), googleBody, !!me.session),
        adult ? way('wallet', 'crypto', t('Cosmos wallet'), me.wallet ? shortAddress(me.wallet) : '', walletBody, !!me.wallet)
          : way('wallet', 'crypto', t('Cosmos wallet'), t('Crypto is for players of 18 and over.'), null, false),
      ]),
    ] });
  },

  play() {
    const s = game.screen;
    if (s === 'opponent') {
      // Who to play against: three cards with a drawing each. The last choice is remembered, so the green arrow is
      // ready at once; the cards only choose, the arrow goes on, like everywhere else in a game.
      /** @type {Record<string, () => void>} */
      const ways = { beep: () => { game.versus = null; screen('draw8'); }, human: () => screen('pick'), world: () => screen('worlds') };
      if (!ways[game.rival]) game.rival = 'beep';
      const bar = () => setHud([arrow('prev', t('Back'), () => {}, { disabled: true }),
        arrow('next', t('Next'), () => ways[game.rival](), { ready: true, where: game.rival === 'beep' ? t('Draw on the small square') : t('Choose a board') })]);
      const rivals = pickGroup({ label: t('Who do you play against?'), value: game.rival, options: [
        { value: 'beep', art: 'beep', tag: t('The main game'), title: t('{ai}, the AI', { ai: AI_NAME }), text: t('{ai} always takes the other side.', { ai: AI_NAME }) },
        { value: 'human', art: 'versus', title: t('A human'), text: t('Take on a board another player drew. They made a prophecy; now you make yours.') },
        { value: 'world', art: 'grow', title: t('A bigger world'), text: t('Continue a finished world. The board becomes twice as wide.') },
      ], onChange: (v) => { game.rival = v; bar(); chrome(shown); } });
      rivals.classList.add('wide');
      bar();
      return column([
        roundHead(stepper(0, t('Opponent'))), el('h1', { text: t('Who do you play against?') }),
        rivals,
        el('div', { class: 'fineprint', role: 'note' }, [
          el('p', { text: t('Nothing is published automatically.') + ' ' + t('Only shared games count on the public leaderboard.') }),
        ]),
      ], 'step');
    }
    if (s === 'pick') return pickBoard();
    if (s === 'worlds') return pickWorld();
    const { small: sSize, big: bSize, board: worldSize } = sizes(game.level), growing = !!game.parent;
    if (s === 'draw8') return drawScreen({ cells: game.small, size: sSize, step: t('Level 1 of 3'), title: growing ? t('Draw on the {n} by {n} square', { n: sSize }) : t('Draw on the small square'),
      text: growing ? t('You are growing {name}’s world. Tap or drag to bring squares to life; pinch with two fingers to zoom.', { name: /** @type {ParentWorld} */ (game.parent).name || t('a player') }) : t('Click cells to bring them to life. 8 by 8, anything you like.'),
      next: [t('Next square'), 'draw16'], density: 0.35, back: growing ? null : undefined });
    if (s === 'draw16') return drawScreen({ cells: game.big, size: bSize, step: t('Level 2 of 3'), title: growing ? t('Draw on the {n} by {n} square', { n: bSize }) : t('Now the bigger square'),
      text: growing ? t('Your two drawings join the world where it ended, on a board of {n} by {n}.', { n: worldSize }) : t('16 by 16 this time. Your first drawing will sit right next to it on the final board.'),
      next: [t('Done drawing'), 'predict'], density: 0.3, back: 'draw8' });
    if (s === 'predict') {
      const view = worldView(worldSize, t('The {n} by {n} board with both drawings placed', { n: worldSize })), board = view.el;
      const choices = forecastChoices();
      view.show(startBoard());
      if (game.versus) return twoColumns([
        roundHead(kicker(game.versus.from)), el('h1', { text: t('Make your prophecy') }),
        choices,
        el('p', { text: t('This is their board. They have already made their prophecy. Now make yours.') }),
        el('small', { class: 'soft', text: t('Games against humans stay on this device and do not count on the leaderboard.') }),
      ], board);
      return twoColumns([
        roundHead(stepper(3, t('Level 3 of 3'))), el('h1', { text: t('Make your prophecy') }),
        choices,
        el('p', { text: growing ? t('Your drawings have joined {name}’s world: {n} by {n} squares and up to {c} generations. Does life continue, or die out? {ai} takes the other side.', { name: /** @type {ParentWorld} */ (game.parent).name || t('a player'), n: worldSize, c: sizes(game.level).cap, ai: AI_NAME })
          : t('Your two drawings are on the 32 by 32 board. Does life continue, or die out? Whatever you choose, {ai} takes the other side. Decide before anything moves.', { ai: AI_NAME }) }),
        el('small', { class: 'soft', text: t('Nothing is published automatically.') }),
      ], board);
    }
    // result
    const run = /** @type {World} */ (game.run), said = (/** @type {boolean} */ lives) => (lives ? t('Continues') : t('Dies out'));
    /** @param {string} label @param {string} value */
    const stat = (label, value) => el('div', {}, [el('span', { text: label }), el('span', { text: value })]);
    const view = worldView(run.size, run.done ? t('Your mosaic') : t('The board while it runs')), board = view.el;
    if (!run.done) {
      board.classList.add('running', 'wild'); view.show(run.board);
      const runState = kicker(game.paused ? t('Paused') : t('The board is running'));
      runState.setAttribute('role', 'status');
      const pausing = /** @type {PadFace} */ ({ icon: 'pause', label: t('Pause'), kind: 'busy' }), resuming = /** @type {PadFace} */ ({ icon: 'play', label: t('Play'), kind: 'go' });
      setHud([playPad({ ...(game.paused ? resuming : pausing), onclick: (pad) => {
        if (game.paused) { game.paused = false; runWorld(); pad.set(pausing); } else { game.paused = true; clearInterval(game.timer); pad.set(resuming); }
        runState.textContent = game.paused ? t('Paused') : t('The board is running');
      } }), arrow('next', t('Skip to the end'), () => { run.finish(); if (game.replaying) { game.replaying = false; clearInterval(game.timer); render(); } else finish(); }, { icon: 'skip' })]);
      game.live = { view, gen: stat(t('Generation'), String(run.gen)) };
      return twoColumns([
        roundHead(runState), el('h1', { text: t('Watching it play out') }),
        el('div', { class: 'stats run-stats' }, [stat(t('You said'), said(game.guess === 'lives')), game.versus ? stat(t('They said'), '…') : stat(t('{ai} said', { ai: AI_NAME }), said(game.guess !== 'lives')), game.live.gen]),
        el('div', { class: 'pip-says' }, [
          el('div', { class: 'pip-face', html: pipFace(t('Pip, a little ghost with antennae'), pipBody(pipBet())) }),
          el('p', { text: t('No more input from anyone. The rules decide.') })]),
      ], board);
    }
    const outcome = el('p', { class: 'round-outcome', text: run.alive ? t('Life continues') : t('Life dies out') });
    if (game.versus) { // against a human: the two prophecies are compared, and Pip says a word about how it went
      const d = duel(/** @type {LastGame} */ (game.last));
      view.mosaic(/** @type {LastGame} */ (game.last).fullLevels || /** @type {LastGame} */ (game.last).levels, /** @type {LastGame} */ (game.last).right);
      setHud(resultBar());
      return twoColumns([
        roundHead(kicker(saveLabel())), el('h1', { text: d.text }), outcome,
        el('div', { class: 'pip-says' }, [el('div', { class: 'pip-face', html: pipFace(t('Pip, a little ghost with antennae'), pipBody(pipBet())) }), el('p', { text: t(pipLine(d.won === null ? 'neutral' : d.won ? 'win' : 'lose', run.alive, store.current() && /** @type {Player} */ (store.current()).ageGroup)) })]),
        el('p', { class: 'soft small', text: t('Games against humans stay on this device and do not count on the leaderboard.') }),
        el('div', { class: 'stats' }, [stat(t('You said'), said(game.guess === 'lives')), stat(t('They said'), said(game.versus.guess === 'lives')), stat(t('Generations'), String(run.gen))]),
      ], board);
    }
    const last = /** @type {LastGame} */ (game.last);
    view.mosaic(last.fullLevels || last.levels, last.right);
    setHud(resultBar());
    const me_ = /** @type {Player} */ (store.current()), tally = score(me_);
    // Pip's built-in line for this outcome and age group, used when no AI reply came back.
    const builtIn = t(pipLine(last.right ? 'win' : 'lose', run.alive, store.current() && /** @type {Player} */ (store.current()).ageGroup));
    const pipSays = last.pip || builtIn;
    return twoColumns([
      roundHead(kicker(last.shared ? t('Mosaic saved to the gallery') : saveLabel())),
      el('h1', { text: last.right ? t('Yes, you’re right.') : t('{ai} won', { ai: AI_NAME }) }), outcome,
      el('div', { class: 'scoreline ' + (last.right ? 'won' : 'lost'), role: 'img', 'aria-label': t('Wins against {ai}: {w} of {n} games.', { ai: AI_NAME, w: tally.wins, n: tally.games }) }, [
        faceEl(moodOf(tally.wins, tally.games), (name) => t('Mood: {m}', { m: t(name) })), el('span', { text: `${t('You')} ${tally.wins}` }), el('span', { class: 'dash', text: '–' }), el('span', { text: `${tally.games - tally.wins} ${AI_NAME}` })]),
      el('div', { class: 'pip-says' }, [el('div', { class: 'pip-face', html: pipFace(t('Pip, a little ghost with antennae'), pipBody(pipBet())) }), el('p', { role: 'status', text: pipSays })]),
      el('p', { class: 'soft small', text: t('The mosaic shows where cells lived, darkest where they are still alive.') + ' ' + (last.right ? t('Blue means you beat {ai}.', { ai: AI_NAME }) : t('Terracotta means {ai} beat you.', { ai: AI_NAME })) }),
      el('div', { class: 'stats' }, [stat(t('You said'), said(game.guess === 'lives')), stat(t('{ai} said', { ai: AI_NAME }), said(game.guess !== 'lives')), stat(t('Generations'), String(run.gen)), stat(t('Game ID'), last.id)]),
      shareControls(me_, last),
      last.facts ? factsView(last.facts) : null,
      // New stickers as their animals' pictures (their names are read out), and the way to the book.
      el('p', { class: 'stickers-line small' }, [...(last.stickers && last.stickers.length ? [
        el('span', { 'aria-hidden': 'true', text: t('New stickers: {list}.', { list: last.stickers.map((id) => stationName(id).split(' ')[0]).join(' ') }) + ' ' }),
        el('span', { class: 'sr-only', text: t('New stickers: {list}.', { list: last.stickers.map(stationName).join(', ') }) + ' ' })] : []),
        el('a', { href: '#stations', 'data-tip': t(handbookText('world.stations')), text: t('Pip’s twelve stations') })]),
    ], board);
  },

  // A device gallery never shares a grid or a pagination cursor with the world's gallery.
  gallery() {
    const device = galleryKinds.includes('device'), serverKinds = galleryKinds.filter(k => k !== 'device');
    const grid = el('div', { class: 'gallery' }), detail = el('section', { class: 'detail', hidden: true, tabindex: -1 });
    const note = el('p', { class: 'soft gallery-status', role: 'status', tabindex: -1 });
    const unavailable = () => navigator.onLine ? t('That did not work. Try again.') : t('Offline. You can still play on this device.');
    const clearDetail = () => {
      clearInterval(galleryTimer); setPlayer(null);
      detail.hidden = true; detail.replaceChildren();
    };
    /** @param {Mosaic} m @returns {HTMLElement} */
    const tileFor = (m) => {
      const tile = galleryTile(m, () => open(m, tile));
      return tile;
    };
    /** @param {Mosaic} m @param {HTMLElement} tile */
    const open = async (m, tile) => {
      tileStop?.(); clearDetail();
      const close = () => { clearDetail(); tile.querySelector('button')?.focus(); };
      const dismiss = button(t('Close'), close);
      dismiss.dataset.tip = t('Close');
      detail.onkeydown = e => { if (e.key === 'Escape') close(); };
      const title = t('The world {id}', { id: m.id });
      detail.setAttribute('aria-label', title);
      const heading = el('div', { class: 'gallery-heading' }, [el('h2', { text: title }), dismiss]);
      // Replacing this node invalidates the previous request, including an in-flight parent lookup.
      const loading = el('p', { role: 'status', text: t('Loading the gallery…') });
      detail.replaceChildren(heading, loading); detail.hidden = false;
      detail.focus({ preventScroll: true });
      detail.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'nearest' });
      let full = m;
      if (!device) {
        try {
          const game = await api.getMosaic(m.id);
          if (!loading.isConnected) return;
          // A thumbnail cannot stand in for the full board of a larger world.
          const size = sizes(levelOf(game)).board;
          if (game.id !== m.id || game.preview || game.size !== size || game.levels.length !== size * size) throw Error();
          full = game;
          if (m.name !== full.name || m.crypto !== full.crypto) {
            const updated = tileFor(full);
            tile.replaceWith(updated); tile = updated;
          }
        } catch (error) {
          const code = /** @type {import('./api.js').ApiError} */ (error).status;
          const removed = code === 404 || code === 451;
          if (removed && tile.isConnected) {
            if (tile.querySelector('.tile-play.playing')) tileStop?.();
            tile.remove();
          }
          if (!loading.isConnected) return;
          if (removed) {
            clearDetail();
            note.textContent = title + ' · ' + t('no longer on record');
            note.focus(); return;
          }
          const retry = button(t('Try again'), () => open(m, tile), 'primary');
          retry.dataset.tip = title;
          loading.textContent = unavailable();
          detail.append(retry);
          if (document.activeElement === detail) retry.focus();
          return;
        }
      }
      const level = levelOf(full), size = sizes(level).board;
      let startGrid = null;
      try { startGrid = await startOf(full, 0, device); } catch { startGrid = null; }
      if (!loading.isConnected) return;
      const startView = worldView(size, t('The two drawings at the start')), start = startView.el;
      if (startGrid) startView.show(startGrid);
      // Larger local saves intentionally keep only a 32 × 32 picture.
      const endView = worldView(device ? N : size, t('Mosaic'));
      endView.mosaic(/** @type {string} */ (full.levels), full.right);
      galleryPlayer(startView, startGrid, size, level, full.generations);
      const verdict = el('p', { class: 'soft', role: 'status' });
      // Any finished world can grow, shared or kept on this device, as long as it is not at its biggest yet.
      const grow = (startGrid || full.end) && level < MAX_LEVEL ? button(t('Continue this world'), async (event) => {
        const pressed = /** @type {HTMLButtonElement} */ (event.currentTarget);
        pressed.disabled = true;
        if (!(await growWorld(full, pressed))) { pressed.disabled = false; verdict.className = 'soft'; verdict.textContent = t('The check could not run right now. Try again later.'); }
      }, 'primary') : null;
      if (grow) grow.setAttribute('data-tip', t(handbookText('world.grow')));
      const check = full.proof ? button(t('Check this game'), async () => {
        /** @type {HTMLButtonElement} */ (check).disabled = true; verdict.textContent = t('Checking…');
        try {
          const ok = await checkGame(full);
          verdict.className = ok ? 'hint alive' : 'error';
          verdict.textContent = ok ? t('Fair: replayed on this device with the same outcome, and found in the ledger for {day}.', { day: ok.day }) : t('This game did not check out.');
          if (ok && ok.anchor) verdict.append(' ' + t('That day is written on {chain}.', { chain: ok.anchor.chainId }) + ' ', ok.anchor.url ? el('a', { href: ok.anchor.url, target: '_blank', rel: 'noopener', text: t('See it on the chain') }) : '');
        } catch { verdict.className = 'soft'; verdict.textContent = t('The check could not run right now. Try again later.'); }
        /** @type {HTMLButtonElement} */ (check).disabled = false;
      }) : null;
      if (check) check.dataset.tip = t(handbookText('world.check'));
      loading.replaceWith(
        el('div', { class: 'pair' }, [startGrid ? el('figure', {}, [start, el('figcaption', { text: t('Start') })]) : null,
          el('figure', {}, [endView.el, el('figcaption', { text: t('Mosaic') })])]),
        el('div', { class: 'stats' }, [
          full.name ? el('div', {}, [el('span', { text: t('Player') }), el('span', { text: full.name })]) : null,
          el('div', {}, [el('span', { text: t('Prophecy') }), el('span', { text: full.guess === 'lives' ? t('Continues') : t('Dies out') })]),
          el('div', {}, [el('span', { text: t('Winner') }), el('span', { text: outcomeLabel(full) })]),
          el('div', {}, [el('span', { text: t('Generations') }), el('span', { text: String(full.generations) })]),
          size > N ? el('div', {}, [el('span', { text: t('World') }), el('span', { text: `${size} × ${size}` })]) : null,
        ]),
        el('div', { class: 'actions' }, [grow, check,
          // Anything in the public gallery can be reported: the world, and the nickname shown with it.
          !device ? el('button', { class: 'btn report', type: 'button', 'data-tip': t(handbookText('world.report')), onclick: () => openReport({ world: full.id, name: full.name || null }) },
            [el('span', { 'aria-hidden': 'true', text: '⚑' }), el('span', { text: t('Report') })]) : null]), verdict,
      );
      if (document.activeElement === detail) detail.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' });
    };
    /** @type {Set<string>} */
    const seen = new Set();
    /** @param {Mosaic[]} list */
    const add = (list) => {
      for (const m of list) {
        if (!m.levels || seen.has(m.id)) continue;
        grid.append(tileFor(m)); seen.add(m.id);
      }
    };
    const source = el('div', { class: 'result-scope', role: 'group', 'aria-label': t('Show games from') },
      [false, true].map(local => el('button', {
        type: 'button', text: local ? t('This device') : t('The world'), 'aria-pressed': String(local === device),
        'data-focus': local ? 'gallery-device' : 'gallery-world',
        'data-tip': local ? t('Games played on this device.') : t('Only the worlds you share go to the public gallery.'),
        onclick: () => {
          if (local === device) return;
          galleryKinds = local ? [...serverKinds, 'device'] : serverKinds; render();
        },
      })));
    /** @param {string} k @param {string} label */
    const chip = (k, label) => el('button', { class: 'person', type: 'button', 'aria-pressed': String(serverKinds.includes(k)), text: label,
      'data-focus': 'gallery-' + k, 'data-tip': t('Show games from wallet players, public profiles or this device.'),
      onclick: () => { galleryKinds = serverKinds.includes(k) ? serverKinds.filter(x => x !== k) : [...serverKinds, k]; render(); } });
    const tools = device ? null : el('div', { class: 'people gallery-filters', role: 'group', 'aria-label': t('Filters') }, [
      el('span', { text: t('Filters') }), chip('public', t('Public profile')), chip('crypto', t('Crypto profile'))]);
    const footer = el('div', { class: 'gallery-more' });
    const progress = el('p', { class: 'soft', role: 'status' });
    const more = /** @type {HTMLButtonElement} */ (button(t('Show more'), () => load(), 'primary'));
    more.hidden = true;
    footer.append(progress, more);
    /** @type {string | null} */
    let before = null;
    const load = async () => {
      if (more.disabled) return;
      const state = before ? progress : note;
      const focused = document.activeElement === more;
      state.textContent = t('Loading the gallery…');
      grid.setAttribute('aria-busy', 'true');
      more.disabled = true;
      try {
        const page = await api.listMosaics(before, serverKinds);
        if (!grid.isConnected) return;
        const index = grid.children.length;
        add(page.mosaics);
        progress.textContent = '';
        note.textContent = !grid.children.length ? t('No boards here yet.') : serverKinds.length ? t('The games you picked, newest first.') : t('Games from all players, newest first.');
        before = page.next;
        more.hidden = !before;
        more.textContent = more.dataset.tip = t('Show more');
        if (!grid.children.length && !before && !serverKinds.length) footer.append(link(t('Play'), unlockedPlayer() ? '#play' : '#practice', 'primary'));
        if (focused && document.activeElement === document.body) {
          const first = grid.children[index]?.querySelector('button');
          (first || note).focus();
        }
      } catch {
        if (!grid.isConnected) return;
        // Keep the cursor, filter selection and existing public results intact for a retry.
        state.textContent = unavailable();
        more.hidden = false;
        more.textContent = more.dataset.tip = t('Try again');
      } finally {
        more.disabled = false;
        if (focused && more.isConnected && !more.hidden && document.activeElement === document.body) more.focus();
        grid.setAttribute('aria-busy', 'false');
      }
    };
    if (device) {
      const me = unlockedPlayer();
      if (me) add(againstPip(me));
      note.textContent = !me ? t('Try a round without saving, or choose a player and enter your PIN.')
        : grid.children.length ? t('Games played on this device.') : t('No games on this device yet.');
      if (!grid.children.length) footer.append(me ? link(t('Play'), '#play', 'primary') : button(t('Choose player'), choosePlayer, 'primary'));
    } else load();
    // While the gallery has no picture yet, a drawing of a world on its way keeps the page from looking empty.
    const empty = el('div', { class: 'gallery-empty', 'aria-hidden': 'true', html: sketch('watch') });
    return column([
      el('header', { class: 'score-head filters' }, [el('h1', { text: t('Gallery') }), source]),
      tools, note, detail, grid, footer, empty,
      el('nav', { class: 'score-links', 'aria-label': t('Discover') }, [
        el('a', { href: '#leaderboard', text: t('Leaderboard'), 'data-tip': t(handbookText('nav.leaderboard')) }),
        el('a', { href: '#games', text: t('Pip’s games') }),
        el('a', { href: 'community.html' + (store.slow() ? '?slow=1' : ''), text: t('Community') }),
      ]),
    ], 'score-page');
  },

  invite() {
    const me=unlockedPlayer();
    const settings=nextInvite;
    nextInvite=null;
    const token=me?.session;
    const {root,dispose}=invitePage({
      ...settings, unlocked:!!me, playerNumber:safePlayerNumber(me?.userId),
      session:()=>me && !youngDoor && store.list().includes(me) && unlockedPlayer()===me &&
        me.session===token && reusableSession(me) ? token || null : null,
      play:openInvitedBoard,
      signIn:(code,action,board)=>{
        if (youngDoor) return;
        afterInviteLogin={board,createPrivate:!code,incoming:code ? {kind:'private',code} : undefined};
        if (me && action==='login') { keepOpen='google';go('wallet'); }
        else if (action==='new') go('new');
        else choosePlayer();
      },
    });
    disposePage=dispose;
    return root;
  },

  // Behind the avatar: friends, the community board and (one day) messages. Leaving is in the bar at the bottom.
  players() {
    const me = /** @type {Player} */ (store.current());
    const status = el('p', { class: 'soft', role: 'status' });
    const session = me.session, pin = me.pin;
    let erasing = false;
    const active = () => status.isConnected && store.list().includes(me) && unlockedPlayer() === me &&
      me.session === session && me.pin === pin && !youngDoor;
    const localOnly = plain('Erase only from this device. Any online data will remain.');
    const removeLocal = () => {
      if (!active()) return;
      inbox.clear(me.id); store.remove(me.id); go('home');
    };
    const reauthenticate = () => {
      if (session) {
        endSession(me); store.save(); render();
        say(plain('Sign in again to erase your account and shared games.'));
        return;
      }
      // A revoked session cannot tell us whether the account still exists.
      // Someone who already erased it elsewhere can still clear this device.
      const local = button(localOnly, () => { if (active() && window.confirm(localOnly)) removeLocal(); }, 'clay');
      local.dataset.tip = localOnly;
      status.replaceChildren(plain('Sign in again to erase your account and shared games.'),
        el('span', { class: 'actions' }, [link(plain('Sign in'), '#wallet', 'primary'), local]));
    };
    const erase = async () => {
      if (!active() || erasing) return;
      if (session && !reusableSession(me) || !session && me.userId) return reauthenticate();
      const confirmation = session
        ? plain('Erase this player, online account, shared games and private backup? This cannot be undone.')
        : plain('Erase this player and their games') + '?';
      if (!window.confirm(confirmation) || !active()) return;
      erasing = true;
      status.textContent = plain('Erasing…');
      try {
        if (session) {
          // A single authenticated operation erases shared games, DAO and backup together.
          await api.deleteAccount(session);
        } else {
          // Only legacy, never-registered players can have public game receipts
          // without an account. New offline players never make a network call.
          for (const game of me.games) {
            if (!game.deleteToken || !active()) continue;
            try { await api.deleteGame(game.id, game.deleteToken); }
            catch (error) { if (/** @type {import('./api.js').ApiError} */ (error).status !== 404) throw error; }
          }
        }
        removeLocal();
      } catch (error) {
        if (!active()) return;
        if (session && /** @type {import('./api.js').ApiError} */ (error).status === 401) reauthenticate();
        else status.textContent = plain('That did not work. Try again.');
      } finally { erasing = false; }
    };
    const mine = score(me);
    return twoColumns([
      kicker(t('Players')), el('h1', { text: playerLabel(me) }),
      el('p', { text: t('Wins against {ai}: {w} of {n} games.', { ai: AI_NAME, w: mine.wins, n: mine.games }) }),
      el('p', { class: 'alignment align-' + alignment(mine.wins, mine.games) }, [faceEl(moodOf(mine.wins, mine.games), (n) => t('Mood: {m}', { m: t(n) })), ' ' + t('Your alignment against {ai}: {a}.', { ai: AI_NAME, a: { good: t('good'), neutral: t('neutral'), evil: t('evil') }[alignment(mine.wins, mine.games)] }) + ' ' + t('Beep is the opposite of you: {ai} is {b}.', { ai: AI_NAME, b: { good: t('evil'), neutral: t('neutral'), evil: t('good') }[alignment(mine.wins, mine.games)] })]),
      el('div', { class: 'actions' }, [link(t('Nickname and colour'), '#you'), link(me.pin ? t('Change PIN') : t('Choose your PIN'), '#pin'), link(t('Invite a friend'), '#invite', 'primary'), link(t('New player'), '#new'), link(t('Community board'), '#leaderboard')]),
      el('p', { class: 'soft' }, [t('What matters to you most?') + ' ' + (me.value ? valueLabel(me.value) : '…') + '. ', el('a', { href: '#matters', text: t('Change my answer') })]),
      ...(me.signedInWith === 'firebase' ? [el('p', { class: 'soft', text: t('Firebase keeps the email address or phone number you use to sign in. Delete your game account first, then delete the sign-in separately in Firebase.') })] : []),
      profileControls(me), privateProfiles(me),
      el('h2', { class: 'section small', text: t('Friends') }),
      button(t('Switch player'), choosePlayer),
      el('h2', { class: 'section small', text: t('Messages') }),
      el('p', { class: 'progress', text: t('Messages are coming soon.') }),
      el('h2', { class: 'section small', text: t('My data') }),
      el('div', { class: 'actions' }, [link(me.wallet ? t('Wallet') + ': ' + shortAddress(me.wallet) : t('Connect a wallet'), '#wallet'), button(t('Erase this player and their games'), erase, 'clay')]), status,
    ], el('div', { class: 'saved' }, me.games.slice(0, 12).map((g) => mosaicCanvas(g.levels, g.right, `${t('Game')} ${g.id}`))));
  },

  // A device view never makes a public request. A failed public read never supplies a local score.
  leaderboard() {
    const me = unlockedPlayer(), myHandle = me ? boardName(me) : null;
    const tabs = [['teams', t('Teams')], ['humans', t('Humans')], ['ai', t('The AI')], ['game', t('The game')]];
    const scope = el('div', { class: 'result-scope', role: 'group', 'aria-label': t('Show games from') });
    const panel = el('section', { class: 'score-panel', 'aria-labelledby': 'score-title' });
    const note = el('p', { class: 'soft score-note', role: 'status' });
    const choices = el('div', { class: 'people tabs score-tabs', role: 'group', 'aria-label': t('Leaderboard') });
    let device = galleryKinds.includes('device'), disposed = false;
    /** @type {import('./api.js').World | undefined} */
    let world;
    /** @type {import('./api.js').LeaderboardRow[] | undefined} */
    let players;
    let loadingWorld = false, loadingPlayers = false, worldFailed = false, playersFailed = false;
    disposePage = () => { disposed = true; };

    // Keep at most one read of each resource in flight. Its completion may no
    // longer be relevant if the visitor moved between tabs or locked the game.
    async function read(ranking = false) {
      if (ranking) { loadingPlayers = true; playersFailed = false; }
      else { loadingWorld = true; worldFailed = false; }
      try {
        if (ranking) players = (await api.leaderboard()).players;
        else world = await api.world();
      } catch {
        if (ranking) playersFailed = true;
        else worldFailed = true;
      } finally {
        if (ranking) loadingPlayers = false;
        else loadingWorld = false;
        if (!disposed && !device && ranking === (boardTab === 'humans')) paint();
      }
    }

    /** @param {string} title @param {Child[]} children */
    function show(title, children) {
      panel.replaceChildren(el('h2', { id: 'score-title', text: title }), el('div', { class: 'score-body' }, children));
    }
    function paint() {
      if (disposed) return;
      const ranking = boardTab === 'humans';
      for (const child of choices.children) child.setAttribute('aria-pressed', String(child.getAttribute('data-board') === boardTab));
      for (const child of scope.children) child.setAttribute('aria-pressed', String(child.hasAttribute('data-device') === device));
      panel.setAttribute('aria-busy', 'false');
      note.textContent = device ? t('Games played on this device.') : plain('Only shared games count on the public leaderboard.');
      if (device && (!me || me !== unlockedPlayer())) {
        show(t('Your player'), [button(t('Choose player'), choosePlayer, 'primary')]);
        return;
      }
      if (!device && !(ranking ? players : world)) {
        const failed = ranking ? playersFailed : worldFailed;
        const loading = ranking ? loadingPlayers : loadingWorld;
        if (failed) {
          note.textContent = t('That did not work. Try again.');
          show(t('The world'), [button(t('Try again'), () => {
            if (ranking) playersFailed = false;
            else worldFailed = false;
            paint();
            const active = choices.querySelector('button[aria-pressed=true]');
            if (active instanceof HTMLElement) active.focus({ preventScroll: true });
          })]);
        } else {
          panel.setAttribute('aria-busy', 'true');
          note.textContent = t('Checking…');
          panel.replaceChildren(el('h2', { id: 'score-title', text: ranking ? t('Humans') : t('The world') }));
          if (!loading) void read(ranking);
        }
        return;
      }
      if (ranking && !device && players) {
        show(t('The best random guessers in the world'), players.length ? [
          el('p', { class: 'soft', text: t('Players appear on the board under a made-up name, unless they chose a public profile.') }),
          rankings(players, myHandle),
        ] : [el('p', { text: t('Nobody is on the board yet. Be the first.') })]);
        return;
      }

      const totals = device && me ? deviceStandings(me) : world;
      if (!totals) return;
      const { worldWins, pipWins, games, teams, pip, values } = totals;
      if (!games) {
        show(device ? t('No games on this device yet.') : t('No games yet. Be the first.'), [
          el('div', { class: 'score-empty', 'aria-hidden': 'true', html: sketch('prophecy') }),
        ]);
        return;
      }

      const who = device ? t('You') : t('The world');
      const versus = device ? t('The score') : t('The world against {ai}', { ai: AI_NAME });
      const tally = el('div', { class: 'tally' }, [
        el('div', { class: 'sides' }, [el('span', { text: who + ' ' + worldWins }), el('span', { text: AI_NAME + ' ' + pipWins })]),
        el('div', { class: 'balance', role: 'img', 'aria-label': who + ' ' + worldWins + ', ' + AI_NAME + ' ' + pipWins },
          el('div', { style: 'width:' + 100 * worldWins / games + '%' })),
      ]);
      if (boardTab === 'teams') {
        const top = Math.max(...TEAMS.map(k => teams[k].wins));
        /** @type {Record<string, string>} */
        const names = { red: t('Red'), green: t('Green'), blue: t('Blue') };
        show(device ? t('Teams') : t('Which colour is the best colour?'), [
          el('div', { class: 'team-race' }, TEAMS.map(k => {
            const row = teams[k], mine = me?.team === k;
            return el('div', { class: 'team-row' + (mine ? ' mine' : '') + (top && row.wins === top ? ' leading' : '') }, [
              faceEl(moodOf(row.wins, row.games), n => t('Mood: {m}', { m: t(n) })),
              el('span', { class: 'team-name', text: names[k] + (mine ? ' (' + t('You') + ')' : '') }),
              scoreBar(row.wins, top, TEAM_COLORS[k]),
              el('span', { class: 'team-score', text: t('Won {w}, lost {l}', { w: row.wins, l: row.games - row.wins }) }),
            ]);
          })),
          me && !me.team ? link(t('Pick your colour'), '#you', 'primary') : null,
        ]);
      } else if (boardTab === 'ai') {
        /** @param {string} label @param {import('./api.js').Tally} r */
        const row = (label, r) => el('div', { class: 'value-row' }, [
          el('span', { text: label }), scoreBar(r.wins, r.games),
          el('span', { text: t('Won {w}, lost {l}', { w: r.wins, l: r.games - r.wins }) }),
        ]);
        show(t('{ai}’s record', { ai: AI_NAME }), [
          el('p', { text: t('{ai} has won {w} of {n} games.', { ai: AI_NAME, w: pipWins, n: games }) }),
          el('div', { class: 'values' }, [
            row(t('When {ai} bet that life continues', { ai: AI_NAME }), pip.betContinues),
            row(t('When {ai} bet that life dies out', { ai: AI_NAME }), pip.betDiesOut),
          ]),
        ]);
      } else if (ranking) {
        show(t('Your player'), [
          el('div', { class: 'personal-score' }, [
            faceEl(moodOf(worldWins, games), n => t('Mood: {m}', { m: t(n) })),
            t('Wins against {ai}: {w} of {n} games.', { ai: AI_NAME, w: worldWins, n: games }),
          ]), tally, link(t('Your player'), '#players'),
        ]);
      } else {
        const most = Math.max(1, ...values.map(v => v.players));
        const gap = (worldWins - pipWins) / games;
        show(versus, [
          tally,
          device ? el('p', { text: t('Won {w}, lost {l}', { w: worldWins, l: pipWins }) }) :
            el('p', { class: 'standing', text: Math.abs(gap) < .1 ? t('In balance') : gap > 0 ? t('The world is ahead') : t('{ai} is ahead', { ai: AI_NAME }) }),
          device ? null : el('details', { class: 'rating-guide' }, [
            el('summary', { text: t('The game’s own rating') }),
            el('p', { text: t('Our own rating so far: {n} of 5 stars.', { n: GAME_STARS }) }),
            el('p', { text: t('The medal starts as bronze. When enough of the world has played, it turns gold and we announce the winners of the Game of Life.') }),
          ]),
          device ? null : el('h3', { text: t('What matters most to players') }),
          device ? null : el('div', { class: 'values' }, values.length ? values.map(v => el('div', { class: 'value-row' }, [
            el('span', { text: valueLabel(v.value) }), scoreBar(v.players, most), el('span', { text: String(v.players) }),
          ])) : [el('p', { class: 'soft', text: t('No answers yet.') })]),
        ]);
      }
    }
    for (const local of [false, true]) scope.append(el('button', { type: 'button', text: local ? t('This device') : t('The world'),
      'data-device': local, onclick: () => {
        if (device === local) return;
        device = local;
        const filters = galleryKinds.filter(k => k !== 'device');
        galleryKinds = local ? [...filters, 'device'] : filters;
        paint();
      } }));
    for (const [id, label] of tabs) choices.append(el('button', { class: 'person', type: 'button', text: label,
      'data-board': id, onclick: () => { if (boardTab !== id) { boardTab = id; paint(); } } }));
    paint();
    return column([
      el('header', { class: 'score-head' }, [el('h1', { text: t('Leaderboard') }), scope]),
      el('button', { type:'button', class:'btn arcade-standings', text: t('Pip’s games') + ' · 1–12 ›',
        'data-tip': t(handbookText('nav.leaderboard')), onclick: () => openGamesArcade('scores') }),
      choices, note, panel,
      el('nav', { class: 'score-links', 'aria-label': t('Discover') }, [
        el('a', { href: '#gallery', text: t('Gallery') }),
        el('a', { href: '#games', text: t('Pip’s games') }),
        el('a', { href: 'community.html' + (store.slow() ? '?slow=1' : ''), text: t('Community') }),
      ]),
    ], 'score-page');
  },

  language() {
    // Two levels: the group first (Germanic, Slavic, … Animal), then the languages inside the one group that is open.
    const current = language();
    /** @param {string} code */
    const languageChoice = code => el('button', { class: 'person', type: 'button', lang: isAnimal(code) ? 'en' : code,
      dir: 'auto', 'data-tip': LANGUAGES[code], 'aria-pressed': String(code === current), onclick: () => chooseLanguage(code) }, LANGUAGES[code]);
    // On the first visit a language must be recognisable without knowing the name of its family.
    const title = el('h1', { text: t('Choose your language') });
    if (firstRun) return column([
      el('div', { class: 'language-welcome' }, [
        el('div', { class: 'language-sky' + (calm ? ' film-still' : ''), 'aria-hidden': 'true', html: filmArt('city') }),
        title,
        el('button', { type: 'button', class: 'btn primary language-continue', 'data-tip': t(handbookText('start.language')), onclick: () => chooseLanguage(current) },
          [el('bdi', { text: LANGUAGES[current] }), el('span', { 'aria-hidden': 'true', text: '·' }), t('Continue')]),
      ]),
      el('div', { class: 'first-languages', role: 'group', 'aria-label': t('All languages') },
        Object.keys(LANGUAGES).map(languageChoice)),
    ], 'narrow first-language');
    const open = langGroup || (LANGUAGE_GROUPS.find(([, codes]) => codes.includes(current)) || LANGUAGE_GROUPS[0])[0];
    /** @param {string} name */
    const pickGroup = (name) => { langGroup = name; render(); const again = /** @type {HTMLElement | null} */ (document.querySelector(`[data-group="${name}"]`)); if (again) again.focus(); };
    const tabs = el('div', { class: 'people tabs', role: 'group', 'aria-label': t('Language groups') }, LANGUAGE_GROUPS.map(([name]) => el('button', { class: 'person', type: 'button', 'data-group': name, 'aria-pressed': String(name === open), text: t(name), onclick: () => pickGroup(name) })));
    const [, codes] = /** @type {[string, string[]]} */ (LANGUAGE_GROUPS.find(([name]) => name === open));
    const sub = el('section', { class: 'lang-group' }, [
      el('h2', { text: t(open) }),
      el('div', { class: 'people' }, codes.map(languageChoice).concat(open === 'Animal' ? [soonChip(t('Planet Earth'))] : [])),
    ]);
    return column([kicker(t('Language')), title, tabs, sub,
      el('h2', { class: 'section small', text: t('Not translated yet') }),
      el('p', { class: 'soft' }, [t('These languages are waiting for a translator.') + ' ', el('a', { href: REPO_URL, target: '_blank', rel: 'noopener', text: t('Help translate') })]),
      ...LANGUAGES_WANTED.map(([family, names]) => el('details', { class: 'waiting' }, [el('summary', { text: `${t(family)} (${names.length})` }), el('ul', {}, names.map((n) => el('li', { text: n })))])),
      el('div', { class: 'notice', role: 'note' }, [
        el('p', { class: 'display', text: t('For players who cannot see the screen: coming soon.') }),
        el('p', { text: t('This game is not ready for you yet. We are working on it.') }),
      ]),
    ], 'narrow');
  },

  credits: () => cinemaPage('credits'),
  finale: () => cinemaPage('finale'),

  // The credits end here. Never start the slideshow on arrival. The seven messages
  // are Pip's wishes, not quotations. The private My hero screen is a separate route.
  friends() {
    const me = store.current();
    /** @type {Record<string, string>} */
    const wishes = {
      tesla: t('A spark in the night. I keep this star lit for you.'),
      musk: t('I brought a heart from Mars. Can we make room for kindness on every flight?'),
      zelenskyy: t('I wish for a quiet sky where children can play again.'),
      trump: t('I wish for a table where everyone gets a turn to speak.'),
      un: t('A hundred languages, one little heart. Who can we listen to today?'),
      eu: t('I drew a path between the stars so neighbours could find each other.'),
      cz: t('A little light in a window can help a traveller find home.'),
    };
    const note = t('A dedication from the maker of the game. Nobody named here takes part in it or stands behind it.');
    const people = PIP_FRIENDS.map((f, i) => ({
      name: f.office ? t(f.who) : plain(f.who), title: t(f.title), key: HEROES[i].key,
      state: f.memory ? 'memory' : f.reached ? 'reached' : 'way',
      status: f.memory ? t('In memory') : f.reached ? t('Reached') : t('On the way'),
      mark: f.memory ? HERO_STAR : HERO_HEART, art: artSvg(HEROES[i], 'hero-symbol', true),
    }));
    const total = people.length;
    const living = PIP_FRIENDS.filter(f => !f.memory), reached = living.filter(f => f.reached).length;
    const reader = /** @type {HTMLDialogElement} */ (el('dialog', { class: 'hero-reader', 'aria-labelledby': 'hero-name' }));
    const sheet = el('article', { class: 'hero-page', 'aria-live': 'polite', 'aria-atomic': 'true' });
    const position = el('span', { class: 'hero-position', dir: 'ltr' });
    const counter = el('div', { class: 'hero-sequence', 'aria-hidden': 'true' }, people.map(() => el('span')));
    const all = button(t('All heroes'), () => reader.close(), 'hero-all');
    const prev = button(t('Back'), () => select(at - 1), 'hero-prev');
    const next = button(t('Next'), () => select(at + 1), 'hero-next');
    const watch = button(t('Play'), () => playing ? pause() : play(), 'hero-watch');
    all.dataset.tip = t(handbookText('hero.all'));
    prev.dataset.tip = t(handbookText('hero.prev'));
    next.dataset.tip = t(handbookText('hero.next'));
    watch.dataset.tip = t(handbookText('hero.pad'));
    const more = el('a', { class: 'hero-site', rel: 'noreferrer' }, ['malign.io', el('span', { html: icon('external') })]);
    reader.append(el('div', { class: 'hero-tools' }, [all, position, more]), counter, sheet,
      el('div', { class: 'hero-controls' }, [prev, watch, next]), el('p', { class: 'heroes-note', text: note }));
    let at = 0, playing = false;
    /** @type {Timer | undefined} */
    let timer;
    function pause() {
      clearTimeout(timer);
      playing = false;
      watch.textContent = t('Play');
      sheet.setAttribute('aria-live', 'polite');
    }
    function play() {
      pause(); playing = true;
      watch.textContent = t('Pause');
      sheet.setAttribute('aria-live', 'off');
      timer = setTimeout(() => {
        if (!reader.open) return;
        if (at + 1 === total) reader.close();
        else { select(at + 1); play(); }
      }, 8500);
    }
    /** @param {number} index */
    function select(index) {
      pause();
      at = (index + total) % total;
      const person = people[at];
      position.textContent = (at + 1) + ' / ' + total;
      [...counter.children].forEach((item, i) => item.classList.toggle('lit', i === at));
      more.setAttribute('href', SITES.crossroads + '/hero-' + person.key + '.html#view-' + (store.slow() ? 'seniors' : 'adults'));
      more.setAttribute('aria-label', person.name + ' · malign.io');
      const mark = el('span', { class: 'hero-mark', html: person.mark, 'aria-hidden': 'true' });
      sheet.replaceChildren(
        el('div', { class: 'hero-medal', 'aria-hidden': 'true', html: person.art }),
        el('p', { class: 'hero-state ' + person.state }, [mark, person.status]),
        el('h2', { id: 'hero-name', class: 'hero-name', dir: 'auto', text: person.name }),
        el('p', { class: 'hero-role', text: person.title }),
        el('div', { class: 'hero-wish' }, [el('strong', { text: t('Pip the Bot') }), el('p', { text: wishes[person.key] })]));
      if (!reader.open) reader.showModal();
      reader.scrollTop = 0;
    }
    reader.addEventListener('keydown', event => {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
        event.preventDefault();
        select(at + ((event.key === 'ArrowRight') !== (document.dir === 'rtl') ? 1 : -1));
      } else if (event.key === 'Tab') pause();
    });
    reader.addEventListener('close', pause);
    reader.addEventListener('wheel', pause, { passive: true });
    reader.addEventListener('touchmove', pause, { passive: true });
    const hide = () => { if (document.hidden) pause(); };
    document.addEventListener('visibilitychange', hide);
    disposePage = () => {
      pause();
      if (reader.open) reader.close();
      document.removeEventListener('visibilitychange', hide);
    };
    const rows = people.map((person, i) => el('li', { style: '--order:' + i }, [
      el('button', { type: 'button', class: 'hero-row ' + person.state, 'data-tip': person.name, 'aria-haspopup': 'dialog', onclick: () => select(i) }, [
        el('span', { class: 'hero-badge', html: person.art, 'aria-hidden': 'true' }),
        el('span', { class: 'hero-words' }, [el('bdi', { class: 'hero-who', text: person.name }), el('span', { class: 'hero-role', text: person.title })]),
        el('span', { class: 'hero-mark', html: person.mark, 'aria-hidden': 'true' }),
        el('span', { class: 'sr-only', text: person.status }),
      ]),
    ]));
    const pad = playPad({ icon: 'play', label: t('Play'), kind: 'quiet', onclick: () => { select(0); play(); } });
    pad.setAttribute('aria-label', t('Play') + ' · ' + t('Unsung Heroes'));
    pad.setAttribute('data-tip', t(handbookText('hero.pad')));
    setHud([
      arrow('prev', me ? t('Back') : t('Home'), () => go(me ? 'play' : 'home')),
      pad,
      me ? arrow('next', t('My hero'), () => go('hero'), { ready: true, where: t('Who is your hero, and why?') }) : arrow('next', t('New game'), newGame, { ready: true }),
    ]);
    return column([
      el('div', { class: 'heroes-head' }, [
        el('div', { class: 'heroes-pip', html: pipFace(t('Pip, a little ghost with antennae'), '#FFFFFF'), 'aria-hidden': 'true' }),
        el('div', {}, [el('h1', { text: t('Unsung Heroes') }), el('p', { text: t('This game is made to reach them. Pip keeps a heart for each one.') })]),
      ]),
      el('ol', { class: 'hero-list' }, rows),
      el('div', { class: 'heroes-links' }, [
        link(t('Credits'), '#credits'), el('span', { text: t('Reached: {n} of {m}', { n: reached, m: living.length }) }),
        link(t('Pip’s music'), SITES.crossroads + '/music.html#view-' + (store.slow() ? 'seniors' : 'adults')),
      ]),
      el('small', { class: 'heroes-note', text: note + ' RTPP 🙏❤️' }), reader,
    ], 'heroes');
  },

  hero() {
    const me = /** @type {Player} */ (store.current());
    const saved = me.hero || { name: '', why: '' };
    const name = /** @type {HTMLInputElement} */ (el('input', { id: 'hero-name', type: 'text', maxlength: 60, value: saved.name, autocomplete: 'off' }));
    const why = /** @type {HTMLTextAreaElement} */ (el('textarea', { id: 'hero-why', rows: 4, maxlength: 400 })); why.value = saved.why;
    const status = el('p', { class: 'soft', role: 'status' });
    const save = () => { me.hero = { name: name.value.trim(), why: why.value.trim() }; status.textContent = store.save() ? t('Saved on this device. It is never sent anywhere.') : t('Could not save your changes on this device.'); };
    stepBar({ back: () => go('friends'), next: save, nextLabel: t('Save'), nextIcon: 'check' });
    return column([
      kicker(t('Show me your heroes')), el('h1', { text: t('Who is your hero, and why?') }),
      el('p', { class: 'soft', text: me.ageGroup === '16-17' ? t('Who do you look up to right now?') : t('Who is your hero today, and who was it when you were a child?') }),
      el('div', { class: 'card form' }, [el('label', { for: 'hero-name', text: t('My hero') }), name, el('label', { for: 'hero-why', text: t('Why') }), why]),
      status,
    ], 'narrow');
  },

  // Giving something back. Money is only ever asked of adults; younger players are asked for an idea.
  donate() {
    const me = store.current();
    const adult = isAdult(me);
    /** @param {string} gift */
    const store_ = (gift) => `${STORE_URL}?gift=${gift}&group=${adult ? 'adult' : 'young'}`;
    const soon = () => el('p', { class: 'progress', text: t('Coming soon') });
    const adultsOnly = () => el('p', { class: 'soft', text: t('Only for players of 18 and over.') });
    /** @param {string} href @param {boolean} [outside] */
    const give = (href, outside) => el('a', { class: 'btn primary', href, target: outside ? '_blank' : null, rel: outside ? 'noopener' : null, text: t('Give') });
    /** @param {string} title @param {string} ask @param {string} text @param {Child} action */
    const card = (title, ask, text, action) => el('div', { class: 'option' }, [el('p', { class: 'kicker', text: ask }), el('h2', { text: title }), el('p', { class: 'soft', text }), action]);
    return column([
      kicker(t('Donate')), el('h1', { text: t('Pip gave you a game. Would you give something back?') }),
      el('div', { class: 'options' }, [
        card(t('Ideas'), t('A coffee bean'), t('Tell us one idea for the game.'), STORE_URL ? give(store_('ideas'), true) : give(REPO_URL + '/issues/new', true)),
        card(t('Kindness'), t('A coffee bean'), t('Play a game with someone today.'), STORE_URL ? give(store_('kindness'), true) : give('#new')),
        card(t('Love'), t('A coffee bean'), t('Send the game to someone you love.'), STORE_URL ? give(store_('love'), true) : give('#invite')),
        card('Cosmos', t('A coffee'), t('Give a coffee in crypto, or mint your own picture on Cosmos.'), adult ? fundraiserWallets(soon) : adultsOnly()),
        card(t('Pip’s home'), t('A roof'), t('Pip lives on a small server at Hostinger. If you want a home like it, sign up through this link. It costs you the same, and the game may get a reward.'),
          !adult ? adultsOnly() : !HOSTING_REFERRAL ? soon() : el('a', { class: 'btn primary', href: HOSTING_REFERRAL, target: '_blank', rel: 'noopener sponsored', text: t('See Pip’s home') })),
        card(t('Money'), t('A latte'), t('Buy the game a latte, so it can keep going.'), !adult ? adultsOnly() : STORE_URL ? give(store_('money'), true) : soon()),
      ]),
      el('div', { class: 'tree-note' }, [
        el('div', { class: 'tree', html: '<svg viewBox="0 0 80 100" aria-hidden="true"><path d="M40 96 V58" stroke="#A8703F" stroke-width="8" stroke-linecap="round"/><circle cx="40" cy="38" r="26" fill="#3E9B5F" stroke="#1E2A44" stroke-width="3"/><circle cx="26" cy="52" r="14" fill="#3E9B5F" stroke="#1E2A44" stroke-width="3"/><circle cx="54" cy="52" r="14" fill="#3E9B5F" stroke="#1E2A44" stroke-width="3"/><circle cx="40" cy="40" r="20" fill="#3E9B5F"/></svg>' }),
        el('div', {}, [el('p', { class: 'hint', text: t('So a tree can grow.') }), el('p', { class: 'soft', text: t('Of everything given, {trees}% plants trees and {founder}% goes to the founder.', FUNDING) })]),
      ]),
    ]);
  },

  // Everything that is not the game itself lives on this one page, so the top bar is the only navigation.
  about() {
    const removeLogin = el('div', { hidden: true });
    if (!youngDoor) remoteConfig().then(settings => {
      if (!settings.firebaseAuth || !removeLogin.isConnected || youngDoor) return;
      const href = (inApp() ? SITE_URL : '') + '/firebase-access.html#delete' + (store.slow() ? '-large' : '');
      removeLogin.append(el('a', { class: 'btn', href, text: t('Delete Firebase sign-in'), target: '_blank', rel: 'noopener noreferrer' }));
      removeLogin.hidden = false;
    });
    const privacy = [
      t('Nothing is published automatically.'),
      plain('We do not fingerprint devices or people, and we set no tracking cookies.'),
      t('The game is for ages 18 and over.'),
      plain('Your games stay on this device unless you sign in and choose to add your mosaics to the public gallery. Only then do we save the two drawings, the prophecy and the mosaic. Switch on Allow sharing under Players to see the Share button. Review and confirm each result separately.'),
      t('Firebase keeps the email address or phone number you use to sign in. Delete your game account first, then delete the sign-in separately in Firebase.'),
      plain('A private backup saves only your totals and badges on your account. You can replace or delete it at any time.'),
      plain('A private invite stores both player IDs, the board, a code digest and an expiry time. It expires after 24 hours. Daily cleanup removes expired invites.'),
      plain('Each player sets a 4-digit PIN. It stays on this device as a scrambled code, never the digits.'),
      plain('New players take a quick bot check from Cloudflare (Turnstile). Its answer (possibly human, not verified, or an AI by its own word) is kept only if you sign in.'),
      plain('The original Google sign-in opens a different game account from Google through Firebase. Google checks your password and two-step verification. We keep a scrambled form of your Google account number, your random player tag and number, and the bot-check answer with its date. Never your email, name or photo.'),
      plain('Signing in with MetaMask: your wallet signs a plain message. We keep a scrambled form of the address, never the address itself. Signing in with a name and a password: we keep a scrambled form of the name and a one-way hash of the password and of your recovery code. No e-mail is asked, so the recovery code is the only way back.'),
      plain('The forum and wiki each get a different generated alias. Neither receives your game nickname or player number.'),
      plain('Only games you choose to link use your verified DAO wallet. The gallery shows a wallet badge and hides the address.'),
      plain('Your answer and age group') + ' · ' + plain('Only the totals are public. If you also share a nickname, it appears on the game.'),
      plain('The back office keeps, for a wallet in the DAO, the time of its last shared game (until it leaves), the tags the owner gave it with a log of each change, and, for a wallet that asked for the DAO book as an NFT, its address and the edition until the NFT is minted, a year at most.'),
      plain('If you choose a public profile, your nickname is sent with the games you share and shown with them in the gallery and on the leaderboard. Change your profile under Players to stop.'),
      plain('Join to appear on the DAO members list with your public address and a made-up name. Your wallet signs a message: it costs nothing and moves no funds. You can leave at any time.'),
      plain('Every shared game gets a fingerprint: a hash of its drawings, prophecy and outcome. A day\'s fingerprints are combined into one published number, so anyone can check that a game was played fairly. When you erase a game, its fingerprint stays in that day\'s record, but it no longer leads to anything.'),
      plain('Shared games are kept by our own server, in its own database or in Google Firebase (Firestore) in an EU location. Apart from the sign-in screen and the bot check, your browser only ever talks to our server.'),
      plain('A public nickname is checked before it is shown: by our rules and, when it is switched on, by OpenAI’s ChatGPT. Only the nickname is sent, and the check keeps nothing.'),
      plain('From Beta on, each day’s fingerprint number and the DAO members list are also written on a Cosmos blockchain. A blockchain never forgets: after you leave the DAO, its history still shows that your address was a member.'),
      plain('The testnet service receives your public wallet address. The transfer is public and permanent.'),
      plain('The game keeps coded account, wallet and transfer references with your answer count until the day ends in UTC.'),
      plain('Your inbox stays on this device. When you write to Pip, the game can send your question and recent accepted messages from this open chat to OpenAI for an answer, review and suggested question. The game server keeps no transcript.'),
      plain('A prepared question gets the same answer without an OpenAI call. Pip can keep the public English questions and answers in a separate EU Firebase database. It receives no visitor messages, names or identifiers.'),
      plain('For comments on shared results, Pip can send your prediction, board statistics and language to OpenAI.'),
      plain('Players appear on the board under a made-up name, unless they chose a public profile.'),
      plain('If you report a world or a nickname, we keep what you reported, your reason, your own words and the date. Never your name or your network address: only a code made from the address with a key that is thrown away at midnight, so that one person counts once. Decided reports are erased after six months; the decision itself is kept.'),
      plain('Only share DAO membership if you want to. The forum keeps posts and IP addresses for moderation. Wiki edits stay public under your wiki alias. Each site has its own privacy notice.'),
      plain('You can erase a player and all of their games at any time under Players.'),
    ];
    // Who else handles data for the game (processors and other companies), and for how long anything is kept.
    const others = [
      plain('The game keeps its records on Hostinger or in an EU Firestore database. Authentication is a separate Google service.'),
      plain('Google handles optional Google and Firebase sign-ins. Its sign-in services see your network address and browser. Firebase can send a signed proof containing contact details to the game. The game keeps a coded identifier. The Firebase SDK may store technical information and dates in the browser. Phone sign-in also uses reCAPTCHA and Google keeps the number for abuse prevention.'),
      plain('Cloudflare, for the Turnstile bot check a new player takes: it sees your network address and browser while it checks.'),
      plain('OpenAI, when it is switched on: it writes Pip’s replies, checks nicknames that will be shown, and answers your chat with Pip the Bot. It receives only what is listed above. For each call we count what it cost, never what was said, so that the money for it never runs over. OpenAI is in the United States; the transfer rests on its data processing terms with the EU’s standard contractual clauses.'),
      plain('The forum’s e-mail provider, once the forum opens: it sends the forum’s e-mails to the people who run it. Members who sign in with their game account have no real e-mail address on the forum, so it receives none of theirs.'),
    ];
    const kept = [
      plain('Shared games and your account: until you erase them. Sign-in sessions: 30 days. Copies of the database: 14 days.'),
      plain('Reports: six months after the decision. Request counts and the key for reports: in memory only, for a minute or a day.'),
      plain('Everything on your device stays until you erase it there.'),
    ];
    const rights = [
      plain('You may ask what we keep about you, have it corrected or erased, take it with you, and object to how it is used. Erase a player under Players, or write to us.'),
      plain('Why we keep it: to run the game you chose to play and share, and, for reports, because the law asks us to act on them.'),
      plain('You may also complain to the Czech data protection authority, ÚOOÚ (Úřad pro ochranu osobních údajů, uoou.gov.cz).'),
    ];
    // Reports sent from this device: their numbers stay here, and the server says what was decided when asked.
    const receipts = store.reports();
    const verdicts = el('ul', { class: 'plain report-receipts' }, receipts.slice(0, 10).map((r) => el('li', { 'data-ref': r.ref, text: `${r.ref} · ${r.kind === 'world' ? t('a world') : t('a nickname')} · ${r.at.slice(0, 10)}` })));
    /** @type {Record<string, () => string>} */
    const said = { open: () => t('waiting to be looked at'), kept: () => t('looked at: it stays'), removed: () => t('looked at: it was removed') };
    const ask = receipts.length ? button(t('What was decided?'), async () => {
      /** @type {HTMLButtonElement} */ (ask).disabled = true;
      for (const li of /** @type {HTMLElement[]} */ ([...verdicts.children])) {
        const r = receipts.find((x) => x.ref === li.dataset.ref);
        if (!r) continue;
        let verdict = '';
        try { verdict = said[(await api.reportStatus(r.ref)).status](); } catch (error) { verdict = /** @type {import('./api.js').ApiError} */ (error).status === 404 ? t('no longer on record') : t('cannot be asked right now'); }
        li.textContent = `${r.ref} · ${r.kind === 'world' ? t('a world') : t('a nickname')} · ${r.at.slice(0, 10)}: ${verdict}`;
      }
      /** @type {HTMLButtonElement} */ (ask).disabled = false;
    }) : null;
    const licence = [
      plain('The whole game is open source. Anyone can read how it works.'),
      plain('You may play it, copy it, change it and share it.'),
      plain('You may do all of that under any open-source licence you choose, as long as the Open Source Initiative has approved it.'),
      plain('If you choose none, the GNU Affero General Public License, version 3, applies.'),
    ];
    /** @param {string[]} points */
    const list = (points) => el('ul', { class: 'plain' }, points.map((p) => el('li', { text: p })));
    return column([
      kicker(t('About')), el('h1', { text: plain('What we keep, and what we never see') }),
      el('div', { class: 'actions' }, [link(t('The little book'), '#manual', 'primary'), link(t('Roadmap'), '#roadmap')]),
      list(privacy.slice(0, 3)), removeLogin,
      // Who answers for the data, and where to write (the GDPR's Art. 13): one setting, PRIVACY_CONTACT in config.js.
      el('p', { class: 'privacy-contact' }, [plain('{controller} makes this game and answers for your data (the controller). Write to', { controller: PRIVACY_CONTACT.controller }) + ' ',
        el('a', { href: `mailto:${PRIVACY_CONTACT.email}`, text: PRIVACY_CONTACT.email }), ' ' + plain('about your data, your rights, or a report.')]),
      el('details', { class: 'more' }, [el('summary', { text: plain('Everything we keep, in full') }), list(privacy.slice(3)),
        el('h3', { text: plain('Who else is involved') }), list(others),
        el('h3', { text: plain('How long it is kept') }), list(kept),
        el('h3', { text: plain('Your rights') }), list(rights)]),
      receipts.length ? el('h2', { class: 'section small', text: t('Reports sent from this device') }) : null,
      receipts.length ? verdicts : null,
      ask ? el('div', { class: 'actions' }, ask) : null,
      el('h2', { id: 'licence', class: 'section', text: plain('Open source, as open as it gets') }),
      kicker(plain('Licence · first draft')), list(licence),
      el('p', { class: 'soft', text: plain('We call this the AI GPL. It is a first draft and has not been checked by a lawyer.') }),
      el('div', { class: 'actions' }, [
        el('a', { class: 'btn primary', href: REPO_URL, target: '_blank', rel: 'noopener', text: plain('See the code') }),
        el('a', { class: 'btn', href: REPO_URL + '/blob/main/LICENSING.md', target: '_blank', rel: 'noopener', text: plain('Read the full licence') }),
        link(t('Credits'), '#credits'),
      ]),
    ], 'narrow');
  },
};

// ---------- the DAO ----------
// A public list of wallet players who chose to join. The wallet signs a plain message: no funds move, no key leaves the wallet.
// Shown only for a player with a wallet.
/** @param {Player & { wallet: string }} me */
function daoPanel(me) {
  const status = el('p', { class: 'soft', role: 'status' });
  const box = el('div', { class: 'dao' }, [el('h3', { text: t('The Violet Night DAO') }), status]);
  const { wallet, walletApp, session } = me;
  const canSign = !!walletApp && !me.walletCustom && availableWallets().some(w => w.id === walletApp);
  const current = () => box.isConnected && store.list().includes(me) && unlockedPlayer() === me && !youngDoor &&
    me.wallet === wallet && me.walletApp === walletApp && me.session === session && reusableSession(me);
  let busy = false;
  /** @param {'join' | 'leave'} action */
  const act = async (action) => {
    if (!canSign || busy || !session || !current()) return;
    busy = true;
    status.textContent = t('Waiting for your wallet…');
    try {
      // DAO membership always uses the generated handle, independently of gallery consent.
      const challenge = await api.daoChallenge(wallet, action, session);
      if (!current()) return;
      const body = { nonce: challenge.nonce, ...(await signMessage(walletApp, wallet, challenge.message)) };
      if (!current()) return;
      const joined = action === 'join' ? await api.daoJoin(wallet, body, session) : null;
      if (action === 'leave') await api.daoLeave(wallet, body, session);
      if (!current() || (joined && joined.address !== wallet)) return;
      me.dao = joined; me.linkWallet = false;
      store.save(); show();
    } catch (error) { if (current() && !expiredLogin(me, session, error)) status.textContent = t('The wallet did not sign. Nothing changed.'); }
    finally { busy = false; }
  };
  const show = () => {
    box.querySelectorAll('.actions, .dao-member').forEach((n) => n.remove());
    if (me.dao) {
      status.textContent = '';
      box.append(el('p', { class: 'dao-member', text: t('You are a member as {name}, since {date}.', { name: safeNickname(me.dao.name) || safeNickname(me.dao.handle) || t('Player'), date: me.dao.joinedAt.slice(0, 10) }) }),
        ...(canSign ? [el('div', { class: 'actions' }, button(t('Leave the DAO'), () => act('leave'), 'clay'))] : []));
      return;
    }
    status.textContent = canSign ? t('Join to appear on the DAO members list with your public address and a made-up name. Your wallet signs a message: it costs nothing and moves no funds. You can leave at any time.')
      : t('To join the DAO, connect the wallet app that holds this address.');
    if (canSign) box.append(el('div', { class: 'actions' }, button(t('Join the DAO'), () => act('join'), 'primary')));
  };
  show();
  box.append(daoBook());
  // Where the members list lives: on our server in Alpha; on a Cosmos chain from Beta on, where history is kept for ever.
  const where = el('p', { class: 'soft small chain-note' });
  box.append(where);
  api.chainStatus().then((c) => {
    if (c.enabled && c.contract) where.textContent = t('Members are also written to {chain}, a Cosmos blockchain. A blockchain never forgets: after you leave, its history still shows that you were a member.', { chain: /** @type {string} */ (c.chainId) });
    else where.replaceChildren(t('We are in {m}: the members list lives on our server. In Beta it moves to a Cosmos testnet.', { m: c.milestone === 'alpha' ? 'Alpha' : c.milestone }) + ' ', el('a', { href: '#roadmap', text: t('See the road') }));
  }).catch(() => {});
  // The server knows best: the profile may have been removed from another device.
  const previous = me.dao;
  if (previous && previous.address === wallet) queueMicrotask(() => {
    if (!current() || busy || me.dao !== previous) return;
    api.daoProfile(wallet).then(p => {
      if (!current() || busy || me.dao !== previous || p.address !== wallet) return;
      me.dao = p; store.save(); show();
    }).catch(e => {
      if (!current() || busy || me.dao !== previous || expiredLogin(me, session, e)) return;
      if (e.status === 404) {
        me.dao = null; me.linkWallet = false; store.save(); show();
      }
    });
  });
  return box;
}

// The Founder's fundraiser wallets, one for each major chain, for adults on the Donate page: public addresses only,
// made offline (tools/wallets/wallets.py), each with a proof of control the server has checked, and published only when
// the file's SHA-256 is WALLETS_SHA256 in public/config.js, in the repository (/api/dao/wallets).
const COPY_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2.6" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="M16 5.5V5a1.5 1.5 0 0 0-1.5-1.5H5A1.5 1.5 0 0 0 3.5 5v9.5A1.5 1.5 0 0 0 5 16h.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>';
const CHAIN_NAMES = /** @type {Record<string, string>} */ ({ cosmos: 'Cosmos', ethereum: 'Ethereum', bnb: 'BNB Chain', solana: 'Solana', bitcoin: 'Bitcoin', tron: 'Tron' });
/** @param {() => HTMLElement} otherwise shown until the wallets are published */
function fundraiserWallets(otherwise) {
  const box = el('div', { class: 'fundraiser' }, otherwise());
  fetch(`${API_URL}/dao/wallets`).then((r) => (r.ok ? r.json() : null)).then((/** @type {unknown} */ data) => {
    const list = data && typeof data === 'object' && Array.isArray(/** @type {{ wallets?: unknown }} */ (data).wallets) ? /** @type {{ wallets: Record<string, unknown>[] }} */ (data).wallets : [];
    const mine = list.filter((w) => w.vault === 'founder' && w.role === 'fundraiser' && typeof w.address === 'string' && typeof w.chain === 'string' && Object.hasOwn(CHAIN_NAMES, w.chain));
    if (!mine.length) return;
    box.replaceChildren(el('p', { class: 'hint', text: t('Your crypto wallet, your funds, your fun.') }),
      el('ul', { class: 'wallet-list' }, mine.map((w) => {
        const address = /** @type {string} */ (w.address);
        const chain = CHAIN_NAMES[/** @type {string} */ (w.chain)];
        const copy = el('button', { class: 'wallet-copy', type: 'button', title: t('Copy address'), 'aria-label': `${t('Copy address')}: ${chain}`, html: COPY_ICON });
        copy.onclick = () => { navigator.clipboard.writeText(address).then(() => { copy.innerHTML = ARROW_ICON.check; copy.classList.add('done'); }, () => {}); };
        return el('li', {}, [el('strong', { text: chain }), copy, el('code', { class: 'wallet-address', text: address })]);
      })));
  }).catch(() => {});
  return box;
}

// The book of the DAO (scripts/dao-book.mjs): the Charter, the dukát and the chain in one PDF, for every member.
// public/dao/editions.json lists every edition, newest first. A device that saw an older edition says a new one is out.
function daoBook() {
  const box = el('div', { class: 'dao-book' });
  fetch('dao/editions.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null)).then((/** @type {unknown} */ list) => {
    const editions = list && typeof list === 'object' && Array.isArray(/** @type {{ editions?: unknown }} */ (list).editions) ? /** @type {{ editions: unknown[] }} */ (list).editions : [];
    const latest = /** @type {{ edition?: unknown, file?: unknown } | undefined} */ (editions[0]);
    if (!latest || typeof latest.edition !== 'string' || !/^[0-9a-f]{12}$/.test(latest.edition) || typeof latest.file !== 'string' || !/^the-dao-book-[0-9a-f]{12}\.pdf$/.test(latest.file)) return;
    const edition = latest.edition, seen = store.bookEdition();
    if (!seen) store.setBookEdition(edition); // the first time: this is the edition the device knows
    const badge = seen && seen !== edition ? el('span', { class: 'pick-tag', text: t('New edition') }) : null;
    box.replaceChildren(el('h4', { text: t('The book of the Game of Life DAO') }),
      el('p', { class: 'soft', text: t('The Charter, the dukát and the chain in one book. It will change: once every seat of the Senate is filled, one for each field of work and art, the Assembly votes on each new edition, and it is announced here.') }),
      el('div', { class: 'actions' }, [el('a', { class: 'btn', href: `dao/${latest.file}`, target: '_blank', rel: 'noopener', onclick: () => { store.setBookEdition(edition); if (badge) badge.remove(); },
        text: t('Read the book (PDF, edition {edition})', { edition }) }), el('a', { class: 'btn', href: store.slow() ? 'books.html?slow=1#dao' : 'books.html#dao', text: t('Get it as an NFT') }), badge]));
  }).catch(() => {});
  return box;
}

// ---------- fair play ----------
// Anyone can check a game: its fingerprint is recomputed here, the game is replayed here, and the fingerprint is followed
// up the day's Merkle tree to the root the server publishes (and the DAO chain can anchor). Returns the ledger entry, or false.
/** @param {Uint8Array} bytes */
const hex = (bytes) => [...bytes].map((x) => x.toString(16).padStart(2, '0')).join('');
/** @param {string} h */
const fromHex = (h) => Uint8Array.from(/** @type {RegExpMatchArray} */ (h.match(/../g)), (x) => parseInt(x, 16));
/** @param {Uint8Array<ArrayBuffer>} bytes */
const sha256 = async (bytes) => new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
// Replays a game exactly as it was played, following a continued world back to the first one.
// Returns the finished run when the fingerprint and the outcome match, otherwise null.
/** @param {Mosaic} m @param {number} [depth] @returns {Promise<World | null>} */
async function replayChecked(m, depth = 0) {
  if (depth > MAX_LEVEL) return null;
  const lines = m.level ? ['violent-night/game/v2', m.id, m.parent, m.level, m.small, m.big, m.guess, m.alive ? 1 : 0, m.generations, m.createdAt]
    : ['violent-night/game/v1', m.id, m.small, m.big, m.guess, m.alive ? 1 : 0, m.generations, m.createdAt];
  if (hex(await sha256(new TextEncoder().encode(lines.join('\n')))) !== m.proof) return null;
  let start;
  if (m.level) {
    const parent = await api.getMosaic(/** @type {string} */ (m.parent)), parentRun = await replayChecked(parent, depth + 1);
    if (!parentRun || endState(parentRun) !== parent.end) return null;
    start = placeContinued(parentRun.board, fromDigits(/** @type {string} */ (m.small)), fromDigits(/** @type {string} */ (m.big)), m.level, colorOf(m.team));
  } else start = place(fromDigits(/** @type {string} */ (m.small)), fromDigits(/** @type {string} */ (m.big)), colorOf(m.team));
  const level = levelOf(m), size = sizes(level).board, cap = replayCap(level, m.generations);
  const run = createWorld(start, size, cap).finish();
  return run.alive === m.alive && run.gen === m.generations && ((m.guess === 'lives') === run.alive) === m.right ? run : null;
}
/** @param {Mosaic} m @returns {Promise<import('./api.js').LedgerProof | false>} */
async function checkGame(m) {
  if (!(await replayChecked(m))) return false;
  const entry = await api.ledgerProof(m.id);
  let node = await sha256(Uint8Array.from([0, ...fromHex(/** @type {string} */ (m.proof))]));
  for (const step_ of entry.path) node = await sha256(Uint8Array.from([1, ...(step_.side === 'left' ? [...fromHex(step_.hash), ...node] : [...node, ...fromHex(step_.hash)])]));
  return hex(node) === entry.root ? entry : false;
}
// The play button in a gallery game: runs the game from its start on the detail board, and pauses it.
/** @param {BoardView} view @param {Uint8Array | null} grid @param {number} size @param {number} level @param {number} [generations] */
function galleryPlayer(view, grid, size, level, generations) {
  clearInterval(galleryTimer);
  if (!grid) return setPlayer(null);
  /** @type {World | null} */
  let run = null, playing = false;
  const cap = replayCap(level, generations);
  setPlayer({
    playing: () => playing,
    play: () => {
      if (!run || run.done) run = createWorld(Uint8Array.from(grid), size, cap);
      playing = true;
      clearInterval(galleryTimer);
      galleryTimer = setInterval(() => { /** @type {World} */ (run).tick(); view.show(/** @type {World} */ (run).board); if (/** @type {World} */ (run).done) { clearInterval(galleryTimer); playing = false; drawFab(); } }, (1000 / (SPEED << level)) * slowFactor());
    },
    pause: () => { playing = false; clearInterval(galleryTimer); },
  });
}
// ---------- worlds, wherever they are kept ----------
// A game's level, kept inside what the game knows (0 to MAX_LEVEL) whatever a server or a damaged save says.
/** @param {{ level?: unknown }} g */
const levelOf = (g) => Math.min(MAX_LEVEL, Math.max(0, Number(g.level) | 0));
// Local boards belong to the unlocked player, including the offline leaderboard and duels.
function unlockedPlayer() {
  const me = store.current();
  return me?.pin && isAdult(me) ? me : null;
}
/** @param {string} id @returns {GameRecord | null} */
const deviceGame = (id) => unlockedPlayer()?.games.find(g => g.id === id) || null;
// Where a game started: its drawings, and for a continued world, the world it grew from as it ended.
/** @param {Mosaic} g @param {number} [depth] @param {boolean} [deviceOnly] @returns {Promise<Uint8Array | null>} */
async function startOf(g, depth = 0, deviceOnly = false) {
  if (!g.small) return null;
  if (!g.level) return place(fromDigits(g.small), fromDigits(/** @type {string} */ (g.big)), colorOf(g.team));
  if (!g.parent) return null;
  // Never look up a missing private parent on the server, including after history rolls over.
  const online = !deviceOnly && (g.parentPublic === true || g.shared === true || !!g.createdAt);
  const saved = g.createdAt ? null : deviceGame(g.parent);
  const parent = saved || (online ? await api.getMosaic(g.parent) : null);
  const end = parent?.id === g.parent ? await endOf(parent, depth + 1, deviceOnly) : null;
  return end ? placeContinued(fromDigits(end), fromDigits(g.small), fromDigits(/** @type {string} */ (g.big)), g.level, colorOf(g.team)) : null;
}
// How a world ended, cell by cell. The server keeps that for shared games; a game kept on this device is played again here.
/** @param {Mosaic} g @param {number} [depth] @param {boolean} [deviceOnly] @returns {Promise<string | null>} */
async function endOf(g, depth = 0, deviceOnly = false) {
  if (g.end) return g.end;
  if (depth > MAX_LEVEL) return null;
  const start = await startOf(g, depth, deviceOnly);
  if (!start) return null;
  const level = levelOf(g), size = sizes(level).board, cap = replayCap(level, g.generations);
  return endState(createWorld(start, size, cap).finish());
}
// Start growing a world: how it ended is looked up (or played again here), then a game begins on a board twice as wide.
/** @param {Mosaic} g @param {HTMLElement} source */
async function growWorld(g, source) {
  const me = unlockedPlayer(), local = g.at ? deviceGame(g.id) : null;
  if (g.at && !local) return false;
  if ((g.level || 0) >= MAX_LEVEL) return false;
  let full = g, end = /** @type {string | null} */ (null);
  try { if (!g.end && !local) full = await api.getMosaic(g.id); } catch { return false; }
  if (full.id !== g.id || full.preview || levelOf(full) !== levelOf(g)) return false;
  try { end = await endOf(full); } catch { end = null; }
  if (!end || !source.isConnected || me !== unlockedPlayer()) return false;
  const owner = local ? me : null;
  continueWorld({ id: full.id, isPublic: local ? local.shared === true : !g.at, end, level: full.level || 0, size: full.size || N, team: full.team, name: safeNickname(full.name) || (owner && playerLabel(owner)) || null });
  return true;
}

// ---------- Pip's twelve stations: the sticker book ----------
// The worlds measured for the book in this visit (player and world), so each world is played again at most once.
/** @type {Set<string>} */
const measured = new Set();
// Measures the player's worlds on this device that the book has not seen yet, one at a time so the page stays quick,
// and puts their stickers in. Games against a human are left out: someone else drew those boards.
/** @param {Player} me @param {() => void} repaint */
async function fillBook(me, repaint) {
  for (const g of me.games.filter((x) => !x.versus && !measured.has(`${me.id}:${x.id}`))) {
    measured.add(`${me.id}:${g.id}`);
    await new Promise((resolve) => setTimeout(resolve, 0));
    if (store.current() !== me) return;
    /** @type {Uint8Array | null} */
    let start = null;
    try { start = await startOf(g); } catch { start = null; }
    if (!start) continue;
    const level = levelOf(g), size = sizes(level).board, cap = replayCap(level, g.generations);
    let facts = null;
    try { facts = worldFacts(createWorld(start, size, cap).finish(), start); } catch { facts = null; }
    me.stickers = me.stickers || {};
    if (facts && addToBook(me.stickers, g.id, stationsMet(facts, g)).length) { store.save(); repaint(); }
  }
}
/** A station as a few words: its animal, with its picture. @param {string} id */
const stationName = (id) => { const st = STATIONS.find((x) => x.id === id); return st ? `${st.emoji} ${stationWords(id).animal}` : id; };

// ---------- reports: notice and action ----------
// Anyone may report a world from the gallery or a nickname shown to others (the EU's Digital Services Act, Art. 16). A
// card over the page asks what, why, and a few words if wanted, and for the sender's word that they report in good
// faith. The server answers with a receipt number. Nothing about the sender is asked for or kept; the number stays on
// this device, so its sender can ask on the About page what was decided.
/** @type {HTMLElement | null} */
let reportSheet = null;
/** @type {HTMLElement | null} */
let reportFrom = null; // the button that opened the card: the keyboard goes back there
let reportRelease = () => {}; // brings the page back within reach when the card closes
/** @returns {Record<string, [string, string]>} each reason's name and one line */
const REPORT_WORDS = () => ({
  illegal: [t('Illegal'), t('It breaks the law.')],
  hateful: [t('Hateful'), t('It attacks people for who they are.')],
  sexual: [t('Sexual'), t('It is sexual, or not fit for a game.')],
  'personal-data': [t('Personal data'), t('It shows someone’s name, address, phone or face.')],
  spam: [t('Spam'), t('Adverts, links, or the same thing again and again.')],
  other: [t('Something else'), t('Say what in a few words.')],
});
/**
 * @param {{ world?: string, name?: string | null, handle?: string }} what world: a gallery game's ID, and the nickname it
 *   shows (name), if any; handle: a nickname as the leaderboard shows it
 */
function openReport(what) {
  closeReport(false);
  reportFrom = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  /** @type {('world' | 'name')[]} */
  const kinds = [...(what.world ? /** @type {const} */ (['world']) : []), ...(what.name || what.handle ? /** @type {const} */ (['name']) : [])];
  let kind = kinds[0], reason = '';
  const email = PRIVACY_CONTACT.email;
  const status = el('p', { class: 'error', role: 'alert' });
  const nameShown = what.name || what.handle || '';
  /** @param {string} group @param {string} value @param {Child | Child[]} label @param {boolean} checked @param {() => void} onchange */
  const choice = (group, value, label, checked, onchange) => el('label', { class: 'report-choice' }, [el('input', { type: 'radio', name: group, value, checked, onchange }), el('span', {}, label)]);
  const about = kinds.length > 1
    ? el('fieldset', { class: 'report-group' }, [el('legend', { text: t('What do you report?') }),
      choice('report-what', 'world', t('The world {id}', { id: /** @type {string} */ (what.world) }), true, () => { kind = 'world'; }),
      choice('report-what', 'name', t('The nickname “{name}”', { name: nameShown }), false, () => { kind = 'name'; })])
    : el('p', { class: 'report-about', text: kind === 'world' ? t('The world {id}', { id: /** @type {string} */ (what.world) }) : t('The nickname “{name}”', { name: nameShown }) });
  const words = REPORT_WORDS();
  const reasons = el('fieldset', { class: 'report-group' }, [el('legend', { text: t('Why?') }),
    ...REPORT_REASONS.map((r) => choice('report-reason', r, [el('b', { text: words[r][0] }), el('small', { text: words[r][1] })], false, () => { reason = r; status.textContent = ''; }))]);
  const note = /** @type {HTMLTextAreaElement} */ (el('textarea', { id: 'report-note', rows: 3, maxlength: REPORT_NOTE_MAX, 'aria-describedby': 'report-count' }));
  const counter = el('small', { id: 'report-count', class: 'report-count', text: t('{n} of {max} characters', { n: 0, max: REPORT_NOTE_MAX }) });
  note.addEventListener('input', () => { counter.textContent = t('{n} of {max} characters', { n: [...note.value].length, max: REPORT_NOTE_MAX }); });
  const faith = /** @type {HTMLInputElement} */ (el('input', { type: 'checkbox', id: 'report-faith' }));
  /** @param {import('./api.js').ReportReceipt} receipt */
  const thanks = (receipt) => {
    const done = button(t('Done'), () => closeReport(true), 'primary');
    card.replaceChildren(
      el('h2', { id: 'report-title', text: t('Thank you') }),
      el('p', { role: 'status', text: t('Your report {ref} has arrived.', { ref: receipt.ref }) }),
      el('p', { class: 'soft', text: t('We look at every report. When three different people report the same thing, it is hidden until we have looked. The About page shows what was decided.') }),
      el('p', { class: 'soft small', text: t('For an answer by e-mail, write to {email} with your report number.', { email }) }),
      el('div', { class: 'actions' }, done));
    done.focus();
  };
  const send = /** @type {HTMLButtonElement} */ (button(t('Send the report'), async () => {
    if (!reason) { status.className = 'error'; status.textContent = t('Choose a reason.'); /** @type {HTMLElement} */ (reasons.querySelector('input')).focus(); return; }
    if (!faith.checked) { status.className = 'error'; status.textContent = t('Tick the box to say you report in good faith.'); faith.focus(); return; }
    send.disabled = true; status.className = 'progress'; status.textContent = t('Sending…');
    const words_ = note.value.trim();
    try {
      const receipt = await api.report({ kind, ...(kind === 'name' && what.handle && !what.world ? { handle: what.handle } : { id: what.world }), reason, ...(words_ ? { note: words_ } : {}), goodFaith: true });
      store.addReport({ ref: receipt.ref, at: receipt.receivedAt, kind });
      thanks(receipt);
    } catch (error) {
      const code = /** @type {import('./api.js').ApiError} */ (error).status;
      send.disabled = false; status.className = 'error';
      status.textContent = code === 429 ? t('Many reports came from here today. Try again tomorrow.') : code === 404 || code === 451 ? t('This is no longer shown, so there is nothing to report.')
        : t('The report could not be sent. Try again later, or write to {email}.', { email });
    }
  }, 'primary'));
  send.setAttribute('data-tip', t(handbookText('world.report')));
  const card = el('section', { class: 'card report-card' }, [
    el('h2', { id: 'report-title', text: t('Report') }),
    el('p', { class: 'soft', text: t('Tell us when a world or a nickname breaks the law or the rules of the game.') }),
    about, reasons,
    el('label', { for: 'report-note', text: t('In your own words, if you like') }), note, counter,
    el('label', { class: 'check' }, [faith, el('span', { text: t('I report this in good faith: as far as I know, what I say is true.') })]),
    el('p', { class: 'soft small', text: t('We keep what you report, the reason and your words. Not your name, and not your address.') }),
    status,
    el('div', { class: 'actions' }, [send, button(t('Cancel'), () => closeReport(true), 'clay')]),
  ]);
  // Over the page, which goes out of reach meanwhile: a tap beside the card, Escape and Cancel all close it.
  const veil = el('div', { class: 'report-veil', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'report-title',
    onkeydown: (e) => { if (/** @type {KeyboardEvent} */ (e).key === 'Escape') closeReport(true); },
    onclick: (e) => { if (e.target === veil) closeReport(true); } }, card);
  reportSheet = veil;
  document.body.append(veil);
  reportRelease = setAside(veil, $('announce'));
  /** @type {HTMLElement} */ (card.querySelector('input')).focus();
}
/** @param {boolean} returnFocus */
function closeReport(returnFocus) {
  if (!reportSheet) return;
  reportSheet.remove(); reportSheet = null;
  reportRelease(); reportRelease = () => {};
  if (returnFocus && reportFrom && reportFrom.isConnected) reportFrom.focus();
  reportFrom = null;
}

// ---------- the gallery's pictures can play ----------
// A round button sits in front of every picture. Press it and that world plays from its start, right in the picture;
// press again to pause. One world plays at a time, and when it ends the mosaic comes back. Tapping the picture
// itself opens the game, as before.
let tileTimer = /** @type {Timer | undefined} */ (undefined), tileStop = /** @type {(() => void) | null} */ (null);
const TILE_ICON = {
  play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z"/></svg>',
  pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1.5"/><rect x="14" y="5" width="4" height="14" rx="1.5"/></svg>',
};
/** @param {HTMLCanvasElement} canvas @param {Uint8Array} board @param {number} size */
function paintWorld(canvas, board, size) {
  if (canvas.width !== size) canvas.width = canvas.height = size;
  const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d')), colors = WORLD_COLORS();
  ctx.fillStyle = WIN[0]; ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < board.length; i++) if (board[i]) { ctx.fillStyle = colors[board[i]] || colors[3]; ctx.fillRect(i % size, Math.floor(i / size), 1, 1); }
}
/** @param {Mosaic} m @param {(m: Mosaic) => unknown} open */
function galleryTile(m, open) {
  const canvas = mosaicCanvas(m.levels, m.right, ''), level = levelOf(m), size = sizes(level).board, cap = replayCap(level, m.generations);
  /** @type {World | null} */
  let run = null, playing = false;
  const toggle = /** @type {HTMLButtonElement} */ (el('button', { class: 'tile-play', type: 'button', 'data-tip': t(handbookText('tile.play')) }));
  const paint = () => { toggle.innerHTML = TILE_ICON[playing ? 'pause' : 'play']; toggle.setAttribute('aria-label', `${playing ? t('Pause') : t('Play')}: ${m.id}`); toggle.classList.toggle('playing', playing); };
  const pause = () => { playing = false; clearInterval(tileTimer); if (tileStop === pause) tileStop = null; paint(); };
  const play = async () => {
    if (tileStop) tileStop(); // one world at a time
    playing = true; tileStop = pause; paint();
    if (!run || run.done) {
      let start = null;
      try { start = await startOf(m, 0, !!m.at); } catch { start = null; }
      if (!playing || tileStop !== pause || !toggle.isConnected) return;
      if (!start) { pause(); toggle.disabled = true; return; } // nothing to play from: the picture stays a picture
      run = createWorld(start, size, cap);
    }
    paintWorld(canvas, run.board, size);
    clearInterval(tileTimer);
    tileTimer = setInterval(() => { /** @type {World} */ (run).tick(); if (/** @type {World} */ (run).done) { pause(); paintLevels(canvas, m.levels, m.right); } else paintWorld(canvas, /** @type {World} */ (run).board, size); }, (1000 / (SPEED << level)) * slowFactor());
  };
  toggle.onclick = () => { buzz(10); if (playing) pause(); else play(); };
  paint();
  if (!m.small) toggle.hidden = true; // very old games kept no drawings
  return el('div', { class: 'tile tile-wrap' + (m.crypto ? ' crypto' : '') }, [
    el('button', { class: 'tile-open', type: 'button', onclick: () => open(m), 'data-tip': t(handbookText('tile.open')),
      'aria-label': `${t('Game')} ${m.id}, ${outcomeLabel(m)}${m.name ? ', ' + m.name : ''}${m.crypto ? ', ' + t('Crypto profile') : ''}` },
      [canvas, el('span', { class: 'gallery-caption' }, [
        m.name ? el('bdi', { text: m.name }) : null,
        el('bdi', { class: 'tile-id', dir: 'ltr', text: m.id }),
      ])]),
    toggle]);
}
// Worlds to grow, in one list: the games on this device first, then the world's gallery. The picture is the mosaic of
// how a world went; choosing it starts a game on a board twice as wide, with that world in one corner.
function pickWorld() {
  /** @param {Mosaic} g */
  const growable = (g) => (g.preview || (g.small && g.big)) && g.levels && !g.versus && (g.level || 0) < MAX_LEVEL;
  const note = el('p', { class: 'progress', role: 'status', text: t('Loading the gallery…') });
  const grid = el('div', { class: 'gallery' }), seen = new Set();
  /** @param {Mosaic} g @param {string} from @param {string} face */
  const tile = (g, from, face) => {
    const size = sizes(g.level || 0).board, growth = `${size} → ${size * 2}`;
    return el('button', { class: 'tile', type: 'button', 'aria-label': `${from} ${g.id}, ${growth}`, onclick: async (e) => {
      const pressed = /** @type {HTMLButtonElement} */ (e.currentTarget); pressed.disabled = true;
      if (!(await growWorld(g, pressed))) { pressed.disabled = false; note.className = 'soft'; note.textContent = t('The check could not run right now. Try again later.'); }
    } }, [mosaicCanvas(g.levels, g.right, ''), whose(from, face), el('span', { class: 'tile-id', text: growth })]);
  };
  /** @param {Mosaic[]} games @param {(g: Mosaic) => string} from @param {string} face */
  const add = (games, from, face) => games.filter((g) => growable(g) && !seen.has(g.id) && seen.add(g.id)).slice(0, 24).forEach((g) => grid.append(tile(g, from(g), face)));
  const p = unlockedPlayer();
  if (p) add(p.games, () => playerLabel(p), faceOf(p));
  const settle = () => { note.className = 'soft'; note.textContent = grid.children.length ? '' : t('No boards here yet.'); };
  api.listMosaics().then(({ mosaics }) => { add(mosaics, (g) => g.name || t('The world'), 'earth'); settle(); }).catch(settle);
  setHud(arrow('prev', t('Back'), () => screen('opponent'), { where: t('Who do you play against?') }));
  return column([roundHead(stepper(0, t('A bigger world'))), el('h1', { text: t('Choose a board') }), el('p', { class: 'soft', text: t('Continue a finished world. The board becomes twice as wide.') }), note, grid]);
}

// Whose board it is: a small face (a robot for Beep, the planet for the world's gallery) and a name.
/** @param {string} from @param {string} [face] */
const whose = (from, face = 'human') => el('span', { class: 'tile-who' }, [el('span', { html: sketch(face) }), el('span', { text: from })]);

// ---------- playing against a human ----------
// The other player's prophecy is already on record; the board decides between the two.
/** @param {LastGame} last */
function duel(last) {
  const theirs = /** @type {Versus} */ (game.versus).guess === (/** @type {World} */ (game.run).alive ? 'lives' : 'dies');
  if (last.right && !theirs) return { won: true, text: t('You beat them.') };
  if (!last.right && theirs) return { won: false, text: t('They beat you.') };
  return { won: null, text: last.right ? t('A draw: you were both right.') : t('A draw: you were both wrong.') };
}
/** @param {string} small @param {string} big @param {string} label */
function startCanvas(small, big, label) {
  const canvas = /** @type {HTMLCanvasElement} */ (el('canvas', { width: N, height: N, role: 'img', 'aria-label': label }));
  const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d')), grid = place(Uint8Array.from(small, Number), Uint8Array.from(big, Number));
  for (let i = 0; i < N * N; i++) { ctx.fillStyle = grid[i] ? '#1F5FA8' : '#EFE6D2'; ctx.fillRect(i % N, Math.floor(i / N), 1, 1); }
  return canvas;
}
// Alternates two lists, so the chooser never shows one side on its own first: a human board, then a Beep board, and so on.
/** @param {HTMLElement[]} human @param {HTMLElement[]} ai */
function mixBoards(human, ai) {
  /** @type {HTMLElement[]} */
  const out = [];
  for (let i = 0; i < Math.max(human.length, ai.length); i++) {
    if (i < human.length) out.push(human[i]);
    if (i < ai.length) out.push(ai[i]);
  }
  return out;
}
// The alignment of a record: good (green) when most games are won, evil (red) when most are lost, and neutral (orange, the smiley)
// in between or before there are enough games to tell.
/** @param {number} wins @param {number} games */
function alignment(wins, games) {
  if (!games || games < 3) return 'neutral';
  const share = wins / games;
  return share >= 0.55 ? 'good' : share <= 0.45 ? 'evil' : 'neutral';
}
// Boards to take on, in one mixed list: the family's own world, friends on this device, the player's own games,
// the world's gallery, and the boards Beep drew. Only the starting drawings are shown, never how the game ended.
/** @typedef {{ id: string, small?: string, big?: string, guess?: Guess | null, versus?: boolean, level?: number, generations?: number }} BoardGame a game whose drawings can be played again */
function pickBoard() {
  const me = /** @type {Player} */ (store.current()); // a round is played only by a player
  /** @param {BoardGame} g */
  const usable = (g) => g.small && g.big && !g.versus && !g.level;
  /** @param {BoardGame} g @param {string} from @param {string} face */
  const tile = (g, from, face) => el('button', { class: 'tile', type: 'button', 'aria-label': `${from} ${g.id}`,
    onclick: () => { game.versus = { guess: g.guess, from, cap: replayCap(0, g.generations) }; game.small.set(Uint8Array.from(/** @type {string} */ (g.small), Number)); game.big.set(Uint8Array.from(/** @type {string} */ (g.big), Number)); screen('predict'); } },
    [startCanvas(/** @type {string} */ (g.small), /** @type {string} */ (g.big), ''), whose(from, face), el('span', { class: 'tile-id', text: g.id })]);
  /** @param {BoardGame[]} games @param {string} from @param {string} [face] */
  const tiles = (games, from, face = 'human') => games.filter(usable).slice(0, 12).map((g) => tile(g, from, face));
  const note = el('p', { class: 'progress', role: 'status', text: t('Loading the gallery…') });
  const grid = el('div', { class: 'gallery' });
  /** @type {HTMLElement[] | null} */
  let world = null; // the world's boards, once the gallery has answered
  const online = playsOnline(me);
  // For everyone else the world's boards are shown as a closed door, with the way to open it.
  const door = online ? null : el('div', { class: 'tile world-door' }, [el('span', { class: 'pick-art', html: sketch('earth') }),
    el('div', {}, [el('strong', { text: t('Boards from the whole world') }), el('span', { text: t('For players who register and agree to share their games.') })]), link(t('Keep your player'), '#wallet')]);
  const draw = () => {
    const human = [
      ...PRESET_WORLD.flatMap((p) => tiles(p.games, p.name, faceOf(p))), // the family first: anybody can play it
      ...tiles(me.games, t('My own games'), faceOf(me)),
      ...(world || []),
    ];
    const list = mixBoards(human, tiles(AI_BOARDS, AI_NAME, 'beep'));
    grid.replaceChildren(...list, ...(door ? [door] : []));
    note.textContent = world === null ? t('Loading the gallery…') : list.length ? '' : t('No boards here yet.');
  };
  if (!online) world = [];
  draw();
  if (online) api.listMosaics().then(({ mosaics }) => { world = tiles(mosaics, t('The world'), 'earth'); draw(); })
    .catch(() => { world = []; draw(); });
  setHud(arrow('prev', t('Back'), () => screen('opponent'), { where: t('Who do you play against?') }));
  return column([roundHead(stepper(0, t('A human'))), el('h1', { text: t('Choose a board') }), note, grid]);
}

// ---------- game helpers ----------
// Choosing an outcome is reversible. Only the separate Play action starts a scored run.
function forecastChoices() {
  const limit = game.versus?.cap ?? sizes(game.level).cap;
  const prompt = t('Up to {n} generations', { n: limit }) + ' · ' + t('Choose a prediction, then press Play.');
  const back = game.versus
    ? arrow('prev', t('Previous level'), () => screen('pick'), { where: t('Choose another board') })
    : arrow('prev', t('Previous level'), () => screen('draw16'), { where: t('Now the bigger square') });
  const play = arrow('next', t('Play'), () => {
    if (!play.isConnected || game.screen !== 'predict' || !game.guess) return;
    buzz(20); prophesy(game.guess);
  }, { icon: 'play' });
  play.classList.add('forecast-play');
  play.dataset.focus = 'playpad'; // keep the keyboard on Pause while the game runs
  const group = el('div', { class: 'forecast-choices', role: 'group', 'aria-label': t('Your prophecy'), 'aria-describedby': 'forecast-help' });
  /** @param {Guess} value @param {string} label */
  const choice = (value, label) => {
    const option = button(label, () => {
      game.guess = game.guess === value ? null : value;
      buzz(10); paint();
    }, 'forecast-choice');
    option.dataset.tip = HUD_TIPS()[label];
    option.dataset.focus = 'forecast-' + value;
    return option;
  };
  const lives = choice('lives', t('Life continues')), dies = choice('dies', t('Life dies out'));
  function paint() {
    lives.setAttribute('aria-pressed', String(game.guess === 'lives'));
    dies.setAttribute('aria-pressed', String(game.guess === 'dies'));
    play.toggleAttribute('disabled', !game.guess);
    play.classList.toggle('ready', !!game.guess);
    play.dataset.tip = game.guess ? t('Play') : prompt;
  }
  group.append(el('p', { class: 'forecast-help', id: 'forecast-help', text: prompt }), lives, dies);
  paint();
  setHud([back, play]);
  return group;
}

// A drawing round. Before moving on, the player wakes the drawing up and watches it run on its own:
// a hint of what it might do on the big board. The second round is faster and livelier than the first.
/**
 * @param {{ cells: Uint8Array, size: number, step: string, title: string, text: string, next: [string, string], density: number, back?: string | null }} round
 *   next: the arrow's name and the screen it leads to; back: the screen before, when it is not the usual one
 */
function drawScreen({ cells, size, step: stepLabel, title, text, next, density, back }) {
  const key = game.screen, running = game.preview && !game.preview.done;
  const hint = game.hint[key];
  const view = running ? previewBoard(size) : null;
  const drawing = running ? null : drawingBoard(cells, size, () => { if (game.hint[key]) { game.hint[key] = null; render(); } });
  const status = running ? el('p', { class: 'preview-count', text: previewCount(/** @type {Preview} */ (game.preview)) })
    : hint ? el('p', { class: 'hint ' + (hint.alive ? 'alive' : 'dead'), role: 'status', text: hint.alive ? t('Alone, this drawing stayed alive. Cells left: {c}.', { c: hint.population }) : t('Alone, this drawing died out. Generations: {n}.', { n: hint.gen }) })
    : el('p', { class: 'soft', text: t('Up to {n} generations', { n: generationLimit(size) }) + ' · ' + t('Wake your drawing up and watch it to the end before you go on.') });
  if (running) game.live = { view: /** @type {BoardView} */ (view), status };
  const previous = back || (key === 'draw8' ? (game.parent ? 'worlds' : 'opponent') : null);
  // The bar is the same in every round. One thing is green at a time: the play button until the drawing has been
  // watched to the end, then the arrow to the next level. While the drawing runs, the play button is an orange Stop.
  const wake = () => { startPreview(cells, size); };
  const mustWake = t('Wake your drawing up and watch it to the end before you go on.');
  // Going back from a world that is being grown lets go of that world, so the next choice starts clean.
  const goBack = () => { if (previous === 'worlds') { freshWorld(); game.hint = { draw8: null, draw16: null }; } screen(/** @type {string} */ (previous)); }; // only while the arrow is enabled, so there is a screen before
  const prevArrow = arrow('prev', t('Previous level'), goBack, { disabled: running || !previous, where: previous === 'opponent' ? t('Opponent') : previous === 'worlds' ? t('Choose a board') : previous ? t('Draw on the small square') : '' });
  const nextArrow = arrow('next', t('Next level'), () => screen(next[1]), { disabled: running, locked: !running && !hint ? mustWake : '', ready: !!hint && !running, where: next[0] });
  const pad = running ? playPad({ icon: 'stop', label: t('Stop'), kind: 'busy', onclick: stopPreview })
    : playPad({ icon: 'play', label: t('Wake it up'), kind: hint ? 'quiet' : 'go', onclick: wake });
  setHud([prevArrow, pad, nextArrow]);
  if (key === 'draw8' && !running && !hint) firstTour();
  const tools = running ? null : el('div', { class: 'board-tools' }, [
    drawing?.zoom || null,
    toolButton('🎲', t('Random'), () => { game.hint[key] = null; randomize(cells, density); }, 'tool-random'),
    toolButton('🧽', t('Erase'), () => { cells.fill(0); game.hint[key] = null; render(); }, 'tool-erase'),
  ]);
  const note = running ? t('Your drawing runs alone. Press Stop to go back and add or change cells before the next round.')
    : hint ? t('It will meet your other drawing on the big board, so this is only a hint.') : text;
  return twoColumns([roundHead(stepper(key === 'draw8' ? 1 : 2, stepLabel)), el('h1', { text: title }), status, el('p', { class: 'small', text: note })],
    el('div', { class: 'board-col' }, [view?.el || drawing?.el || null, tools]));
}
// The bar under a finished game: the gallery on the left, watching it again in the middle, a new game on the right.
const resultBar = () => [arrow('prev', t('Gallery'), () => go('gallery'), { icon: 'grid', where: t('See everyone’s mosaics.') }),
  playPad({ icon: 'play', label: t('Watch it again'), kind: 'quiet', onclick: replay }),
  arrow('next', t('New game'), newGame, { ready: true, where: t('Start a new game from the beginning.') })];
// The drawing running on its own. Big drawings run on the zoomable canvas.
/** @param {number} size @returns {BoardView} */
function previewBoard(size) {
  if (size > 16) {
    const z = zoomBoard({ size, colors: { 1: TEAM_COLORS[teamOf(store.current()) || 'blue'] }, label: t('The board while it runs') });
    z.show(/** @type {Preview} */ (game.preview).board);
    return { el: z.el, show: (g) => z.show(g) };
  }
  const board = el('div', { class: `board s${size} running` + (size === 16 ? ' lively' : ''), role: 'img', 'aria-label': t('The board while it runs'), style: `--on:${TEAM_COLORS[teamOf(store.current()) || 'blue']}` });
  for (let i = 0; i < size * size; i++) board.append(el('div', { class: 'cell' + (/** @type {Preview} */ (game.preview).board[i] ? ' on' : '') }));
  const own = colorOf(teamOf(store.current())); // a drawing running alone wears the player's team colour
  return { el: board, show: (g) => paintLive(board, g.map((v) => (v ? own : 0))) };
}
// How fast a drawing runs alone: the small one slowly, the big one lively; bigger worlds a little faster.
/** @param {number} size */
const previewPace = (size) => (size === sizes(game.level).small ? 260 : 110) * slowFactor();
/** @param {Preview} run */
const previewCount = (run) => t('Generation {g}: {n} cells alive.', { g: run.gen, n: run.population });
/** @param {Uint8Array} cells @param {number} size */
function startPreview(cells, size) {
  game.preview = createPreview(cells, size);
  game.paused = false;
  render();
  announce(t('Your drawing is awake.') + ' ' + t('Generation {g}: {n} cells alive.', { g: 0, n: population(cells) }));
  runPreview(size);
}
/** @param {number} size */
function runPreview(size) {
  clearInterval(game.timer);
  game.timer = setInterval(() => {
    /** @type {Preview} */ (game.preview).tick();
    if (/** @type {Preview} */ (game.preview).done) return stopPreview();
    /** @type {LiveBoard} */ (game.live).view.show(/** @type {Preview} */ (game.preview).board);
    /** @type {HTMLElement} */ (/** @type {LiveBoard} */ (game.live).status).textContent = previewCount(/** @type {Preview} */ (game.preview));
    announceRun(/** @type {Preview} */ (game.preview).gen, () => /** @type {Preview} */ (game.preview).population);
  }, previewPace(size));
}
function stopPreview() {
  clearInterval(game.timer);
  const p = game.preview;
  if (p && p.done) game.hint[game.screen] = { alive: p.alive, population: p.population, gen: p.gen }; // stopped early: no hint, wake it again
  game.preview = null;
  render();
  if (p) announce(p.done ? (p.alive ? t('Alone, this drawing stayed alive. Cells left: {c}.', { c: p.population }) : t('Alone, this drawing died out. Generations: {n}.', { n: p.gen }))
    : t('Wake your drawing up and watch it to the end before you go on.'));
}
/** A square's name for a screen reader: where it is, and whether it is alive. @param {number} row @param {number} column @param {boolean} on */
const cellName = (row, column, on) => `${t('Row {r}, column {c}', { r: row, c: column })}, ${on ? t('alive') : t('empty')}`;
// Keep zoom and keyboard position across previews of this drawing only.
/** @type {WeakMap<Uint8Array, number>} */
const boardCursor = new WeakMap();
/** @type {WeakSet<Uint8Array>} */
const magnified = new WeakSet();
// A drawing board. Touch and mouse: tap a square to switch it. Keyboard: the board is one stop for Tab; the arrows move
// from square to square (Home and End: the start and end of the row), Space or Enter switches the square. Every
// square says its row, its column and whether it is alive.
/** @param {Uint8Array} cells @param {number} size @param {() => void} [onChange] */
function drawingBoard(cells, size, onChange = () => {}) {
  const color = TEAM_COLORS[teamOf(store.current()) || 'blue'];
  if (size > 16) { // big drawings: fixed-size squares on a canvas you can pinch, move and drag across
    const canvas = zoomBoard({ size, cells, editable: true, colors: { 1: color }, label: t('{n} by {n} drawing board', { n: size }), scale: store.slow() ? 1.4 : 1,
      keys: t('Arrow keys move, Space switches a square, plus and minus zoom.'), say: (x, y, on) => announce(cellName(y + 1, x + 1, on)),
      onChange: () => { buzz(4); onChange(); } });
    return { el: canvas.el, zoom: null };
  }
  let at = boardCursor.get(cells) ?? 0;
  const board = el('div', { class: `board s${size}`, role: 'group', 'aria-label': t('{n} by {n} drawing board', { n: size }) + '. ' + t('Arrow keys move, Space switches a square, plus and minus zoom.'), style: `--on:${color};--enlarged:${size * 52}px` });
  const frame = el('div', { class: 'edit-window', dir: 'ltr' }, board);
  const zoom = button('', () => magnify(!magnified.has(cells)), 'tool edit-zoom');
  zoom.dataset.focus = 'tool-zoom';
  /** @type {HTMLElement[]} */
  const squares = [];
  // Keep the native cell buttons so magnifying never changes their names, tab order or state.
  /** @param {boolean} large */
  function magnify(large) {
    if (large) magnified.add(cells); else magnified.delete(cells);
    frame.classList.toggle('magnified', large);
    const label = large ? t('Fit board') : t('Zoom in');
    zoom.replaceChildren(el('span', { 'aria-hidden': 'true', text: large ? '▢' : '+' }), label);
    zoom.dataset.tip = label;
    if (large) requestAnimationFrame(() => {
      if (!frame.isConnected || !magnified.has(cells)) return;
      const current = squares[at].getBoundingClientRect(), box = frame.getBoundingClientRect();
      frame.scrollBy(current.left - box.left + (current.width - box.width) / 2,
        current.top - box.top + (current.height - box.height) / 2);
    });
  }
  /** @param {number} i @param {boolean} [focus] */
  const moveTo = (i, focus = true) => {
    squares[at].tabIndex = -1; at = i; boardCursor.set(cells, i); squares[i].tabIndex = 0;
    if (focus) squares[i].focus();
  };
  cells.forEach((on, i) => {
    const row = Math.floor(i / size) + 1, column = (i % size) + 1;
    const cell = el('button', { class: 'cell' + (on ? ' on' : ''), type: 'button', tabindex: i === at ? 0 : -1, 'data-focus': `cell-${size}-${i}`, 'aria-pressed': String(!!on), 'aria-label': cellName(row, column, !!on),
      onfocus: () => { if (at !== i) moveTo(i, false); },
      onclick: (e) => {
        cells[i] ^= 1; buzz(6); sound.tap(row - 1, size);
        const square = /** @type {HTMLElement} */ (e.currentTarget);
        square.classList.toggle('on', !!cells[i]); square.setAttribute('aria-pressed', String(!!cells[i])); square.setAttribute('aria-label', cellName(row, column, !!cells[i]));
        if (at !== i) moveTo(i, false);
        onChange();
      } });
    squares.push(cell);
    board.append(cell);
  });
  board.addEventListener('keydown', (e) => {
    const next = nextSquare(at, size, e.key, e.ctrlKey);
    if (next !== null) { e.preventDefault(); moveTo(next); }
    else if (!e.ctrlKey && !e.metaKey && ['+', '=', '-', '0'].includes(e.key)) {
      e.preventDefault(); magnify(e.key === '+' || e.key === '=');
    }
  });
  magnify(magnified.has(cells));
  return { el: frame, zoom };
}
// ---------- read aloud: what a screen reader hears while a board runs ----------
// One quiet line, hidden from the eye, that screen readers read when it changes: the generation and how many cells
// are alive (at most every few seconds while a board runs), and how it ended.
let announcedAt = 0;
/** @param {string} text */
function announce(text) {
  const line = $('announce');
  if (!line) return;
  line.textContent = '';
  announcedAt = performance.now();
  setTimeout(() => { line.textContent = text; }, 60); // emptied first, so the same words are read again
}
/** While a board runs: its generation and living cells, now and then. @param {number} gen @param {() => number} alive counted only when it is read out */
const announceRun = (gen, alive) => { if (performance.now() - announcedAt >= 3000 * slowFactor()) announce(t('Generation {g}: {n} cells alive.', { g: gen, n: alive() })); };
/** @param {string} label */
function bigBoard(label) {
  const board = el('div', { class: 'board s32', role: 'img', 'aria-label': label });
  for (let i = 0; i < N * N; i++) board.append(el('div', { class: 'cell' }));
  return board;
}
// Squares show their team colour (c1 red, c2 green, c3 blue); a square that just died leaves a ghost for a moment.
/** @param {HTMLElement} board @param {ArrayLike<number>} grid */
const paintLive = (board, grid) => /** @type {HTMLElement[]} */ ([...board.children]).forEach((c, i) => { const v = grid[i] || 0, was = Number(c.dataset.v) > 0; c.className = 'cell' + (v ? ` on c${v}` : was ? ' ghost' : ''); c.dataset.v = String(v); });
/** @param {HTMLElement} board @param {string} levels @param {boolean} right */
const paintMosaic = (board, levels, right) => { const p = right ? WIN : LOSE; /** @type {HTMLElement[]} */ ([...board.children]).forEach((c, i) => { c.classList.remove('on'); c.style.background = p[+levels[i]]; }); };
/** @param {Uint8Array} cells @param {number} density */
const randomize = (cells, density) => { for (let i = 0; i < cells.length; i++) cells[i] = Math.random() < density ? 1 : 0; render(); };
/** @param {string} bet */
const pipBody = (bet) => (bet === 'lives' ? '#F2A33A' : '#FFE27A'); // orange when Pip bets life continues, yellow when it bets it dies out
const pipBet = () => (game.guess === 'lives' ? 'dies' : 'lives');
/** @param {string} name */
const screen = (name) => {
  clearInterval(game.timer);
  if (name === 'predict') game.guess = null; // a changed drawing or another opponent always needs a fresh choice
  game.preview = null; game.paused = false; game.screen = name; turnPage();
};
/** @returns {Record<number, string>} */
const WORLD_COLORS = () => ({ 1: TEAM_COLORS.red, 2: TEAM_COLORS.green, 3: TEAM_COLORS.blue });
/** @param {Player | null} me @returns {string | null} */
const teamOf = (me) => (me && me.team) || null;
// A board to watch: the classic 32 x 32 one as squares, bigger worlds on the zoomable canvas.
/** @param {number} size @param {string} label @returns {WorldView} */
function worldView(size, label) {
  if (size > N) { const z = zoomBoard({ size, colors: WORLD_COLORS(), label }); return { el: z.el, show: (g) => z.show(g), mosaic: (levels, right) => z.showLevels(levels, right ? WIN : LOSE) }; }
  const board = bigBoard(label);
  return { el: board, show: (g) => paintLive(board, g), mosaic: (levels, right) => paintMosaic(board, levels, right) };
}
// The world at its start: the player's two drawings in their colour, and for a continued world, the earlier world as it ended.
const startBoard = () => (game.parent ? placeContinued(fromDigits(game.parent.end), game.small, game.big, game.level, colorOf(teamOf(store.current())))
  : place(game.small, game.big, colorOf(teamOf(store.current()))));
const pace = () => (1000 / (SPEED << game.level)) * slowFactor(); // bigger worlds run faster, so watching them takes about as long
// Continue someone's world: it becomes a quarter of a board twice as wide, with twice the generations to live.
/** @param {ParentWorld} parent */
function continueWorld(parent) {
  const me = store.current();
  if (!me) return go('new');
  settleRun();
  const level = parent.level + 1, { small, big } = sizes(level);
  Object.assign(game, { level, parent,
    small: new Uint8Array(small * small), big: new Uint8Array(big * big), hint: { draw8: null, draw16: null }, run: null, last: null, versus: null, guess: null, screen: 'draw8' });
  go('play');
}
// Back to a fresh 32 x 32 world.
const freshWorld = () => Object.assign(game, { level: 0, parent: null, small: new Uint8Array(64), big: new Uint8Array(256) });

// Watch the finished game again from its two starting drawings. It never saves or counts again.
function replay() {
  if (!game.last) return; // nothing finished to watch again
  clearInterval(game.timer);
  const { board: size, cap } = sizes(game.level);
  game.run = createWorld(startBoard(), size, game.versus?.cap ?? cap); game.replaying = true; game.paused = false; game.screen = 'result';
  render();
  runWorld();
}
// The loop that plays a world one generation at a time; pausing stops it, playing starts it again where it was.
function runWorld() {
  clearInterval(game.timer);
  game.timer = setInterval(() => {
    if (game.replaying === false && /** @type {World} */ (game.run).done) return clearInterval(game.timer);
    /** @type {World} */ (game.run).tick();
    if (/** @type {World} */ (game.run).done) {
      clearInterval(game.timer);
      if (game.replaying) { game.replaying = false; return render(); }
      return finish();
    }
    /** @type {LiveBoard} */ (game.live).view.show(/** @type {World} */ (game.run).board);
    /** @type {ChildNode} */ (/** @type {HTMLElement} */ (/** @type {LiveBoard} */ (game.live).gen).lastChild).textContent = String(/** @type {World} */ (game.run).gen);
    announceRun(/** @type {World} */ (game.run).gen, () => population(/** @type {World} */ (game.run).board));
    status('play');
  }, pace());
}

/** @param {Guess} guess */
function prophesy(guess) {
  game.played++;
  const { board: size, cap } = sizes(game.level);
  game.guess = guess; game.run = createWorld(startBoard(), size, game.versus?.cap ?? cap); game.last = null; game.lead = null; game.paused = false; game.screen = 'result';
  render();
  announce(`${t('The board is running')}. ${t('You said')}: ${guess === 'lives' ? t('Continues') : t('Dies out')}.`);
  runWorld();
}

function finish() {
  clearInterval(game.timer);
  const me = /** @type {Player} */ (store.current()), run = /** @type {World} */ (game.run); // a world finishes only for a player
  const small = game.small.join(''), big = game.big.join('');
  const levels = mosaic(run);
  // Big worlds are kept on the device shrunk to 32 x 32, so the device's storage does not fill up.
  /** @type {GameRecord} */
  const record = { id: newGameId(), small, big, guess: /** @type {Guess} */ (game.guess), right: (game.guess === 'lives') === run.alive, generations: run.gen, levels: run.size > N ? shrinkLevels(levels, run.size) : levels,
    at: new Date().toISOString(), shared: false, deleteToken: null, level: game.level, size: run.size, parent: game.parent ? game.parent.id : null, ...(game.parent ? { parentPublic: game.parent.isPublic } : {}), team: teamOf(me) };
  if (game.versus) record.versus = true; // against a human: kept on the device, never sent
  const reply = { record, pip: null }; // The disclosure and pending request belong to this round only.
  // Board facts stay with this result. The optional backup contains only totals and badges.
  let facts = null;
  try { facts = worldFacts(run, startBoard()); } catch { facts = null; }
  // Pip's twelve stations: the stickers this world earned, kept with the player on this device.
  /** @type {string[]} */
  let stickers = [];
  if (facts && !game.versus) { record.worldFacts = facts; me.stickers = me.stickers || {}; stickers = addToBook(me.stickers, record.id, stationsMet(facts, record)); measured.add(`${me.id}:${record.id}`); }
  game.last = Object.assign(Object.create(record), reply, { fullLevels: levels, facts, stickers });
  const shown = /** @type {LastGame} */ (game.last);
  const before = score(me);
  me.games.unshift(record); me.games = me.games.slice(0, 50); store.save();
  if (!game.versus) pipNotes(me, before, record);
  sound.verdict(game.versus ? duel(shown).won !== false : record.right);
  buzz((game.versus ? duel(shown).won !== false : record.right) ? [30, 60, 30] : [120]);
  render();
  announce(`${game.versus ? duel(shown).text : record.right ? t('Yes, you’re right.') : t('{ai} won', { ai: AI_NAME })} ${t('The world ended after {g} generations with {n} cells alive.', { g: run.gen, n: population(run.board) })}`);
}

// Playback and leaving a round never imply permission to publish it.
function saveLabel() {
  return store.persistence() === 'saved' ? t('Mosaic saved on this device') : t('Only available until you leave this page.');
}

/** @param {Player} me @param {LastGame} last */
function shareControls(me, last) {
  const record = last.record;
  if (record.shared || record.versus || store.persistence() !== 'saved') return null;
  const state = last.shareState;
  const canSend = eligible(me, record) && !['pending', 'unknown'].includes(state || '');
  if (!canSend && !state) return null;
  const sameResult = () => !youngDoor && store.list().includes(me) && store.persistence() === 'saved' && store.current() === me &&
    currentRoute() === 'play' && game.last === last && game.screen === 'result' && !game.replaying;
  const box = el('div', { class: 'result-share' });
  const open = el('button', { type: 'button', class: 'btn share-open', 'data-tip': t('Review each result before sharing it.'),
    text: t('Share'), 'data-focus': 'share-result', onclick: () => {
      if (!sameResult() || !eligible(me, record) || last.shareState === 'pending') return;
      const session = me.session;
      const request = publication(me, record, language(), sameResult, api);
      const dialog = reviewDialog(request.preview, me.value ? valueLabel(me.value) : '', async () => {
        if (!sameResult() || !box.isConnected || last.shareState === 'pending') return;
        last.shareState = 'pending';
        open.setAttribute('disabled', '');
        status.textContent = shareMessage('pending');
        const result = await request.confirm();
        last.shareState = result.state;
        if (result.saved && store.list().includes(me) && me.games.includes(record)) {
          const saved = result.saved, localId = record.id;
          Object.assign(record, { id: saved.id, shared: true, deleteToken: saved.deleteToken });
          if (me.stickers) for (const k of Object.keys(me.stickers)) if (me.stickers[k] === localId) me.stickers[k] = saved.id;
          measured.add(me.id + ':' + saved.id);
          last.pip = saved.pip;
          store.save();
        } else if (result.state === 'expired' && me.session === session) {
          endSession(me); store.save();
        }
        if (sameResult()) {
          render();
          announce(shareMessage(result.state));
          if (result.saved) view.focus({ preventScroll: true });
        }
      });
      box.append(dialog);
      dialog.showModal();
    } });
  const status = el('p', { role: 'status', text: state ? shareMessage(state) : t('Only on this device until you share it.') });
  if (canSend) box.append(open);
  if (state === 'unknown') box.append(el('a', { href: '#gallery', text: t('Gallery') }));
  box.append(status);
  return box;
}

// ---------- the two fixed buttons of the bottom bar ----------
function settleRun() { // a game left half-way is finished quietly so it still counts; a replay is only watched, never saved
  if (game.replaying) { game.replaying = false; clearInterval(game.timer); game.preview = null; return; }
  if (game.run && !game.run.done && store.current()) { game.run.finish(); finish(); }
  clearInterval(game.timer); game.preview = null;
}
function newGame() {
  const me = store.current();
  if (!me) return go('practice');
  if (!isAdult(me)) return go('pip');
  settleRun();
  freshWorld(); game.hint = { draw8: null, draw16: null }; game.run = null; game.last = null; game.versus = null; game.screen = 'opponent';
  go('play');
}
function resetGame() { clearInterval(game.timer); freshWorld(); game.hint = { draw8: null, draw16: null }; game.preview = null; game.run = null; game.last = null; game.guess = null; game.versus = null; game.rival = 'beep'; game.screen = 'opponent'; }
function endGame() { settleRun(); game.screen = 'opponent'; game.versus = null; game.run = null; game.last = null; head('jump'); go('home'); }

// ---------- routing ----------
/** @type {Record<string, string>} */
const OLD_ROUTES = { privacy: 'about', licence: 'about', roadmap: 'manual', handbook: 'manual', howto: 'manual' }; // addresses that used to exist, or open the little book at a page
/** @type {Record<string, string>} */
const BOOK_AT = { roadmap: 'road', handbook: 'guide-top', howto: 'play' };
const currentRoute = () => {
  const r = location.hash.slice(1);
  if (Object.hasOwn(BOOK_AT, r)) bookPage = BOOK.findIndex((p) => p.id === BOOK_AT[r]);
  return Object.hasOwn(pages, r) ? r : Object.hasOwn(OLD_ROUTES, r) ? OLD_ROUTES[r] : 'home';
};
/** @param {string} route */
function go(route) { if (currentRoute() === route) turnPage(); else location.hash = route; }
/** Replace a finished scene so Back doesn't play it again. @param {string} route */
function replacePage(route) {
  try { history.replaceState(history.state, '', '#' + route); } catch { go(route); return; }
  turnPage();
}

// ---------- turning the page ----------
// Every screen is one of two kinds. A scene is one screen: a question, a round of the game, the heroes. A long page
// (the gallery, About, the lists) scrolls inside its own frame and remembers how far its reader was.
const SCENES = new Set(['home', 'games', 'who', 'new', 'you', 'manual', 'profiles', 'human', 'pin', 'matters', 'pip', 'wallet', 'play', 'credits', 'finale', 'friends', 'hero']);
// Which way the next screen lies. The bar's arrows say so (orange: back, green: forward), the menus jump, and the
// browser's own back button goes back. A page that is simply opened lies forward.
/** @type {{ dir: string, at: number } | null} */
let heading = null;
/** @param {string} dir 'back', 'forward' or 'jump' */
const head = (dir) => { heading = { dir, at: performance.now() }; };
document.addEventListener('click', (e) => { if (/** @type {Element} */ (e.target).closest && /** @type {Element} */ (e.target).closest('#nav a, #usermenu a, #usermenu button, a.brand')) head('jump'); }, true);
// Draw the next screen. Where the browser can, the old screen slides or fades into the new one (see "Turning the
// page" in styles.css); the two bars stay. Without motion (calm mode), under a full-screen scene, or in a browser
// that cannot do it, the new screen is simply there.
let turns = 0, drawing = false;
/** @param {() => void} draw */
function turn(draw) {
  const dir = heading && performance.now() - heading.at < 800 ? heading.dir : 'forward';
  heading = null;
  // A turn asked for while a screen is being drawn is part of that drawing, never a second movement.
  const now = () => { const was = drawing; drawing = true; try { draw(); } finally { drawing = was; } };
  if (drawing || calm || !shown || !document.startViewTransition || document.visibilityState !== 'visible' || !$('intro').hidden) return now();
  const mine = ++turns;
  document.documentElement.dataset.turn = dir;
  // A mistake while drawing must still be heard: it is thrown again once the picture has settled.
  const moving = document.startViewTransition(() => { try { now(); } catch (error) { setTimeout(() => { throw error; }); } });
  moving.ready.catch(() => {}); // a turn overtaken by the next one is not an error
  moving.finished.catch(() => {}).then(() => { if (mine === turns) delete document.documentElement.dataset.turn; });
}
// A new page, the next question on the same page, or the next round: draw it, start at its top (or where its reader
// left it, `at`), and give the keyboard to its first field when it has one (the four squares, the nickname),
// otherwise to the page itself so it is read from the start.
/** @param {number} [at] */
function turnPage(at = 0) {
  turn(() => {
    render();
    /** @type {HTMLElement} */ (view.querySelector('[data-first]') || view).focus({ preventScroll: true });
    view.scrollTop = 0;
    if (at) settleAt(at);
  });
}
// Back on a long page: return to where its reader was, also when the page is still filling in (the gallery).
/** @param {number} at */
function settleAt(at) {
  const there = () => { view.scrollTop = at; return view.scrollTop >= at - 2; };
  if (there() || !window.ResizeObserver || !view.firstElementChild) return;
  const watch = new ResizeObserver(() => { if (there()) watch.disconnect(); });
  watch.observe(view.firstElementChild);
  const stop = () => watch.disconnect();
  setTimeout(stop, 4000); view.addEventListener('pointerdown', stop, { once: true }); view.addEventListener('wheel', stop, { once: true, passive: true });
}
// Every entry in the browser's history gets a number, so a step back can be told from a step forward, and the
// place where a page was left can be found again.
// (A page shown inside another site's frame may not be allowed to read or mark its history. Then every new page
// simply lies forward, and the game goes on.)
const places = new Map();
const entryNumber = () => { try { const s = history.state; return s && typeof s.i === 'number' ? s.i : null; } catch { return null; } };
/** @param {number} i */
const markEntry = (i) => { try { history.replaceState({ i }, ''); } catch { /* not allowed here */ } };
let here = entryNumber() ?? 0;
if (entryNumber() === null) markEntry(here);
function render() {
  closeArcade();
  endTour();
  disposePage(); disposePage = () => {};
  stopTimers();
  hudActions = []; player = null;
  unsay();
  // Drawn again under the keyboard (a square switched, a drawing woken up): the same control keeps the keyboard.
  const active = document.activeElement, keep = active instanceof HTMLElement && active.dataset.focus ? active.dataset.focus : null;
  const me = store.current();
  if (me?.session && me.pin && isAdult(me) && !reusableSession(me)) {
    endSession(me); store.save();
  }
  let route = setupRoute(ageRoute(currentRoute(), me, !!youngDoor), me);
  if (route!=='invite') nextInvite=null;
  if (!['who','wallet','new','human','pin','matters'].includes(route)) afterInviteLogin=null;
  if (route !== 'who') choosing = false;
  if (route !== 'language') firstRun = false;
  if (route !== 'practice') practiceAllowed = false;
  if (route === 'pip') {
    youngDoor ||= 'both';
    draft = null; answer = null; welcoming = null;
    if (isAdult(me)) store.signOut();
    // Refresh and new tabs should reopen this safe page, without encoding the age or the chosen door.
    if (location.hash !== '#pip') {
      try { history.replaceState(history.state, '', '#pip'); } catch { /* embedded */ }
    }
  } else if (route === 'who' && !choosing) route = 'home';
  else if (['play', 'wallet', 'matters', 'you'].includes(route) && /** @type {Player} */ (me).gate === 'ok' && !/** @type {Player} */ (me).humanCheck) route = 'human'; // the bot check, once per player
  else if ((route === 'play' || route === 'wallet') && !/** @type {Player} */ (me).valueAsked) route = 'matters'; // the three registration screens come before the first game
  else if (route === 'play' && !/** @type {Player} */ (me).wallet && !/** @type {Player} */ (me).walletSkipped) route = 'wallet';
  else if (route === 'play' && (!/** @type {Player} */ (me).team || !checkNickname(/** @type {Player} */ (me).name || '').ok || /** @type {Player} */ (me).nameRejected)) route = 'you'; // a team and a kind nickname before playing
  // The result screen needs a world, and a finished world needs its result. Anything else starts a game afresh.
  if (route === 'play' && game.screen === 'result' && (!game.run || (game.run.done && !game.last))) { clearInterval(game.timer); game.run = null; game.replaying = false; game.screen = 'opponent'; }
  const page = /** @type {Record<string, () => HTMLElement>} */ (pages)[route](); // builds the page and, for game screens, sets this step's buttons
  shown = route;
  chrome(route);
  view.replaceChildren(page);
  if (guideOnArrival) {
    guideOnArrival = false;
    queueMicrotask(() => {
      if (route === 'home' && page.isConnected && currentRoute() === 'home' && !youngDoor && $('intro').hidden) runTour('home');
    });
  }
  if (route === 'play' && me && me === welcoming && !signingUp(me)) {
    welcoming = null;
    queueMicrotask(() => { if (page.isConnected && store.current() === me && !youngDoor) welcomePlayer(me); });
  }
  view.className = 'view-' + route + (SCENES.has(route) ? ' scene' : ' long');
  if (keep && !(document.activeElement instanceof HTMLElement && document.activeElement.isConnected && document.activeElement !== document.body)) {
    const again = document.querySelector(`[data-focus="${CSS.escape(keep)}"]`);
    if (again instanceof HTMLElement) again.focus({ preventScroll: true });
  }
}
// A PIN change or deletion on another tab invalidates this tab's unlocked player immediately.
store.onLock(() => {
  dismissScene(); shutPin(); shutMenus(); closeSettings(false); closeReport(false); closeChat();
  resetGame(); leavePlayer(); sound.turnOff();
  if (!youngDoor) {
    try { history.replaceState(history.state, '', '#home'); } catch { /* embedded */ }
  }
  render();
});
// The back/forward cache preserves DOM and memory. Leave a locked screen behind before it takes its snapshot.
// A normal tab switch does not fire pagehide.
addEventListener('pagehide', () => {
  nextInvite=null;afterInviteLogin=null;
  resetArcade();
  endTour(); dismissScene();
  closeSettings(false); shutMenus(); shutPin(); closeReport(false); closeChat();
  disposePage(); disposePage = () => {};
  sound.turnOff();
  if (youngDoor) return;
  if (store.current() || choosing || draft || shown === 'practice' || shown === 'invite') {
    resetGame(); store.signOut(); draft = null; answer = null; welcoming = null;
    choosing = false; practiceAllowed = false;
    try { history.replaceState(history.state, '', '#home'); } catch { /* embedded */ }
    render();
  }
});
addEventListener('pageshow', (e) => {
  if (e.persisted && ['credits', 'finale', 'friends', 'games', 'gallery', 'leaderboard'].includes(shown)) render();
});
addEventListener('hashchange', () => {
  takeInvite();
  endTour(); dismissScene();
  // Leaving in the middle of a run: the game is settled quietly so it still counts. A replay is only dropped.
  if (game.replaying) { game.replaying = false; clearInterval(game.timer); }
  else if (game.run && !game.run.done && store.current()) { game.run.finish(); finish(); }
  if (game.preview) { clearInterval(game.timer); game.preview = null; }
  closeSettings(false); shutPin(); closeReport(false); closeChat();
  // Where the page being left was scrolled to, then: is this a step through the browser's history, or a new page?
  places.set(here, view.scrollTop);
  const entry = entryNumber();
  let at = 0;
  if (entry !== null) { head(entry < here ? 'back' : 'forward'); here = entry; at = places.get(here) || 0; }
  else { here += 1; markEntry(here); for (const k of [...places.keys()]) if (k >= here) places.delete(k); }
  turnPage(SCENES.has(currentRoute()) ? 0 : at); });
// A click anywhere else closes the settings card.
document.addEventListener('pointerdown', (e) => { if (settings && !settings.hidden && !settings.contains(/** @type {Node} */ (e.target)) && !/** @type {Element} */ (e.target).closest('.tune')) closeSettings(false); });

startPlatform();
// A returning visitor on the plain home page only. The first film and app returns keep their own opening.
setupFlights(!youngDoor && !location.hash && !location.search && store.creditsSeen());
inbox.onChange(drawPipBot);
onInstallChange(() => { paintSettings(); if (currentRoute() === 'home' && !touring() && $('intro').hidden) render(); });
// Only a first home visit starts the film. Settings can replay it without changing the saved language.
installTips();
document.addEventListener('click', (e) => { if (!/** @type {Element} */ (e.target).closest('#nav, #usermenu')) shutMenus(); });
// A deliberate handoff on a shared device must leave a safe page behind for the browser's Back
// button. Use the actual link for a new tab as well. Never put the player's identity in it.
document.addEventListener('click', (e) => {
  const link = e.target instanceof Element ? e.target.closest('a') : null;
  if (!link || youngDoor || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || link.target === '_blank') return;
  const host = link.hostname;
  if (!/^(?:shop\.)?malign\.(?:me|tech)$/.test(host)) return;
  dismissScene();
  youngDoor = host.endsWith('.me') ? 'kids' : 'teens';
  closeSettings(false); shutPin(); closeReport(false); closeChat();
  render();
});
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  const opener = /** @type {HTMLElement | null} */ (document.querySelector('.gear[aria-expanded="true"], .beep[aria-expanded="true"]'));
  shutMenus();
  opener?.focus({ preventScroll: true });
});
// The play button floats just above the bottom bar, whatever its height.
new ResizeObserver(() => document.documentElement.style.setProperty('--hud-h', `${$('hud').offsetHeight}px`)).observe($('hud'));
setLanguage(store.language() || (navigator.language || 'en').slice(0, 2));
setTheme(store.theme() || (matchMedia('(prefers-color-scheme: dark)').matches ? 'night' : 'day'));
sound.setVolume(store.musicVolume());
startSoup();
takeInvite();
render();
// Skip deep links (including the youth landing and Android returns). Preferences describe the browser only.
if (!youngDoor && (!location.hash || location.hash === '#home') && !invite && !store.creditsSeen()) openFilm(true);
