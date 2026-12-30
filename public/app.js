import { leave } from './screens.js';
import { el, panelPicker } from './elements.js';
import { preferredLanguages } from './boot.js';
import { pageTurns } from './page-turn.js';
import { journey } from './journey.js';
import { languagePicker, languageMark } from './language-picker.js';
import { followLanguage } from './flags.js';
import { sharedWorld } from './shared-world.js';
import { gameAsText } from './world-seed.js';
import { patternsOf } from './world-rules.js';
import { carryPiece, pieceArt, pieceSquares, stepsBack, toolRow } from './board-tools.js';
import { checkGame } from './fair-play.js';
import { N, step, place, population, createWorld, createPreview, mosaic, newGameId, placeContinued, sizes, generationLimit, replayCap, MAX_LEVEL, colorOf, fromDigits, endState, shrinkLevels } from './life.js';
import { nextSquare, zoomBoard } from './zoomboard.js';
import { MOODS, moodOf, faceEl } from './faces.js';
import { startTour, endTour, installTips, say, unsay, setAside, touring } from './popups.js';
import { handbookText } from './handbook.js';
import { bookEditions } from './dao-book.js';
import { BOOK } from './book.js';
import { reader } from './reader.js';
import { startPlatform, installKind, install, onInstallChange } from './platform.js';
import { checkNickname, suggestNickname } from './nickname.js';
import { snakeRing } from './snakes.js';
import { ageDestination, ageGroupFor, ageRoute, asksYear, isAdult, reusableSession, setupRoute } from './gate.js';
import { marsPage, rooftopPage, setupFlights, roadmapUrl, youthDestination } from './views.js';
import { store } from './store.js';
import { gameShelf, allGames, gameBadge, openSceneGame } from './scene-games.js';
import { zodiacLauncher } from './scene-extra.js';
import { createScoreBook } from './score-book.js';
import { scoreBoard } from './score-board.js';
import { gameGallery, gameLinks, friendControl, friendsPanel } from './game-gallery.js';
import { mountFilm } from './film.js';
import { HEROES, artSvg } from './hero-art.js';
import { homePanel } from './arrival.js';
import { icon, groupNavigation, roadmapLink, locationLabel, paintMusic, showPersistence, trapTab } from './stage.js';
import { mountPractice, PracticeRound } from './practice.js';
import { practicePage, gameRules, screenRow } from './practice-page.js';
import { arcadeRules } from './scene-arcade.js';
import { extraRules } from './scene-extra.js';
import { drawDock } from './dock.js';
import { sound } from './sound.js';
import { publicIdentity, eligible, publication, shareMessage, reviewDialog } from './share.js';
import { handleFor } from './handle.js';
import { api, FIREBASE_DELETE, keptSignIn } from './api.js';
import { christmasWanted, chooseChristmas, paintChristmas } from './christmas.js';
import { WALLET_WORDS, walletReady, walletQuestion, answerWalletQuestion } from './wallet-quiz.js';
import { collection } from './collection.js';
import { juryGame, practiceFrames } from './jury.js';
import { juryView, appealView } from './jury-view.js';
import { appealGame } from './jury-appeal.js';
import { membershipView } from './membership-view.js';
import { canExportWorld, exportWorld, WORLD_EXPORT_WORDS } from './world-export.js';
import { availableWallets, connectWallet, shortAddress, WALLETS } from './wallet.js';
import { isCosmosAddress } from './bech32.js';
import { pipLine } from './pip-lines.js';
import { BARS, DRAWN, christmasScene, pipFace, planetScene, sketch, paintBlob } from './scenes.js';
import { invitation, invitationFor } from './invite.js';
import { invitationFromHash } from './invite-code.js';
import { worldFacts, BADGES, isFacts } from './traits.js';
import { deviceTotals } from './device-totals.js';
import { readPlanets, withPlanet } from './saved-planets.js';
import { inbox, pipName } from './inbox.js';
import { makePin, turnstile, googleButton, firebaseCredential } from './security.js';
import { pipTopic, PIP_FAQ, PIP_VOICELESS, PIP_ANSWERS_LEFT, PIP_GRANT_NOTE, PIP_COUNT_NOTE, PIP_MEMORY_NOTE, PIP_SUPPORT_NOTE, PIP_LIVE_NOTE } from './pip-chat.js';
import { supportRoom } from './support.js';
import { SUPPORT_WORDS } from './support-words.js';
import { freeQuestions, questionDoor } from './ask-pip.js';
import { createPipClient } from './pip-the-bot.js';
import { t, plain, setLanguage, loadLanguage, switchLanguage, language, baseLanguage, dateLanguage, isAnimal } from './speak.js';
import { PIP_NAME, PIP_CELL, PIP_COLOR, MARKS, COUNTS, MOST, newFoe, held, together, pipAnswers, placeMatch, survival, squarePoints, matchResult, decidedBy, recordedStart } from './duel.js';
import { SITE_URL, REPO_URL, GAME_STARS, LANGUAGES, RTL_LANGUAGES, PLAYER_KINDS, VALUES, PRESET_WORLD, AI_NAME, AI_BOARDS, TEAM_COLORS, PIP_FRIENDS, MIN_AGE, SITES, COMMUNITY_OPEN, PRIVACY_CONTACT, ADULT_BOOKS_PLACE } from './config.js';
import { REPORT_REASONS, REPORT_NOTE_MAX } from './reports.js';
import { SCORE_GAMES } from './game-scores.js';
import { STATIONS, stationWords, stationsMet, addToBook, seasonWords } from './stations.js';
import { stickerBook } from './sticker-book.js';
import { inApp, signInThroughBrowser, resumeSignIn } from './app-bridge.js';
// Pip's voice: when its money is spent, he says so once per pause (see PIP_VOICELESS) and names the day it comes back.
const voiceless = { said: /** @type {string | null | undefined} */ (undefined), turn: 0 };
/** The day Pip's voice comes back, in the player's language: "16 December". @param {string | null} day YYYY-MM-DD, or null (tomorrow) */
function voiceDay(day) {
  const at = day ? Date.parse(day) : Date.now() + 86_400_000;
  try { return new Intl.DateTimeFormat(dateLanguage(), { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(at); } catch { return new Date(at).toISOString().slice(0, 10); }
}

// The shapes this file works with. A player and the games they played are kept by store.js on this device; a game
// from the server's gallery comes as api.js describes it. Every field below is one the code here already relies on.
/**
 * @typedef {import('./store.js').Player} Player
 * @typedef {import('./store.js').GameRecord} GameRecord a finished game as a player keeps it on this device
 * @typedef {import('./duel.js').Guess} Guess 'few', 'same' or 'more' against Pip, otherwise 'lives' or 'dies'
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
 * @property {string | null} [userId] public player number only when disclosed
 * @property {string} [createdAt] the gallery's carry 'createdAt'
 * @property {string} [small]
 * @property {string} [big]
 * @property {number} [level]
 * @property {number} [size]
 * @property {string | null} [team]
 * @property {string | null} [parent]
 * @property {boolean} [parentPublic]
 * @property {boolean} [shared]
 * @property {string | null} [end]
 * @property {string} [proof]
 * @property {boolean} [legacyProof]
 * @property {boolean} [alive]
 * @property {boolean} [crypto]
 * @property {boolean} [versus]
 * @property {import('./duel.js').FoeRecord} [foe] a match against Pip
 */
/** @typedef {import('./elements.js').Child} Child */
/** @typedef {import('./elements.js').AttrValue} AttrValue */
/** @typedef {import('./elements.js').Listener} Listener */

const WIN = ['#EFE6D2', '#BFD6EE', '#7FAEDD', '#1F5FA8', '#12305C'];
const LOSE = ['#EFE6D2', '#F1C9B8', '#E08E6F', '#C8553D', '#6E2415'];
// The gallery previews sit on the dark board in both themes. Keep the original
// paper palette for the large mosaics, the guide and exported drawings.
const GALLERY_WIN = ['#0f1e46', '#204687', '#3074bd', '#56b2f6', '#acebff'];
const GALLERY_LOSE = ['#271938', '#652c4b', '#a84251', '#ec785a', '#ffcf74'];
const SPEED = 20; // generations per second while the result plays out
const motion = matchMedia('(prefers-reduced-motion: reduce)');
// Bigger and slower (for anyone who sees better with it, or likes it calm): bigger words and squares, worlds that run slower, and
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

// The page's own elements (index.html) are always there. The few made later (Pip, the play button, the player's menu)
// are checked where they are looked up.
/** @param {string} id @returns {HTMLElement} */
const $ = (id) => /** @type {HTMLElement} */ (document.getElementById(id));
const view = $('view');
// The first Tab stop jumps past the header to the current screen.
$('skip-view').onclick = () => view.focus({ preventScroll: true });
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
    drawing ? el('span', { class: 'pick-art', 'data-art': art || '', html: drawing }) : emoji ? el('span', { class: 'pick-art emoji', 'aria-hidden': 'true', text: emoji }) : null,
    el('span', { class: 'pick-words' }, [tag ? el('span', { class: 'pick-tag', text: tag }) : null, el('span', { class: 'pick-title', text: title }), text ? el('span', { class: 'pick-text', text }) : null, note ? el('span', { class: 'pick-note', text: note }) : null]),
    el('span', { class: 'pick-mark', 'aria-hidden': 'true' }),
  ]);
}
// A set of such choices. One answer by default: it gets a tick. With `max` above one, up to that many, numbered in the
// order they were picked, like every several-answer question in the game: the first green, the second orange, the
// third red. `tiles` lays them out as a grid of pictures instead of a list.
/**
 * @typedef {{ label: string, options: PickOption[], tiles?: boolean }} PickSettings
 * @typedef {HTMLElement & { pick: (v: string | null) => void }} PickGroup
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
/** @type {Record<string, string>} lit bars (sorted) → digit; the usual shapes, and the common other 6, 7 and 9 */
const SHAPES = { abcdef: '0', bc: '1', abdeg: '2', abcdg: '3', bcfg: '4', acdfg: '5', acdefg: '6', cdefg: '6', abc: '7', abcf: '7', abcdefg: '8', abcdfg: '9', abcfg: '9' };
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
    journey('signup', SIGNUP.length, n - 1).element,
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
  const won = location.hash === '#play' && game.screen === 'result' && game.last && (game.last.foe ? game.last.foe.won === true : !game.last.versus && game.last.right);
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
  const list = el('ol', { class: 'chat-list' + (page ? ' inbox-list' : ''), 'aria-live': 'polite', 'aria-label': t('Messages') });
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
  const walletLink = (quiz, label = quiz ? t('Take the quiz') : t('Sign in')) => el('a', {
    class: 'chat-all', href: '#wallet', text: label, onclick: (event) => showWalletPanel(event, quiz),
  });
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
    const expanded = !!balance.querySelector('details[open]');
    if (state === 'sign-in') balance.replaceChildren(t('Sign in to ask Pip a new question. Prepared questions are always free.'), walletLink(false));
    else if (state === 'checking') balance.replaceChildren(t('Pip is thinking…'));
    else if (state === 'unavailable') balance.replaceChildren(t('Live chat is unavailable. Try a prepared question.'), button(t('Try again'), () => refresh()));
    else if (state === 'active' || state === 'empty') {
      balance.replaceChildren(el('strong', { class: 'chat-today' }, [
        plain(PIP_ANSWERS_LEFT, { n: client.remaining }), el('bdi', { text: '(UTC)' }),
      ]));
      if (state === 'empty') balance.append(el('p', { text: handbook }));
    } else balance.replaceChildren(handbook);
    if (!client.canGrant || state === 'checking') return;
    const grant = el('details', { open: expanded || !!client.notice }, [
      el('summary', { text: t('Verify testnet grant') + ' · Neutron' }),
      el('p', { text: 'pion-1 · ' + plain(PIP_GRANT_NOTE) }),
      el('p', { text: plain('The testnet service receives your public wallet address. The transfer is public and permanent.') }),
      el('p', { text: plain('We never ask for your secret words.') }),
    ]);
    if (!me.cryptoReady) grant.append(walletLink(true));
    else {
      const wallets = availableWallets();
      const controls = wallets.length ? wallets.map(w => button(w.name, () => refresh(w.id)))
        : [walletLink(true, t('Cosmos wallet'))];
      grant.append(el('div', { class: 'chat-wallets' }, controls));
    }
    grant.addEventListener('toggle', () => {
      if (grant.hasAttribute('open') && grant.isConnected && grant.contains(document.activeElement)) {
        grant.scrollIntoView({ block: 'nearest' });
      }
    });
    balance.append(grant);
    if (client.notice) balance.append(el('p', { text: client.notice }));
  }
  queueMicrotask(() => { shown = list.isConnected; if (shown) void refresh(); else stop(); });
  const suggestion = el('button', { type: 'button', class: 'chat-suggestion' });
  const suggest = (/** @type {unknown} */ id) => {
    const topic = pipTopic(id) || PIP_FAQ[0];
    const question = t(topic.question);
    suggestion.replaceChildren(el('span', { text: t('Ask Pip') }), el('strong', { text: question }));
    suggestion.onclick = () => { void talk(question, topic.id); };
  };
  suggest(inbox.thread(who).at(-1)?.next);
  /** @param {string} raw @param {string} [selected] */
  const talk = async (raw, selected) => {
    if (thinking || !client.open()) return;
    const text = raw.replace(/\s+/g, ' ').trim().slice(0, 500);
    if (!text) return;
    const turn = inbox.add(who, 'you', text);
    const stillHere = () => inbox.thread(who).some(m => m.id === turn.id);
    thinking = true; sendButton.disabled = true; suggestion.setAttribute('aria-disabled', 'true'); paint();
    const result = await client.ask(text, stillHere, selected);
    thinking = false; sendButton.disabled = false; suggestion.removeAttribute('aria-disabled');
    if (!client.open()) return;
    if (!result || !stillHere()) { paint(); showBalance(); return; }
    const { resting, next, answer } = result;
    if (resting !== undefined && voiceless.said !== resting) {
      voiceless.said = resting;
      inbox.add(who, 'pip', t(PIP_VOICELESS[voiceless.turn++ % PIP_VOICELESS.length], { date: voiceDay(resting) }));
    }
    suggest(next);
    inbox.add(who, 'pip', answer, { next });
    const door = selected && questionDoor(selected, store.slow());
    if (door) {
      list.lastElementChild?.append(door);
      list.scrollTop = list.scrollHeight;
    }
    showBalance();
  };
  const free = freeQuestions(id => {
    const topic = pipTopic(id);
    if (!topic || thinking || !client.open()) return false;
    void talk(t(topic.question), id);
    return true;
  });
  // While Pip is answering, Send waits; what you type stays in the box.
  const sendButton = /** @type {HTMLButtonElement} */ (el('button', { class: 'btn primary', type: 'submit', text: t('Send') }));
  const form = el('form', { class: 'chat-form', onsubmit: (e) => { e.preventDefault(); if (thinking) return; const v = input.value; input.value = ''; talk(v); } }, [input, sendButton]);
  paint();
  // Pip says who speaks for him before anyone writes to him (the AI Act's transparency, Art. 50).
  return { el: [free.shelf, page && el('p', { class: 'chat-note chat-ai', text: t('Pip speaks through ChatGPT for now; one day he hopes to have his own voice, trained on the DAO’s nodes.') }), list,
    suggestion, balance,
    el('p', { class: 'chat-note', text: t('ChatGPT answers through OpenAI. Your recent messages may be sent there. Pip remembers only prepared questions and answers in Firebase. Never share personal details.') }), form], focus: () => free.title.focus(),
    // Leaving the chat cancels Pip's pending answer, so a late reply is never shown or charged.
    dispose: () => { stop(); client.dispose(); } };
}
/** @type {HTMLElement | null} */
let chat = null;
/** @type {(() => void) | null} */
let chatDispose = null;
function openChat() {
  closeChat();
  const me = store.current();
  if (!me || !canChat()) return;
  const { look } = pipLook(), box = chatBox(me.id);
  const sheet = el('section', { class: 'card pipchat', role: 'dialog', 'aria-label': t('Chat with Pip the Bot') }, [
    el('header', { class: 'chat-head' }, [
      el('span', { class: `chat-face pip-ring look-${look}`, style: look === 'colour' && me && TEAM_COLORS[/** @type {string} */ (me.team)] ? `--ring-a:${TEAM_COLORS[/** @type {string} */ (me.team)]};--ring-b:${TEAM_TINTS[/** @type {string} */ (me.team)]}` : null }, el('span', { class: 'pipbot-face', html: pipFace(pipName(), '#FFFFFF') })),
      el('div', { class: 'chat-title' }, [el('strong', { text: pipName() }), el('small', { text: t('Pip the Bot is coming.') })]),
      el('button', { class: 'theme', type: 'button', 'aria-label': t('Close'), text: '×', onclick: () => closeChat(true) }),
    ]),
    ...box.el,
    el('p', { class: 'chat-links' }, [
      el('a', { class: 'chat-all', href: '#games', text: t('Help Pip feel at home on Earth') + ' 🎮', onclick: () => closeChat() }),
      el('a', { class: 'chat-all', href: '#inbox', text: t('All messages'), onclick: () => closeChat() }),
    ]),
  ]);
  sheet.addEventListener('keydown', e => {
    if (e.key === 'Escape') { e.stopPropagation(); closeChat(true); }
  });
  trapTab(sheet);
  document.body.append(sheet);
  chat = sheet;
  chatDispose = box.dispose;
  $('pipbot')?.setAttribute('aria-expanded', 'true');
  box.focus();
}
function closeChat(returnFocus = false) {
  if (!chat) return;
  chat.remove(); chat = null;
  chatDispose?.(); chatDispose = null;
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
      el('h2', { text: t('Hi {name}, enter your PIN', { name: player.name || t('Player') }) }),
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
  go(isAdult(p) ? 'play' : 'pip');
});
// Each provider has its own identity. An existing Google account is never silently linked by e-mail.
// Firebase uses the browser with a separate 18+ check. The other options are Google (password and two-step
// verification), MetaMask (the wallet signs a plain message), or a name and a password with no e-mail. The server
// keeps a keyed hash of the Google number, the address or the name, the player's tag and number, and the bot-check
// verdict. Never an e-mail, a real name or a photo. The same account opens the forum and the wiki (sso.html).
/** @type {string | null} the session of an account made a moment ago; kept in memory only */
let newAccount = null;
/** The session is over on this device. The key it was opened with is remembered, so the player finds the same account
 * again. Nothing is sent. @param {Player} me */
function lockAccount(me) {
  if (me.session) me.lastKey = me.signedInWith || 'google';
  me.session = null; me.share = false; me.signedInWith = null;
}
/** @param {Player} me @param {import('./api.js').SignIn} r @param {'google' | 'metamask' | 'password' | 'firebase'} how */
function signedIn(me, r, how) {
  if (store.current() !== me || !isAdult(me) || !me.pin || youngDoor) return;
  // Signing in shares nothing by itself: the sharing box stays as the player left it, unticked for a new player.
  Object.assign(me, { session: r.session, sessionUntil: r.expiresAt, tag: r.tag, userId: r.userId, signedInWith: how, lastKey: how });
  // Two keys can open a Google account, and each has its own games: a new, empty one may be the wrong door.
  newAccount = r.created && (how === 'google' || how === 'firebase') ? r.session : null;
  store.save();
  // Sent here by the forum, the wiki or the books for 18 and over to sign in first: back to where they asked.
  const back = sessionStorage.getItem('sso.return');
  if (back && (back.startsWith(location.origin + '/sso.html') || back === location.origin + ADULT_BOOKS_PLACE)) { sessionStorage.removeItem('sso.return'); location.href = back; return; }
  render();
  focusAccount();
}
/** The key that was just used is gone from the page: the keyboard and the reader go on where the account now stands. */
const focusAccount = () => /** @type {HTMLElement | null} */ (document.querySelector('[data-account-focus]'))?.focus();
// Tie the private summary and history to the player who opened them.
/** @param {Player} me */
function sharedWorlds(me) {
  const session = me.session;
  if (!session || unlockedPlayer() !== me || youngDoor) return null;
  const life = new AbortController();
  const previous = disposePage;
  disposePage = () => { life.abort(); previous(); };
  // A new local membership, address or game list invalidates a previous
  // reading. Only the server can decide which games actually have a root.
  const snapshot = () => {
    const { wallet, dao, cryptoReady, games } = me;
    return {
      showWallet: walletReady(me), games, mosaicCanvas,
      current: () => unlockedPlayer() === me && !youngDoor && me.session === session &&
        me.wallet === wallet && !!me.dao === !!dao && me.dao?.address === dao?.address &&
        me.dao?.joinedAt === dao?.joinedAt && me.cryptoReady === cryptoReady && me.games === games,
    };
  };
  window.addEventListener('storage', () => {
    if (session !== me.session && unlockedPlayer() === me) render();
  }, { signal: life.signal });
  return collection(session, snapshot, factsView, life.signal);
}

/** A failed private request may belong to a closed panel or an earlier login.
 * @param {Player} me @param {Player['session']} session @param {unknown} error */
function expiredLogin(me, session, error) {
  if (/** @type {import('./api.js').ApiError} */ (error).status !== 401 || !session ||
      me.session !== session || unlockedPlayer() !== me || youngDoor) return false;
  lockAccount(me);
  store.save(); render();
  return true;
}

/** @param {import('./device-totals.js').Totals} totals */
const totalsView = ({ games, wins, generations, badges }) => el('div', { class: 'profile-stats' }, [
  el('p', { text: t('Wins against {ai}: {w} of {n} games.', { ai: AI_NAME, w: wins, n: games }) }),
  el('p', { text: t('Generations') + ' · ' + generations }),
  ...Object.entries(badges).map(([id, n]) => el('span', { text: t(BADGES[/** @type {import('./traits.js').Badge} */ (id)]) + ' × ' + n })),
]);

/** This device, the private backup and the wallet draft, kept apart. Each remote
 * panel is read only when opened and discarded on close, navigation or handover.
 * @param {Player} me */
function privateProfiles(me) {
  const local = deviceTotals(me.games, isFacts);
  const box = el('section', { class: 'player-card private-profiles tw:grid tw:gap-3', 'aria-labelledby': 'gaming-title' }, [
    el('h2', { id: 'gaming-title', text: plain('Private gaming profile') }),
    el('details', { class: 'shared-worlds' }, [el('summary', { text: plain('This device') }),
      el('p', { class: 'soft', text: t('Games played on this device.') }), totalsView(local)]),
  ]);
  const session = me.session;
  if (!session || !reusableSession(me)) return box;
  /** @param {string} label @param {(session: string, signal: AbortSignal, active: () => boolean) => Promise<HTMLElement>} read */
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
        unlockedPlayer() === me && me.session === session && !youngDoor && reusableSession(me);
      body.replaceChildren();
      if (!active()) return;
      body.textContent = t('Loading the gallery…');
      try {
        const content = await read(/** @type {string} */ (session), signal, active);
        if (active()) body.replaceChildren(content);
      } catch (error) { if (active() && !expiredLogin(me, session, error)) body.replaceChildren(button(t('Try again'), load)); }
    };
    details.addEventListener('toggle', load);
  }
  panel(plain('Private backup'), async (session, signal, active) => {
    const { summary } = await api.deviceSummary(session, signal);
    const saved = el('div', {});
    const message = el('p', { role: 'status' });
    const save = /** @type {HTMLButtonElement} */ (button(plain('Save'), () => change(true), 'primary'));
    const erase = /** @type {HTMLButtonElement} */ (button(plain('Erase'), () => change(false), 'clay'));
    const ask = { save: plain('Replace the private backup with the totals and badges shown here? Only you can see them.'),
      erase: plain('Delete the private backup? Your games stay on this device.') };
    save.dataset.tip = ask.save; erase.dataset.tip = ask.erase;
    /** @param {import('./device-totals.js').Totals | null} summary */
    const paint = summary => {
      erase.hidden = !summary;
      save.hidden = !local.games;
      saved.replaceChildren(el('strong', { text: plain('An account') }),
        summary ? totalsView(summary) : el('p', { text: plain('No saved world details yet.') }));
    };
    async function change(/** @type {boolean} */ replace) {
      if (!active() || save.disabled || !window.confirm(replace ? ask.save : ask.erase) || !active()) return;
      save.disabled = erase.disabled = true;
      message.textContent = '';
      try {
        const updated = replace ? await api.saveDeviceSummary(session, local) : await api.deleteDeviceSummary(session);
        if (!active()) return;
        paint(updated.summary);
        message.textContent = plain('Done');
      } catch (error) {
        if (active() && !expiredLogin(me, session, error)) message.textContent = plain('That did not work. Try again.');
      } finally { save.disabled = erase.disabled = false; }
    }
    paint(summary);
    return el('div', { class: 'tw:grid tw:gap-2' }, [
      el('p', { class: 'soft', text: plain('A private backup saves only your totals and badges on your account. You can replace or delete it at any time.') }),
      saved, el('strong', { text: plain('This device') }), totalsView(local), el('div', { class: 'actions' }, [save, erase]), message]);
  });
  panel(plain('Crypto profile') + ' · NFT', async (session, signal) => {
    const { worlds } = await api.nftProfile(session, signal);
    const result = el('div', {}, el('p', { class: 'soft', text: plain('Wallet preview only. Nothing was minted.') }));
    if (!worlds.length) { result.append(el('p', { text: plain('No saved world details yet.') })); return result; }
    // One world at a time, even for a long play history.
    let at = 0;
    const card = el('div', { class: 'profile-stats', 'aria-live': 'polite' });
    const back = /** @type {HTMLButtonElement} */ (button(t('Back'), () => show(at - 1))), next = /** @type {HTMLButtonElement} */ (button(t('Next'), () => show(at + 1)));
    function show(/** @type {number} */ n) {
      if (n < 0 || n >= worlds.length) return;
      at = n;
      const { id, metadata, measurements } = worlds[at];
      const [generations, , rank] = metadata.attributes;
      card.replaceChildren(el('strong', { text: id + ' · ' + (at + 1) + ' / ' + worlds.length }),
        el('p', { text: measurements.size + ' × ' + measurements.size + ' · ' + t('Generations') + ' ' + generations.value + ' · ' + t('Rank') + ' ' + rank.value }),
        ...measurements.badges.map(b => el('span', { text: t(BADGES[b]) })));
      back.disabled = at === 0;
      next.disabled = at + 1 === worlds.length;
    }
    result.append(card);
    if (worlds.length > 1) result.append(el('div', { class: 'actions' }, [back, next]));
    show(0);
    return result;
  });
  return box;
}

/** Strip nicknames, private answers and wallet links from every shared game.
 * Drawings, scores and DAO membership stay. @param {Player} me */
function removeSharedDetails(me) {
  const session = me.session;
  if (!session || !reusableSession(me)) return null;
  const label = plain('Remove details from shared games');
  const status = el('p', { class: 'soft', role: 'status' });
  const active = () => status.isConnected && unlockedPlayer() === me && me.session === session && !youngDoor;
  const remove = /** @type {HTMLButtonElement} */ (button(label, () => {
    if (!active()) return;
    const dialog = /** @type {HTMLDialogElement} */ (el('dialog', { class: 'share-review', 'aria-labelledby': 'remove-title', 'aria-describedby': 'remove-description' }));
    const cancel = button(plain('Cancel'), () => dialog.close());
    cancel.autofocus = true;
    const confirm = button(label, async () => {
      if (!active() || !dialog.open) return;
      dialog.close();
      remove.disabled = true;
      // Stop offering these details on this device even if the server is unreachable.
      me.share = false; store.save();
      status.textContent = plain('Erasing…');
      try {
        const { changed } = await api.removeGameDetails(session);
        if (!active()) return;
        document.querySelectorAll('.private-profiles details[open]').forEach(d => d.removeAttribute('open'));
        status.textContent = plain('Details removed.') + ' · ' + changed;
      } catch (error) {
        if (active() && !expiredLogin(me, session, error)) status.textContent = plain('That did not work. Try again.');
      } finally { remove.disabled = false; }
    }, 'clay');
    dialog.append(el('h2', { id: 'remove-title', text: label }),
      el('p', { id: 'remove-description', text: plain('Remove nicknames, private answers and wallet links from all shared games? Drawings, scores and DAO membership stay.') }),
      el('div', { class: 'share-actions' }, [cancel, confirm]));
    dialog.onclose = () => leave(dialog);
    status.after(dialog); dialog.showModal();
  }));
  return el('div', { class: 'tw:grid tw:gap-2' }, [remove, status]);
}

/** The step after erasing a Firebase player: the sign-in itself, which only its owner can delete. A link, so that the
 * player's own tap opens the window. @param {string} path */
function deleteSignIn(path) {
  const dialog = /** @type {HTMLDialogElement} */ (el('dialog', { class: 'share-review', 'aria-labelledby': 'sign-in-title', 'aria-describedby': 'sign-in-text' }));
  const title = el('h2', { id: 'sign-in-title', tabindex: '-1', autofocus: true, text: t('One more step: your sign-in') });
  dialog.append(title,
    el('p', { id: 'sign-in-text', text: t('Your player and their games are erased. Firebase still keeps the email address you signed in with. To delete it too, sign in once more to confirm.') }),
    el('div', { class: 'share-actions' }, [button(t('Keep my sign-in'), () => dialog.close()),
      el('a', { class: 'btn clay', href: (inApp() ? SITE_URL : '') + path + (store.slow() ? '-large' : ''), target: '_blank', rel: 'noopener noreferrer', text: t('Delete Firebase sign-in'), onclick: () => dialog.close() })]));
  dialog.onclose = () => leave(dialog);
  document.body.append(dialog); dialog.showModal();
}

/** @param {Player} me */
function accountOptions(me) {
  if (me.session) {
    const google = !me.signedInWith || me.signedInWith === 'google';
    return [el('p', { class: 'unlocked', 'aria-hidden': 'true' }, [el('span', { class: 'key-art', html: keyArt(KEY_COLOURS[me.signedInWith || 'google']) }), el('span', { class: 'stamp', text: t('Unlocked!') })]),
      el('p', { class: 'hint', 'data-account-focus': true, tabindex: '-1', text: google ? t('Signed in with Google. Your shared games are kept as player {id}.', { id: me.userId || '…' }) : t('Signed in. Your shared games are kept as player {id}.', { id: me.userId || '…' }) }),
      el('p', { class: 'soft', text: t('Bot check: {v}.', { v: VERDICT_TEXT()[(me.humanCheck && me.humanCheck.verdict) || 'unchecked'] }) }),
      serverFacts?.firebaseAuth && newAccount === me.session ? el('p', { class: 'key-new', role: 'status', text: t('This is a new account, so it has no games yet. If you expected your earlier games, sign out and use the other key.') }) : null,
      sharedWorlds(me),
      el('div', { class: 'actions' }, button(google ? t('Sign out of Google') : t('Sign out'), async () => { try { await api.signOut(/** @type {string} */ (me.session)); } catch {} lockAccount(me); store.save(); render(); focusAccount(); }, 'clay'))];
  }
  const human = () => me.humanCheck && me.humanCheck.proof;
  /** @param {unknown} error */
  const whyNot = (error) => {
    const { status, message } = /** @type {import('./api.js').ApiError} */ (error);
    return message === 'Window unavailable' ? t('The sign-in window was blocked. Allow pop-ups for this page, then try again.')
      : status === 429 || status === 423 ? t('Too many tries. Wait a minute, then try again.')
      : status === 404 ? t('This sign-in is switched off right now. Try again later or use another key.')
      : t('Sign-in was cancelled or failed. Try again.');
  };
  // Firebase: its own window, which asks for 18+ first. It stays shut until the server says that it is on.
  const firebase = el('div', { class: 'key-panel', hidden: true }), message = el('p', { class: 'soft', role: 'status' });
  const current = () => firebase.isConnected && !firebase.hidden && store.current() === me && !me.session && isAdult(me) && !!me.pin && !youngDoor;
  const sign = button(t('Sign in') + ' · Firebase', async () => {
    if (!current() || sign.hasAttribute('disabled')) return;
    sign.setAttribute('disabled', '');
    message.textContent = t('Signing in…');
    try {
      if (inApp()) {
        const result = await signInThroughBrowser({ human: human(), playerId: me.id });
        if (current()) signedIn(me, result, howSignedIn(result));
        return;
      }
      const token = await firebaseCredential(current, store.slow());
      if (!token || !current()) { message.textContent = ''; return; }
      const result = await api.signInWithFirebase(token, human());
      if (current()) signedIn(me, result, 'firebase');
      else await api.signOut(result.session).catch(() => {});
    } catch (error) {
      message.textContent = /** @type {{ reason?: string }} */ (error).reason === 'cancelled' ? '' : whyNot(error);
    } finally { sign.removeAttribute('disabled'); }
  }, 'primary');
  firebase.append(el('p', { class: 'soft', text: t('A new window opens. Google keeps your email address for this sign-in. The game does not store it.') }),
    el('div', { class: 'actions' }, sign), message);
  const box = el('div', { class: 'google-box' }), note = el('p', { class: 'soft', role: 'status' });
  if (inApp()) {
    // In the Android app Google refuses its button (a WebView), so the phone's own browser signs in and hands the app
    // a one-time code (public/app-bridge.js, server/app-link.js). The browser page also offers a name and a password.
    box.append(button(t('Sign in with Google'), async () => {
      note.textContent = t('Signing in…');
      try { const r = await signInThroughBrowser({ human: human(), playerId: me.id }); signedIn(me, r, howSignedIn(r)); }
      catch (error) { note.textContent = /** @type {{ reason?: string }} */ (error).reason === 'cancelled' ? '' : t('Google sign-in did not work. Try again later.'); }
    }, 'primary'));
  }
  // Google's own script comes only when its button is on the screen, and only once.
  let asked = inApp();
  const showGoogle = () => remoteConfig().then((c) => {
    if (asked || !box.isConnected || panels.google.hidden) return;
    asked = true;
    if (!c.googleClientId) { note.textContent = t('Coming soon'); return; }
    googleButton(box, c.googleClientId, async (credential) => {
      note.textContent = t('Signing in…');
      try { signedIn(me, await api.signInWithGoogle(credential, human()), 'google'); } catch { note.textContent = t('Google sign-in did not work. Try again later.'); }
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
      const c = await api.walletChallenge(address);
      const hex = '0x' + [...new TextEncoder().encode(c.message)].map((b) => b.toString(16).padStart(2, '0')).join('');
      const signature = /** @type {string} */ (await eth.request({ method: 'personal_sign', params: [hex, address] }));
      signedIn(me, await api.signInWithWallet(c.nonce, signature, human()), 'metamask');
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
    if (!r.recoveryCode) return signedIn(me, r, 'password');
    // The recovery code is shown once, before anything else: it is the only way back to a forgotten password.
    Object.assign(me, { session: r.session, sessionUntil: r.expiresAt, tag: r.tag, userId: r.userId, signedInWith: 'password', lastKey: 'password' });
    store.save();
    passNote.replaceChildren(el('strong', { text: t('Your recovery code: {code}. Write it down: it is the only way to set a new password, because we keep no e-mail.', { code: r.recoveryCode }) }), ' ',
      button(t('Done'), () => signedIn(me, r, 'password'), 'primary'));
  };
  /** @param {boolean} create */
  const usePassword = async (create) => {
    const wrong = check();
    if (wrong) { passNote.textContent = wrong; return; }
    passNote.textContent = t('Signing in…');
    try { withCode(await api.signInWithPassword(name.value.normalize('NFKC').trim(), password.value, create, human())); } catch (error) { passNote.textContent = why(error); }
  };
  const recover = async () => {
    const wrong = check();
    if (wrong) { passNote.textContent = wrong; return; }
    try { withCode(await api.recoverPassword(name.value.normalize('NFKC').trim(), code.value, password.value, human())); } catch (error) { passNote.textContent = why(error); }
  };
  // Pick a key: one way in each. The chosen key's lock opens right below it. When Firebase is on, two of the keys can mean
  // Google and they open different accounts. So those two say whose games they hold, and nothing is chosen for a player
  // who has not signed in on this device before.
  const panels = {
    google: el('div', { class: 'key-panel' }, [el('p', { class: 'soft', text: t('Sign in with Google to keep your games in the gallery and on the leaderboard. Turn on two-step verification in your Google account: Google then asks for a second step every time.') }), box, note]),
    firebase,
    metamask: el('div', { class: 'key-panel', hidden: true }, [el('div', { class: 'actions' }, button(t('Sign in with MetaMask'), metamask)), walletNote]),
    password: el('div', { class: 'key-panel', hidden: true }),
  };
  /** @typedef {keyof typeof panels} Key */
  /** @type {Key | null} */
  let chosen = null;
  let both = false; // is Firebase on?
  /** @param {Key | null} which */
  const pick = (which) => {
    chosen = which;
    for (const [k, panel] of Object.entries(panels)) panel.hidden = k !== which;
    keyRing.querySelectorAll('.key').forEach((b) => b.setAttribute('aria-pressed', String(b.getAttribute('data-key') === which)));
    if (which === 'google') showGoogle();
  };
  /** @param {Key} k @param {string} name @param {string} [line] what a door opens */
  const key = (k, name, line) => el('button', { class: line ? 'key door' : 'key', type: 'button', 'data-key': k, 'aria-pressed': 'false', onclick: () => pick(k) },
    [el('span', { class: 'key-art', html: keyArt(KEY_COLOURS[k]) }), line ? el('span', { class: 'door-words' }, [
      el('span', { class: 'door-name', text: name }), el('span', { class: 'door-line', text: line }),
      me.lastKey === k ? el('span', { class: 'door-last', text: t('You used this key last time.') }) : null,
    ]) : el('span', { text: name })]);
  const keyRing = el('div', { class: 'key-ring', role: 'group', 'aria-label': t('Pick a key') });
  const apart = el('p', { class: 'soft apart', text: t('These two keys open different accounts, even with the same Google address. Games saved with one do not appear with the other.') });
  /** @param {Partial<ServerConfig> | null} c */
  const hang = (c) => {
    both = !!c?.firebaseAuth;
    const original = !both || inApp() || !!c?.googleClientId;
    keyRing.classList.toggle('doors', both);
    keyRing.replaceChildren(...[
      original ? key('google', both ? t('Original Google sign-in') : 'Google', both ? t('For games you already saved with Google.') : '') : null,
      both ? panels.google : null,
      both ? key('firebase', t('Email or Google'), t('A separate account. For new players, or if you used it before.')) : null,
      both ? panels.firebase : null,
      both && original ? apart : null,
      key('metamask', 'MetaMask'), key('password', t('Name')),
      ...(both ? [] : [panels.google]), panels.metamask, panels.password,
    ].filter((node) => node !== null));
    const last = me.lastKey && keyRing.querySelector(`[data-key="${me.lastKey}"]`) ? me.lastKey : null;
    pick(chosen || last || (both || !c ? null : 'google'));
  };
  panels.password.append(
    el('div', { class: 'account-password' }, [el('p', { class: 'soft', text: t('Or a name and a password, with no e-mail') }),
      el('label', { for: 'account-name', text: t('Name') }), name, el('label', { for: 'account-password', text: t('Password') }), password,
      el('div', { class: 'actions' }, [button(t('Sign in'), () => usePassword(false)), button(t('Make an account'), () => usePassword(true))]),
      el('details', {}, [el('summary', { text: t('Forgot the password?') }), el('label', { for: 'account-code', text: t('Recovery code') }), code,
        el('p', { class: 'soft', text: t('Type the new password in the box above.') }), el('div', { class: 'actions' }, button(t('Set the new password'), recover))]),
      passNote]));
  // Nothing is opened for the player until the server has said which keys there are.
  hang(serverFacts);
  if (!serverFacts) remoteConfig().then((c) => { if (keyRing.isConnected) hang(c); });
  return [el('h3', { class: 'key-title', 'data-account-focus': true, tabindex: '-1', text: t('Pick a key') }), keyRing];
}
// The keys, each its own colour; a small drawn key in the game's sticker style.
/** How a sign-in through the phone's browser was made, for the key it shows. @param {import('./api.js').SignIn & { method?: unknown }} r */
const howSignedIn = (r) => (r.method === 'firebase' || r.method === 'metamask' || r.method === 'password' ? r.method : 'google');
const KEY_COLOURS = /** @type {Record<string, string>} */ ({ google: '#1F5FA8', firebase: '#674193', metamask: '#E2761B', password: '#1F7A45' });
/** @param {string} colour */
const keyArt = (colour) => `<svg viewBox="0 0 64 32" aria-hidden="true"><circle cx="14" cy="16" r="11" fill="${colour}" stroke="currentColor" stroke-width="3"/><circle cx="14" cy="16" r="4" fill="#FBF6EA" stroke="#1E2A44" stroke-width="2"/><path d="M25 16h33M48 16v8M56 16v6" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round"/><path d="M25 16h33M48 16v8M56 16v6" fill="none" stroke="${colour}" stroke-width="2.5" stroke-linecap="round"/></svg>`;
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
  [t('Back')]: t('Go back one step.'), [t('Random')]: t('Fill the square with random cells.'), [t('Clear')]: t('Clear every cell in this square.'), [t('Cancel')]: t('Stop this game and go home.'),
  [t('Stop')]: t('Stop the run and go back to drawing.'), [t('Life continues')]: t('Your prophecy: life on the board goes on.'), [t('Life dies out')]: t('Your prophecy: every cell will be gone.'),
  [t('Skip to the end')]: t('Jump straight to how the world ends.'), [t('Watch it again')]: t('Play the whole game again from the start.'), [t('Gallery')]: t('See everyone’s mosaics.'),
});
const tipHud = () => { const tips = HUD_TIPS(); $('hud').querySelectorAll('.btn').forEach((b) => { const tip = tips[/** @type {string} */ (b.textContent)]; if (tip) b.setAttribute('data-tip', tip); }); };
// The guided tour for the page in view: the top bar first, then what matters on the page, then Pip and the bottom
// bar. `brief` is the short tour a first drawing gets by itself: the board, the round button, the green arrow and Pip.
const beenToured = () => { try { return !!localStorage.getItem('gol.toured'); } catch { return true; } };
// The menu's sections introduce themselves on a first visit: a card or two on the page, once per device, always with Skip.
/** @returns {string[]} */
const introduced = () => { try { const seen = JSON.parse(localStorage.getItem('gol.introduced') || '[]'); return Array.isArray(seen) ? seen : []; } catch { return [...INTRODUCED]; } };
const INTRODUCED = new Set(['games', 'gallery', 'leaderboard', 'friends', 'stations']);
/** @typedef {{ element: string, popover: { title: string, description: string, link?: { label: string, href: string } } }} TourStep */
/** @param {string} route @param {{ brief?: boolean, intro?: boolean }} [options] */
function runTour(route, { brief = false, intro = false } = {}) {
  /** @param {string} element @param {string} title @param {string} description @returns {TourStep} */
  const step = (element, title, description) => ({ element, popover: { title, description } });
  /** @param {string} element @param {string} title @param {string} key */
  const guide = (element, title, key) => step(element, title, t(handbookText(key)));
  const drawing = [
    step('.boardwrap', t('The board'), t('Tap squares to bring them to life. On big boards, drag to draw and pinch with two fingers to zoom.')),
    step('.board-tools', t('Round tools'), t('Random fills the square for you. Clear empties it.')),
    step('.playpad', t('Wake it up'), t('Run your drawing on its own, to see what it does before you go on.')),
    guide('.btn.arrow.next', t('Next level'), 'bar.next'),
    guide('.btn.arrow.prev', t('Previous level'), 'bar.prev'),
    guide('.quit', t('End game'), 'bar.end'),
  ];
  const round = route === 'play' && !['shared', 'opponent', 'pick', 'worlds'].includes(game.screen); // a round explains its own bar, button by button
  const page = /** @type {Record<string, TourStep[]>} */ ({
    home: [
      guide('.home-sky .btn.go', t('Play'), 'start.practice'),
      step('.home-players', t('Choose player'), t('Pick your player, or make a new one. Several people can share one device.')),
      guide('.arrival .guides', t('Discover'), 'start.discover'),
      guide('.theme.gear', t('Menu'), 'corner.gear'),
    ],
    games: [guide('.scene-card[data-game="stars"]', t('Pip’s games'), 'scene.play'), guide('.scene-card[data-game="life"]', t('The Game of Life'), 'start.practice')],
    friends: [guide('.hero-row', t('Unsung Heroes'), 'hero.row'), guide('.playpad', t('Show them again'), 'hero.pad')],
    who: [step('.picks', t('Who is playing?'), t('Pick your player, or make a new one. Several people can share one device.'))],
    play: game.screen === 'shared' ? [step('.sw-board', t('One shared world'), t('Pick who you play, then draw with patterns or by hand. Every round has a set number of squares.')), step('.sw-shapes', t('Units'), t('Tap a unit, then the board. You can also drag it.')), step('.sw-menu-key', t('Game menu'), t('How this game works') + ' · ' + t('Practice') + ' · ' + t('Other ways to play'))]
      : game.screen === 'opponent' ? [step('.picks', t('Who do you play against?'), t('Pip draws on your board too, with no more squares than you, and makes his own prophecy.'))]
      : game.screen === 'predict' ? [step('.forecast-choices', t('Your prophecy'), t('Choose a prediction, then press Play.')), guide('.btn.arrow.prev', t('Previous level'), 'bar.prev'), guide('.quit', t('End game'), 'bar.end')]
        : game.screen === 'result' && game.run && !game.run.done ? [step('.playpad', t('Pause'), t('Stop the world for a moment, and let it run again.')), guide('.btn.arrow.next', t('Skip to the end'), 'bar.skip'), guide('.quit', t('End game'), 'bar.end')]
          : game.screen === 'result' ? [step('.scoreline, .stats', t('The score'), game.foe ? pipRules() : t('Your wins against Beep, and a face for how it is going.')), guide('#hud', t('After the game'), 'bar.after')]
            : round ? drawing : [],
    leaderboard: [step('.tabs', t('Four boards'), t('Teams, humans, the AI and the game itself. Tap a heading in the table to sort it.'))],
    gallery: [step('.filters', t('Filters'), t('Show games from wallet players, public profiles or this device.')), guide('.tile-play', t('Play'), 'tile.play'), guide('.tile-open', t('Mosaics'), 'tile.open')],
  })[route] || [];
  const pip = guide('#pipbot', t('Pip the Bot'), 'pip.talk');
  // What this section is for, in the middle of the screen, before its parts light up one by one.
  const opening = /** @type {Record<string, TourStep>} */ ({
    games: step('', t('Pip’s games'), t('Scores stay on this device until you share one.')),
    gallery: step('', t('Gallery'), t('Everyone’s mosaics.') + ' ' + t('Only the worlds you share go to the public gallery.')),
    friends: step('', t('Unsung Heroes'), t('This game is made to reach them. Pip keeps a heart for each one.')),
    stations: step('', t('Pip’s twelve stations'), t('Pip’s journey has twelve stations, one for each animal of the zodiac. Each station has a challenge for a world. The worlds you make earn the stickers.')),
  })[route];
  const steps = /** @type {TourStep[]} */ (intro ? [...(opening ? [opening] : []), ...page] : route === 'home' ? page : brief ? [drawing[0], drawing[2], drawing[3], pip] : [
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
  steps[steps.length - 1].popover.link = route === 'home' || intro
    ? { label: t('How to play'), href: '#learn' }
    : { label: t('Help'), href: '#handbook' };
  startTour(steps, { done: t('Done'), next: t('Next'), back: t('Back'), close: route === 'home' || intro ? t('Skip') : t('Close'), screen: intro,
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
/** The first visit to a section from inside the game. A link from outside opens the page itself, with nothing over it.
 * @param {string} route */
function introduce(route) {
  if (!INTRODUCED.has(route) || introduced().includes(route) || youngDoor || !$('intro').hidden) return;
  if (asksYear(route, store.current(), yearTold)) { introduceNext = route; return; } // after the question
  queueMicrotask(() => {
    if (shown !== route || currentRoute() !== route || touring() || document.querySelector('dialog[open]')) return;
    try { localStorage.setItem('gol.introduced', JSON.stringify([...introduced(), route])); } catch { return; }
    runTour(route, { intro: true });
  });
}
/** @param {Player} p */
const againstPip = (p) => p.games.filter((g) => !g.versus); // games against humans stay off the score
/** @param {Player} p */
const score = (p) => ({ wins: againstPip(p).filter((g) => g.right).length, games: againstPip(p).length });
/** @param {Child[]} words @param {Child | Child[]} side */
const twoColumns = (words, side) => el('div', { class: 'stage' }, [el('div', { class: 'words' }, words), el('div', { class: 'boardwrap' }, side)]);
/** @param {Child[]} children @param {string} [cls] */
const column = (children, cls = '') => el('div', { class: `column ${cls}` }, children);
// How a player is remembered: any of three kinds, picked in order like every question (first green, second orange,
// third red and green). Crypto is for adults only.
const PROFILE_KINDS = [['anonymous', 'Anonymous profile'], ['crypto', 'Crypto profile'], ['public', 'Public profile']];
// The translations were written when the game was for 16 and over. The age in a sentence follows MIN_AGE, in each
// language's own digits, so the 35 translations stay true without being written again.
/** @param {string} text */
const withAge = (text) => {
  /** @param {string} digits */
  const inDigits = (digits) => [...String(MIN_AGE)].map((d) => digits[Number(d)]).join('');
  return text.replace(/16/g, String(MIN_AGE)).replace(/১৬/g, inDigits('০১২৩৪৫৬৭৮৯')).replace(/۱۶/g, inDigits('۰۱۲۳۴۵۶۷۸۹')).replace(/١٦/g, inDigits('٠١٢٣٤٥٦٧٨٩'));
};
/** @param {Player | null} p @returns {string[]} */
const kindsOf = (p) => (p && (p.profileTypes || (p.profileType ? [p.profileType] : []))) || [];
/** @param {string[]} initial @param {(picks: string[]) => void} onChange @param {{ allowCrypto?: boolean }} [options] */
function kindPicker(initial, onChange, { allowCrypto = true } = {}) {
  let picks = initial.filter((k) => allowCrypto || k !== 'crypto');
  const group = el('div', { class: 'people', role: 'group', 'aria-label': t('How should this player be remembered?') });
  const paint = () => /** @type {NodeListOf<HTMLElement>} */ (group.querySelectorAll('[data-kind]')).forEach((b) => {
    const at = picks.indexOf(/** @type {string} */ (b.dataset.kind));
    b.className = 'person' + (at >= 0 ? ` pick-${at + 1}` : '');
    b.setAttribute('aria-pressed', String(at !== -1));
  });
  for (const [k, label] of PROFILE_KINDS) {
    group.append(el('button', { class: 'person', type: 'button', 'data-kind': k, 'aria-pressed': 'false', text: t(label), disabled: !allowCrypto && k === 'crypto',
      title: !allowCrypto && k === 'crypto' ? t('Crypto is for players of 18 and over.') : null,
      onclick: () => { picks = picks.includes(k) ? picks.filter((x) => x !== k) : [...picks, k]; paint(); onChange(picks); } }));
  }
  paint();
  return group;
}

// Keep the first setup focused. These shortcuts only exist inside an unlocked adult profile.
/** @param {Player} me @param {boolean} [inWallet] */
function profilePaths(me, inWallet = false) {
  if (youngDoor || unlockedPlayer() !== me || signingUp(me)) return null;
  const suffix = store.slow() ? '?slow=1' : '';
  return el('nav', { class: 'profile-paths tw:grid tw:grid-cols-2 tw:md:grid-cols-4 tw:gap-2', 'aria-label': t('Discover') }, [
    inWallet ? link(t('Your player'), '#players') : link(t('Wallet'), '#wallet'),
    link(t('Pip’s games'), '#games'),
    link(t('The community'), 'community.html' + suffix),
    el('a', { class: 'btn', href: 'dao.html' + suffix, 'data-tip': t(handbookText('nav.dao')), text: 'DAO' }),
  ]);
}

// How a player appears on the leaderboard: their public nickname or made-up name, then their player number.
/** @param {Player} me */
const boardName = (me) => publicIdentity(me).handle;
// ---------- state ----------
/**
 * A board on the screen that a running world or drawing is shown on.
 * @typedef {{ el: HTMLElement, show: (g: Uint8Array) => void }} BoardView
 * @typedef {BoardView & { mosaic: (levels: string, right: boolean) => void }} WorldView
 * @typedef {{ view: BoardView, gen?: HTMLElement, sides?: HTMLElement[], status?: HTMLElement }} LiveBoard what the timers repaint while a board runs
 * @typedef {{ alive: Preview['alive'], population: number, gen: number, mine?: number, his?: number }} Hint what a drawing did on its own, or with Pip's squares
 * @typedef {{ id: string, isPublic: boolean, end: string, level: number, size: number, team: string | null | undefined, name: string | null }} ParentWorld
 * @typedef {{ guess?: Guess | null, from: string, cap: number }} Versus
 */
/**
 * The game in progress: one at a time on this device.
 * @typedef {object} GameState
 * @property {string} screen 'opponent', 'shared', 'pick', 'worlds', 'draw8', 'draw16', 'predict' or 'result'
 * @property {Versus | null} versus the other player's board and prophecy, when playing against a human
 * @property {import('./duel.js').Foe | null} foe Pip's side, when he is the opponent on the board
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
const game = { screen: 'shared', versus: null, foe: null, lead: null, small: new Uint8Array(64), big: new Uint8Array(256), guess: null, run: null, timer: undefined, live: null, last: null,
  hint: { draw8: null, draw16: null }, preview: null, played: 0, replaying: false, paused: false,
  level: 0, parent: null, rival: 'pip' }; // level: 0 for a new world, 1 and up for a continued one; parent: the world it grows from; rival: the opponent last chosen
// versus: the other player's finished game when playing against a human, otherwise null // foe: Pip's squares and prophecy, otherwise null (playing Beep) // hint: what each drawing did on its own; preview: the one running now
let nextMark = Math.floor(Math.random() * MARKS); // the player's block style: the next one in every new match
let boardTab = 'arcade'; // which leaderboard is showing: Pip's games first, then the four Life boards
// Scores from Pip's games: on this device for a player, only for this visit for a guest, shared only by choice.
const scores = createScoreBook(unlockedPlayer, () => store.save());
let firstRun = false; // true while a first-time visitor is choosing a language
let choosing = false; // a fragment or a new tab cannot open the list of local players
let practiceAllowed = false; // valid only while this practice page stays open
let yearTold = false; // a guest's adult answer before the leaderboard or the gallery. Home forgets it, as it forgets the last player
let introduceNext = ''; // the section whose first-visit card waits behind that question
let askingAge = false; // the practice page is showing its one age question before the board
/** @type {'games' | 'friends' | 'known' | 'data'} */
let hubPart = 'games'; // the open part of the player's own page
let practiceAt = ''; // a section of the practice page to open at (after the age question)
/** @type {PracticeRound | null} Retain the drawing during presentation changes on the same page. */
let practiceRound = null;
// The team colours on the shared world's dark board, each at least 3 to 1 against it.
/** @type {Record<string, string>} */
const SHARED_COLORS = { red: '#FF4D6D', green: '#7CEBBF', blue: '#93C8FF' };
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
let walletOnArrival = false; // only the explicit shortcut should skip the start of the page
/** @param {Event} event @param {boolean} [quiz] */
function showWalletPanel(event, quiz = true) {
  if (event.defaultPrevented || (event instanceof MouseEvent && (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button))) return;
  keepOpen = quiz ? 'wallet' : 'google';
  closeChat();
  if (currentRoute() === 'wallet') { render(); if (quiz) focusWalletStep(); }
  else walletOnArrival = quiz;
}
// Keep a short question with its choices. On a small screen put its progress
// and prompt first, above the fixed play controls.
function focusWalletStep(opening = false) {
  const step = view.querySelector('details.keep[open] [data-wallet-focus]');
  if (!(step instanceof HTMLElement)) return false;
  const card = step.closest('details');
  if (card && card.offsetHeight <= view.clientHeight - 32) {
    card.scrollIntoView({ block: 'nearest' });
    if (opening && document.activeElement === card.firstElementChild) return true;
  } else {
    (card?.querySelector('#wallet-progress') || step).scrollIntoView({ block: 'start' });
    step.scrollIntoView({ block: 'nearest' });
  }
  step.focus({ preventScroll: true });
  return true;
}
/** @type {'kids' | 'teens' | 'both' | null} */
let youngDoor = null; // Pip's place for a player just found too young: the garden under 13, the workshop from 13 to 17. Memory only
const stopTimers = () => { clearInterval(galleryTimer); tileStop?.(); clearInterval(tileTimer); tileStop = null; };

// ---------- mosaics ----------
/** @param {HTMLCanvasElement} canvas @param {string | null | undefined} levels @param {boolean} right */
function paintLevels(canvas, levels, right) {
  if (!levels) levels = '0'.repeat(N * N); // a game kept without its mosaic shows an empty one
  const size = Math.round(Math.sqrt(levels.length));
  const palette = canvas.classList.contains('gallery-mosaic') ? (right ? GALLERY_WIN : GALLERY_LOSE) : (right ? WIN : LOSE);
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
/** The day a world on this device was made, in the player's language. Public worlds carry no date. @param {string | undefined} at */
function dayMade(at) {
  const day = new Date(at ?? NaN);
  if (Number.isNaN(day.getTime())) return '';
  try { return new Intl.DateTimeFormat(dateLanguage(), { day: 'numeric', month: 'short', year: 'numeric' }).format(day); } catch { return ''; }
}
/** @param {Pick<Mosaic, 'right' | 'foe'>} m */
const outcomeLabel = (m) => (m.foe ? (m.foe.won === null ? t('It’s a draw') : m.foe.won ? t('The player won') : t('{ai} won', { ai: PIP_NAME })) : m.right ? t('The player won') : t('{ai} won', { ai: AI_NAME }));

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
      if (game.foe) {
        const last = /** @type {LastGame} */ (game.last), now = squaresHeld(run.board), s = squarePoints(now.mine, now.his, squaresDrawn(), pipDrew()), lead = s.you.share + s.you.bonus - s.pip.share - s.pip.bonus;
        ahead = run.done ? last.foe?.won ?? null : lead ? lead > 0 : null;
        text = run.done ? outcomeLabel(last) : ahead === null ? '' : ahead ? t('You are ahead so far') : t('{ai} is ahead so far', { ai: PIP_NAME });
        if (run.done && ahead) text = t('You won');
      } else {
        ahead = run.done ? /** @type {LastGame} */ (game.last).right : (game.guess === 'lives') === population(run.board) > 0;
        text = run.done ? (game.versus ? duel(/** @type {LastGame} */ (game.last)).text : ahead ? t('You won') : t('{ai} won', { ai: AI_NAME })) : ahead ? t('Your prophecy is holding so far') : game.versus ? '' : t('{ai} is ahead so far', { ai: AI_NAME });
      }
      if (!run.done && ahead !== null && ahead !== game.lead) { if (game.lead !== null) sound.lead(ahead); game.lead = ahead; } // a beep when the lead changes hands
      spinning = !run.done;
    }
  }
  mini.classList.toggle('spinning', spinning);
  /** @type {Element} */ (mini.querySelector('.snake-smooth')).classList.toggle('faded', ahead === false);
  /** @type {Element} */ (mini.querySelector('.snake-square')).classList.toggle('faded', ahead === true);
  if ($('status').textContent !== text) $('status').textContent = text;
}

// A same-page language link does not fire hashchange. Open the list even when the
// visitor is still on the first suggestion or has already selected a group.
/** @param {Event} event @param {boolean} [browse] open at every group; otherwise at the few suggested languages */
function reopenLanguages(event, browse = true) {
  if (event instanceof MouseEvent && (event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)) return;
  // Let a returning visitor choose or cancel without leaving their page. This also
  // avoids a hash change, which would settle an active world or discard practice.
  if (shown !== 'language' && typeof HTMLDialogElement !== 'undefined' &&
      typeof HTMLDialogElement.prototype.showModal === 'function') {
    event.preventDefault();
    event.stopPropagation();
    shutMenus();
    const dialog = document.createElement('dialog');
    dialog.className = 'language-overlay';
    dialog.setAttribute('aria-labelledby', 'language-title');
    dialog.addEventListener('close', () => {
      leave(dialog);
      languageButton()?.focus({ preventScroll: true });
    }, { once: true });
    const picker = languagePicker({ firstRun: false, suggested: !browse, calm, choose: code => {
      dialog.close();
      chooseLanguage(code);
    } });
    dialog.append(button(t('Close'), () => dialog.close()), picker);
    view.append(dialog);
    dialog.showModal();
    return;
  }
  const picker = view.querySelector('.lingo');
  if (picker) {
    event.preventDefault();
    event.stopPropagation();
    shutMenus();
    picker.dispatchEvent(new Event('browse-languages'));
  }
}

// The two bars. Rebuilt when the page changes, never while a board is running, so a press is never lost.
/** @param {string} route */
function chrome(route) {
  const active = store.current();
  const me = active?.pin ? active : null;
  ringFraction = null; // the language may have changed
  status(route);
  // A tab or an installed app may outlive this player. Only the public
  // location belongs in the window title, never a nickname or result.
  const site = t('PIP the Bot LLM');
  const labelForPage = route === 'play' ? t('The Game of Life') : locationLabel(route);
  const title = labelForPage ? labelForPage + ' · ' + site : site;
  if (document.title !== title) document.title = title;
  view.setAttribute('aria-label', labelForPage || site);
  const skip = $('skip-view');
  skip.hidden = route === 'pip';
  skip.textContent = skip.dataset.tip = t(handbookText('nav.skip'));
  paintStorage();
  const brand = document.querySelector('.top .brand');
  const label = brand?.querySelector('.name');
  if (label) label.textContent = route === 'home' || route === 'pip' ? t('PIP the Bot LLM') : t('Home');
  if (route !== 'pip') {
    brand?.setAttribute('href', '#home');
    // The link is called what it shows, so a person who speaks to their phone can say it.
    brand?.removeAttribute('aria-label');
  }
  if (route === 'pip') {
    brand?.removeAttribute('aria-label');
    // No game controls or profile names on the children's landing page, including in the keyboard order.
    document.querySelector('.top .brand')?.removeAttribute('href');
    $('nav').replaceChildren(); $('user').replaceChildren(); $('usermenu')?.remove();
    $('hud').replaceChildren(); $('hud').hidden = true;
    $('dock').hidden = true;
    drawPipBot(); drawFab();
    document.documentElement.lang = baseLanguage();
    document.documentElement.dir = RTL_LANGUAGES.includes(baseLanguage()) ? 'rtl' : 'ltr';
    document.body.classList.add('night');
    repaintSoup();
    return;
  }

  const items = [['play', t('Play')], ['games', t('Pip’s games')], ['inbox', t('Inbox')], ['gallery', t('Gallery')], ['leaderboard', t('Leaderboard')], ['invite', t('Invite')], ['donate', plain(SUPPORT_WORDS.coffee)], ['about', t('About')]];
  const playRoute = me ? 'play' : 'who'; // no practice round: Play asks who is playing
  $('nav').replaceChildren(...items.filter(([r]) => isAdult(me) || !['inbox', 'donate'].includes(r)).map(([r, label]) => el('a', { href: '#' + (r === 'play' ? playRoute : r), 'aria-current': r === route ? 'page' : null, 'data-tip': t(handbookText('nav.' + r)) }, [label,
    r === 'inbox' ? el('span', { class: 'inbox-badge', hidden: true, 'aria-label': t('new messages') }) : null])),
    // The community: the forum and the guide, on their own page for adults (community.html), with their demos until they run.
    el('a', { href: 'community.html', 'data-tip': t(handbookText('nav.community')) }, [t('Community')]));
  drawPipBot();
  const night = document.documentElement.dataset.theme === 'night';
  const themeButton = el('button', { class: 'theme', type: 'button', 'aria-label': night ? t('Switch to day') : t('Switch to night'), title: night ? t('Switch to day') : t('Switch to night'),
    html: night ? '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="5" fill="currentColor"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>' : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5Z" fill="currentColor"/></svg>',
    onclick: () => { if (night && christmas) { chooseChristmas(false); paintChristmas(false); } setTheme(night ? 'day' : 'night', true); chrome(shown); gearButton()?.focus({ preventScroll: true }); } });
  // Christmas: pine green with lights and snow, on by itself from 24 to 31 December (christmas.js).
  const christmas = document.documentElement.hasAttribute('data-xmas');
  const treeButton = el('button', { class: 'theme xmas', type: 'button', 'aria-pressed': String(christmas), 'aria-label': t('Christmas'), 'data-tip': christmas ? t('Turn Christmas off') : t('Turn Christmas on'), text: '🎄',
    onclick: () => { chooseChristmas(!christmas); paintChristmas(!christmas); setTheme(!christmas ? 'night' : store.theme() || (matchMedia('(prefers-color-scheme: dark)').matches ? 'night' : 'day')); chrome(shown); gearButton()?.focus({ preventScroll: true }); } });
  const playing_ = sound.isOn();
  const soundButton = el('button', { class: 'theme', type: 'button', 'aria-label': playing_ ? t('Turn music off') : t('Turn music on'), title: playing_ ? t('Turn music off') : t('Turn music on'),
    html: playing_ ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4Z" fill="currentColor"/><path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>'
      : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4Z" fill="currentColor"/><path d="M17 9.5l5 5M22 9.5l-5 5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
    onclick: toggleMusic });
  // The language switch: shows the language in use and opens a short menu to change it, from any page, at any time.
  // Keep the drawer short. Every group, sample and native name is searchable one level down.
  const quickLanguages = [...new Set([language(), 'en', ...preferredLanguages(navigator.languages, navigator.language)])].slice(0, 4);
  const languageMenu = /** @type {HTMLDetailsElement} */ (el('details', { class: 'lang-menu' }, [
    el('summary', { 'aria-label': t('Language') + ': ' + LANGUAGES[language()], title: t('Language') }, [languageMark(language()), el('span', { class: 'full', text: LANGUAGES[language()] }), el('span', { class: 'short', 'aria-hidden': 'true', text: (isAnimal(language()) ? LANGUAGES[language()] : language()).slice(0, 3).toUpperCase() })]),
    el('div', { class: 'lang-list' }, [
      ...quickLanguages.map(code => el('button', { type: 'button', lang: isAnimal(code) ? 'en' : code,
        'aria-pressed': String(code === language()), onclick: () => chooseLanguage(code) },
        [languageMark(code), el('bdi', { text: LANGUAGES[code] })])),
      el('a', { href: '#language', text: t('All languages'), onclick: reopenLanguages }),
    ]),
  ]));
  // On a phone the languages are the next screen, not a small window over the page: the suggested ones first.
  /** @type {HTMLElement} */ (languageMenu.querySelector('summary')).onclick = (event) => { if (matchMedia('(max-width: 720px), (max-height: 480px)').matches) reopenLanguages(event, false); };
  const help = el('button', { class: 'theme help', type: 'button', 'aria-label': t('Help: a short tour of this page'), 'data-tip': t(handbookText('corner.help')), text: '?', onclick: () => { shutMenus(); runTour(route); } });
  const tune = el('button', { class: 'theme tune', type: 'button', 'aria-label': t('Settings'), 'data-tip': t(handbookText('corner.settings')), html: TUNE_ICON, onclick: () => { shutMenus(); openSettings(); } });
  for (const [node, key] of /** @type {[HTMLElement, string][]} */ ([[themeButton, 'theme'], [soundButton, 'music'], [languageMenu.querySelector('summary'), 'language']])) { node.removeAttribute('title'); node.setAttribute('data-tip', t(handbookText('corner.' + key))); }
  // The main drawer groups destinations and preferences. Player actions stay in their own menu.
  const nav = $('nav');
  nav.classList.remove('open');
  navOpener = null;
  nav.setAttribute('aria-label', t('Menu'));
  // Who is playing? The same four ages as the switch on Pip's other sites. Kids and teenagers have their own sites
  // (the game never links the other way). Young adults and adults play here; young adults also have Pip's rooftop. Bigger and slower is a setting, not an age.
  const slowNow = store.slow();
  const community = nav.querySelector('a[href="community.html"]');
  if (slowNow) community?.setAttribute('href', 'community.html?slow=1');
  const music = el('a', { rel: 'noreferrer', href: marsPage('music.html', slowNow) },
    [t('Music')]);
  nav.insertBefore(music, community);
  if (unlockedPlayer()) nav.insertBefore(el('a', { href: 'dao.html' + (slowNow ? '?slow=1' : ''), 'data-tip': t(handbookText('nav.dao')) },
    ['DAO']), community);
  /** @param {string} icon @param {string} label */
  const ageFace = (icon, label) => [el('span', { class: 'nav-age-icon', 'aria-hidden': 'true', text: icon }), el('span', { text: label })];
  const stay = () => {
    shutMenus();
    const menuButton = /** @type {HTMLElement | null} */ (document.querySelector('.theme.gear'));
    menuButton?.focus({ preventScroll: true });
  };
  const ages = el('div', { class: 'nav-ages', role: 'group', 'aria-label': t('Who is playing?'), 'data-tip': t(handbookText('corner.ages')) }, [
    el('span', { class: 'nav-ages-ask', 'aria-hidden': 'true', text: t('Who is playing?') }),
    el('a', { class: 'nav-age', href: youthDestination(route, 'kids'), rel: 'noreferrer' }, ageFace('🌱', t('Kids'))),
    el('a', { class: 'nav-age', href: youthDestination(route, 'teens'), rel: 'noreferrer' }, ageFace('🔧', t('Teens'))),
    el('a', { class: 'nav-age', href: rooftopPage(slowNow), rel: 'noreferrer' }, ageFace('🌇', t('Young adults'))),
    el('button', { class: 'nav-age', type: 'button', 'aria-pressed': 'true', onclick: stay }, ageFace('🎮', t('Adults'))),
  ]);
  nav.append(ages, el('div', { class: 'nav-tools' }, [soundButton, treeButton, themeButton, help, tune]));
  // Both Menu buttons open the same drawer. Stop the original click before the outside-click listener.
  /** @param {Event} event */
  const toggleMenu = (event) => {
    event.stopPropagation();
    const wasOpen = nav.classList.contains('open');
    shutMenus();
    if (wasOpen) return;
    navOpener = event.currentTarget instanceof HTMLElement ? event.currentTarget : gear;
    nav.classList.add('open');
    document.querySelectorAll('[aria-controls="nav"]').forEach(button => button.setAttribute('aria-expanded', 'true'));
    nav.scrollTop = 0;
    nav.querySelector('button')?.focus({ preventScroll: true });
  };
  const gear = el('button', { class: 'theme gear', type: 'button', 'data-tip': t(handbookText('corner.gear')), 'aria-label': t('Menu'), 'aria-expanded': 'false', 'aria-controls': 'nav', html: icon('menu'), onclick: toggleMenu });
  groupNavigation(nav, route, closeMenu);
  const caption = el('span', { class: 'control-label', text: t('Menu') });
  gear.append(caption);
  let userMenu = $('usermenu');
  if (!userMenu) { userMenu = el('div', { id: 'usermenu', class: 'usermenu' }); /** @type {Element} */ (document.querySelector('.page > .top')).append(userMenu); }
  userMenu.classList.remove('open');
  /** @param {string} href @param {string} label @param {Record<string, AttrValue>} [extra] */
  const link = (href, label, extra = {}) => el('a', { href, text: label, onclick: shutMenus, ...extra });
  userMenu.replaceChildren(...(me ? [
    el('p', { class: 'usermenu-name' }, [el('span', { class: 'dot', style: `background:${me.color}`, 'aria-hidden': 'true' }), el('span', { text: me.name || t('Player') })]),
    link('#players', t('Your player'), { 'aria-current': route === 'players' ? 'page' : null }),
    link('#inbox', t('Inbox')),
    roadmapLink('', shutMenus),
    el('button', { type: 'button', text: t('Switch player'), 'data-tip': t('Choose player'), onclick: choosePlayer }),
    el('button', { type: 'button', class: 'usermenu-out', text: t('Log out'), onclick: () => { shutMenus(); endGame(); } }),
  ] : [el('button', { type: 'button', text: t('Choose player'), 'data-tip': t('Choose player'), onclick: choosePlayer }), link('#new', t('New player')), roadmapLink('', shutMenus)]));
  const avatar = el('button', { class: 'theme beep', type: 'button', 'aria-label': me ? `${t('Your player')}: ${me.name || t('Player')}` : t('Player'), 'aria-expanded': 'false', 'aria-controls': 'usermenu',
    'data-tip': me ? t(handbookText('corner.player')) : t('Pick or make a player'), html: beepFace(me ? me.color : ''),
    onclick: (e) => { e.stopPropagation(); const open = !userMenu.classList.contains('open'); shutMenus(); userMenu.classList.toggle('open', open); avatar.setAttribute('aria-expanded', String(open)); if (open) /** @type {HTMLElement} */ (userMenu.querySelector('a, button')).focus({ preventScroll: true }); } });
  avatar.append(el('span', { class: 'control-label', text: t('Player') }));
  trapTab(userMenu);
  const musicKey = el('button', { type: 'button', class: 'theme listen', onclick: toggleMusic });
  paintMusic(musicKey);
  const pip = $('pipbot');
  // The language stays in the top bar on every page and screen size, beside the music and the player.
  $('user').replaceChildren(...(pip ? [pip] : []), languageMenu, ...(['credits','finale'].includes(route) ? [] : [musicKey]), avatar, gear);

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
    $('dock').hidden = true; // a question or a round: its own arrows, nothing else under the thumb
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
  $('hud').hidden = ['home', 'credits', 'finale', 'practice', 'learn', 'rules'].includes(route) || (route === 'language' && firstRun);
  // On a phone the bottom menu takes the place of a bar that only says New game (Play is in the menu).
  const dock = $('dock'), docked = !['credits', 'finale'].includes(route) && !(route === 'language' && firstRun);
  dock.hidden = !docked;
  $('hud').classList.toggle('with-dock', docked);
  if (docked) drawDock(dock, { route, playRoute, larger: slowNow, tip: (key) => t(handbookText(key)),
    openMenu: toggleMenu, seat: dockSeat });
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
// Keep the card while the bar redraws. Its labels belong to one language only.
/** @type {HTMLElement | null} */
let settings = null;
function settingsCard() {
  if (settings) return settings;
  const card = el('section', { class: 'card settings', id: 'settings-card', role: 'dialog', 'aria-labelledby': 'settings-title', hidden: true,
    onkeydown: (e) => { if (/** @type {KeyboardEvent} */ (e).key === 'Escape') closeSettings(true); } }, [
    el('h2', { id: 'settings-title', text: t('Settings') }),
    el('div', { class: 'setting' }, [el('span', { class: 'label', text: t('Game sound') }), el('button', { class: 'btn', type: 'button', id: 'music-toggle', 'aria-pressed': 'false', onclick: toggleMusic })]),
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
      el('a', { href: '#language', text: t('Language'), onclick: (event) => { closeSettings(false); reopenLanguages(event); } }),
      el('button', { type: 'button', text: t('Opening film'), 'data-tip': t(handbookText('start.film')), onclick: () => { closeSettings(false); openFilm(false); } }),
      el('a', { href: '#credits', text: t('Credits'), onclick: () => closeSettings(false) }),
      el('a', { href: '#manual', text: t('The little book'), onclick: () => closeSettings(false) }),
      el('a', { href: '#roadmap', text: t('See the road'), onclick: () => closeSettings(false) }),
      roadmapLink('settings-roadmap', () => closeSettings(false)),
    ]),
    el('div', { class: 'actions' }, button(t('Close'), () => closeSettings(true))),
  ]);
  /** @type {Element} */ (document.querySelector('header.top')).append(card);
  trapTab(card);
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
  const roadmap = settings.querySelector('.settings-roadmap');
  if (roadmap instanceof HTMLAnchorElement) roadmap.href = roadmapUrl(slow);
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
const languageButton = () => /** @type {HTMLElement | null} */ (document.querySelector('.top .lang-menu summary'));
/** @type {HTMLElement | null} */
let navOpener = null;
function closeMenu() {
  // If the phone has been rotated and the dock disappeared, use the visible top button.
  const opener = navOpener?.offsetWidth ? navOpener :
    /** @type {HTMLElement | null} */ (document.querySelector('.gear[aria-expanded="true"], .beep[aria-expanded="true"]'));
  shutMenus();
  opener?.focus({ preventScroll: true });
}
// Closes the two corner menus: the navigation under the gear and the player's menu under Beep.
function shutMenus() {
  navOpener = null;
  document.querySelectorAll('#nav details[open], .top .lang-menu[open]').forEach((el) => el.removeAttribute('open'));
  for (const id of ['nav', 'usermenu']) $(id)?.classList.remove('open');
  document.querySelectorAll('[aria-controls="nav"], .theme.beep').forEach(button => button.setAttribute('aria-expanded', 'false'));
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
  // The browser's own bar and an installed app's title bar take the colour of the top bar (--pl-sky of Pip's village in lands.css).
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', name === 'night' ? '#20143F' : '#FFDECA');
  if (remember) store.setTheme(name);
}

// ---------- the living background: a game of Life running quietly behind every page ----------
// Cells fade in as they are born and out as they die, and the board drifts up more slowly than the page when it
// scrolls, so long pages move over a living world. Calm mode keeps it still; a hidden tab stops it.
let repaintSoup = () => {};
function startSoup() {
  const canvas = /** @type {HTMLCanvasElement} */ ($('soup')), ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d')), size = 22;
  /** @type {number} */ let cols;
  /** @type {number} */ let rows;
  /** @type {{ n: number, cells: Uint8Array }} */ let grid;
  /** @type {Uint8Array} */ let before;
  let age = 0, fade = 1, raf = 0, shift = 0;
  const seed = () => {
    cols = Math.ceil(canvas.clientWidth / size); rows = Math.ceil(canvas.clientHeight / size) + 1;
    const n = Math.max(cols, rows, 1);
    canvas.width = cols * size; canvas.height = rows * size;
    grid = { n, cells: Uint8Array.from({ length: n * n }, () => (Math.random() < 0.28 ? 1 : 0)) };
    before = grid.cells;
  };
  const draw = () => {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--line').trim() || '#E3D8BF';
    // The scroll moves whole rows through the wrapping board, and the last part of a row as a smooth offset.
    const drift = Math.floor(shift / size), offset = shift % size, n = grid.n;
    for (let y = 0; y < rows; y++) {
      const row = ((y + drift) % n) * n;
      for (let x = 0; x < cols; x++) {
        const now = grid.cells[row + x], was = before[row + x];
        if (!now && !was) continue;
        ctx.globalAlpha = now && was ? 1 : now ? fade : 1 - fade;
        if (ctx.globalAlpha > 0.02) ctx.fillRect(x * size + 2, y * size + 2 - offset, size - 4, size - 4);
      }
    }
    ctx.globalAlpha = 1;
  };
  seed(); draw();
  repaintSoup = draw;
  addEventListener('resize', () => { if (Math.ceil(canvas.clientWidth / size) !== cols || Math.ceil(canvas.clientHeight / size) + 1 !== rows) { seed(); draw(); } });
  view.addEventListener('scroll', () => {
    if (calm) return;
    const next = Math.round(view.scrollTop * 0.3);
    if (next !== shift) { shift = next; draw(); }
  }, { passive: true });
  /** @param {number} at */
  const blend = (at) => {
    const t0 = at;
    const frame = (/** @type {number} */ now) => {
      fade = Math.min(1, (now - t0) / 200);
      draw();
      if (fade < 1) raf = requestAnimationFrame(frame);
    };
    cancelAnimationFrame(raf); raf = requestAnimationFrame(frame);
  };
  setInterval(() => {
    if (calm || document.hidden || !$('intro').hidden || ['home','credits','finale','play'].includes(shown)) return;
    before = grid.cells;
    grid.cells = step(grid.cells, grid.n);
    if (++age > 240) { seed(); age = 0; }
    fade = 0; blend(performance.now());
  }, 700);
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
  present(t('Opening film'), (host, close) => mountFilm(host, 'opening', calm, close, close, scores.bind()), () => {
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
async function chooseLanguage(code) {
  const before = language(), outcome = await switchLanguage(code);
  if (outcome === 'replaced') return;
  if (outcome === 'failed') { say(t('That did not work. Try again.')); return; }
  if (code !== before) {
    settings?.remove();
    settings = null;
  }
  store.setLanguage(code);
  void followLanguage(code);
  if (!firstRun) {
    shutMenus();
    // A standalone language bookmark has no underlying screen to reveal.
    if (shown === 'language') { replacePage('home'); return; }
    render();
    languageButton()?.focus({ preventScroll: true });
    return;
  }
  firstRun = false; guideOnArrival = true;
  replacePage('home');
}
/** @param {Player} me */
function welcomePlayer(me) {
  const title = t('Welcome, {name}!', { name: me.name || t('Player') });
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
    () => { if (currentRoute() === kind && page.isConnected) replacePage('friends'); }, scores.bind());
  return page;
}

/** @param {string} v */
const valueLabel = (v) => /** @type {Record<string, string>} */ ({ parents: t('Parents'), family: t('Family'), friends: t('Friends'), love: t('Love'), animals: t('Animals'), earth: t('Planet Earth'), peace: t('Peace'), health: t('Health'), freedom: t('Freedom'), knowledge: t('Knowledge'), fun: t('Fun'), money: t('Money') })[v];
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
  return question({ step: practice ? null : 'born', leave, art: 'cake', title: t('What year were you born?'), help: practice ? t('Only for players of 18 and over.') : '', body: [boxes.el, error, birthday,
    el('small', { text: practice ? t('Nothing is saved.') : t("We don't keep your birth year. This device only remembers your age group and whether you can play.") })] });
}

/** The one question before the leaderboard or the gallery opens to a guest. Nothing is saved.
 * @param {string} route */
function yearFirst(route) {
  const home = () => go('home');
  return ageQuestion({ year: '', birthday: null }, home, home, () => {
    yearTold = true;
    head('forward'); turnPage();
    if (introduceNext === route) introduce(route);
    introduceNext = '';
  }, true);
}

function leavePlayer() {
  hubPart = 'games';
  juryVisit = null;
  if (store.current()) { settleRun(); resetGame(); }
  store.signOut();
  yearTold = false;
  scores.reset();
  boardTab = 'arcade';
  draft = null; answer = null; keepOpen = null; welcoming = null;
}
function choosePlayer() {
  if (youngDoor) return;
  shutMenus(); shutPin(); closeChat(); leavePlayer();
  choosing = true; go('who');
}

// This exercise belongs to the current visit. No IDs, answers or selected
// worlds in history entries, URLs, local preferences or requests.
/** @typedef {'places' | 'wallet' | 'players' | 'play'} JuryDoor */
/** @type {{ owner: Player, backTo: JuryDoor, origin: number | null, match: ReturnType<typeof juryGame>,
 * appeal?: ReturnType<typeof appealGame> } | null} */
let juryVisit = null;

/** @param {Player} me @param {JuryDoor} backTo @param {GameRecord} [record] */
function juryEntry(me, backTo, record) {
  if (!walletReady(me) || me !== unlockedPlayer() || youngDoor) return null;
  if (backTo === 'players') record = me.games.find(g => practiceFrames(me.games, g));
  if (record && !practiceFrames(me.games, record)) return null;
  const control = el('button', { type: 'button', class: 'btn jury-open', 'data-tip': t(handbookText('world.jury')),
    onclick: () => {
      if (!control.isConnected || unlockedPlayer() !== me || !walletReady(me) || youngDoor) return;
      const frames = record ? practiceFrames(me.games, record) : null;
      if (record && !frames) { render(); return; }
      juryVisit = { owner: me, backTo, origin: currentRoute() === backTo ? entryNumber() : null, match: juryGame(frames) };
      go('jury');
    } }, [
    backTo === 'players' && record ? mosaicCanvas(record.levels, record.right, t('Your mosaic'), 'jury-thumb') : null,
    backTo === 'places' ? t('Play') : record ? t('Practice with this world') : t('Pip’s world jury'),
  ]);
  if (backTo === 'places') return control;
  return el('div', { class: 'jury-entry' }, [control, el('p', { class: 'soft', text: t(handbookText('world.jury')) })]);
}

// The score book of whoever is playing now: their best scores, and where a finished game's score goes.
const gameSeat = () => {
  const seat = scores.bind();
  return { best: (/** @type {import('./game-scores.js').ScoreGame} */ id) => seat.read(id).scores[0],
    onScore: seat.onScore, onFlight: seat.finishFlight };
};
// A game opened from the phone's Games sheet can finish while a page that shows the same scores is behind it.
let scoresChanged = () => {};
// The dock is drawn again only with a new page, so it asks for the seat when the sheet opens.
const dockSeat = () => {
  const seat = gameSeat();
  return { ...seat,
    onScore: (/** @type {Parameters<typeof seat.onScore>} */ ...round) => { seat.onScore(...round); scoresChanged(); },
    onFlight: (/** @type {number[]} */ flaps) => { seat.onFlight(flaps); scoresChanged(); } };
};
// Every one of Pip's games with its rule and this player's own best score.
function playerShelf() {
  const seat = gameSeat();
  const { shelf, refresh, dispose } = gameShelf(newGame, seat.onScore, seat.onFlight,
    { ...gameRules(), ...arcadeRules(), ...extraRules() }, { best: seat.best, kept: !!store.current() });
  scoresChanged = refresh;
  return { shelf, dispose };
}

// ---------- pages ----------
/** @param {'film' | 'games'} screen */
function howToPlay(screen) {
  const { page, dispose } = practicePage({ calm, tip: (key) => t(handbookText(key)), create: () => go('new'), choose: choosePlayer,
    hasPlayers: store.list().length > 0, larger: store.slow(), screen });
  disposePage = dispose;
  return page;
}
/** @returns {[string, string][]} */
const gameScreens = () => [['games', t('Pip’s games')], ['places', t('Pip’s other games')], ['stations', t('Pip’s twelve stations')]];
const pages = {
  // The first screen. Nobody is signed in when the page opens, so friends can share one device, and no player's
  // name is shown here. One green button starts everything; under it, the short guides.
  home() {
    leavePlayer();
    // Every game on the front door, under the sky: the shelf of the games page, without its main-game card.
    const { shelf, dispose } = playerShelf();
    disposePage = dispose;
    return homePanel({
      returning, invited: !!invite, large: store.slow(), play: newGame, choose: choosePlayer, shelf,
      create: () => go('new'), replay: () => openFilm(false), tour: () => runTour('home'),
      install: installKind() === 'prompt' ? async () => { await install(); if (currentRoute() === 'home') render(); } : null,
    });
  },

  // The same numbered activities as the film, plus the age-gated game. No unlocks; a player sees only their own best scores.
  games() {
    const me = store.current();
    stepBar({ back: () => go(me ? 'play' : 'home'), next: newGame, nextLabel: t('New game'), nextIcon: 'play' });
    const { shelf, dispose } = playerShelf();
    disposePage = dispose;
    return column([
      el('section', { class: 'games-sky', 'aria-labelledby': 'games-title' }, [
        el('div', { class: 'games-heading' }, [
          el('h1', { id: 'games-title', text: t('Pip’s games') }),
          el('div', { class: 'pl-land', 'aria-hidden': 'true' }),
          screenRow(gameScreens(), 'games'),
        ]),
        shelf,
        gameLinks(unlockedPlayer(), 'games', choosePlayer, () => { keepOpen = 'google'; }),
      ]),
      el('p', { class: 'season' }, seasonWords()),
    ], 'games-hub');
  },

  // The main game, the world's players, the doors to Pip's other sites, the community and the wallet.
  places() {
    const me = store.current();
    /** @param {string} picture the <svg> @param {string} tag @param {string} title @param {string} text @param {Child} [more] */
    const card = (picture, tag, title, text, more) => el('div', { class: 'option with-art' + (tag ? ' main-game' : '') }, [el('span', { class: 'pick-art', html: picture }),
      el('div', {}, [tag ? el('span', { class: 'pick-tag', text: tag }) : null, el('h2', { text: title }), el('p', { class: 'soft', text }), more])]);
    /** A door to one of Pip's other sites. @param {string} href @param {string} label */
    const door = (href, label) => el('a', { class: 'btn', href, rel: 'noreferrer', text: label });
    stepBar({ back: () => go('games'), next: newGame, nextLabel: t('New game'), nextIcon: 'play' });
    const large = store.slow();
    return column([
      el('h1', { text: t('Pip’s other games') }), el('div', { class: 'pl-land', 'aria-hidden': 'true' }),
      screenRow(gameScreens(), 'places'),
      el('div', { class: 'options games' }, [
        card(pipFace('', PIP_COLOR), t('The main game'), t('The Game of Life'), t('Draw two patterns, make your prophecy, and play against {ai}, the game’s own AI. Every player can play it, and it stays on this device.', { ai: PIP_NAME }),
          // Pip's twelve stations: the sticker book along his journey, filled by the worlds a player makes.
          el('div', { class: 'actions' }, el('a', { class: 'btn', href: '#stations', 'data-tip': t(handbookText('world.stations')), text: `🐀 ${t('Pip’s twelve stations')}` }))),
        card(sketch('versus'), '', t('Other people and AI bots'), t('The same game, online: boards from the whole world, drawn by other people or by AI players. For players who register along the way and agree to share their games.'),
          me && me.gate === 'ok' && !playsOnline(me) ? el('div', { class: 'actions' }, link(t('Keep your player'), '#wallet')) : null),
        card(sketch('earth'), '', t('Pip’s other games'), t('Small games Pip made on the side, each on its own site. They keep nothing and send nothing.'),
          el('div', { class: 'actions' }, [
            door(marsPage('', large), t('Help Pip land on Earth')),
            door(marsPage('family.html', large), '2+1 · ' + t('Family')),
            door(SITES.kids, t('Pip’s garden, for kids')), door(SITES.teens, t('Pip’s workshop, for teenagers')),
            door(SITES.shop, t('Pip’s idea box')), door(marsPage('roadmap.html', large), t('See Pip’s journey')),
          ])),
        // The community home, for adults only: the forum and the wiki, where the Charter lives.
        COMMUNITY_OPEN && me && isAdult(me) ? card(sketch('share'), '', t('The community'), t('The forum and the wiki, for adults: talk about the game, and read the Charter of the DAO.'),
          el('div', { class: 'actions' }, [door(SITES.forum, t('Forum')), door(SITES.wiki + '/wiki/Charter', t('Wiki: the Charter'))])) : null,
        me && unlockedPlayer() === me ? (walletReady(me)
          ? card(sketch('crypto'), '', t('Pip’s world jury'), t(handbookText('world.jury')), el('div', { class: 'actions' }, juryEntry(me, 'places')))
          : card(sketch('crypto'), '', t('The crypto quiz'), t('Four careful questions before a wallet, one a screen. For adults, in Keep your player.'),
            el('div', { class: 'actions' }, el('a', { class: 'btn', href: '#wallet', text: t('Take the quiz'),
              'data-tip': plain(handbookText('wallet.quiz')), onclick: showWalletPanel })))) : null,
      ]),
      el('nav', { class: 'games-films', 'aria-label': t('Discover') }, [
        // Mars sends adults here (malign.io's "Pip’s games" card): a visible way to the game home, as well as the bar's arrow.
        el('a', { href: '#home', text: t('Game home') }),
        el('button', { type: 'button', text: t('Opening film'), 'data-tip': t(handbookText('start.film')), onclick: () => openFilm(false) }),
        el('a', { href: '#credits', text: t('Credits') }),
        el('a', { href: '#friends', text: t('Unsung Heroes') }),
        roadmapLink(),
      ]),
    ], 'games-hub');
  },

  jury() {
    const me = unlockedPlayer();
    if (!me || !walletReady(me) || youngDoor) return pages.games();
    if (!juryVisit || juryVisit.owner !== me) juryVisit = { owner: me, backTo: 'places', origin: null, match: juryGame() };
    const visit = juryVisit, { match, backTo, appeal } = visit;
    const scene = match.read(), games = me.games;
    const current = () => juryVisit === visit && visit.match === match && unlockedPlayer() === me && walletReady(me) &&
      !youngDoor && (scene.example || games === me.games);
    const onChange = () => { if (!current() && currentRoute() === 'jury') { juryVisit = null; replacePage('places'); } };
    window.addEventListener('storage', onChange);
    disposePage = () => window.removeEventListener('storage', onChange);
    let leaving = false;
    /** @type {HTMLElement} */
    let page;
    const live = () => !leaving && current() && currentRoute() === 'jury' && page.isConnected &&
      scene.page === match.page && visit.appeal === appeal;
    if (appeal && scene.complete) {
      const state = appeal.read(), done = !!state.outcome && state.round + 1 === state.total;
      const finish = () => {
        if (!live()) return;
        leaving = true;
        visit.appeal = null;
        turn(() => {
          render();
          if (current() && currentRoute() === 'jury') focusJuryControl(view.querySelector('.jury-appeal'));
        });
      };
      const advance = () => {
        if (!live()) return;
        if (state.outcome ? !appeal.next(state.round) : !appeal.reveal(state.round)) return;
        leaving = true;
        if (!state.outcome) {
          const result = appeal.read();
          sound.verdict(result.choice === result.outcome);
        }
        turnPage();
      };
      const steps = () => stepBar({
        back: finish, backWhere: plain('Pip’s world jury'), next: done ? finish : advance,
        locked: !state.outcome && !appeal.read().choice ? plain(handbookText('world.outcome')) : '',
        nextLabel: done ? plain('Done') : state.outcome ? plain('Next') : plain('Play'),
        nextIcon: done ? 'check' : state.outcome ? 'next' : 'play',
      });
      page = appealView(scene, state, choice => {
        if (!live() || !appeal.choose(state.round, choice)) return;
        sound.tap(state.round, state.total);
        steps(); chrome('jury');
      });
      steps();
      return page;
    }
    /** @param {1 | -1} direction */
    function move(direction) {
      if (!live()) return;
      if (direction === -1 ? scene.page === 0 : scene.complete) {
        leaving = true;
        // Only step back when this visit pushed the entry we are looking at.
        // A direct link must never send a player to an unrelated previous site.
        if (visit.origin !== null && entryNumber() === visit.origin + 1) history.back();
        else replacePage(backTo);
        return;
      }
      if (!match.move(scene.page, direction)) return;
      if (direction === 1 && !scene.revealed) {
        const { choice, verdict } = match.read().results[scene.round];
        sound.verdict(choice === verdict);
      }
      turnPage();
    }
    const bar = () => stepBar({
      back: () => move(-1), next: () => move(1),
      locked: !scene.revealed && !match.read().choice ? t(handbookText('world.verdict')) : '',
      nextLabel: scene.complete ? t('Done') : scene.revealed ? t('Next') : t('Play'),
      nextIcon: scene.complete ? 'check' : scene.revealed ? 'next' : 'play',
    });
    page = juryView(match, scene, choice => {
      if (!live() || !match.choose(choice)) return;
      sound.tap(scene.round, scene.total);
      bar(); chrome('jury');
    }, () => {
      if (!live()) return;
      visit.match = juryGame(scene.example ? null : scene.frames);
      turnPage();
    }, () => {
      if (!live() || !scene.complete) return;
      const practice = appealGame(scene);
      if (!practice) return;
      leaving = true;
      visit.appeal = practice;
      turnPage();
    });
    bar();
    return page;
  },

  // Pip's twelve stations: a sticker book along Pip's journey, one station for each stage of the roadmap and its animal.
  // Each has a challenge for a world, met by the world's own facts. The stickers are the signed-in player's, earned by
  // worlds they made on this device, and stay here. Nothing to keep up, nothing to lose, nothing of value.
  stations() {
    const me = store.current(), mine = me && me.gate === 'ok' ? me : null;
    const { grid, track, count, paint } = stickerBook();
    paint(mine?.stickers);
    if (mine) fillBook(mine, () => {
      if (currentRoute() === 'stations' && grid.isConnected && mine === store.current()) paint(mine.stickers);
    });
    return column([
      kicker(t('Pip’s games')), el('h1', { text: t('Pip’s twelve stations') }), el('div', { class: 'pl-land', 'aria-hidden': 'true' }),
      screenRow(gameScreens(), 'stations'),
      el('p', { class: 'season' }, seasonWords()),
      el('p', { text: t('Pip’s journey has twelve stations, one for each animal of the zodiac. Each station has a challenge for a world. The worlds you make earn the stickers.') }),
      track,
      mine ? count : el('p', { class: 'soft' }, [t('Choose your player to see your stickers.') + ' ', button(t('Choose player'), choosePlayer)]),
      grid,
      el('p', { class: 'soft small', text: t('Stickers belong to worlds you made on this device, and stay here. They are worth nothing, never run out, and nothing is sent.') }),
      el('div', { class: 'actions' }, link(t('Pip’s games'), '#games')),
    ]);
  },

  // How to play: the short film in eight scenes, the steps, and the rules of each of Pip's games. It has no board
  // to try, so it asks nothing and leaves the player alone.
  learn() { return howToPlay('film'); },
  // The rules of every one of Pip's games, on a screen of their own.
  rules() { return howToPlay('games'); },

  // One long page: the short film, How to play, the board to try, the way to a real player, the balance games
  // and every one of Pip's games. Only the board waits for the age question; the rest is open to read and play.
  practice() {
    leavePlayer();
    const back = () => { askingAge = false; practiceAt = 'try'; head('back'); turnPage(); };
    if (askingAge && !practiceAllowed) return ageQuestion({ year: '', birthday: null }, back, back, () => {
      practiceAllowed = true; askingAge = false; practiceAt = 'try'; head('forward'); turnPage();
    }, true);
    const tryArea = el('div', { class: 'practice-host' });
    let stopBoard = () => {};
    if (practiceAllowed) {
      practiceRound ??= new PracticeRound();
      stopBoard = mountPractice(tryArea, null, practiceRound);
    } else {
      tryArea.append(el('div', { class: 'pp-gate' }, [
        el('span', { class: 'pp-gate-art', html: sketch('cake') }),
        el('p', { text: t('The board is for players 18 and over. One question first: the year you were born. Nothing is saved.') }),
        el('button', { class: 'btn', type: 'button', 'data-tip': t(handbookText('practice.try')), text: t('Try the board'),
          onclick: () => { askingAge = true; head('forward'); turnPage(); } }),
      ]));
    }
    const { page, dispose } = practicePage({ calm, tip: (key) => t(handbookText(key)), tryArea, create: () => go('new'), choose: choosePlayer,
      hasPlayers: store.list().length > 0, larger: store.slow(), screen: 'try' });
    disposePage = () => { stopBoard(); dispose(); };
    page.append(freeQuestions().shelf);
    const at = practiceAt;
    practiceAt = '';
    if (at) {
      // Match turnPage's keyboard destination to the section reached from the age question.
      const section = page.querySelector('#pp-' + at);
      const control = section?.querySelector('.pp-gate button, .practice-preset[aria-pressed="true"], .practice-cell[tabindex="0"]');
      control?.setAttribute('data-first', '');
      requestAnimationFrame(() => {
        if (!section?.isConnected) return;
        section.scrollIntoView({ block: 'start' });
        if (control === document.activeElement) control?.scrollIntoView({ block: 'nearest' });
      });
    }
    return page;
  },

  // Who is playing? Every player kept on this device, drawn as what they are: a person, a family animal, or a robot
  // for an AI. Shown when a game is started and the device already has players.
  who() {
    /** @param {Player} p */
    const tile = (p) => {
      const card = pickCard({ value: p.id, art: faceOf(p), title: p.name || t('Player'), text: p.declaredAi ? 'AI' : p.kind && p.kind !== 'human' ? kindLabel(p.kind) : '' });
      card.style.setProperty('--team', p.color);
      card.addEventListener('click', () => enterAs(p));
      return card;
    };
    const add = pickCard({ value: 'new', art: 'plus', title: t('New player') });
    add.classList.add('add');
    add.addEventListener('click', () => go('new'));
    const tiles = store.list().map(tile);
    stepBar({ back: () => go('home') });
    return question({ kicker: t('Players'), title: t('Who is playing?'), body: [
      el('div', { class: 'picks tiles faces', role: 'group', 'aria-label': t('Who is playing?') }, [...tiles, add]),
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
      ], onChange: (v) => { d.kinds = v; live(); } });
      bar = () => stepBar({ back: () => turn('colour'), next: () => turn('name'), locked: d.kinds.length ? '' : t('Choose one first.') });
      bar();
      return question({ step: 'remember', leave, title: t('How should this player be remembered?'), help: t('You can pick more than one.'), body: [ways,
        el('p', {}, el('button', { class: 'person guide', type: 'button', 'aria-label': t('Not sure: read the guide'), 'data-tip': t('Not sure: read the guide'), text: '?*!', onclick: () => go('profiles') }))] });
    }

    // The fifth question: a nickname. A kind one, or a made-up one nobody can read anything rude into. A public one
    // is also checked by the server. Then the player is made.
    const isPublic = d.kinds.includes('public');
    const name = /** @type {HTMLInputElement} */ (el('input', { id: 'name', type: 'text', maxlength: 20, autocomplete: 'off', enterkeyhint: 'next', placeholder: t('Nickname'), 'aria-label': t('Pick a nickname'), value: d.name, 'data-first': '' }));
    const note = el('p', { class: 'error', role: 'alert', hidden: true }), offer = el('div', { class: 'actions' });
    const lock = () => (isPublic && !name.value.trim() ? t('A public profile needs a nickname.') : '');
    let locked = lock(), busy = false;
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
    const next = async () => {
      if (busy) return;
      const local = checkNickname(name.value);
      if (!local.ok) return problem(suggestNickname());
      name.value = d.name = local.name; d.nameToken = null;
      if (isPublic) {
        busy = true;
        try { const r = await api.checkNickname(local.name); if (!r.ok) { busy = false; return problem(r.suggestion); } d.nameToken = r.token; }
        catch { /* offline: checked again before a game is shared */ }
        busy = false;
      }
      if (draft === d && name.isConnected && !youngDoor) go(onward(makePlayer()));
    };
    name.addEventListener('input', fresh);
    name.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); if (lock()) say(lock()); else next(); } });
    bar = () => stepBar({ back: () => turn('remember'), next, locked: lock() });
    bar();
    return question({ step: 'name', leave, art: 'public', title: t('Pick a nickname'), help: isPublic ? t('Your nickname is shown with the games you share.') : t('It stays on this device. Leave it empty if you like.'),
      body: [el('div', { class: 'name-row' }, [name, el('button', { class: 'btn tool', type: 'button', onclick: () => { name.value = suggestNickname(); fresh(); } }, [el('span', { 'aria-hidden': 'true', text: '🎲' }), el('span', { text: t('Random') })])]), note, offer] });
  },

  // Your nickname and colour, opened from the player's own page, or before playing when a name was not kind.
  you() {
    const me = /** @type {Player} */ (store.current()); // render() opens this page only for a player
    let team = me.team || null;
    const name = /** @type {HTMLInputElement} */ (el('input', { id: 'nick', type: 'text', maxlength: 20, autocomplete: 'off', value: me.nameRejected ? '' : me.name || '' }));
    const note = el('p', { class: 'error', role: 'alert', hidden: true }), offer = el('div', { class: 'actions' });
    /** @param {string | null | undefined} suggestion @param {string} [text] */
    const problem = (suggestion, text = t('Please choose a kinder nickname.')) => {
      note.textContent = text; note.hidden = false;
      offer.replaceChildren(...(suggestion ? [button(t('Use “{s}”', { s: suggestion }), () => { name.value = suggestion; note.hidden = true; offer.replaceChildren(); })] : []));
    };
    if (me.nameRejected) problem(me.nameRejected, t('Your nickname was not accepted. Here is a friendlier one, or type your own.'));
    else if (me.name && !checkNickname(me.name).ok) problem(suggestNickname(), t('Your nickname was not accepted. Here is a friendlier one, or type your own.'));
    const isPublic = kindsOf(me).includes('public');
    const save = async () => {
      if (!team) return problem(null, t('Pick your favourite colour first.'));
      const local = checkNickname(name.value);
      if (!local.ok) return problem(suggestNickname());
      let token = null;
      if (isPublic && local.name) { try { const r = await api.checkNickname(local.name); if (!r.ok) return problem(r.suggestion); token = r.token; } catch { token = null; } }
      Object.assign(me, { name: local.name || null, nameToken: token, nameRejected: null, team, color: TEAM_COLORS[team] });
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
      el('small', { text: isPublic ? t('Your nickname is shown with the games you share.') : t('It stays on this device. Leave it empty if you like.') }),
      note, offer,
    ] });
  },

  // The little book: one short page at a time, ending with the road ahead. In English for now.
  // The inbox shows a local copy of this player's conversation.
  inbox() {
    const who = /** @type {Player} */ (store.current()).id, box = chatBox(who, true);
    disposePage = box.dispose;
    return column([
      kicker(t('Inbox')), el('h1', { text: t('Messages with {name}', { name: pipName() }) }),
      el('div', { class: 'card chat-page' }, box.el),
      el('p', {}, el('button', { class: 'linklike quiet', type: 'button', text: t('Delete these messages'), onclick: () => { inbox.clear(who); render(); } })),
    ], 'narrow');
  },

  manual() {
    bookPage = Math.min(Math.max(0, bookPage), BOOK.length - 1);
    /** @param {number} to */
    function move(to) {
      head(to < bookPage ? 'back' : 'forward');
      bookPage = to;
      if (location.hash !== '#manual') {
        try { history.replaceState(history.state, '', '#manual'); } catch { /* a read-only frame */ }
      }
      turnPage();
    }
    const last = BOOK.length - 1;
    setHud([
      arrow('prev', t('Previous page'), () => move(bookPage - 1), {
        disabled: bookPage === 0, where: bookPage > 0 ? plain(BOOK[bookPage - 1].title) : '',
      }),
      bookPage === last ? link(t('Play'), '#play', 'primary') : null,
      arrow('next', t('Next page'), () => move(bookPage + 1), {
        disabled: bookPage === last, where: bookPage < last ? plain(BOOK[bookPage + 1].title) : '',
      }),
    ]);
    return reader(bookPage, move, store.slow());
  },

  // The three ways a player can be remembered, in plain words, for anyone who is not sure. Opened by the ?*! button.
  profiles() {
    /** @param {string} art @param {string} title @param {string[]} body */
    const option = (art, title, ...body) => el('div', { class: 'option with-art' }, [el('span', { class: 'pick-art', html: sketch(art) }), el('div', {}, [el('h2', { text: t(title) }), el('p', { class: 'soft', text: body.map((s) => t(s)).join(' ') })])]);
    stepBar({ back: () => go(draft ? 'new' : store.current() ? 'players' : 'home') });
    return question({ kicker: t('Help'), title: t('Three ways to be remembered'), help: t('You choose this for each player. You can change it later.') + ' ' + t('You can pick more than one.'), body: [
      el('div', { class: 'profile-options tw:grid tw:gap-3 tw:lg:grid-cols-3' }, [
        option('anonymous', 'Anonymous profile', 'No name. Only a random number on this device.'),
        option('public', 'Public profile', 'Your nickname is shown with the games you share.'),
        option('crypto', 'Crypto profile', 'Crypto is for players of 18 and over.', 'A wallet address is public. To stay private, use one you don\'t use anywhere else.', 'We never ask for your secret words.'),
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
      { value: 'share', art: 'share', title: t('Share my answer'), text: t('If you share, your answer and your age group join the world’s results. No name, ever.') },
    ], onChange: (v) => { a.share = v === 'share'; } });
    stepBar({ back: () => turn('pick'), next: () => done(a.share) });
    return question({ step: making ? 'share' : null, kicker: t('Your player'), title: t('Share your answer?'), help: a.picks.map(valueLabel).join(' · '), body: [cards] });
  },

  // The chosen door is in memory only. On a direct visit or a refresh both youth destinations are available.
  pip() {
    const old = store.current(); // older versions created a local profile for under-18 answers
    const garden = t('Pip’s garden, for kids'), workshop = t('Pip’s workshop, for teenagers');
    /** @param {'kids'|'teens'} place */
    const door = (place) => {
      const title = place === 'kids' ? garden : workshop;
      return el('a', { class: 'btn door-' + place, href: SITES[place], rel: 'noreferrer' }, [
        el('span', { 'aria-hidden': 'true', text: place === 'kids' ? '🌱' : '🛠️' }),
        el('span', {}, [title, youngDoor === 'both' ? null : el('small', { text: t('Go and meet Pip') })]),
        el('span', { 'aria-hidden': 'true', text: '→' }),
      ]);
    };
    const doors = youngDoor === 'both' ? [door('kids'), door('teens')] : [door(youngDoor === 'kids' ? 'kids' : 'teens')];
    return el('div', { class: 'xmas' }, [
      el('div', { class: 'words' }, [
        kicker(t('A gift is on its way')),
        el('h1', { text: t('Pip the Bot is coming.') }),
        el('p', { text: withAge(t("PIP the Bot LLM is for players 16 and over. But Pip has landed on Earth, and his place was made for you.")) }),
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
    if (me.session && me === unlockedPlayer() && !reusableSession(me)) {
      lockAccount(me); me.sessionUntil = null;
      store.save();
    }
    const ready = walletReady(me);
    const found = ready && !me.wallet ? availableWallets() : [];
    const message = el('p', { class: 'error', role: 'alert', hidden: true });
    /** @param {string} id */
    const connect = async (id) => {
      const active = () => message.isConnected && unlockedPlayer() === me && !youngDoor && walletReady(me) && !me.wallet;
      if (!active()) return;
      try {
        const address = await connectWallet(id);
        if (!active()) return;
        me.wallet = address; me.walletApp = id; me.walletCustom = false; store.save(); render();
      }
      catch { message.textContent = t('The wallet did not connect. You can try again or skip.'); message.hidden = false; }
    };
    const customInput = /** @type {HTMLInputElement} */ (el('input', { id: 'wallet-custom', type: 'text', dir: 'ltr', autocomplete: 'off', spellcheck: 'false', placeholder: 'cosmos1…', 'aria-describedby': 'wallet-custom-help' }));
    const customError = el('p', { id: 'wallet-custom-error', class: 'error', role: 'alert', hidden: true, text: t('That does not look like a Cosmos address. It starts with cosmos1.') });
    customInput.oninput = () => {
      customError.hidden = true;
      customInput.removeAttribute('aria-invalid');
      customInput.setAttribute('aria-describedby', 'wallet-custom-help');
    };
    const useCustom = () => {
      if (!customInput.isConnected || unlockedPlayer() !== me || youngDoor || !walletReady(me) || me.wallet) return;
      const address = customInput.value.trim();
      if (!isCosmosAddress(address)) {
        customError.hidden = false;
        customInput.setAttribute('aria-invalid', 'true');
        customInput.setAttribute('aria-describedby', 'wallet-custom-error wallet-custom-help');
        customInput.focus({ preventScroll: true });
        customInput.scrollIntoView({ block: 'nearest' });
        customError.scrollIntoView({ block: 'nearest' });
        return;
      }
      me.wallet = address; me.walletCustom = true; me.walletApp = null; store.save(); render();
    };
    // The local check is optional. Asking for an explanation never advances it.
    const cryptoQuiz = () => {
      const quiz = walletQuestion(me.cryptoQuiz);
      const note = el('p', { id: 'wallet-help', class: 'wallet-help', role: 'status' });
      /** @param {'yes' | 'unsure' | 'no' | 'restart'} answer */
      const reply = (answer) => {
        if (!note.isConnected || unlockedPlayer() !== me || youngDoor) return;
        if (answer === 'unsure') {
          note.textContent = quiz.help;
          unsure.setAttribute('aria-describedby', 'wallet-help');
          note.scrollIntoView({ block: 'nearest' });
          unsure.scrollIntoView({ block: 'nearest' });
          return;
        }
        if (!answerWalletQuestion(me, quiz.step, answer)) return;
        keepOpen = 'wallet';
        store.save(); render();
        focusWalletStep();
      };
      /** @param {'yes' | 'unsure' | 'no' | 'restart'} answer */
      const option = (answer) => el('button', { type: 'button', text: plain(WALLET_WORDS[answer]), class: 'btn' + (answer === 'no' ? ' clay' : ''),
        'data-tip': answer === 'unsure' ? quiz.help : plain(handbookText('wallet.quiz')), onclick: () => reply(answer) });
      if (quiz.stopped) return [el('p', { class: 'soft', 'data-wallet-focus': true, tabindex: '-1',
        text: plain(WALLET_WORDS.paused) }),
        el('div', { class: 'actions' }, option('restart')), note];
      const unsure = option('unsure');
      return [el('p', { class: 'progress', id: 'wallet-progress', text: plain(WALLET_WORDS.progress, { n: quiz.step + 1, m: quiz.total }) }),
        el('p', { class: 'wallet-question', id: 'wallet-question', 'aria-describedby': 'wallet-progress', 'data-wallet-focus': true, tabindex: '-1', text: quiz.text }),
        el('p', { class: 'soft', text: plain(handbookText('wallet.quiz')) }),
        el('div', { class: 'people wallet-choices', role: 'group', 'aria-labelledby': 'wallet-question' },
          [option('yes'), unsure, option('no')]), note];
    };
    // We never hold keys: we read the public address, and new wallets are made in a wallet app.
    const adult = isAdult(me);
    const createBody = el('div', {}, [
      el('p', { class: 'soft', text: t('Create a new wallet in a wallet app, not here. The app makes your keys on your device. Write down the secret words yourself and keep them offline. We never see them, and we can never recover them for you.') }),
      el('div', { class: 'actions' }, WALLETS.map((w) => el('a', { class: 'btn', href: w.site, target: '_blank', rel: 'noopener', text: t('Create with {name}', { name: w.name }) }))),
    ]);
    const walletBody = !ready && !me.wallet ? cryptoQuiz()
      : me.wallet
      ? [...(!ready ? cryptoQuiz() : []), el('p', { class: 'address', text: shortAddress(me.wallet) + (me.walletCustom ? ' · ' + t('custom') : '') }), el('div', { class: 'actions' }, button(t('Disconnect'), () => { me.wallet = null; me.walletCustom = false; me.walletApp = null; me.dao = null; store.save(); render(); }, 'clay')),
        ready || me.dao ? daoPanel(/** @type {Player & { wallet: string }} */ (me)) : null]
      : [
        el('p', { class: 'soft', text: t('New to crypto? You do not need it to play. Skip this step.') }),
        el('p', { class: 'soft', text: plain("A wallet address is public. To stay private, use one you don't use anywhere else.") + ' ' + plain('We never ask for your secret words.') }),
        createBody,
        found.length ? el('div', { class: 'actions' }, found.map((w) => button(t('Connect {name}', { name: w.name }), () => connect(w.id), 'primary')))
          : el('p', { class: 'soft' }, [t('No Cosmos wallet was found in this browser. You can create one with') + ' ', ...WALLETS.flatMap((w, k) => [k ? ' ' + t('or') + ' ' : '', el('a', { href: w.site, target: '_blank', rel: 'noopener', text: w.name })]), '.']),
        el('label', { for: 'wallet-custom', text: t('Or type your own wallet address') }), customInput, customError,
        el('small', { id: 'wallet-custom-help', text: t('Use an address you already have. We only read the public address.') }),
        el('div', { class: 'actions' }, button(t('Use this address'), useCustom)),
        message];
    if (ready) walletBody.unshift(juryEntry(me, 'wallet'));
    walletBody.unshift(el('p', { class: 'hint', 'data-wallet-focus': ready, tabindex: '-1', text: plain(WALLET_WORDS.motto) }));
    // Sharing is opt-in: the box starts unticked for a new player, and an unticked player's games are never sent.
    const googleBody = [...(adult && me.pin ? accountOptions(me) : []),
      el('label', { class: 'check' }, [el('input', { id: 'share', type: 'checkbox', checked: !!me.share && !!me.session, disabled: !me.session, onchange: (e) => { me.share = /** @type {HTMLInputElement} */ (e.target).checked; store.save(); } }), el('span', { text: t('Allow sharing') + ' · ' + t('Review each result before sharing it.') })]),
      me.session ? null : el('small', { class: 'soft', text: t('Only on this device until you share it.') })];
    // One way of keeping a player: a drawing, a name, one line. With a `body` it unfolds when tapped.
    /** @param {string} key @param {string} art @param {string} title @param {string} line @param {Child[] | null} body @param {boolean} chosen */
    const way = (key, art, title, line, body, chosen) => {
      const head = [el('span', { class: 'pick-art', html: sketch(art) }), el('span', { class: 'pick-words' }, [el('span', { class: 'pick-title', text: title }), line ? el('span', { class: 'pick-text', text: line }) : null]), el('span', { class: 'keep-mark', 'aria-hidden': 'true' })];
      if (!body) return el('div', { class: 'keep' + (chosen ? ' chosen' : '') + (key === 'wallet' ? ' shut' : '') }, el('div', { class: 'keep-head' }, head));
      // Heading navigation reaches the expanded section before its account or DAO subheadings.
      const content = el('div', { class: 'keep-body' }, [el('h2', { class: 'sr-only', text: title }), ...body]);
      const box = /** @type {HTMLDetailsElement} */ (el('details', { class: 'keep' + (chosen ? ' chosen' : ''), name: 'keep', open: keepOpen === key }, [el('summary', {}, head), content]));
      box.addEventListener('toggle', () => {
        if (!box.isConnected) return;
        if (box.open) {
          if (key === 'wallet' && !ready && keepOpen !== key) focusWalletStep(true);
          keepOpen = key;
        } else if (keepOpen === key) keepOpen = null;
      });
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
    const accountLine = () => (serverFacts?.firebaseAuth ? t('Email') + ' · ' : '') + (COMMUNITY_OPEN ? t('Google, MetaMask, or a name and a password. The same account opens the forum and the wiki.') : t('Google, MetaMask, or a name and a password.'));
    const accountWay = way('google', 'cloud', t('An account'), accountLine(), googleBody, !!me.session);
    if (!serverFacts) remoteConfig().then(() => { const line = accountWay.querySelector('.pick-text'); if (line) line.textContent = accountLine(); });
    return question({ step: making ? 'keep' : null, kicker: t('Your player'), title: t('Keep your player'), body: [
      el('div', { class: 'wallet-layout tw:grid tw:min-w-0 tw:items-start tw:gap-4 tw:lg:gap-6' }, [
        track,
        el('div', { class: 'keeps tw:min-w-0' }, [
          way('device', 'device', t('This device'), t('Your player lives only here, under a random number: {id}.', { id: me.id.slice(0, 8) }), null, true),
          accountWay,
          adult ? way('wallet', 'crypto', t('Cosmos wallet'), me.wallet ? shortAddress(me.wallet) : '', walletBody, !!me.wallet)
            : way('wallet', 'crypto', t('Cosmos wallet'), t('Crypto is for players of 18 and over.'), null, false),
        ]),
      ]),
      profilePaths(me, true),
    ] });
  },

  play() {
    const s = game.screen;
    if (s === 'opponent') {
      // The other ways to play, from the main game's menu: a card with a drawing each. The last choice is remembered, so the green arrow is
      // ready at once; the cards only choose, the arrow goes on, like everywhere else in a game.
      /** @type {Record<string, () => void>} */
      const ways = { pip: () => { faceOnBoard(true); screen('draw8'); }, beep: () => { faceOnBoard(false); screen('draw8'); }, human: () => { faceOnBoard(false); screen('pick'); }, world: () => screen('worlds') };
      if (!ways[game.rival]) game.rival = 'pip';
      const bar = () => setHud([arrow('prev', t('Back'), () => screen('shared'), { where: t('The main game') }),
        arrow('next', t('Next'), () => ways[game.rival](), { ready: true, where: ['beep', 'pip'].includes(game.rival) ? t('Draw on the small square') : t('Choose a board') })]);
      const me = /** @type {Player} */ (store.current()), tally = score(me), played = pipMatches(me);
      const rivals = pickGroup({ label: t('Who do you play against?'), value: game.rival, options: [
        { value: 'pip', picture: pipFace('', PIP_COLOR), title: PIP_NAME, text: t('Pip draws on your board too, with no more squares than you, and makes his own prophecy.'),
          note: played.games ? t('Wins against {ai}: {w} of {n} games.', { ai: PIP_NAME, w: played.wins, n: played.games }) : '' },
        { value: 'beep', art: 'beep', title: t('{ai}, the AI', { ai: AI_NAME }), text: t('{ai} always takes the other side.', { ai: AI_NAME }),
          note: tally.games ? t('Wins against {ai}: {w} of {n} games.', { ai: AI_NAME, w: tally.wins, n: tally.games }) : '' },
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
    if (s === 'shared') return playShared();
    if (s === 'pick') return pickBoard();
    if (s === 'worlds') return pickWorld();
    const { small: sSize, big: bSize, board: worldSize } = sizes(game.level), growing = !!game.parent;
    if (s === 'draw8') return drawScreen({ cells: game.small, size: sSize, step: t('Level 1 of 3'), title: growing ? t('Draw on the {n} by {n} square', { n: sSize }) : t('Draw on the small square'),
      text: growing ? t('You are growing {name}’s world. Tap or drag to bring squares to life; pinch with two fingers to zoom.', { name: /** @type {ParentWorld} */ (game.parent).name || t('a player') }) : t('Click cells to bring them to life. 8 by 8, anything you like.') + (game.foe ? ' ' + t('Pip answers only on the next board: with as many squares as you drew on both, or up to 5% fewer.') : ''),
      next: [t('Next square'), 'draw16'], density: 0.35, back: growing ? null : undefined });
    if (s === 'draw16') return drawScreen({ cells: game.big, size: bSize, step: t('Level 2 of 3'), title: growing ? t('Draw on the {n} by {n} square', { n: bSize }) : t('Now the bigger square'),
      text: growing ? t('Your two drawings join the world where it ended, on a board of {n} by {n}.', { n: worldSize }) : t('16 by 16 this time. Your first drawing will sit right next to it on the final board.') + (game.foe ? ' ' + t('When you wake it up, Pip adds his own orange squares. He never uses more than you.') : ''),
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
      if (game.foe) return twoColumns([
        roundHead(stepper(3, t('Level 3 of 3'))), el('h1', { text: t('Make your prophecy') }),
        choices,
        sidesView(startBoard()).el,
        el('p', { class: 'small', text: t('Beside the start: far fewer is less than two thirds, clearly more is over a quarter more.') }),
        el('p', { text: t('Pip has already made his prophecy. He shows it when the board starts.') + ' ' + pipRules() }),
        el('small', { class: 'soft', text: t('Games against Pip stay on this device and do not count on the leaderboard.') }),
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
    const run = /** @type {World} */ (game.run);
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
      const sides = game.foe ? sidesView(run.board, true) : null;
      game.live = { view, gen: stat(t('Generation'), String(run.gen)), sides: sides?.counts };
      return twoColumns([
        roundHead(runState), el('h1', { text: t('Watching it play out') }),
        el('div', { class: 'stats run-stats' }, [stat(t('You said'), saying(game.guess)), game.versus ? stat(t('They said'), '…') : game.foe ? stat(t('{ai} said', { ai: PIP_NAME }), saying(game.foe.guess)) : stat(t('{ai} said', { ai: AI_NAME }), saying(pipBet())), game.live.gen]),
        sides?.el || null,
        el('div', { class: 'pip-says' }, [
          el('div', { class: 'pip-face', html: pipFace(t('Pip, a little ghost with antennae'), game.foe ? PIP_COLOR : pipBody(pipBet())) }),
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
        el('div', { class: 'stats' }, [stat(t('You said'), saying(game.guess)), stat(t('They said'), saying(game.versus.guess)), stat(t('Generations'), String(run.gen))]),
      ], board);
    }
    const last = /** @type {LastGame} */ (game.last);
    if (game.foe) {
      // Against Pip the board stays as it ended, in both colours, so everybody can count the squares.
      const m = matchNow(), played = pipMatches(/** @type {Player} */ (store.current()));
      if (run.alive) { view.show(run.board); board.setAttribute('aria-label', `${t('Your squares')}: ${m.you.squares}. ${t('Pip’s squares')}: ${m.pip.squares}.`); }
      else view.mosaic(last.fullLevels, m.won === true);
      outcome.textContent = saying(m.truth);
      setHud(resultBar());
      return twoColumns([
        roundHead(kicker(saveLabel())), el('h1', { text: m.won ? t('You won') : outcomeLabel(last) }), outcome,
        el('div', { class: 'scoreline ' + (m.won ? 'won' : m.won === null ? 'drawn' : 'lost') }, [
          el('span', { text: `${t('You')} ${m.you.points}` }), el('span', { class: 'dash', text: '–' }), el('span', { text: `${m.pip.points} ${PIP_NAME}` })]),
        el('div', { class: 'pip-says' }, [el('div', { class: 'pip-face', html: pipFace(t('Pip, a little ghost with antennae'), PIP_COLOR) }),
          el('p', { role: 'status', text: pipVerdict(m) })]),
        pointsTable(m),
        el('div', { class: 'stats' }, [stat(t('You said'), saying(game.guess)), stat(t('{ai} said', { ai: PIP_NAME }), saying(game.foe.guess)), stat(t('Generations'), String(run.gen)), stat(t('Game ID'), last.id)]),
        el('p', { class: 'soft small', text: pipRules() + ' ' + t('Wins against {ai}: {w} of {n} games.', { ai: PIP_NAME, w: played.wins, n: played.games }) }),
        el('p', { class: 'soft small', text: t('Games against Pip stay on this device and do not count on the leaderboard.') }),
        last.facts ? factsView(last.facts) : null,
      ], board);
    }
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
      el('div', { class: 'stats' }, [stat(t('You said'), saying(game.guess)), stat(t('{ai} said', { ai: AI_NAME }), saying(pipBet())), stat(t('Generations'), String(run.gen)), stat(t('Game ID'), last.id)]),
      shareControls(me_, last),
      exportControls(last.record, () => currentRoute() === 'play' && game.last === last && game.screen === 'result' && !game.replaying),
      last.facts ? factsView(last.facts) : null,
      // New stickers as their animals' pictures (their names are read out), and the way to the book.
      el('p', { class: 'stickers-line small' }, [...(last.stickers && last.stickers.length ? [
        el('span', { 'aria-hidden': 'true', text: t('New stickers: {list}.', { list: last.stickers.map((id) => stationName(id).split(' ')[0]).join(' ') }) + ' ' }),
        el('span', { class: 'sr-only', text: t('New stickers: {list}.', { list: last.stickers.map(stationName).join(', ') }) + ' ' })] : []),
        el('a', { href: '#stations', 'data-tip': t(handbookText('world.stations')), text: t('Pip’s twelve stations') })]),
      juryEntry(me_, 'play', last.record),
    ], board);
  },

  // The list owns pagination, grouping and sorting. Only this view can start a replay.
  gallery() {
    const me = unlockedPlayer();
    const detail = el('div', { class: 'detail', hidden: true, tabindex: '-1' });
    let request = 0;
    const reset = () => {
      request++;
      clearInterval(galleryTimer);
      if (!detail.hidden) setPlayer(null);
      detail.replaceChildren();
      detail.hidden = true;
    };
    /** @param {Mosaic|string} source A public invitation is opened only on explicit request. */
    const open = async (source) => {
      reset();
      const ticket = request;
      const showing = () => ticket === request && detail.isConnected && me === unlockedPlayer();
      const invited = typeof source === 'string';
      const id = invited ? source : source.id;
      const fromServer = invited || !source.at;
      /** @type {Mosaic} */
      let full;
      if (fromServer) {
        try {
          full = await api.getMosaic(id);
          if (!showing() || full.id !== id) return;
          gallery.updatePublic(id, full);
        } catch (error) {
          if (!showing()) return;
          const status = /** @type {import('./api.js').ApiError} */ (error).status;
          if (status === 404 || status === 410) gallery.updatePublic(id, null);
          gallery.unavailable();
          return;
        }
      } else full = source;
      const close = () => { reset(); gallery.refocus(id, invited); };
      const size = full.size || N, level = full.level || 0;
      const startView = worldView(size, t('The two drawings at the start')), start = startView.el;
      let startGrid = null;
      try { startGrid = await startOf(full); } catch { startGrid = null; }
      if (!showing()) return;
      if (startGrid) startView.show(startGrid);
      const endView = worldView(size, t('Mosaic'));
      // A match against Pip is shown as it ended, in both colours and the player's block style; other games as their mosaic.
      const foe = startGrid && full.foe ? full.foe : null, last = foe ? await endOf(full) : null, ended = last ? fromDigits(last) : null;
      if (!showing()) return;
      if (foe && ended) { for (const { el: board } of [startView, endView]) board.classList.add('duel', 'm' + (foe.mark % MARKS || 0)); endView.show(ended); }
      else endView.mosaic(/** @type {string} */ (full.levels), full.right); // only games with a mosaic are in the gallery
      const mine = ended ? held(ended, colorOf(full.team)) : 0, his = ended ? held(ended, PIP_CELL) : 0;
      if (ended) endView.el.setAttribute('aria-label', `${t('Your squares')}: ${mine}. ${t('Pip’s squares')}: ${his}.`);
      galleryPlayer(startView, startGrid, size, level, full.generations);
      const verdict = el('p', { class: 'soft', role: 'status' });
      // Any finished world can grow, shared or kept on this device, as long as it is not at its biggest yet.
      const grow = !full.versus && full.small && level < MAX_LEVEL ? button(t('Continue this world'), async () => {
        /** @type {HTMLButtonElement} */ (grow).disabled = true;
        if (!(await growWorld(full, /** @type {HTMLElement} */ (grow)))) { /** @type {HTMLButtonElement} */ (grow).disabled = false; verdict.className = 'soft'; verdict.textContent = t('The check could not run right now. Try again later.'); }
      }, 'primary') : null;
      if (grow) grow.setAttribute('data-tip', t(handbookText('world.grow')));
      const check = full.proof ? button(t('Check this game'), async () => {
        /** @type {HTMLButtonElement} */ (check).disabled = true; verdict.textContent = t('Checking…');
        try {
          const ok = await checkGame(full);
          verdict.className = ok ? (ok.limited ? 'soft' : 'hint alive') : 'error';
          verdict.textContent = ok && ok.limited ? t('Replay and ledger match. An older fingerprint cannot be verified.')
            : ok ? t('Fair: replayed on this device with the same outcome, and found in the ledger for {day}.', { day: ok.day }) : t('This game did not check out.');
          if (ok && ok.anchor) verdict.append(' ' + t('That day is written on {chain}.', { chain: ok.anchor.chainId }) + ' ', ok.anchor.url ? el('a', { href: ok.anchor.url, target: '_blank', rel: 'noopener', text: t('See it on the chain') }) : '');
        } catch { verdict.className = 'soft'; verdict.textContent = t('The check could not run right now. Try again later.'); }
        /** @type {HTMLButtonElement} */ (check).disabled = false;
      }) : null;
      const replay = fromServer ? null : exportControls(full, () => showing() && !detail.hidden && currentRoute() === 'gallery');
      detail.replaceChildren(
        el('div', { class: 'pair' }, [startGrid ? el('figure', {}, [start, el('figcaption', { text: t('Start') })]) : null,
          el('figure', {}, [endView.el, el('figcaption', { text: ended ? t('Squares at the end') : t('Mosaic') })])]),
        el('div', { class: 'stats' }, [
          el('div', {}, [el('span', { text: t('Game ID') }), el('span', { text: full.id })]),
          full.name ? el('div', {}, [el('span', { text: t('Player') }), el('span', { text: full.name })]) : null,
          el('div', {}, [el('span', { text: t('Prophecy') }), el('span', { text: saying(full.guess) })]),
          full.versus && !full.foe ? el('div', {}, [el('span', { text: t('Game') }), el('span', { text: t('A human') })]) :
            el('div', {}, [el('span', { text: t('Winner') }), el('span', { text: outcomeLabel(full) })]),
          ended ? el('div', {}, [el('span', { text: t('Your squares') }), el('span', { text: String(mine) })]) : null,
          ended ? el('div', {}, [el('span', { text: t('Pip’s squares') }), el('span', { text: String(his) })]) : null,
          ended ? el('div', {}, [el('span', { text: t('Your life that survived') }), el('span', { text: survival(mine, startGrid && full.foe?.start ? held(startGrid, colorOf(full.team)) : population(fromDigits(/** @type {string} */ (full.small) + full.big))) + '%' })]) : null,
          el('div', {}, [el('span', { text: t('Generations') }), el('span', { text: String(full.generations) })]),
          size > N ? el('div', {}, [el('span', { text: t('World') }), el('span', { text: `${size} × ${size}` })]) : null,
        ]),
        friendControl(me, full, () => gallery.draw()) || '',
        ...(replay ? [replay] : []),
        el('div', { class: 'actions' }, [grow, check, button(t('Close'), close),
          // Anything in the public gallery can be reported: the world, and the nickname shown with it.
          fromServer ? el('button', { class: 'btn report', type: 'button', 'data-tip': t(handbookText('world.report')), onclick: () => openReport({ world: full.id, name: full.name || null }) },
            [el('span', { 'aria-hidden': 'true', text: '⚑' }), el('span', { text: t('Report') })]) : null]), verdict,
      );
      detail.hidden = false;
      detail.focus({preventScroll:true});
      detail.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'nearest' });
    };
    const gallery = gameGallery({ me, invite, detail, open, reset, play: newGame, choose: choosePlayer,
      tile: m => galleryTile(m, open), stopTile: () => tileStop?.(),
      links: gameLinks(me, 'gallery', choosePlayer, () => { keepOpen = 'google'; }) });
    return gallery.page;
  },

  invite() {
    const me = store.current();
    const game = me?.games[0];
    const { shared, url } = invitationFor(game);
    // A board link (#join-…) opens the invite page with that board ready to play.
    const incoming = joining;
    joining = null;
    const owner = unlockedPlayer();
    const { root, dispose } = invitation({
      url,
      score: me && game ? score(me) : null,
      mosaic: shared && game ? mosaicCanvas(game.levels, game.right, t('Your latest mosaic'), 'large') : null,
      boards: { incoming, player: owner?.userId ?? null, session: () => unlockedPlayer()?.session ?? null, play: playBoard },
    });
    disposePage = dispose;
    return root;
  },

  // Behind the avatar: friends, the community board and (one day) messages. Leaving is in the bar at the bottom.
  players() {
    const me = /** @type {Player} */ (store.current());
    const status = el('p', { class: 'soft', role: 'status' });
    const erase = async () => {
      status.textContent = t('Erasing…');
      /** @param {Promise<unknown>} job */
      const gone = (job) => job.then(() => true, (/** @type {import('./api.js').ApiError} */ error) => error.status === 404);
      // Without a session there is nothing of this player on the server to erase by tag (401): only registered players' games are kept.
      /** @param {Promise<unknown>} job */
      const goneOrNoAccount = (job) => job.then(() => true, (/** @type {import('./api.js').ApiError} */ error) => error.status === 404 || (error.status === 401 && !me.session));
      // Firebase keeps its own sign-in after the game account is gone. The server says so; an older one does not.
      let kept = me.session && me.signedInWith === 'firebase' ? FIREBASE_DELETE : null;
      const results = await Promise.all([goneOrNoAccount(api.erasePlayer(me.tag, me.session)), ...me.games.filter((g) => g.deleteToken).map((g) => gone(api.deleteGame(g.id, /** @type {string} */ (g.deleteToken))))]);
      // The account goes last: its session is what allows the games to be erased.
      if (me.session && results.every((ok) => ok)) results.push(await gone(api.deleteAccount(me.session).then((answer) => { kept = keptSignIn(answer) || kept; })));
      const failed = results.filter((ok) => !ok).length;
      if (failed) { status.textContent = t('{n} games could not be erased from the gallery. Try again when you are online.', { n: failed }); return; }
      (inbox.clear(me.id), store.remove(me.id)); go('home');
      if (kept) deleteSignIn(kept);
    };
    const shareBox = /** @type {HTMLInputElement} */ (el('input', { id: 'share', type: 'checkbox', checked: me.share, onchange: (e) => { me.share = /** @type {HTMLInputElement} */ (e.target).checked; store.save(); } }));
    const mine = score(me), versusPip = pipMatches(me), book = scores.bind();
    const stamps = SCORE_GAMES.filter((id) => book.read(id).scores.length).length;
    /** How much of one of the two albums is filled. @param {string} href @param {string} sign @param {string} name @param {number} have @param {number} all */
    const progress = (href, sign, name, have, all) => el('a', { href }, [el('span', { 'aria-hidden': 'true', text: sign }),
      el('span', { text: name }), el('bdi', { dir: 'ltr', text: have + ' / ' + all })]);
    const stickers = () => STATIONS.filter((st) => me.stickers?.[st.id]).length;
    const stationsLink = progress('#stations', '🐀', t('Pip’s twelve stations'), stickers(), STATIONS.length);
    // Worlds from before the sticker book are measured now, as on the stations page, so both pages say the same.
    fillBook(me, () => {
      const count = stationsLink.querySelector('bdi');
      if (count && stationsLink.isConnected && me === store.current()) count.textContent = stickers() + ' / ' + STATIONS.length;
    });
    const mineCard = el('section', { class: 'player-card tw:grid tw:gap-3' }, [
      el('h2', { text: t('My own games') }),
      versusPip.games ? el('p', { text: t('Wins against {ai}: {w} of {n} games.', { ai: PIP_NAME, w: versusPip.wins, n: versusPip.games }) }) : null,
      el('p', { text: t('Wins against {ai}: {w} of {n} games.', { ai: AI_NAME, w: mine.wins, n: mine.games }) + ' ' + t('On the board you appear as {handle}.', { handle: boardName(me) }) }),
      el('p', { class: 'alignment align-' + alignment(mine.wins, mine.games) }, [faceEl(moodOf(mine.wins, mine.games), (n) => t('Mood: {m}', { m: t(n) })), ' ' + t('Your alignment against {ai}: {a}.', { ai: AI_NAME, a: { good: t('good'), neutral: t('neutral'), evil: t('evil') }[alignment(mine.wins, mine.games)] }) + ' ' + t('Beep is the opposite of you: {ai} is {b}.', { ai: AI_NAME, b: { good: t('evil'), neutral: t('neutral'), evil: t('good') }[alignment(mine.wins, mine.games)] })]),
      el('div', { class: 'saved' }, [
        el('button', { type:'button', class:'gallery-add', onclick:newGame }, [
          el('span', { 'aria-hidden':'true', text:'+' }), t('New game'),
        ]),
        ...me.games.slice(0, 12).map((g) => {
          // The world's own facts: how it ended, how long it ran and the day it was made.
          const facts = [t('Game') + ' ' + g.id, g.versus && !g.foe ? t('A human') : outcomeLabel(g), t('Generations') + ' ' + g.generations, dayMade(g.at)].filter(Boolean).join(' · ');
          const picture = mosaicCanvas(g.levels, g.right, facts);
          picture.dataset.tip = facts;
          return picture;
        }),
      ]),
      el('nav', { class: 'profile-progress', 'aria-label': t('Passport') }, [
        progress('#leaderboard', '🏆', t('Passport'), stamps, SCORE_GAMES.length),
        stationsLink,
      ]),
      el('div', { class: 'profile-controls tw:grid tw:grid-cols-2 tw:gap-2' }, [
        link(t('Community board'), '#leaderboard'), link(t('Share the game'), '#invite'),
      ]),
      juryEntry(me, 'players'),
    ]);
    const friendsCard = el('section', { class: 'player-card tw:grid tw:gap-3' }, [
      el('h2', { text: t('Friends') }),
      friendsPanel(me, choosePlayer, () => { keepOpen = 'google'; }),
    ]);
    const knownCard = el('section', { class: 'player-card tw:grid tw:gap-3' }, [
      el('h2', { text: t('How you are remembered') }),
      el('div', { class: 'profile-controls tw:grid tw:grid-cols-2 tw:gap-2' }, [
        link(t('Nickname and colour'), '#you'), link(me.pin ? t('Change PIN') : t('Choose your PIN'), '#pin'),
      ]),
      kindPicker(kindsOf(me), (picks) => { me.profileTypes = picks; me.profileType = picks[0] || null; store.save(); }, { allowCrypto: isAdult(me) }),
      el('a', { class: 'profile-help tw:flex tw:items-center', href: '#profiles', text: t('Three ways to be remembered') }),
      el('p', { class: 'soft' }, me.value ? [t('What matters to you most?') + ' ' + valueLabel(me.value) + '. ', el('a', { href: '#matters', text: t('Change my answer') })] : [el('a', { href: '#matters', text: t('What matters to you most?') })]),
    ]);
    const dataCard = el('section', { class: 'player-card tw:grid tw:gap-3' }, [
      el('h2', { text: t('My data') }),
      el('label', { class: 'check' }, [shareBox, el('span', { text: t('Allow sharing') + ' · ' + t('Review each result before sharing it.') })]),
      link(me.wallet ? t('Wallet') + ': ' + shortAddress(me.wallet) : t('Connect a wallet'), '#wallet'),
      removeSharedDetails(me),
      el('div', { class: 'player-erase tw:grid tw:gap-2' }, [
        ...(me.signedInWith === 'firebase' ? [el('p', { class: 'soft', text: t('Firebase keeps the email address you use to sign in. Delete your game account first, then delete the sign-in separately in Firebase.') })] : []),
        button(t('Erase this player and their games'), erase, 'clay'), status,
      ]),
    ]);
    // Four short screens instead of one long page. The one last looked at stays open while the player is unlocked.
    /** @type {[typeof hubPart, string, HTMLElement][]} */
    const parts = [
      ['games', t('My own games'), el('div', { class: 'tw:grid tw:min-w-0 tw:gap-4 tw:lg:grid-cols-2 tw:items-start' }, [mineCard, el('div', { class: 'tw:grid tw:min-w-0 tw:gap-4' }, [sharedWorlds(me), privateProfiles(me)])])],
      ['friends', t('Friends'), friendsCard],
      ['known', t('How you are remembered'), knownCard],
      ['data', t('My data'), dataCard],
    ];
    const tabs = parts.map(([id, name]) => el('button', { type: 'button', onclick: () => { hubPart = id; openPart(); }, text: name }));
    const openPart = () => parts.forEach(([id, , body], i) => { body.hidden = id !== hubPart; tabs[i].setAttribute('aria-pressed', String(id === hubPart)); });
    openPart();
    return el('div', { class: 'player-hub tw:grid tw:gap-4 tw:min-w-0' }, [
      el('header', { class: 'tw:flex tw:flex-wrap tw:items-center tw:justify-between tw:gap-3' }, [
        el('div', { class: 'tw:flex tw:min-w-0 tw:gap-3 tw:items-center' }, [
          el('span', { class: 'player-face', html: sketch(faceOf(me)), 'aria-hidden': 'true',
            style: typeof me.color === 'string' && /^#[0-9a-f]{6}$/i.test(me.color) ? '--team:' + me.color : null }),
          el('div', { class: 'tw:min-w-0' }, [kicker(t('Players')), el('h1', { text: me.name || t('Player') })]),
        ]),
        el('div', { class: 'profile-controls tw:flex tw:flex-wrap tw:gap-2' }, [
          button(t('Switch player'), choosePlayer), link(t('New player'), '#new', 'primary'),
        ]),
      ]),
      el('div', { class: 'view-row', role: 'group', 'aria-label': t('Your player') }, tabs),
      ...parts.map((part) => part[2]),
      profilePaths(me),
    ]);
  },

  // The world's best random guessers. Falls back to the players on this device when the server cannot be reached.
  leaderboard() {
    const tabs = [['arcade', t('Pip’s games')], ['teams', t('Teams')], ['humans', t('Humans')], ['ai', t('The AI')], ['game', t('The game')]];
    if (boardTab === 'arcade') {
      const owner = unlockedPlayer(), book = scores.bind();
      const board = scoreBoard({ book, me: owner, life: owner ? score(owner) : { wins: 0, games: 0 }, playLife: newGame,
        zodiac: complete => zodiacLauncher((game, value) => { book.onScore(game, value); complete(); }),
        report: handle => openReport({ handle }) });
      disposePage = board.dispose;
      scoresChanged = board.refresh;
      return column([
        el('h1', { class: 'kicker', text: t('Leaderboard') }),
        ...panelPicker('board-panel', t('Leaderboard'), tabs, { arcade: [board.host] }, boardTab, key => { boardTab = key; if (key !== 'arcade') render(); }),
      ]);
    }
    const me = store.current(), myHandle = me ? boardName(me) : null;
    const note = el('p', { class: 'soft', role: 'status', text: t('Loading the gallery…') });
    const table = el('table', { class: 'board-table' });
    // Click a heading to sort. The rank column is the default order, the order the server gives.
    const cols = [['rank', t('Rank')], ['handle', t('Player')], ['wins', t('Wins')], ['losses', t('Losses')], ['games', t('Games')]];
    /** @typedef {{ handle: string, wins: number, games: number, named?: boolean }} BoardRow */
    /** @type {BoardRow[]} */
    let shown = [], sortKey = 'rank', sortDir = 1;
    /** @param {BoardRow} r @param {string} key */
    const valueOf = (r, key) => (key === 'handle' ? r.handle : key === 'losses' ? r.games - r.wins : key === 'games' ? r.games : r.wins);
    const draw = () => {
      const order = shown.map((r, i) => ({ r, i }));
      if (sortKey !== 'rank') order.sort((a, b) => { const x = valueOf(a.r, sortKey), y = valueOf(b.r, sortKey); const c = typeof x === 'string' ? x.localeCompare(/** @type {string} */ (y)) : x - /** @type {number} */ (y); return c * sortDir || a.i - b.i; });
      table.replaceChildren(
        el('thead', {}, el('tr', {}, cols.map(([key, label]) => el('th', { scope: 'col', 'aria-sort': sortKey === key ? (sortDir === 1 ? 'ascending' : 'descending') : 'none' },
          el('button', { class: 'linklike quiet', type: 'button', text: label + (sortKey === key ? (sortDir === 1 ? ' ▲' : ' ▼') : ''), onclick: () => { if (sortKey === key) sortDir = -sortDir; else { sortKey = key; sortDir = key === 'handle' ? 1 : -1; } draw(); } }))))),
        el('tbody', {}, order.map(({ r }, i) => el('tr', { class: (r.handle === myHandle ? 'me ' : '') + 'align-' + alignment(r.wins, r.games) }, [
          el('td', { text: String(i + 1) }), el('td', {}, [faceEl(moodOf(r.wins, r.games), (n) => t('Mood: {m}', { m: t(n) })), ' ' + r.handle + (r.handle === myHandle ? ` (${t('You')})` : ''),
            // A nickname a player chose to show can be reported; made-up names cannot (the game made them).
            r.named && r.handle !== myHandle ? el('button', { class: 'report-flag', type: 'button', 'aria-label': t('Report the nickname {name}', { name: r.handle }), 'data-tip': t(handbookText('world.report')), text: '⚑',
              onclick: () => openReport({ handle: r.handle }) }) : null]), el('td', { text: String(r.wins) }), el('td', { text: String(r.games - r.wins) }), el('td', { text: String(r.games) })]))),
      );
    };
    /** @param {BoardRow[]} rows */
    const fill = (rows) => { shown = rows; draw(); };
    const locals = me && me === unlockedPlayer() ? [me] : [];
    api.leaderboard().then(({ players }) => {
      fill(players);
      note.textContent = players.length ? t('Players appear on the board under a made-up name, unless they chose a public profile.') : t('Nobody is on the board yet. Be the first.');
    }).catch(() => {
      fill(locals.filter((p) => p.games.length).map((p) => ({ handle: handleFor(p.tag), ...score(p) })).sort((a, b) => b.wins - a.wins || a.games - b.games));
      note.textContent = t('The leaderboard server cannot be reached, so these are the players on this device.');
    });

    // The game's own scoreboard: everyone on one side, Pip on the other.
    const tally = el('div', { class: 'tally' }), values = el('div', { class: 'values' });
    /** @typedef {Omit<import('./api.js').World, 'games'>} WorldTotals the world's totals; the offline ones have no game count, and none is needed */
    /** @param {WorldTotals} totals */
    const showWorld = ({ worldWins, pipWins, values: counts }) => {
      const total = worldWins + pipWins, share = total ? Math.round((worldWins / total) * 100) : 50;
      tally.replaceChildren(
        el('div', { class: 'sides' }, [el('span', { text: `${t('The world')} ${worldWins}` }), el('span', { text: `${AI_NAME} ${pipWins}` })]),
        el('div', { class: 'sides small' }, [el('span', { text: t('Won {w}, lost {l}', { w: worldWins, l: pipWins }) }), el('span', { text: t('Won {w}, lost {l}', { w: pipWins, l: worldWins }) })]),
        el('div', { class: 'balance', role: 'img', 'aria-label': `${t('The world')} ${worldWins}, ${AI_NAME} ${pipWins}` }, el('div', { style: `width:${share}%` })),
      );
      const most = Math.max(1, ...counts.map((c) => c.players));
      values.replaceChildren(...(counts.length ? counts.map((c) => el('div', { class: 'value-row' }, [el('span', { text: valueLabel(c.value) }), el('div', { class: 'bar' }, el('div', { style: `width:${(c.players / most) * 100}%` })), el('span', { text: String(c.players) })]))
        : [el('p', { class: 'soft', text: t('No answers yet.') })]));
    };
    const world = api.world().catch(() => { // offline: only the unlocked player's data
      const games = locals.flatMap((p) => againstPip(p)), counts = /** @type {Record<string, number>} */ ({});
      locals.forEach((p) => { if (p.value) counts[p.value] = (counts[p.value] || 0) + 1; });
      /** @param {string} g */
      const side = (g) => { const mine = games.filter((x) => x.guess === g); return { games: mine.length, wins: mine.filter((x) => !x.right).length }; };
      /** @type {Record<string, { games: number, wins: number }>} */
      const teams = { red: { games: 0, wins: 0 }, green: { games: 0, wins: 0 }, blue: { games: 0, wins: 0 } };
      locals.forEach((p) => { if (p.team) for (const g of againstPip(p)) { teams[p.team].games++; if (g.right) teams[p.team].wins++; } });
      return ({ teams, pip: { betContinues: side('dies'), betDiesOut: side('lives') }, worldWins: games.filter((g) => g.right).length, pipWins: games.filter((g) => !g.right).length, values: Object.entries(counts).map(([value, players]) => ({ value, players })).sort((a, b) => b.players - a.players) });
    });

    // Pip's own record and the game's own standing come from the same totals.
    const pipRecord = el('div', { class: 'values' }), standing = el('p', { class: 'display standing' });
    /** @param {WorldTotals} totals */
    const showRest = ({ worldWins, pipWins, pip }) => {
      const total = worldWins + pipWins;
      /** @param {string} label @param {{ games: number, wins: number }} r */
      const row = (label, r) => el('div', { class: 'value-row' }, [el('span', { text: label }), el('div', { class: 'bar' }, el('div', { style: `width:${r.games ? (r.wins / r.games) * 100 : 0}%` })), el('span', { text: t('Won {w}, lost {l}', { w: r.wins, l: r.games - r.wins }) })]);
      pipRecord.replaceChildren(
        el('p', { class: 'hint', text: t('{ai} has won {w} of {n} games.', { ai: AI_NAME, w: pipWins, n: total }) }),
        ...(pip ? [row(t('When {ai} bet that life continues', { ai: AI_NAME }), pip.betContinues), row(t('When {ai} bet that life dies out', { ai: AI_NAME }), pip.betDiesOut)] : []),
      );
      const gap = total ? (worldWins - pipWins) / total : 0;
      standing.textContent = Math.abs(gap) < 0.1 ? t('In balance') : gap > 0 ? t('The world is ahead') : t('{ai} is ahead', { ai: AI_NAME });
    };
    // This round's question: which colour is the best colour? Wins against Beep, by team.
    const teamsBox = el('div', { class: 'team-race' });
    /** @param {WorldTotals} w */
    const showTeams = (w) => {
      const teams = w.teams || { red: { games: 0, wins: 0 }, green: { games: 0, wins: 0 }, blue: { games: 0, wins: 0 } };
      const most = Math.max(1, ...Object.values(teams).map((x) => x.wins)), top = Math.max(...Object.values(teams).map((x) => x.wins));
      /** @type {Record<string, string>} */
      const names = { red: t('Red'), green: t('Green'), blue: t('Blue') };
      teamsBox.replaceChildren(...['red', 'green', 'blue'].map((k) => el('div', { class: 'team-row' + (me && me.team === k ? ' mine' : '') + (top > 0 && teams[k].wins === top ? ' leading' : '') }, [
        faceEl(moodOf(teams[k].wins, teams[k].games), (n) => t('Mood: {m}', { m: t(n) })),
        el('span', { class: 'team-name', text: names[k] + (me && me.team === k ? ` (${t('You')})` : '') }),
        el('div', { class: 'bar' }, el('div', { style: `width:${(teams[k].wins / most) * 100}%;background:${TEAM_COLORS[k]}` })),
        el('span', { class: 'team-score', text: t('Won {w}, lost {l}', { w: teams[k].wins, l: teams[k].games - teams[k].wins }) })])));
    };
    world.then((w) => { showWorld(w); showRest(w); showTeams(w); });

    const stars = el('div', { class: 'stars', role: 'img', 'aria-label': t('{n} of 5 stars', { n: GAME_STARS }) },
      [1, 2, 3, 4, 5].map((i) => el('span', { class: i <= GAME_STARS ? 'star-on' : 'star-off', html: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5l2.9 6.2 6.6.8-4.9 4.6 1.3 6.6L12 17.4l-5.9 3.3 1.3-6.6L2.5 9.5l6.6-.8Z" fill="currentColor" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>' })));
    const panels = /** @type {Record<string, Child[]>} */ ({
      teams: [
        el('h2', { class: 'section', text: t('Which colour is the best colour?') }),
        el('p', { class: 'soft', text: t('Every win against {ai} counts for the winner’s team. Red, green or blue: which one wins this round?', { ai: AI_NAME }) }), teamsBox,
        me && !me.team ? link(t('Pick your colour'), '#you', 'primary') : null,
      ],
      humans: [
        el('h2', { class: 'section', text: t('The best random guessers in the world') }), note, el('div', { class: 'table-scroll' }, table),
        el('h2', { class: 'section', text: t('What matters most to players') }), values,
      ],
      ai: [
        el('h2', { class: 'section', text: t('The world against {ai}', { ai: AI_NAME }) }),
        el('p', { class: 'soft', text: t('Every game anyone plays counts. The world and {ai} have to stay in balance.', { ai: AI_NAME }) }), tally,
        el('h2', { class: 'section', text: t('{ai}’s record', { ai: AI_NAME }) }), pipRecord,
      ],
      game: [
        el('h2', { class: 'section', text: t('The game’s own rating') }), stars,
        el('p', { class: 'soft', text: t('Our own rating so far: {n} of 5 stars.', { n: GAME_STARS }) }),
        el('h2', { class: 'section', text: t('Standing') }), standing,
        el('h2', { class: 'section', text: t('The prize') }),
        el('div', { class: 'medals' }, [el('span', { class: 'medal bronze', text: t('Bronze') }), el('span', { class: 'medal silver progress', text: t('Silver') }), el('span', { class: 'medal gold progress', text: t('Gold') })]),
        el('p', { class: 'progress', text: t('Coming soon') }),
        el('p', { class: 'soft', text: t('The medal starts as bronze. When enough of the world has played, it turns gold and we announce the winners of the Game of Life.') }),
      ],
    });
    return column([
      el('h1', { class: 'kicker', text: t('Leaderboard') }),
      ...panelPicker('board-panel', t('Leaderboard'), tabs, { arcade: [], ...panels }, boardTab, key => { boardTab = key; if (key === 'arcade') render(); }),
    ]);
  },

  language() {
    const picker = languagePicker({ firstRun, calm, choose: chooseLanguage });
    if (!firstRun) picker.prepend(button(t('Back to Home'), () => replacePage('home')));
    return picker;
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
      more.setAttribute('href', marsPage('hero-' + person.key + '.html', store.slow()));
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
      el('h1', { text: t('Unsung Heroes') }), el('div', { class: 'pl-land', 'aria-hidden': 'true' }),
      el('p', { class: 'heroes-lead', text: t('This game is made to reach them. Pip keeps a heart for each one.') }),
      el('ol', { class: 'hero-list' }, rows),
      el('div', { class: 'heroes-links' }, [
        link(t('Credits'), '#credits'), el('span', { text: t('Reached: {n} of {m}', { n: reached, m: living.length }) }),
        link(t('Pip’s music'), marsPage('music.html', store.slow())),
      ]),
      el('small', { class: 'heroes-note', text: note + ' R.P.T.P 🙏❤️' }), reader,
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
    const me = unlockedPlayer();
    if (!me || !isAdult(me) || !me.pin || youngDoor) return column([link(t('Home'), '#home')]);
    const visit = new AbortController();
    disposePage = () => visit.abort();
    return column([supportRoom(visit.signal)], 'support-room');
  },

  // Everything that is not the game itself lives on this one page, so the top bar is the only navigation.
  about() {
    const removeLogin = el('div', { hidden: true });
    if (!youngDoor) remoteConfig().then(settings => {
      if (!settings.firebaseAuth || !removeLogin.isConnected || youngDoor) return;
      const href = (inApp() ? SITE_URL : '') + FIREBASE_DELETE + (store.slow() ? '-large' : '');
      removeLogin.append(el('a', { class: 'btn', href, text: t('Delete Firebase sign-in'), target: '_blank', rel: 'noopener noreferrer' }));
      removeLogin.hidden = false;
    });
    const privacy = [
      t('Nothing is published automatically.'),
      plain('We do not fingerprint devices or people, and we set no tracking cookies.'),
      t('The game is for ages 18 and over.'),
      plain('Your games stay on this device unless you sign in and choose to add your mosaics to the public gallery. Only then do we save the two drawings, the prophecy and the mosaic. Switch on Allow sharing under Players to see the Share button. Review and confirm each result separately.'),
      t('Firebase keeps the email address you use to sign in. Delete your game account first, then delete the sign-in separately in Firebase.'),
      plain('Each player sets a 4-digit PIN. It stays on this device as a scrambled code, never the digits.'),
      plain('New players take a quick bot check from Cloudflare (Turnstile). Its answer (possibly human, not verified, or an AI by its own word) is kept only if you sign in.'),
      plain('The original Google sign-in opens a different game account from Google through Firebase. Google checks your password and two-step verification. We keep a scrambled form of your Google account number, your random player tag and number, and the bot-check answer with its date. Never your email, name or photo.'),
      plain('Signing in with MetaMask: your wallet signs a plain message. We keep a scrambled form of the address, never the address itself. Signing in with a name and a password: we keep a scrambled form of the name and a one-way hash of the password and of your recovery code. No e-mail is asked, so the recovery code is the only way back.'),
      plain('A wallet is saved with your games only once you have proven it is yours with a signature, by joining the DAO. If you choose to share what matters to you most and your age group, those are saved with your games too. The gallery never shows any of them.'),
      plain('For each DAO wallet, the back office keeps the time of its last shared game until it leaves, the tags the owner gave it and a log of each change.'),
      plain('If you request a book NFT, we store your wallet address and the book and edition you chose. Minting permanently publishes your full wallet address and book choice on the blockchain. A claim also links your Cosmos address.'),
      plain('If you choose a public profile, your nickname is sent with the games you share and shown with them in the gallery and on the leaderboard. Change your profile under Players to stop.'),
      plain('Wallet players of 18 and over can join the DAO. Joining lists your public wallet address and a made-up name (your nickname, if your profile is public) until you leave. Joining and leaving each take a signature from your wallet: no funds move, and we never see your keys or secret words.'),
      plain('Shared games and DAO memberships show the UTC day. The server keeps the exact time. Each shared game leaves a fingerprint in the daily record, even after you erase the game. Someone with an earlier copy may still recognise it.'),
      plain('Choose “Check this game” to replay the moves and check the daily record. For older games that used an exact time, the browser can only check part of the proof.'),
      plain('Shared games are kept by our own server, in its own database or in Google Firebase (Firestore) in an EU location. Apart from the sign-in screen and the bot check, your browser only ever talks to our server.'),
      plain('A public nickname is checked before it is shown: by our rules and, when it is switched on, by OpenAI’s ChatGPT. Only the nickname is sent, and the check keeps nothing.'),
      plain('From Beta on, each day’s fingerprint number and the DAO members list are also written on a Cosmos blockchain. A blockchain never forgets: after you leave the DAO, its history still shows that your address was a member.'),
      plain('The testnet service receives your public wallet address. The transfer is public and permanent.'),
      plain(PIP_COUNT_NOTE),
      plain(PIP_LIVE_NOTE),
      plain(PIP_MEMORY_NOTE),
      plain(PIP_SUPPORT_NOTE),
      plain("Pip's reply is written by an AI service. It is given only the facts of the game: your prophecy, how the board ended, your language and, if you gave it, your age group."),
      plain('The server counts wins using a private player tag. The leaderboard shows a generated name and player number unless you share an approved nickname.'),
      plain('If you share a finished world, we keep its land, stars, day and the name you give it with your account, and which worlds you like. Others see the world and the number of likes, never who made or liked it. You can take both back at any time.'),
      plain('If you report a world or a nickname, we keep what you reported, your reason, your own words and the date. Never your name or your network address: only a code made from the address with a key that is thrown away at midnight, so that one person counts once. Decided reports are erased after six months; the decision itself is kept.'),
      plain('Once the forum and wiki open, you can use your game account to sign in. Each site receives its own alias, identifier and placeholder address. You decide separately at each sign-in whether to share a DAO badge. We never send them your email, wallet or Google account.'),
      plain('The forum keeps posts and uses IP addresses to prevent abuse. Daily cleanup removes covered addresses after 24 hours, normally within 48 hours. Seven daily backups may retain copies. Failed runs can delay deletion. Critical diagnostics, mail and abuse records have separate retention. Erasing your game account makes your forum account anonymous. Wiki edits stay under your public name. Each site has its own privacy notice.'),
      plain('You can erase a player and all of their games at any time under Players.'),
    ];
    // Who else handles data for the game (processors and other companies), and for how long anything is kept.
    const others = [
      plain('The game keeps its records on Hostinger or in an EU Firestore database. Authentication is a separate Google service.'),
      plain('Google handles optional Google and Firebase sign-ins. Its sign-in services see your network address and browser. Firebase can send a signed proof containing contact details to the game. The game keeps a coded identifier. The Firebase SDK may store technical information and dates in the browser.'),
      plain('Cloudflare, for the Turnstile bot check a new player takes: it sees your network address and browser while it checks.'),
      plain('OpenAI, when it is switched on: it writes Pip’s replies, checks nicknames that will be shown, and answers your chat with Pip the Bot. It receives only what is listed above. For each call we count what it cost, never what was said, so that the money for it never runs over. OpenAI is in the United States; the transfer rests on its data processing terms with the EU’s standard contractual clauses.'),
      plain('The forum’s e-mail provider, once the forum opens: it sends the forum’s e-mails to the people who run it. Members who sign in with their game account have no real e-mail address on the forum, so it receives none of theirs.'),
    ];
    const kept = [
      plain('Shared games and your account: until you erase them. Sign-in sessions: 30 days. Copies of the database: 14 days.'),
      plain('We remove waiting book NFT requests after 365 days unless another NFT branches from them. We keep minted records indefinitely.'),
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
      el('div', { class: 'actions' }, [link(t('The little book'), '#manual', 'primary'), link(t('See the road'), '#roadmap'), roadmapLink('btn')]),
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
        !youngDoor && isAdult(unlockedPlayer()) && link(plain(SUPPORT_WORDS.pool), '#donate'),
      ]),
    ], 'narrow');
  },
};

// ---------- the DAO ----------
// A public list of wallet players who chose to join. The wallet signs a plain message: no funds move, no key leaves the wallet.
// Shown only for a player with a wallet.
/** @param {Player & { wallet: string }} me */
function daoPanel(me) {
  const life = new AbortController(), previous = disposePage;
  disposePage = () => { life.abort(); previous(); };
  const { wallet: address, walletApp, walletCustom, session, sessionUntil, nameToken, pin, cryptoReady } = me;
  const nickname = publicIdentity(me).nickname, provider = walletApp || '';
  let member = me.dao;
  const current = () => {
    store.list(); // Refresh even if the storage event has not arrived yet.
    return !life.signal.aborted && unlockedPlayer() === me && !youngDoor && me.pin === pin && me.wallet === address &&
      me.walletApp === walletApp && me.walletCustom === walletCustom && me.session === session && me.sessionUntil === sessionUntil && me.dao === member &&
      me.cryptoReady === cryptoReady && me.nameToken === nameToken && publicIdentity(me).nickname === nickname;
  };
  const box = membershipView({
    address, provider, session, sessionUntil: me.sessionUntil, member, nickname: nickname || '', nameToken: nameToken || '',
    ready: walletReady(me), signal: life.signal, current,
    canSign: () => !walletCustom && !!provider && availableWallets().some(w => w.id === provider),
    login: () => {
      if (!current()) return;
      if (session) {
        lockAccount(me); me.sessionUntil = null;
        store.save();
      }
      keepOpen = 'google'; render();
      document.querySelector('details.keep[open] > summary')?.scrollIntoView({ block: 'center' });
    },
    commit: profile => {
      if (!current()) return;
      member = me.dao = profile;
      store.save();
      window.dispatchEvent(new Event('daochange'));
    },
  });
  window.addEventListener('storage', () => { if (box.isConnected && !current()) render(); }, { signal: life.signal });
  box.append(el('a', { class: 'btn', href: store.slow() ? 'dao.html?slow=1#membership' : 'dao.html#membership',
    hreflang: 'en', text: plain('DAO membership guide'), 'data-tip': plain(handbookText('member.guide')) }));
  box.append(daoBook());
  return box;
}


// The book of the DAO (scripts/dao-book.mjs): the Charter, the dukát and the chain in one PDF, for every member.
// public/dao/editions.json lists every edition, newest first. A device that saw an older edition says a new one is out.
function daoBook() {
  const box = el('div', { class: 'dao-book tw:grid tw:grid-cols-1 tw:gap-2' });
  const read = el('a', { class: 'btn', href: 'dao/the-dao-book.pdf', target: '_blank', rel: 'noopener',
    text: plain('Open PDF'), 'aria-describedby': 'book-edition', 'data-tip': plain('Open the PDF without connecting a wallet.') });
  const note = el('p', { class: 'soft', role: 'status', id: 'book-edition', text: plain('Checking the edition…') });
  box.append(el('h4', { class: 'display', text: t('The book of the Game of Life DAO') }),
    el('p', { class: 'soft', text: plain('Reading needs no account or wallet.') }),
    el('div', { class: 'actions' }, [read, el('a', { class: 'btn', href: store.slow() ? 'books.html?slow=1#dao' : 'books.html#dao',
      text: t('Pip’s bookshelf'), 'data-tip': plain('All editions') })]), note,
    el('p', { class: 'soft', text: t('The Charter, the dukát and the chain in one book. It will change: once every seat of the Senate is filled, one for each field of work and art, the Assembly votes on each new edition, and it is announced here.') }));
  fetch('dao/editions.json', { cache: 'no-cache', credentials: 'omit' })
    .then(async r => r.ok ? bookEditions(await r.json()) : []).catch(() => []).then(([latest]) => {
      if (!box.isConnected) return;
      if (!latest) {
        note.textContent = navigator.onLine ? plain('The edition list is unavailable.') : plain('Connect to the internet to open this book.');
        return;
      }
      const edition = latest.edition, seen = store.bookEdition();
      const badge = el('span', { class: 'pick-tag', text: t('New edition') });
      note.replaceChildren(plain('Edition') + ' ', el('bdi', { dir: 'ltr', text: edition }));
      if (seen && seen !== edition) note.append(' ', badge);
      read.setAttribute('href', 'dao/' + latest.file);
      read.dataset.tip = t('Read the book (PDF, edition {edition})', { edition });
      read.addEventListener('click', () => { store.setBookEdition(edition); badge.remove(); });
      // A late reply cannot mark the first edition as seen in a closed drawer.
      const drawer = box.closest('details');
      if (!seen && drawer instanceof HTMLDetailsElement) {
        const firstLook = () => {
          if (!drawer.open || !box.isConnected) return;
          drawer.removeEventListener('toggle', firstLook);
          if (!store.bookEdition()) store.setBookEdition(edition);
        };
        drawer.addEventListener('toggle', firstLook);
        firstLook();
      }
    });
  return box;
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

/** Separate from sharing. Opening the disclosure never builds, downloads or sends a world.
 * @param {Mosaic} shown @param {() => boolean} visible */
function exportControls(shown, visible) {
  const me = unlockedPlayer(), record = me?.games.find(g => g === shown);
  if (!me || !record || youngDoor || !canExportWorld(me, record)) return null;
  const pin = me.pin;
  const summary = el('summary', { text: plain(WORLD_EXPORT_WORDS.title), 'data-tip': plain(WORLD_EXPORT_WORDS.disclosure) });
  const note = el('p', { class: 'soft small', role: 'status' });
  const review = /** @type {HTMLDetailsElement} */ (el('details', {class:'dao-review export-world'}, summary));
  let turn = 0;
  const close = () => { ++turn; review.open = false; summary.focus(); };
  const save = button(plain('Save'), async () => {
    const visit = ++turn;
    const current = () => turn === visit && review.isConnected && review.open && visible() && !youngDoor &&
      store.list().includes(me) && unlockedPlayer() === me && me.pin === pin && canExportWorld(me, record);
    if (!current()) return;
    save.setAttribute('disabled', '');
    note.textContent = plain('Checking…');
    const blocks = await exportWorld(me, record, current);
    if (!current()) return;
    save.removeAttribute('disabled');
    if (!blocks) { note.textContent = plain('The history could not be verified.'); return; }
    const url = URL.createObjectURL(new Blob([JSON.stringify(blocks)], { type:'application/json' }));
    try { el('a', { href:url, download:'pip-world-replay.json' }).click(); }
    finally { setTimeout(() => URL.revokeObjectURL(url), 1000); close(); }
  }, 'primary');
  review.addEventListener('toggle', () => {
    if (review.open) return;
    ++turn;
    note.textContent = '';
    save.removeAttribute('disabled');
  });
  review.append(el('div', {class:'dao-body'}, [
    el('p', {text:plain(WORLD_EXPORT_WORDS.disclosure)}), note,
    el('div', {class:'actions'}, [save, button(plain('Cancel'), close)]),
  ]));
  return review;
}
// Where a game started: its drawings, and for a continued world, the world it grew from as it ended.
/** @param {Mosaic} g @param {number} [depth] @returns {Promise<Uint8Array | null>} */
async function startOf(g, depth = 0) {
  if (!g.small) return null;
  if (g.foe) return recordedStart(g.small, /** @type {string} */ (g.big), g.foe, colorOf(g.team));
  if (!g.level) return place(fromDigits(g.small), fromDigits(/** @type {string} */ (g.big)), colorOf(g.team));
  if (!g.parent) return null;
  // Never look up a missing private parent on the server, including after history rolls over.
  const online = g.parentPublic === true || g.shared === true || !!g.createdAt;
  const parent = deviceGame(g.parent) || (online ? await api.getMosaic(g.parent) : null);
  const end = parent ? await endOf(parent, depth + 1) : null;
  return end ? placeContinued(fromDigits(end), fromDigits(g.small), fromDigits(/** @type {string} */ (g.big)), g.level, colorOf(g.team)) : null;
}
// How a world ended, cell by cell. The server keeps that for shared games; a game kept on this device is played again here.
/** @param {Mosaic} g @param {number} [depth] @returns {Promise<string | null>} */
async function endOf(g, depth = 0) {
  if (g.end) return g.end;
  if (depth > MAX_LEVEL) return null;
  const start = await startOf(g, depth);
  if (!start) return null;
  const level = levelOf(g), size = sizes(level).board, cap = replayCap(level, g.generations);
  return endState(createWorld(start, size, cap).finish());
}
// Start growing a world: how it ended is looked up (or played again here), then a game begins on a board twice as wide.
/** @param {Mosaic} g @param {HTMLElement} source */
async function growWorld(g, source) {
  const me = unlockedPlayer(), local = deviceGame(g.id);
  if (g.at && !local) return false;
  if ((g.level || 0) >= MAX_LEVEL) return false;
  let full = g, end = /** @type {string | null} */ (null);
  try { if (!g.end && !local) full = await api.getMosaic(g.id); } catch { full = g; }
  try { end = await endOf(full); } catch { end = null; }
  if (!end || !source.isConnected || me !== unlockedPlayer()) return false;
  const owner = local ? me : null;
  continueWorld({ id: full.id, isPublic: local ? local.shared === true : !g.at, end, level: full.level || 0, size: full.size || N, team: full.team, name: full.name || (owner && owner.name) || null });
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
  const won = m.foe ? m.foe.won === true : m.right;
  const outcome = m.versus && !m.foe ? t('A human') : outcomeLabel(m);
  const canvas = mosaicCanvas(m.levels, won, '', 'gallery-mosaic'), made = dayMade(m.at), level = levelOf(m), size = sizes(level).board, cap = replayCap(level, m.generations);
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
      try { start = await startOf(m); } catch { start = null; }
      if (!start) { pause(); toggle.disabled = true; return; } // nothing to play from: the picture stays a picture
      if (!playing) return; // paused while the start was being fetched
      run = createWorld(start, size, cap);
    }
    paintWorld(canvas, run.board, size);
    clearInterval(tileTimer);
    tileTimer = setInterval(() => { /** @type {World} */ (run).tick(); if (/** @type {World} */ (run).done) { pause(); paintLevels(canvas, m.levels, won); } else paintWorld(canvas, /** @type {World} */ (run).board, size); }, (1000 / (SPEED << level)) * slowFactor());
  };
  toggle.onclick = () => { buzz(10); if (playing) pause(); else play(); };
  paint();
  if (!m.small) toggle.hidden = true; // very old games kept no drawings
  return el('div', { class: 'tile tile-wrap' + (m.crypto ? ' crypto' : '') }, [
    el('button', { class: 'tile-open', type: 'button', onclick: () => open(m), 'aria-label': `${t('Game')} ${m.id}, ${outcome}${m.name ? ', ' + m.name : ''}` },
      [canvas, m.name ? el('span', { text: m.name }) : null, el('bdi', { dir: 'ltr', text: m.id }),
        made ? el('small', { class: 'tile-day', text: made }) : null, el('small', { class: 'tile-result', text: outcome })]),
    toggle]);
}
// Worlds to grow, in one list: the games on this device first, then the world's gallery. The picture is the mosaic of
// how a world went; choosing it starts a game on a board twice as wide, with that world in one corner.
function pickWorld() {
  /** @param {Mosaic} g */
  const growable = (g) => g.small && g.big && g.levels && !g.versus && (g.level || 0) < MAX_LEVEL;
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
  if (p) add(p.games, () => p.name || t('Player'), faceOf(p));
  const settle = () => {
    note.className = 'soft'; note.textContent = grid.children.length ? '' : t('No boards here yet.');
    if (!grid.children.length) grid.append(el('button', { type:'button', class:'gallery-add', onclick:newGame },
      [el('span', { 'aria-hidden':'true', text:'+' }), t('New game')]));
  };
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

// ---------- the one shared world ----------
// The same game as in Pip's garden and workshop (shared-world.js), with this player's colour. Where they are in it is
// held for this visit only.
/** @type {{ player: string, state: import('./shared-world.js').SharedState } | null} */
let sharedPlace = null;
/** Where this player's named planets are kept: on the game account of who is signed in, and else with the player on this
 * device. Planets kept here before stay in the list. @param {Player} me @returns {import('./saved-planets.js').PlanetShelf} */
function planetShelf(me) {
  const session = isAdult(me) && reusableSession(me) ? me.session : null, here = () => readPlanets(me.planets);
  /** @param {import('./saved-planets.js').SavedPlanet[]} list */
  const keep = (list) => {
    const was = me.planets;
    me.planets = list;
    if (!store.save() && store.persistence() === 'failed') { me.planets = was; throw new Error('Not saved.'); }
    return list;
  };
  if (!session) return { list: here,
    save: (planet) => { const list = withPlanet(here(), planet); if (!list) throw new Error('No room.'); return keep(list); },
    remove: (seed) => keep(here().filter((p) => p.seed !== seed)) };
  /** @param {Promise<{ planets: import('./saved-planets.js').SavedPlanet[] }>} answer */
  const both = async (answer) => {
    try { const { planets } = await answer; return readPlanets([...planets, ...here()]); } catch (error) { expiredLogin(me, session, error); throw error; }
  };
  return { said: (name) => t('{name} is saved on your game account. Only you can see it.', { name }), list: () => both(api.planets(session)), save: (planet) => both(api.savePlanet(session, planet)),
    remove: async (seed) => { const list = await both(api.removePlanet(session, seed)); if (here().some((p) => p.seed === seed)) keep(here().filter((p) => p.seed !== seed)); return list.filter((p) => p.seed !== seed); } };
}
function playShared() {
  const me = /** @type {Player} */ (store.current()), slow = store.slow();
  void remoteConfig(); // says whether finished worlds can be shared
  let placed = false; // the first bar goes up with the page itself
  const shared = sharedWorld({
    view: 'adults', larger: slow, t, calm, announce, you: SHARED_COLORS[teamOf(me) || 'blue'], color: colorOf(teamOf(me)),
    review: { title: t('Replay'), tip: t('Show the drawing you started with.') },
    state: sharedPlace?.player === me.id ? sharedPlace.state : null,
    onState: (state) => { sharedPlace = { player: me.id, state }; }, shelf: planetShelf(me),
    menu: () => [
      el('nav', { class: 'sw-links', 'aria-label': t('Game menu') }, [
        button(t('Other ways to play'), () => screen('opponent')), link(t('How to play'), '#learn'), link(t('Practice'), '#practice'),
        button(t('End game'), endGame, 'clay'),
      ]),
      el('p', { class: 'soft small', text: t('Nothing is published automatically.') + ' ' + t('Only shared games count on the public leaderboard.') }),
    ],
    after: (state) => [...shareLantern(me, state), el('div', { class: 'sw-row' }, [button(t('Make a film'), async () => {
      const { filmDialog } = await import('./world-film.js');
      const colour = (/** @type {string} */ name) => getComputedStyle(shared.el).getPropertyValue('--sw-' + name).trim();
      await filmDialog({ rounds: state.past, won: state.rounds.filter((r) => r === 'both').length, color: colorOf(teamOf(me)),
        look: { you: colour('you'), pip: colour('pip'), beep: colour('beep'), soil: colour('soil'), well: colour('well') }, address: new URL(SITES.crossroads).host, calm, t });
    }, 'sw-film')])],
    bar: ({ back, next }) => {
      setHud([arrow('prev', t('Back'), back || (() => {}), { disabled: !back }),
        next ? arrow('next', next.label, next.press, { disabled: !next.ready, ready: next.ready }) : null]);
      if (!placed) return; // later changes go straight into the bar, so the board stays as it is
      const [prev, on] = hudActions;
      $('hud').replaceChildren(prev, el('div', { class: 'hud-centre' }), on || el('span', { class: 'arrow-slot', 'aria-hidden': 'true' }));
      tipHud();
    },
  });
  // The game fills the screen between the two bars; what comes after it shows its first line there.
  const room = new ResizeObserver(() => shared.el.style.setProperty('--sw-room', `${view.clientHeight}px`));
  room.observe(view);
  shared.el.style.setProperty('--sw-room', `${view.clientHeight}px`);
  const previous = disposePage;
  disposePage = () => { shared.stop(); room.disconnect(); previous(); };
  placed = true;
  return el('div', { class: 'column shared-page' }, [shared.el, afterGame()]);
}
/** @type {WeakMap<object, string>} finished games shared in this visit, and what was said about it */
const lanternsShared = new WeakMap();
/** After the last round a signed-in adult may share the world. The server plays the game again, and nothing else is sent.
 * @param {Player} me @param {import('./shared-world.js').SharedState} state */
function shareLantern(me, state) {
  const game = serverFacts?.sharedWorlds && isAdult(me) ? gameAsText(state) : null, session = me.session;
  if (!game) return [];
  const said = el('p', { class: 'sw-small', role: 'status', text: lanternsShared.get(state.past) || t('Others will see its land, its stars and how many like it, never who made it.') });
  if (!session || !reusableSession(me)) return [el('p', { class: 'sw-small' }, [link(t('Sign in to share this world'), '#players')])];
  const share = /** @type {HTMLButtonElement} */ (button(t('Share this world'), async () => {
    share.disabled = true; said.textContent = t('Sending…');
    try {
      await api.shareLantern(session, game);
      lanternsShared.set(state.past, t('Your world is shared. You can take it back on the page of worlds.'));
      said.textContent = lanternsShared.get(state.past) || '';
    } catch (error) {
      if (expiredLogin(me, session, error)) return;
      const code = /** @type {import('./api.js').ApiError} */ (error).status;
      share.disabled = code === 409 || code === 451;
      said.textContent = share.disabled ? t('This world cannot be shared.') : t('That did not work. Try again in a minute.');
    }
  }));
  share.disabled = lanternsShared.has(state.past);
  return [el('div', { class: 'sw-row' }, [share]), said];
}
/** Under the main game: the leaderboard, and Pip's other games. */
function afterGame() {
  return el('section', { class: 'after-game', 'aria-label': t('Pip’s games') }, [
    el('a', { class: 'after-rank', href: '#leaderboard' }, [el('span', { 'aria-hidden': 'true', text: '🏆' }), el('span', { text: t('Leaderboard') })]),
    el('h2', {}, [link(t('Pip’s games'), '#games')]),
    el('ul', { class: 'after-games' }, allGames().map((one) => el('li', {}, el('a', { href: '#game-' + one.id, 'data-tip': t('Play game {n}', { n: one.n }) }, [gameBadge(one.id), el('span', { text: one.title })])))),
  ]);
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
    option.dataset.tip = HUD_TIPS()[label] || label;
    option.dataset.focus = 'forecast-' + value;
    return option;
  };
  const options = /** @type {[Guess, HTMLElement][]} */ ((game.foe ? COUNTS : /** @type {const} */ (['lives', 'dies']))
    .map((value) => [value, choice(value, value === 'lives' ? t('Life continues') : value === 'dies' ? t('Life dies out') : saying(value))]));
  function paint() {
    for (const [value, option] of options) option.setAttribute('aria-pressed', String(game.guess === value));
    play.toggleAttribute('disabled', !game.guess);
    play.classList.toggle('ready', !!game.guess);
    play.dataset.tip = game.guess ? t('Play') : prompt;
  }
  group.classList.toggle('three', !!game.foe);
  group.append(el('p', { class: 'forecast-help', id: 'forecast-help', text: game.foe ? t('Your prophecy: how many squares live after 24 generations?') : prompt }), ...options.map(([, option]) => option));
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
  const hint = game.hint[key], answers = !!game.foe && size === 16; // Pip draws on the bigger board only
  const most = game.foe ? (answers ? MOST.big : MOST.small) : Infinity, room = t('Pip needs room: at most {n} squares on this board.', { n: most });
  const view = running ? previewBoard(size) : null;
  const drawing = running ? null : drawingBoard(cells, size, () => { if (game.hint[key]) { game.hint[key] = null; render(); } }, hint && answers ? /** @type {import('./duel.js').Foe} */ (game.foe).big : null);
  const status = running ? el('p', { class: 'preview-count', text: answers && !(/** @type {Preview} */ (game.preview).gen) ? t('Pip is drawing…') : previewCount(/** @type {Preview} */ (game.preview)) })
    : hint ? el('p', { class: 'hint ' + (hint.alive ? 'alive' : 'dead'), role: 'status', text: answers ? pipAnswer(hint) : hint.alive ? t('Alone, this drawing stayed alive. Cells left: {c}.', { c: hint.population }) : t('Alone, this drawing died out. Generations: {n}.', { n: hint.gen }) })
    : el('p', { class: 'soft', text: t('Up to {n} generations', { n: generationLimit(size) }) + ' · ' + t('Wake your drawing up and watch it to the end before you go on.') });
  if (running) game.live = { view: /** @type {BoardView} */ (view), status };
  const previous = back || (key === 'draw8' ? (game.parent ? 'worlds' : 'opponent') : null);
  // The bar is the same in every round. One thing is green at a time: the play button until the drawing has been
  // watched to the end, then the arrow to the next level. While the drawing runs, the play button is an orange Stop.
  const wake = () => { if (population(cells) > most) { status.textContent = room; status.className = 'hint dead'; announce(room); } else startPreview(cells, size); };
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
    toolButton('🎲', t('Random'), () => { stepsOf(cells).remember(); game.hint[key] = null; randomize(cells, density, most); }, 'tool-random'),
    toolButton('🧽', t('Clear'), () => { stepsOf(cells).remember(); cells.fill(0); game.hint[key] = null; render(); }, 'tool-erase'),
  ]);
  const note = running && answers ? t('Pip draws on your board too, with no more squares than you, and makes his own prophecy.') : running ? t('Your drawing runs alone. Press Stop to go back and add or change cells before the next round.')
    : hint ? t('It will meet your other drawing on the big board, so this is only a hint.') : text;
  return twoColumns([roundHead(stepper(key === 'draw8' ? 1 : 2, stepLabel)), el('h1', { text: title }), status, el('p', { class: 'small', text: note })],
    el('div', { class: 'board-col' }, [view?.el || drawing?.el || null, drawing?.tools || null, tools]));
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
  const board = el('div', { class: `board s${size} running` + (size === 16 ? ' lively' : '') + markClass(), role: 'img', 'aria-label': t('The board while it runs'), style: `--on:${TEAM_COLORS[teamOf(store.current()) || 'blue']}` });
  for (let i = 0; i < size * size; i++) board.append(el('div', { class: 'cell' + (/** @type {Preview} */ (game.preview).board[i] ? ' on' : '') }));
  const own = colorOf(teamOf(store.current())); // a drawing running alone wears the player's team colour
  return { el: board, show: (g) => paintLive(board, game.foe && size === 16 ? g : g.map((v) => (v ? own : 0))) };
}
// How fast a drawing runs alone: the small one slowly, the big one lively; bigger worlds a little faster.
/** @param {number} size */
const previewPace = (size) => (size === sizes(game.level).small ? 260 : 110) * slowFactor();
/** @param {Preview} run */
const previewCount = (run) => t('Generation {g}: {n} cells alive.', { g: run.gen, n: run.population });
/** @param {Uint8Array} cells @param {number} size */
function startPreview(cells, size) {
  if (game.foe) {
    if (size === 16) return pipsTurn(game.foe);
    game.hint.draw16 = null; // his answer follows both drawings
  }
  game.preview = createPreview(cells, size);
  game.paused = false;
  render();
  announce(t('Your drawing is awake.') + ' ' + t('Generation {g}: {n} cells alive.', { g: 0, n: population(cells) }));
  runPreview(size);
}
// Against Pip, waking the bigger drawing up is his turn: his squares arrive one by one, then both colours run together.
/** @param {import('./duel.js').Foe} foe */
function pipsTurn(foe) {
  const cells = game.big, size = 16, color = colorOf(teamOf(store.current()));
  const { big: his } = askPip(foe);
  const board = together(cells, his, color), waiting = [...his.keys()].filter((i) => his[i]);
  game.preview = createPreview(board, size);
  game.paused = false;
  render();
  const view = /** @type {LiveBoard} */ (game.live).view, shown = together(cells, new Uint8Array(cells.length), color);
  announce(t('Pip is drawing…'));
  if (calm || !waiting.length) { view.show(board); return runPreview(size); }
  view.show(shown);
  clearInterval(game.timer);
  game.timer = setInterval(() => {
    const i = waiting.shift();
    if (i === undefined) return runPreview(size);
    shown[i] = PIP_CELL; buzz(4); view.show(shown);
  }, Math.min(110, 1300 / waiting.length));
}
/** Pip's squares and his prophecy for the two drawings as they are. @param {import('./duel.js').Foe} foe */
const askPip = (foe) => Object.assign(foe, pipAnswers(game.small, game.big, foe.seed));
/** @param {Hint} hint */
const pipAnswer = (hint) => t('Pip answered with {n} squares. After {g} generations you hold {a} and he holds {b}.', { n: pipDrew(), g: hint.gen, a: hint.mine ?? 0, b: hint.his ?? 0 });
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
  const p = game.preview, answers = !!game.foe && game.screen === 'draw16';
  if (p && p.done) game.hint[game.screen] = { alive: p.alive, population: p.population, gen: p.gen, ...(answers ? squaresHeld(p.board) : {}) }; // stopped early: no hint, wake it again
  game.preview = null;
  render();
  if (p) announce(p.done && answers ? pipAnswer(/** @type {Hint} */ (game.hint[game.screen])) : p.done ? (p.alive ? t('Alone, this drawing stayed alive. Cells left: {c}.', { c: p.population }) : t('Alone, this drawing died out. Generations: {n}.', { n: p.gen }))
    : t('Wake your drawing up and watch it to the end before you go on.'));
}
/** A square's name for a screen reader: where it is, and whether it is alive. @param {number} row @param {number} column @param {boolean} on */
const cellName = (row, column, on) => `${t('Row {r}, column {c}', { r: row, c: column })}, ${on ? t('alive') : t('empty')}`;
// Keep zoom and keyboard position across previews of this drawing only.
/** @type {WeakMap<Uint8Array, number>} */
const boardCursor = new WeakMap();
/** @type {WeakSet<Uint8Array>} */
const magnified = new WeakSet();
/** @type {WeakMap<Uint8Array, ReturnType<typeof stepsBack>>} */
const boardSteps = new WeakMap();
/** @type {import('./board-tools.js').Tool} what a finger does on the drawing boards */
let handTool = 'pencil';
/** The steps back on one drawing. A step back lets go of its hint, like any other change. @param {Uint8Array} cells */
function stepsOf(cells) {
  let steps = boardSteps.get(cells);
  if (!steps) boardSteps.set(cells, steps = stepsBack(() => cells, (then) => { cells.set(then); game.hint[game.screen] = null; render(); }));
  return steps;
}
/** Pencil, eraser and undo, and the ready-made pieces: tap one, or drag it onto the board.
 * @param {Uint8Array} cells @param {number} size @param {{ over: (e: { clientX: number, clientY: number }) => number, square: () => number, mark: (squares: readonly number[]) => void }} board */
function drawingTools(cells, size, board) {
  const steps = stepsOf(cells);
  const row = toolRow({ t, take: (tool) => { handTool = tool; }, undo: () => { steps.undo(); } });
  row.movable(size > 16); row.pick('pencil');
  /** @param {readonly string[]} rows @param {number} at */
  const drop = (rows, at) => { steps.remember(); for (const i of pieceSquares(rows, at, size)) cells[i] = 1; game.hint[game.screen] = null; render(); };
  const tray = el('div', { class: 'piece-tray', role: 'group', 'aria-label': t('Hold and drag to draw. Drag a piece onto the board, or tap it.') }, patternsOf(2).map(({ name, rows }) => {
    const b = el('button', { class: 'btn', type: 'button', 'data-focus': 'piece-' + name, onclick: () => {
      // A tap finds free squares near the middle.
      const middle = (size >> 1) * size + (size >> 1);
      const spots = [...cells.keys()].sort((a, c) => Math.hypot((a % size) - size / 2, Math.floor(a / size) - size / 2) - Math.hypot((c % size) - size / 2, Math.floor(c / size) - size / 2));
      drop(rows, spots.find((at) => pieceSquares(rows, at, size).every((i) => [-size - 1, -size, -size + 1, -1, 0, 1, size - 1, size, size + 1].every((d) => !cells[(i + d + size * size) % (size * size)]))) ?? middle);
    } }, [pieceArt(rows), el('span', { text: t(name) })]);
    carryPiece(b, { rows: () => rows, square: board.square, over: board.over, show: (at) => board.mark(at < 0 ? [] : pieceSquares(rows, at, size)), drop: (at) => drop(rows, at), ink: () => TEAM_COLORS[teamOf(store.current()) || 'blue'] });
    return b;
  }));
  return el('div', { class: 'draw-tools' }, [row.el, tray, el('p', { class: 'soft small', text: t('Hold and drag to draw. Drag a piece onto the board, or tap it.') })]);
}
// A drawing board. Touch and mouse: tap a square to switch it, or drag across squares to paint them all the same way.
// Two fingers pinch to zoom and move the zoomed board. Keyboard: the board is one stop for Tab; the arrows move
// from square to square (Home and End: the start and end of the row), Space or Enter switches the square. Every
// square says its row, its column and whether it is alive.
/** @param {Uint8Array} cells @param {number} size @param {() => void} [onChange] @param {Uint8Array | null} [his] Pip's answer, shown until the drawing changes */
function drawingBoard(cells, size, onChange = () => {}, his = null) {
  const color = TEAM_COLORS[teamOf(store.current()) || 'blue'];
  if (size > 16) { // big drawings: fixed-size squares on a canvas you can pinch, move and drag across
    const canvas = zoomBoard({ size, cells, editable: true, colors: { 1: color }, label: t('{n} by {n} drawing board', { n: size }), scale: store.slow() ? 1.4 : 1,
      keys: t('Arrow keys move, Space switches a square, plus and minus zoom.'), say: (x, y, on) => announce(cellName(y + 1, x + 1, on)),
      tool: () => handTool, remember: () => stepsOf(cells).remember(), onChange: () => { buzz(4); onChange(); } });
    return { el: canvas.el, zoom: null, tools: drawingTools(cells, size, { over: canvas.squareAt, square: canvas.square, mark: canvas.mark }) };
  }
  let at = boardCursor.get(cells) ?? 0;
  const board = el('div', { class: `board s${size}` + markClass(), role: 'group', 'aria-label': t('{n} by {n} drawing board', { n: size }) + '. ' + t('Arrow keys move, Space switches a square, plus and minus zoom.'), style: `--on:${color};--enlarged:${size * 52}px` });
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
    board.style.width = '';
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
  /** Switch one square to alive (1) or empty (0). @param {number} i @param {number} value */
  const setSquare = (i, value) => {
    if (cells[i] === value) return;
    const row = Math.floor(i / size) + 1, column = (i % size) + 1;
    cells[i] = value; buzz(6); sound.tap(row - 1, size);
    const square = squares[i];
    square.classList.toggle('on', !!value); square.setAttribute('aria-pressed', String(!!value)); square.setAttribute('aria-label', cellName(row, column, !!value));
    if (at !== i) moveTo(i, false);
    onChange();
  };
  let dragged = false; // a drag already painted: the click that ends it must not switch a square back
  cells.forEach((on, i) => {
    const row = Math.floor(i / size) + 1, column = (i % size) + 1;
    const pips = !on && !!his?.[i];
    const cell = el('button', { class: 'cell' + (pips ? ' on c' + PIP_CELL : (on ? ' on' : '') + (game.foe ? ' c' + colorOf(teamOf(store.current())) : '')), type: 'button', tabindex: i === at ? 0 : -1, 'data-focus': `cell-${size}-${i}`, 'aria-pressed': String(!!on), 'aria-label': cellName(row, column, !!on || pips) + (pips ? ', ' + PIP_NAME : ''),
      onfocus: () => { if (at !== i) moveTo(i, false); },
      onclick: (/** @type {Event} */ e) => { if (dragged && /** @type {MouseEvent} */ (e).detail) { dragged = false; return; } stepsOf(cells).remember(); setSquare(i, handTool === 'eraser' ? 0 : cells[i] ^ 1); } });
    squares.push(cell);
    board.append(cell);
  });
  // Fingers and the mouse. One pointer drags paint; two pinch to zoom (between the fitted board and big squares)
  // and move together to pan. The squares stay buttons, so keyboards and screen readers work as before.
  /** @type {Map<number, {x: number, y: number}>} */
  const pointers = new Map();
  /** @type {{ value: number, start: number, last: number, moved: boolean } | null} */
  let paint = null;
  /** @type {{ d: number, w: number, x: number, y: number } | null} */
  let pinch = null;
  /** @param {number} x @param {number} y */
  const squareAt = (x, y) => squares.indexOf(/** @type {HTMLElement} */ (document.elementFromPoint(x, y)?.closest('.cell')));
  const middle = () => { const [a, b] = [...pointers.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) || 1 }; };
  /** Scale the board to `width` pixels, keeping the point (x, y) of the screen where it is. @param {number} width @param {number} x @param {number} y */
  const zoomTo = (width, x, y) => {
    const fit = frame.clientWidth, most = Math.max(fit * 1.6, size * 72);
    width = Math.min(most, Math.max(fit, width));
    const box = frame.getBoundingClientRect(), before = board.getBoundingClientRect().width || fit;
    const fx = x - box.left, fy = y - box.top, ratio = width / before;
    const large = width > fit * 1.02;
    if (large) magnified.add(cells); else magnified.delete(cells);
    frame.classList.toggle('magnified', large);
    board.style.width = large ? width + 'px' : '';
    zoom.replaceChildren(el('span', { 'aria-hidden': 'true', text: large ? '▢' : '+' }), large ? t('Fit board') : t('Zoom in'));
    frame.scrollTo((frame.scrollLeft + fx) * ratio - fx, (frame.scrollTop + fy) * ratio - fy);
  };
  board.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    dragged = false;
    if (pointers.size === 2) {
      if (paint?.moved) dragged = true;
      paint = null;
      const m = middle();
      pinch = { d: m.d, w: board.getBoundingClientRect().width, x: m.x, y: m.y };
      return;
    }
    if (pointers.size > 2) return;
    const i = squareAt(e.clientX, e.clientY);
    paint = i < 0 ? null : { value: handTool === 'eraser' ? 0 : 1, start: i, last: i, moved: false };
  });
  board.addEventListener('pointermove', (e) => {
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch && pointers.size === 2) {
      const m = middle();
      frame.scrollBy(pinch.x - m.x, pinch.y - m.y);
      pinch.x = m.x; pinch.y = m.y;
      zoomTo(pinch.w * m.d / pinch.d, m.x, m.y);
      return;
    }
    if (!paint) return;
    const i = squareAt(e.clientX, e.clientY);
    if (i < 0 || i === paint.last) return;
    if (!paint.moved) { paint.moved = true; stepsOf(cells).remember(); setSquare(paint.start, paint.value); }
    setSquare(i, paint.value);
    paint.last = i;
  });
  /** @param {PointerEvent} e */
  const lift = (e) => {
    pointers.delete(e.pointerId);
    if (paint?.moved) dragged = true;
    else if (paint && e.type === 'pointerup' && e.pointerType !== 'mouse') { // a finger's tap: not every browser sends a click after an earlier drag
      dragged = true;
      stepsOf(cells).remember(); setSquare(paint.start, handTool === 'eraser' ? 0 : cells[paint.start] ^ 1);
    }
    paint = null;
    if (pointers.size < 2) pinch = null;
    if (pinch === null && pointers.size === 1) dragged = true; // the finger left after a pinch: no tap
  };
  board.addEventListener('pointerup', lift);
  board.addEventListener('pointercancel', lift);
  board.addEventListener('keydown', (e) => {
    const next = nextSquare(at, size, e.key, e.ctrlKey);
    if (next !== null) { e.preventDefault(); moveTo(next); }
    else if (!e.ctrlKey && !e.metaKey && ['+', '=', '-', '0'].includes(e.key)) {
      e.preventDefault(); magnify(e.key === '+' || e.key === '=');
    }
  });
  magnify(magnified.has(cells));
  const tools = drawingTools(cells, size, { over: (e) => squareAt(e.clientX, e.clientY), square: () => board.getBoundingClientRect().width / size,
    mark: (spots) => squares.forEach((square, i) => square.classList.toggle('is-spot', spots.includes(i))) });
  return { el: frame, zoom, tools };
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
  const board = el('div', { class: 'board s32' + (shown === 'play' ? markClass() : ''), role: 'img', 'aria-label': label });
  for (let i = 0; i < N * N; i++) board.append(el('div', { class: 'cell' }));
  return board;
}
// Squares show their team colour (c1 red, c2 green, c3 blue); a square that just died leaves a ghost for a moment.
/** @param {HTMLElement} board @param {ArrayLike<number>} grid */
const paintLive = (board, grid) => /** @type {HTMLElement[]} */ ([...board.children]).forEach((c, i) => { const v = grid[i] || 0, was = Number(c.dataset.v) > 0; c.className = 'cell' + (v ? ` on c${v}` : was ? ' ghost' : ''); c.dataset.v = String(v); });
/** @param {HTMLElement} board @param {string} levels @param {boolean} right */
const paintMosaic = (board, levels, right) => { const p = right ? WIN : LOSE; /** @type {HTMLElement[]} */ ([...board.children]).forEach((c, i) => { c.classList.remove('on'); c.style.background = p[+levels[i]]; }); };
/** @param {Uint8Array} cells @param {number} density @param {number} [most] */
const randomize = (cells, density, most = Infinity) => { do for (let i = 0; i < cells.length; i++) cells[i] = Math.random() < density ? 1 : 0; while (population(cells) > most); render(); };
/** @param {string} bet */
const pipBody = (bet) => (bet === 'lives' ? '#F2A33A' : '#FFE27A'); // orange when Pip bets life continues, yellow when it bets it dies out
const pipBet = () => (game.guess === 'lives' ? 'dies' : 'lives');
/** @param {string} name */
const screen = (name) => {
  clearInterval(game.timer);
  if (name === 'predict' && game.foe) askPip(game.foe); // before the player says anything
  if (name === 'predict') game.guess = null; // a changed drawing or another opponent always needs a fresh choice
  game.preview = null; game.paused = false; game.screen = name; turnPage();
};
/** @returns {Record<number, string>} */
const WORLD_COLORS = () => ({ 1: TEAM_COLORS.red, 2: TEAM_COLORS.green, 3: TEAM_COLORS.blue, [PIP_CELL]: PIP_COLOR });
/** @param {Player | null} me @returns {string | null} */
const teamOf = (me) => (me && me.team) || null;
// A board to watch: the classic 32 x 32 one as squares, bigger worlds on the zoomable canvas.
/** @param {number} size @param {string} label @returns {WorldView} */
function worldView(size, label) {
  if (size > N) { const z = zoomBoard({ size, colors: WORLD_COLORS(), label }); return { el: z.el, show: (g) => z.show(g), mosaic: (levels, right) => z.showLevels(levels, right ? WIN : LOSE) }; }
  const board = bigBoard(label);
  return { el: board, show: (g) => paintLive(board, g), mosaic: (levels, right) => paintMosaic(board, levels, right) };
}
// ---------- the match against Pip ----------
/** Both players' block styles for the board, only in a match: the player's changes with every match. */
const markClass = () => (game.foe ? ` duel m${game.foe.mark}` : '');
/** @param {Uint8Array} board */
const squaresHeld = (board) => ({ mine: held(board, colorOf(teamOf(store.current()))), his: held(board, PIP_CELL) });
/** How many squares the player drew in this match, on both boards. */
const squaresDrawn = () => population(game.small) + population(game.big);
/** How many squares Pip drew in this match. */
const pipDrew = () => population(game.foe?.big ?? []);
/** A prophecy in words. @param {Guess | null | undefined} guess */
const saying = (guess) => (guess === 'few' ? t('Far fewer') : guess === 'same' ? t('About as many') : guess === 'more' ? t('Clearly more') : guess === 'lives' ? t('Continues') : t('Dies out'));
const pipRules = () => t('10 points for a right prophecy. 10 shared out by the squares at the end. Each side gets up to 5 for how much of its own life survived.');
/** A sample of one side's block style. @param {number} c */
const sideKey = (c) => el('span', { class: 'side-key board', 'aria-hidden': 'true' }, el('span', { class: `cell on c${c}` }));
/** Who holds what, and while the board runs how much of the player's life survives. @param {Uint8Array} board @param {boolean} [living] */
function sidesView(board, living = false) {
  const { mine, his } = squaresHeld(board), color = colorOf(teamOf(store.current()));
  const counts = [String(mine), String(his), ...(living ? [survival(mine, squaresDrawn()) + '%'] : [])].map((text) => el('strong', { text }));
  /** @param {string} label @param {HTMLElement | null} key @param {number} i */
  const side = (label, key, i) => el('div', { class: 'side' }, [key, el('span', { text: label }), counts[i]]);
  return { el: el('div', { class: 'match-sides' + (living ? ' living' : '') + markClass() }, [side(t('Your squares'), sideKey(color), 0), side(t('Pip’s squares'), sideKey(PIP_CELL), 1),
    living ? side(t('Your life that survived'), null, 2) : null]), counts };
}
/** What Pip says about a finished match. @param {import('./duel.js').Match} m */
function pipVerdict(m) {
  const why = decidedBy(m);
  if (why === 'even') return t('Even. Neither of us gives up that easily.');
  if (why === 'prophecy') return m.won ? t('Your prophecy was right and mine was wrong. You win.') : t('My prophecy was right and yours was wrong. I win.');
  if (why === 'survived') return t('I hold more squares, but too much of your life survived. You win.');
  if (why === 'close') return m.won ? t('You won') : t('{ai} won', { ai: PIP_NAME });
  return m.won ? t('Grr. Your squares were stronger. I want a rematch.') : t('Ha! My squares ate yours. Draw again and show me.');
}
/** Where the points came from, side by side. @param {import('./duel.js').Match} m */
function pointsTable(m) {
  /** @param {string} label @param {string} detail @param {number} you @param {number} pip */
  const row = (label, detail, you, pip) => el('tr', {}, [el('th', { scope: 'row' }, [label + ' ', detail ? el('small', { text: detail }) : null]), el('td', { text: String(you) }), el('td', { text: String(pip) })]);
  return el('table', { class: 'match-points' + markClass() }, [
    el('thead', {}, el('tr', {}, [el('td', {}), el('th', { scope: 'col' }, [sideKey(colorOf(teamOf(store.current()))), t('You')]), el('th', { scope: 'col' }, [sideKey(PIP_CELL), PIP_NAME])])),
    el('tbody', {}, [row(t('Prophecy'), '', m.you.prophecy, m.pip.prophecy), row(t('Squares at the end'), `${m.you.squares} : ${m.pip.squares}`, m.you.share, m.pip.share),
      row(t('Own life that survived'), `${m.you.survived}% : ${m.pip.survived}%`, m.you.bonus, m.pip.bonus)])]);
}
/** Pip sits down at the board, or leaves it. A changed opponent means both drawings are woken up again. @param {boolean} on */
function faceOnBoard(on) {
  game.versus = null;
  if (!!game.foe === on) return;
  game.foe = on ? newFoe(crypto.getRandomValues(new Uint32Array(1))[0], nextMark++) : null;
  game.hint = { draw8: null, draw16: null };
}
/** The points of the finished match on the screen. */
function matchNow() {
  const foe = /** @type {import('./duel.js').Foe} */ (game.foe);
  return matchResult(/** @type {World} */ (game.run).board, /** @type {Guess} */ (game.guess), /** @type {Guess} */ (foe.guess), colorOf(teamOf(store.current())), squaresDrawn(), pipDrew());
}
/** @param {Player} p */
const pipMatches = (p) => { const all = p.games.filter((g) => g.foe); return { wins: all.filter((g) => g.foe?.won === true).length, games: all.length }; };
// The world at its start: the player's two drawings in their colour, and for a continued world, the earlier world as it ended.
const startBoard = () => (game.foe ? placeMatch(game.small, game.big, game.foe, colorOf(teamOf(store.current()))) : game.parent ? placeContinued(fromDigits(game.parent.end), game.small, game.big, game.level, colorOf(teamOf(store.current())))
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
    small: new Uint8Array(small * small), big: new Uint8Array(big * big), hint: { draw8: null, draw16: null }, run: null, last: null, versus: null, foe: null, guess: null, screen: 'draw8' });
  go('play');
}
// Back to a fresh 32 x 32 world.
const freshWorld = () => Object.assign(game, { level: 0, parent: null, foe: null, small: new Uint8Array(64), big: new Uint8Array(256) });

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
    const { sides } = /** @type {LiveBoard} */ (game.live);
    if (sides) { const now = squaresHeld(/** @type {World} */ (game.run).board); sides[0].textContent = String(now.mine); sides[1].textContent = String(now.his); sides[2].textContent = survival(now.mine, squaresDrawn()) + '%'; }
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
  announce(`${t('The board is running')}. ${t('You said')}: ${saying(guess)}.`);
  runWorld();
}

function finish() {
  clearInterval(game.timer);
  const { record, match, shown, run } = keepGame();
  const good = match ? match.won !== false : game.versus ? duel(shown).won !== false : record.right;
  sound.verdict(good);
  buzz(good ? [30, 60, 30] : [120]);
  render();
  announce(`${match ? (match.won ? t('You won') : outcomeLabel(record)) : game.versus ? duel(shown).text : record.right ? t('Yes, you’re right.') : t('{ai} won', { ai: AI_NAME })} ${t('The world ended after {g} generations with {n} cells alive.', { g: run.gen, n: population(run.board) })}`);
}
/** Puts the finished game with the player's games on this device: its record, its facts and its stickers. */
function keepGame() {
  const me = /** @type {Player} */ (store.current()), run = /** @type {World} */ (game.run); // a world finishes only for a player
  const small = game.small.join(''), big = game.big.join('');
  const levels = mosaic(run);
  // Big worlds are kept on the device shrunk to 32 x 32, so the device's storage does not fill up.
  /** @type {GameRecord} */
  const record = { id: newGameId(), small, big, guess: /** @type {Guess} */ (game.guess), right: (game.guess === 'lives') === run.alive, generations: run.gen, levels: run.size > N ? shrinkLevels(levels, run.size) : levels,
    at: new Date().toISOString(), shared: false, deleteToken: null, level: game.level, size: run.size, parent: game.parent ? game.parent.id : null, ...(game.parent ? { parentPublic: game.parent.isPublic } : {}), team: teamOf(me) };
  if (game.versus) record.versus = true; // against a human: kept on the device, never sent
  const match = game.foe ? matchNow() : null;
  if (game.foe && match) { // against Pip: kept on the device too, with his side of the board
    record.right = game.guess === match.truth;
    record.versus = true;
    record.foe = { small: game.foe.small.join(''), big: game.foe.big.join(''), guess: /** @type {Guess} */ (game.foe.guess), mark: game.foe.mark, won: match.won };
  }
  const reply = { record, pip: null }; // The disclosure and pending request belong to this round only.
  // The world's facts, measured on this device: shown with the result and stored on the server only after Share.
  let facts = null;
  try { facts = worldFacts(run, startBoard()); } catch { facts = null; }
  // Pip's twelve stations: the stickers this world earned, kept with the player on this device.
  /** @type {string[]} */
  let stickers = [];
  if (facts && !game.versus) { me.stickers = me.stickers || {}; stickers = addToBook(me.stickers, record.id, stationsMet(facts, record)); measured.add(`${me.id}:${record.id}`); }
  game.last = Object.assign(Object.create(record), reply, { fullLevels: levels, facts, stickers });
  const shown = /** @type {LastGame} */ (game.last);
  const before = score(me);
  me.games.unshift(record); me.games = me.games.slice(0, 50); store.save();
  if (!record.versus) pipNotes(me, before, record);
  return { record, match, shown, run };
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
          me.session = null; store.save();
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
  if (!me) return store.list().length ? choosePlayer() : go('new');
  if (!isAdult(me)) return go('pip');
  settleRun();
  freshWorld(); game.hint = { draw8: null, draw16: null }; game.run = null; game.last = null; game.versus = null; game.foe = null; game.screen = 'shared';
  go('play');
}
function resetGame() { clearInterval(game.timer); freshWorld(); game.hint = { draw8: null, draw16: null }; game.preview = null; game.run = null; game.last = null; game.guess = null; game.versus = null; game.rival = 'pip'; game.screen = 'shared'; sharedPlace = null; }
function endGame() { settleRun(); game.screen = 'shared'; game.versus = null; game.foe = null; game.run = null; game.last = null; head('jump'); go('home'); }

// ---------- invited boards ----------
/** A board someone sent (#join-…), waiting for the invite page. @type {import('./invite-code.js').Invitation | 'invalid' | null} */
let joining = null;
/** Play a board from an invitation. Nothing is saved: the score is not added to this device's book.
 * @param {import('./invite-code.js').InviteBoard} board */
function playBoard(board) {
  const target = allGames().find(g => g.id === board.game);
  if (target) { openSceneGame(target, { seed: board.seed }); return; }
  if (board.game === 'life') newGame(); else go(board.game === 'pip' ? 'pip' : 'games');
}

// ---------- routing ----------
/** @type {Record<string, string>} */
const OLD_ROUTES = { privacy: 'about', licence: 'about', roadmap: 'manual', handbook: 'manual', howto: 'manual', game: 'play' }; // addresses that used to exist, or open the little book at a page
/** @type {Record<string, string>} */
const BOOK_AT = { roadmap: 'road', handbook: 'guide-top', howto: 'play' };
/** The menu's address of one game (#game-stars): the games page, with that game open on it. */
const gameInHash = () => location.hash.startsWith('#game-') ? allGames().find(g => location.hash === '#game-' + g.id) : undefined;
/** Close the game that such an address opened, so the next address is not covered by it. */
let closeAddressed = () => {};
const currentRoute = () => {
  const r = location.hash.slice(1);
  if (r.startsWith('join-')) { joining = invitationFromHash(location.hash) ?? 'invalid'; return 'invite'; }
  if (gameInHash()) return 'games';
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
const SCENES = new Set(['home', 'games', 'places', 'who', 'new', 'you', 'manual', 'profiles', 'human', 'pin', 'matters', 'pip', 'wallet', 'play', 'credits', 'finale', 'friends', 'hero']);
// Direction comes from the controls or history. Keep setup, lock and routing
// decisions here. The presenter sees route names and a single fresh DOM tree.
const contrast = matchMedia('(forced-colors: active)');
const { head, turn, stop: stopTurn } = pageTurns(view, () => shown, () =>
  !calm && !contrast.matches && document.visibilityState === 'visible' && $('intro').hidden && !guideOnArrival);
document.addEventListener('click', event => {
  if (event.target instanceof Element && event.target.closest('#nav a, #usermenu a, #usermenu button, a.brand')) head('jump');
}, true);
motion.addEventListener('change', stopTurn);
contrast.addEventListener('change', stopTurn);
document.addEventListener('visibilitychange', stopTurn);
/** @param {Element | null} control */
function focusJuryControl(control) {
  if (!(control instanceof HTMLElement) || !control.isConnected) return;
  control.focus({ preventScroll: true });
  control.scrollIntoView({ block: 'nearest' });
}
// A new page, the next question on the same page, or the next round: draw it, start at its top (or where its reader
// left it, `at`), and give the keyboard to its first field when it has one (the four squares, the nickname),
// otherwise to the page itself so it is read from the start.
/** @param {number} [at] */
function turnPage(at = 0) {
  turn(() => {
    const jump = walletOnArrival;
    walletOnArrival = false;
    render();
    view.scrollTop = 0;
    if (jump && !at && focusWalletStep()) return;
    /** @type {HTMLElement} */ (view.querySelector('[data-first]') || view).focus({ preventScroll: true });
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
  endTour();
  disposePage(); disposePage = () => {}; scoresChanged = () => {};
  stopTimers();
  hudActions = []; player = null;
  unsay();
  // Drawn again under the keyboard (a square switched, a drawing woken up): the same control keeps the keyboard.
  const active = document.activeElement, keep = active instanceof HTMLElement && active.dataset.focus ? active.dataset.focus : null;
  const me = store.current();
  let route = setupRoute(ageRoute(currentRoute(), me, !!youngDoor), me);
  const returning = route === juryVisit?.backTo && juryVisit.owner === me;
  if (route !== 'jury' || juryVisit?.owner !== me) juryVisit = null;
  if (route !== 'who') choosing = false;
  if (route !== 'language') firstRun = false;
  else if (!store.language() && store.creditsSeen()) firstRun = true;
  if (route !== 'practice') { practiceAllowed = false; practiceRound = null; askingAge = false; }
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
  if (route === 'play' && game.screen === 'result' && (!game.run || (game.run.done && !game.last))) { clearInterval(game.timer); game.run = null; game.replaying = false; game.screen = 'shared'; }
  const asking = asksYear(route, me, yearTold);
  const page = asking ? yearFirst(route) : /** @type {Record<string, () => HTMLElement>} */ (pages)[route](); // builds the page and, for game screens, sets this step's buttons
  // A world can finish while its language picker is open. Redraw only the board
  // on the same route, preserving the dialog, focused control and unfinished choice.
  const behindPicker = shown === route && view.querySelector(':scope > .language-overlay[open]');
  shown = route;
  chrome(route);
  if (behindPicker && view.firstElementChild !== behindPicker) view.firstElementChild?.replaceWith(page);
  else view.replaceChildren(page);
  if (returning) requestAnimationFrame(() => {
    if (me === unlockedPlayer()) focusJuryControl(page.querySelector('.jury-open'));
  });
  const chosen = route === 'games' ? gameInHash() : undefined;
  if (chosen) {
    // Closing the game leaves the shelf, and the same link in the menu works again.
    try { history.replaceState(history.state, '', '#games'); } catch { /* embedded */ }
    queueMicrotask(() => { if (page.isConnected && !youngDoor) closeAddressed = openSceneGame(chosen, dockSeat()); });
  }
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
  const look = asking ? 'new' : route; // the question looks like the one a new player gets
  view.className = 'view-' + look + (SCENES.has(look) ? ' scene' : ' long');
  document.body.dataset.place = route === 'friends' ? 'heroes' : 'village'; // the land and the colours of the room (lands.css)
  if (keep && !(document.activeElement instanceof HTMLElement && document.activeElement.isConnected && document.activeElement !== document.body)) {
    const again = document.querySelector(`[data-focus="${CSS.escape(keep)}"]`);
    if (again instanceof HTMLElement) again.focus({ preventScroll: true });
  }
}
// A PIN change or deletion on another tab invalidates this tab's unlocked player immediately.
store.onLock(() => {
  stopTurn(); dismissScene(); shutPin(); shutMenus(); closeSettings(false); closeReport(false); closeChat();
  resetGame(); leavePlayer(); sound.turnOff();
  if (!youngDoor) {
    try { history.replaceState(history.state, '', '#home'); } catch { /* embedded */ }
  }
  render();
});
// The back/forward cache preserves DOM and memory. Leave a locked screen behind before it takes its snapshot.
// A normal tab switch does not fire pagehide.
addEventListener('pagehide', () => {
  stopTurn(); endTour(); dismissScene();
  closeSettings(false); shutMenus(); shutPin(); closeReport(false); closeChat();
  disposePage(); disposePage = () => {};
  scores.reset();
  sound.turnOff();
  if (youngDoor) return;
  const told = yearTold;
  yearTold = false;
  if (store.current() || choosing || draft || shown === 'practice' || shown === 'leaderboard' || (told && shown === 'gallery')) {
    resetGame(); store.signOut(); draft = null; answer = null; welcoming = null;
    choosing = false; practiceAllowed = false;
    try { history.replaceState(history.state, '', '#home'); } catch { /* embedded */ }
    render();
  }
});
addEventListener('pageshow', (e) => {
  if (e.persisted && ['credits', 'finale', 'friends', 'games'].includes(shown)) render();
});
addEventListener('hashchange', () => {
  endTour(); dismissScene(); closeAddressed();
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
  turnPage(SCENES.has(currentRoute()) ? 0 : at);
  if (!gameInHash()) introduce(currentRoute()); });
// A click anywhere else closes the settings card.
// The top bar's language list closes on a press anywhere else.
document.addEventListener('pointerdown', (e) => { if (!/** @type {Element} */ (e.target).closest?.('.lang-menu')) document.querySelector('.top .lang-menu[open]')?.removeAttribute('open'); });
document.addEventListener('pointerdown', (e) => { if (settings && !settings.hidden && !settings.contains(/** @type {Node} */ (e.target)) && !/** @type {Element} */ (e.target).closest('.tune')) closeSettings(false); });

startPlatform();
// A returning visitor on the plain home page only. The first film and app returns keep their own opening.
setupFlights(!youngDoor && !location.hash && !location.search && store.creditsSeen());
inbox.onChange(drawPipBot);
onInstallChange(() => { paintSettings(); if (currentRoute() === 'home' && !touring() && $('intro').hidden) render(); });
// Settings and Credits replay the film without changing the saved language.
installTips();
// The language list opens and closes itself; its own pointerdown handler shuts it on a press outside.
document.addEventListener('click', (e) => { if (!/** @type {Element} */ (e.target).closest('#nav, #usermenu, .top .lang-menu')) shutMenus(); });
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
  closeMenu();
});
// The play button floats just above the bottom bar, whatever its height.
new ResizeObserver(() => document.documentElement.style.setProperty('--hud-h', `${$('hud').offsetHeight}px`)).observe($('hud'));
// The first screen waits for the visitor's language. A failed download shows the boot screen's own retry.
const firstLanguage = store.language() || preferredLanguages(navigator.languages, navigator.language)[0];
const languageReady = await loadLanguage(firstLanguage);
setLanguage(firstLanguage);
setTheme(store.theme() || (matchMedia('(prefers-color-scheme: dark)').matches ? 'night' : 'day'));
if (christmasWanted()) { paintChristmas(true); setTheme('night'); }
sound.setVolume(store.musicVolume());
startSoup();
render();
// Skip deep links (including the youth landing and Android returns). Preferences describe the browser only.
// A first home visit starts with the game: the browser's language is kept (the language menu stays in the top bar),
// Home's short guide points at Play, and the opening film waits under Credits and the menu.
if (!youngDoor && (!location.hash || location.hash === '#home') && !invite && !store.creditsSeen()) {
  store.markCreditsSeen();
  if (!store.language() && languageReady) store.setLanguage(language());
  runTour('home');
}
