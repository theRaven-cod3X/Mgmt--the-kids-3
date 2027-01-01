// The one shared world on the page. Six rounds on one growing board, the player and Pip against Beep: draw with a
// set number of squares, let Pip and Beep draw, and watch it run. Life has to reach the lanterns, and where it has been the sea turns
// into land (world-seed.js). At half-time everybody may add one pattern. Then the board becomes twice as wide, from the
// Seed to the Islands, and everything that lives moves on in its own colour. A round won brings a new pattern. At the end its land is that of a whole planet, to look at and to name (planet-room.js). The same tools draw on every size. Children, teenagers and adults all get this same game, with the
// words and the pace that suit them. The rules are in world-rules.js and life.js.
//
// The page that shows it gives the words (`t`). Here nothing is kept and nothing is sent. Only a planet that the player names goes to the page's `shelf`. Copied as it is into
// playground/ (scripts/shared-world.mjs).
import { boardHand, carryPiece, pieceArt, pieceSquares, stepsBack, toolButton, toolRow, turned } from './board-tools.js';
import { PIP_CELL, held } from './duel.js';
import { shapedSeed } from './planet-map.js';
import { planetRoom } from './planet-room.js';
import { BEEP_CELL, LAST_STEP, OWN_UNITS, PRIZES, STEPS, WEEK_ANIMALS, WIDE_STEPS, animalOf, cellOf, costOf, field, grownBoard, SETTLES, dice, othersDraw, patternsOf, rivalAdds, sidesOf, stepAt, unitOf, weekOf, widerBoard } from './world-rules.js';
import { GROUND, LAMPS, STARS, WORLDS, animalIn, codeOf, groundIn, holdLamps, holdLand, holdersOf, kindsOf, lampRule, lampsAmong, lampsIn, landShare, leaveMarks, liftIsland, nobodysLand, planetHeights, closedIn, rivalIn, startIn, starsOf, thriftOf, weekWith, worldOf, worldOfWeek } from './world-seed.js';
/** @typedef {'kids' | 'teens' | 'adults'} View */
/** @typedef {import('./world-rules.js').Unit} Unit */
/**
 * Where a player is in the shared world. The page may hold on to it and show the same world again.
 * @typedef {object} SharedState
 * @property {number} world which one it is (world-seed.js)
 * @property {import('./world-rules.js').BeepsWay} [beep] how Beep plays, in a world that a chain chose
 * @property {number} step
 * @property {'draw' | 'think' | 'watch' | 'half' | 'result' | 'planet'} mode
 * @property {Uint8Array} land the world from the round before, in the middle of this board
 * @property {Uint8Array} mine what the player draws in this round
 * @property {Uint8Array} his what Pip and Beep answer, each with his own cell
 * @property {Uint8Array | null} board the world now, once it runs
 * @property {Uint8Array | null} half the world at half-time, with nobody's new pattern on it yet
 * @property {number[]} extra the player's pattern at half-time
 * @property {number} gen
 * @property {boolean} won did the player and Pip win the last round?
 * @property {('both' | 'beep')[]} rounds who won each round so far: the player and Pip, or Beep
 * @property {Unit[]} units the player's own patterns, for this visit
 * @property {Uint8Array | null} first the board when this round began to run
 * @property {{ start: Uint8Array, half: Uint8Array, drawn: number[], added: number[] }[]} past every finished round, to show it again, with the squares the player drew in it
 * @property {number[]} [added] what the player added at half-time of this round, once it goes on
 * @property {number[]} lit for each lantern of this board whose life came first, or 0
 * @property {number} looks how often the player may still look ahead in this round
 * @property {boolean[][]} stars the three stars of every finished round
 * @property {Uint8Array} marks how often life has been on each square of the ground
 * @property {number[]} [held] whose life has been on each land (nobodysLand). A game that was put away before 26 December 2026 has none
 * @property {Wide} [wide] in a round on a board wider than 256
 * @property {0 | 1} [pair] two friends share this device: whose turn it is. "mine" then holds 1 for the first friend's squares and 2 for the second's
 */
/**
 * A round on 512 by 512 squares of a wide world, which has been there before. "step" is then above 5.
 * @typedef {object} Wide
 * @property {string} [on] which world of the practice chain
 * @property {number} east where in it the squares lie, in pieces of 256 by 256
 * @property {number} south
 * @property {number[]} lamps where its lanterns stand
 * @property {number} won how many rounds were won before this one
 * @property {number} [stars] how many stars were won before it, where no chain counts them
 * @property {{ board: Uint8Array, marks: Uint8Array }} [islands] the board of 256 by 256 as it ended, and the marks on its ground. Its planet comes from them
 * @property {Uint8Array} [first] the marks on the ground of its first 256 by 256 squares, if they are among these
 */
/**
 * @typedef {object} SharedOptions
 * @property {View} view
 * @property {(text: string, values?: Record<string, string | number>) => string} [t] the page's words
 * @property {string} [you] the player's colour
 * @property {number} [color] the player's colour as a cell, 1 to 3 (life.js)
 * @property {number | null} [animal] the star animal of the player's passport, 0 (Rat) to 11 (Pig): one more pattern to draw with
 * @property {boolean} [larger] bigger squares and words
 * @property {boolean} [calm] no motion: a run shows only its end
 * @property {{ title: string, tip: string }} [review] offer a local replay of a finished round
 * @property {SharedState | null} [state]
 * @property {(state: SharedState) => void} [onState]
 * @property {() => Node[]} [menu] what the page adds to the game menu
 * @property {(state: SharedState) => Node[]} [after] what the page adds below the result of a round
 * @property {import('./saved-planets.js').PlanetShelf | null} [shelf] where named planets are kept
 * @property {Moves | null} [moves] a chain that plays this game too, move by move
 * @property {(state: SharedState) => { label: string, press: () => void | Promise<void> } | null} [finish] where the way on leads at the end of the last round, in place of the planet, which keeps a smaller button
 * @property {(message: string) => void} [announce]
 * @property {(way: { back: (() => void) | null, next: { label: string, ready: boolean, press: () => void } | null }) => void} [bar] a page with a bar of its own shows the way back and on there
 */

/**
 * Where every move is a transaction, the chain chooses what Pip and Beep choose by. "draw" hands in the player's squares and
 * gives that number. "grow" opens the next board, and "price" says what the next move of that kind costs. What goes wrong is thrown, in words.
 * The squares come back as the chain has them, which may be those of an earlier try. "waits" says what everybody waits for.
 * @typedef {{ draw: (step: number, half: 0 | 1, squares: number[]) => Promise<{ choice: number, squares: number[] }>, grow: (step: number) => Promise<void>, price: () => string, waits: string }} Moves
 */

/** @param {string} text @param {Record<string, string | number>} [values] */
const english = (text, values = {}) => text.replace(/\{(\w+)\}/g, (_, key) => String(values[key] ?? ''));
/** @param {string} tag @param {string} name @param {(Node | string)[]} [kids] */
const make = (tag, name, kids = []) => { const n = document.createElement(tag); if (name) n.className = name; n.append(...kids); return n; };

const isEmpty = (/** @type {unknown} */ list) => Array.isArray(list) && !list.length; // an account's list comes later
const BOARDS = STEPS.length + WIDE_STEPS.length;
const LOOKS = 3; // how often a player may look ahead in a round
/** Two friends play the first boards, up to the Forest: a short game, and small enough to follow four colours. */
export const PAIR_LAST = 3;
/** Beep's short lines before and after a round (`beepSays`). Off until the owner has read them and said yes. */
export const BEEP_SPEAKS = false;
/** The second friend's colour as a cell, beside the first one's. @param {number} color */
export const friendOf = (color) => color % 3 + 1;

// ---------- a finished world as music ----------
/** Five notes over two octaves, from high to low: they sound well together, whatever the world looks like. */
const NOTES = [880, 783.99, 659.26, 587.33, 523.25, 440, 392, 329.63, 293.66, 261.63];
/** @typedef {{ note: number, side: 'you' | 'pip' | 'beep', share: number }} Note "note" is a place in the ten notes, 0 the highest, and "share" how loud it is, up to 1 */
/** A world read from left to right like a sheet of music. Every column is a beat, or several columns on a wide board, and
 * every living square is a note: high up it is a high one. Squares that fall on the same note make it louder.
 * @param {Uint8Array} board @returns {Note[][]} */
export function tuneOf(board) {
  const n = Math.sqrt(board.length), beats = Math.min(32, n), sums = Array.from({ length: beats }, () => new Map());
  board.forEach((v, i) => {
    if (!v) return;
    const side = v === PIP_CELL ? 'pip' : v === BEEP_CELL ? 'beep' : 'you', sum = sums[Math.floor((i % n) * beats / n)];
    const key = side + ' ' + Math.floor(Math.floor(i / n) * NOTES.length / n);
    sum.set(key, (sum.get(key) || 0) + 1);
  });
  const most = Math.max(1, ...sums.flatMap((sum) => [...sum.values()]));
  return sums.map((sum) => [...sum].map(([key, count]) => { const [side, note] = key.split(' '); return { note: Number(note), side, share: Math.sqrt(count / most) }; }));
}
/** Each side has a voice of its own. @type {Record<Note['side'], [OscillatorType, number]>} */
const VOICES = { you: ['triangle', 1], pip: ['sine', 1], beep: ['square', 0.5] };
/** Plays one beat, made on the device. @param {AudioContext} audio @param {Note[]} notes @param {number} seconds */
function soundBeat(audio, notes, seconds) {
  const now = audio.currentTime + 0.01, loud = 0.16 / Math.max(1, Math.sqrt(notes.reduce((sum, one) => sum + one.share, 0)));
  for (const { note, side, share } of notes) {
    const voice = audio.createOscillator(), gain = audio.createGain(), [type, pitch] = VOICES[side];
    voice.type = type; voice.frequency.value = NOTES[note] * pitch;
    gain.gain.setValueAtTime(loud * share * (side === 'beep' ? 0.35 : 1), now); gain.gain.exponentialRampToValueAtTime(0.0005, now + seconds * 1.6);
    voice.connect(gain).connect(audio.destination); voice.start(now); voice.stop(now + seconds * 1.7);
  }
}
/** How long a beat lasts, from slow to fast. */
const PACES = [420, 290, 200, 130];
/** The colours of the ground on a board, dark enough for every player's squares, and their places on a planet's map. */
export const SOIL = ['#0A1F38', '#12385C', '#5A5238', '#22593F', '#174632', '#454A5C', '#6A7488'];

/**
 * Draws the ground and the living squares of a board. Large squares have lines and eyes, small ones lie on the ground's own picture.
 * @param {CanvasRenderingContext2D} g
 * @param {{ board: Uint8Array, px: number, view: { zoom: number, x: number, y: number }, floor: Uint8Array, soil: HTMLCanvasElement, color: number, colours: { mine: string, pips: string, beeps: string, well: string, friend?: string } }} what
 *   "floor" is the kind of ground under each square, and "soil" the same as a picture
 * @returns {number} the line between two squares, or 0
 */
export function squaresOn(g, { board: b, px, view: { zoom, x: vx, y: vy }, floor, soil, color, colours: { mine, pips, beeps, well, friend } }) {
  const second = friend ? friendOf(color) : 0;
  const n = Math.sqrt(b.length), c = (px / n) * zoom, gap = c > 9 ? Math.max(1, c * 0.08) : 0;
  g.fillStyle = well; g.fillRect(0, 0, px, px);
  if (!gap) { // squares too small for lines of their own: the ground lies under them, in eight by eight fields
    const wide = (n / 8) * c;
    g.imageSmoothingEnabled = false; g.drawImage(soil, -vx * c, -vy * c, n * c, n * c);
    g.fillStyle = '#07152766';
    for (let k = 0; k <= 8; k++) { g.fillRect(k * wide - vx * c - 1, 0, 2, px); g.fillRect(0, k * wide - vy * c - 1, px, 2); }
  }
  if (gap) {
    const y1 = Math.min(n, Math.ceil(vy + n / zoom)), x1 = Math.min(n, Math.ceil(vx + n / zoom));
    for (let row = Math.floor(vy); row < y1; row++) for (let col = Math.floor(vx); col < x1; col++) {
      const v = b[row * n + col], x = (col - vx) * c, y = (row - vy) * c;
      g.fillStyle = !v ? SOIL[floor[row * n + col]] : v === PIP_CELL ? pips : v === BEEP_CELL ? beeps : v === second && friend ? friend : mine;
      if (c >= 20 && g.roundRect) {
        g.beginPath(); g.roundRect(x + gap / 2, y + gap / 2, c - gap, c - gap, c * .105); g.fill();
        if (v) {
          g.fillStyle = '#ffffff6b'; g.fillRect(x + c * .15, y + gap, c * .7, gap * .68);
          g.fillStyle = '#07193652'; g.fillRect(x + c * .1, y + c - gap * 1.65, c * .8, gap);
        }
      } else g.fillRect(x + gap / 2, y + gap / 2, c - gap, c - gap);
      if (v === PIP_CELL) { // Pip's squares have his eyes, so nobody needs the colours
        g.fillStyle = '#14173A';
        g.fillRect(x + c * 0.28, y + c * 0.32, c * 0.14, c * 0.22); g.fillRect(x + c * 0.58, y + c * 0.32, c * 0.14, c * 0.22);
      } else if (v === BEEP_CELL) { // and Beep's the one long eye of a robot
        g.fillStyle = '#14173A';
        g.fillRect(x + c * 0.24, y + c * 0.36, c * 0.52, c * 0.15);
      } else if (v && v === second) { // and the second friend's a square in the middle
        g.fillStyle = '#14173A';
        g.fillRect(x + c * 0.36, y + c * 0.36, c * 0.28, c * 0.28);
      }
    }
  } else for (const [colour, side] of /** @type {[string, number][]} */ ([[mine, color], [pips, PIP_CELL], [beeps, BEEP_CELL], ...(friend ? [[friend, second]] : [])])) { // small squares, one path for each side
    g.fillStyle = colour; g.beginPath();
    for (let i = 0; i < b.length; i++) if (b[i] === side) {
      const x = (i % n - vx) * c, y = (Math.floor(i / n) - vy) * c;
      if (x > -c && y > -c && x < px && y < px) g.rect(x, y, Math.max(c, 1), Math.max(c, 1));
    }
    g.fill();
  }
  return gap;
}
/** The ground as a picture, one point a square. @param {HTMLCanvasElement} soil @param {Uint8Array} floor */
export function soilOn(soil, floor) {
  const n = Math.sqrt(floor.length), dots = new ImageData(n, n);
  floor.forEach((kind, i) => { const v = parseInt(SOIL[kind].slice(1), 16); dots.data.set([v >> 16, (v >> 8) & 255, v & 255, 255], i * 4); });
  soil.width = soil.height = n;
  /** @type {CanvasRenderingContext2D} */ (soil.getContext('2d')).putImageData(dots, 0, 0);
}
/** One lantern, on its own dark ground. @param {CanvasRenderingContext2D} g @param {number} x @param {number} y @param {number} s its size @param {number} by whose life came first, or 0 @param {boolean} dark its time is over @param {boolean} soon a look ahead reaches it @param {string} beeps Beep's colour */
export function lampOn(g, x, y, s, by, dark, soon, beeps) {
  const bright = by && by !== BEEP_CELL, line = dark ? '#A9B2C6' : by === BEEP_CELL ? beeps : '#FFE08A';
  g.fillStyle = '#0B1730'; g.fillRect(x - s * 0.5, y - s * 0.5, s, s); // its own dark ground, so it stands out everywhere
  g.lineWidth = Math.max(1.5, s * 0.09); g.strokeStyle = line; g.fillStyle = line;
  if (bright) { g.beginPath(); for (let a = 0; a < 8; a++) { const u = Math.cos(a * Math.PI / 4), v = Math.sin(a * Math.PI / 4); g.moveTo(x + u * s * 0.58, y + v * s * 0.58); g.lineTo(x + u * s * 0.82, y + v * s * 0.82); } g.stroke(); }
  g.fillRect(x - s * 0.12, y - s * 0.44, s * 0.24, s * 0.14);
  if (by) g.fillRect(x - s * 0.28, y - s * 0.28, s * 0.56, s * 0.62); else g.strokeRect(x - s * 0.26, y - s * 0.26, s * 0.52, s * 0.58);
  if (soon) g.fillRect(x - s * 0.1, y - s * 0.08, s * 0.2, s * 0.22);
  if (by === BEEP_CELL) { g.fillStyle = '#14173A'; g.fillRect(x - s * 0.2, y - s * 0.06, s * 0.4, s * 0.14); }
}

/** @param {number} world @param {Unit[]} [units] @param {import('./world-rules.js').BeepsWay} [beep] @returns {SharedState} */
export const freshWorld = (world, units = [], beep = undefined) => ({ world, ...(beep && { beep }), step: 0, mode: 'draw', land: new Uint8Array(64), mine: startIn(world), his: new Uint8Array(64),
  board: null, half: null, extra: [], gen: 0, won: false, rounds: [], units, first: null, past: [], lit: Array(LAMPS[0].many).fill(0), looks: LOOKS, stars: [], marks: new Uint8Array(GROUND * GROUND), held: nobodysLand() });

/** A game to put away on this device and take up again (placeFrom). Each number is one letter, from "0" on. @param {SharedState} state */
export const placeAsText = (state) => JSON.stringify(state, (_, value) => (value instanceof Uint8Array ? { cells: Array.from(value, (n) => String.fromCharCode(48 + n)).join('') } : value));
/** The game that was put away, or null where there is none that fits. A round that was running begins again. @param {string | null} text @returns {SharedState | null} */
export function placeFrom(text) {
  try {
    /** @type {SharedState} */
    const w = JSON.parse(text || 'null', (_, value) => (value && typeof value.cells === 'string' ? Uint8Array.from(value.cells, (/** @type {string} */ c) => c.charCodeAt(0) - 48) : value));
    if (!w || !stepAt(w.step) || w.step > LAST_STEP !== !!w.wide || ![w.land, w.mine, w.his].every((cells) => cells.length === stepAt(w.step).size ** 2) || w.marks.length !== GROUND * GROUND || w.held && w.held.length !== nobodysLand().length || w.pair !== undefined && (![0, 1].includes(w.pair) || w.step > PAIR_LAST)) return null;
    if (['draw', 'half', 'result'].includes(w.mode)) return w;
    return w.mode === 'planet' ? { ...w, mode: 'result' } : null;
  } catch { return null; }
}

/** @param {SharedOptions} options @returns {{ el: HTMLElement, recolour: (colour: string) => void, stop: () => void }} */
export function sharedWorld({ view, larger = false, t = english, you, color = 1, animal = null, calm = false, state = null, onState = () => {}, menu = () => [], after = () => [], shelf = null, finish = () => null, announce, bar, review, moves = null }) {
  const kids = view === 'kids', slow = larger, thisWeek = weekOf(Date.now());
  let w = state || freshWorld(worldOfWeek(thisWeek));
  let timer = 0, thinking = 0, growing = 0, at = 0, framed = false;
  /** @type {import('./world-rules.js').Field | null} */
  let running = null;
  /** @type {Uint8Array | null} */
  let preview = null;
  let reviewing = 0;
  let shownPart = 1; // how much of Pip's or Beep's drawing is on the board while he draws
  /** @type {readonly number[]} where a piece would land */
  let ghost = [];
  /** @type {Unit | null} the piece in the hand */
  let chosen = null;
  let barred = ''; // what the page's bar shows now
  let pressed = false; // the way on was pressed in the page's own bar
  let turns = 0; // how often the pieces were turned
  /** @type {ReturnType<typeof planetRoom> | null} the planet, while it is open */
  let globe = null;
  let asking = false; // the chain is asked, and nothing can be changed until it answers
  let gone = false; // the page has taken this game away
  let away = false; // looking at the planets that were named before
  /** @type {{ stop: () => void } | null} the music of a finished world, while it plays */
  let music = null;
  /** @type {AudioContext | null} */
  let audio = null;
  let beat = -1, beatPace = 1; // which beat sounds now, and how fast
  let short = 0; // the clock of the note that there are too few squares left
  /** @type {{ seen: Uint8Array, met: readonly number[] } | null} where the drawing alone would go, after a look ahead */
  let trail = null;
  const lampsNow = () => w.wide?.lamps ?? lampsIn(w.world, w.step), groundNow = () => groundIn((w.world + w.step * (w.wide ? 7919 : 0)) % WORLDS);
  let ground = groundNow(), lamps = lampsNow(), closed = closedIn(w.world, w.step, lamps);
  /** @type {Uint8Array} what the ground under the board is made of now */
  let floor = new Uint8Array(0);
  const soil = document.createElement('canvas'); // the ground under small squares, one point for each

  const root = make('section', 'shared-world');
  root.dataset.view = view;
  root.classList.toggle('sw-larger', larger);
  if (you) root.style.setProperty('--sw-you', you);
  root.setAttribute('aria-label', t('One shared world'));
  const ladder = make('ol', 'sw-ladder'), score = make('p', 'sw-rounds');
  const canvas = /** @type {HTMLCanvasElement} */ (make('canvas', 'sw-board')), g = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d'));
  const key = make('p', 'sw-key'), square = make('p', 'sw-said'), news = make('p', 'sw-said'), side = make('div', 'sw-side'), ink = make('span', 'sw-ink');
  square.setAttribute('aria-live', 'polite');
  news.setAttribute('role', 'status');
  canvas.tabIndex = 0;
  canvas.setAttribute('role', 'application');
  const past = stepsBack(() => w.mine, (cells) => { trail = null; w.mine.set(cells); paint(); ready(); });
  const second = friendOf(color), paired = () => w.pair !== undefined;
  /** Which squares of "mine" belong to whoever draws now: 1, or 2 for the second friend. */
  const who = () => (w.pair ? 2 : 1);
  /** How many squares were drawn in this round, by both friends where two play. */
  const drawnNow = () => held(w.mine, 1) + held(w.mine, 2);
  const left = () => (paired() ? stepAt(w.step).ink / 2 : stepAt(w.step).ink) - held(w.mine, who());
  /** Takes away what whoever draws now has drawn. */
  const wipe = () => { const own = who(); w.mine.forEach((v, i) => { if (v === own) w.mine[i] = 0; }); };
  /** Only free ground can be drawn on, and only while there are squares left. @param {number} i @param {boolean} on */
  const put = (i, on) => { if (w.mode !== 'draw' || asking || w.land[i] || (w.mine[i] && w.mine[i] !== who())) return; if (on && closed[i]) note(t('Nobody can draw inside the dashed lines.')); else if (on && !w.mine[i] && left() < 1) tooFew(); else { trail = null; w.mine[i] = on ? who() : 0; } };
  const hand = boardHand(canvas, { size: () => size(), open: () => !asking && (w.mode === 'draw' || (w.mode === 'half' && !!chosen)), alive: (i) => !!w.mine[i], put: (i, on) => { put(i, on); paint(); ready(); },
    redraw: () => paint(), remember: () => past.remember(), takeBack: () => { past.undo(); }, touched: (i) => { at = i; },
    stamp: (i) => { if (chosen) drop(turnedRows(chosen.rows), i); },
    aim: (i) => { ghost = i < 0 || !chosen ? [] : pieceSquares(turnedRows(chosen.rows), i, size()); paint(); } });
  const tools = toolRow({ t, take: (tool) => { chosen = null; ghost = []; hand.take(tool); markChosen(); }, undo: () => { past.undo(); }, zoom: (times) => { settle(); hand.zoomBy(times); }, fit: () => { settle(); hand.fit(); } });
  const warning = make('p', 'sw-warning');
  warning.hidden = true;
  const desk = make('div', 'sw-desk', [make('div', 'sw-frame', [canvas, warning]), key, tools.el, square, news]);
  const play = make('div', 'sw-play', [desk, side]);
  const sheet = /** @type {HTMLDialogElement} */ (make('dialog', 'sw-menu'));

  const say = (/** @type {string[]} */ ...words) => { if (announce) announce(words.join(' ')); else news.replaceChildren(...words.flatMap((one, i) => (i ? [' ', one] : [one]))); };
  const num = (/** @type {number} */ n) => n.toLocaleString(document.documentElement.lang || 'en', { numberingSystem: 'latn' });
  const size = () => stepAt(w.step).size, total = () => stepAt(w.step).gens, rule = () => lampRule(w.step, lamps.length);
  /** How wide the whole board is. */
  const whole = () => WIDE_STEPS[w.step - STEPS.length]?.side ?? size();
  const turnedRows = (/** @type {readonly string[]} */ rows) => { for (let k = 0; k < turns % 4; k++) rows = turned(rows); return rows; };
  const start = () => w.land.map((v, i) => v || (w.mine[i] === 2 ? second : w.mine[i] ? color : w.his[i]));
  /** Pip's squares come one after the other, in no particular order, and then Beep's. */
  const shown = () => (w.mode === 'half' ? withExtra() : w.board || (w.mode === 'think' ? start().map((v, i) => (w.his[i] && (w.his[i] === BEEP_CELL ? 1 : 0) + ((i * 7919) % 1009) / 1009 >= shownPart * 2 ? 0 : v)) : start()));
  const withExtra = () => { const b = /** @type {Uint8Array} */ (w.half).slice(); for (const i of w.extra) if (!b[i]) b[i] = w.pair ? second : color; return b; };

  // ---------- the board ----------
  function paint() {
    const css = canvas.clientWidth || 320, px = Math.round(css * Math.min(2, window.devicePixelRatio || 1)), b = preview || shown(), n = Math.sqrt(b.length), { zoom, x: vx, y: vy } = hand.view, c = (px / n) * zoom;
    if (canvas.width !== px) canvas.width = canvas.height = px;
    const look = getComputedStyle(root), of = (/** @type {string} */ v) => look.getPropertyValue(v).trim();
    const gap = squaresOn(g, { board: b, px, view: hand.view, floor, soil, color, colours: { mine: of('--sw-you'), pips: of('--sw-pip'), beeps: of('--sw-beep'), well: of('--sw-well'), ...(paired() && { friend: of('--sw-friend') }) } });
    if (w.step && w.mode === 'draw') { // where the old board ended
      g.lineWidth = Math.max(1.5, px / 320); g.strokeStyle = of('--sw-edge'); g.setLineDash([px / 60, px / 90]);
      if (w.wide) { // it lies in the corner of the world, and these squares are a part of it
        const x = whole() / 2 - w.wide.east * GROUND, y = whole() / 2 - w.wide.south * GROUND;
        if (x > 0 && y > 0) g.strokeRect(-9 * n * c, -9 * n * c, (Math.min(x, 9 * n) + 9 * n - vx) * c, (Math.min(y, 9 * n) + 9 * n - vy) * c);
      } else g.strokeRect((n / 4 - vx) * c, (n / 4 - vy) * c, (n / 2) * c, (n / 2) * c);
      g.setLineDash([]);
    }
    if (trail && w.mode === 'draw') { // small dots where the drawing alone would come by
      const dot = Math.max(1.5, c * 0.22);
      g.fillStyle = gap ? '#FFFFFFB0' : '#FFFFFF70'; g.beginPath();
      for (let i = 0; i < b.length; i++) if (trail.seen[i] && !b[i]) g.rect((i % n - vx + 0.5) * c - dot / 2, (Math.floor(i / n) - vy + 0.5) * c - dot / 2, dot, dot);
      g.fill();
    }
    if (!preview) lampsOn(n, c, vx, vy, px);
    if (beat >= 0) { const wide = n / Math.min(32, n) * c; g.fillStyle = '#FFFFFF47'; g.fillRect(beat * wide - vx * c, 0, wide, px); } // the beat that sounds now
    g.lineWidth = Math.max(2, Math.min(px / 140, c / 4)); g.strokeStyle = '#FFFFFF';
    const mark = (/** @type {number} */ i) => { const s = Math.max(c - 4, 3); g.strokeRect((i % n - vx) * c + (c - s) / 2, (Math.floor(i / n) - vy) * c + (c - s) / 2, s, s); };
    for (const i of ghost) { g.strokeStyle = closed[i] ? '#FF8A6B' : '#FFFFFF'; mark(i); }
    g.strokeStyle = '#FFFFFF';
    if (w.mode === 'half') for (const i of w.extra) mark(i);
    if (framed && (w.mode === 'draw' || w.mode === 'half')) mark(at);
    counts(b);
  }
  /** The lanterns, and the dashed lines around them while somebody may draw. A lantern that is lit is bright and has rays, one
   * that Beep reached wears his eye, and one whose time is over is grey.
   * @param {number} n @param {number} c @param {number} vx @param {number} vy @param {number} px */
  function lampsOn(n, c, vx, vy, px) {
    const { near, wait } = rule(), drawing = w.mode === 'draw' || w.mode === 'half' || w.mode === 'think', over = w.gen >= wait || w.mode === 'result', s = Math.max(c * 0.86, px / 26);
    const beeps = getComputedStyle(root).getPropertyValue('--sw-beep').trim();
    lamps.forEach((lamp, k) => {
      const by = w.lit[k], dark = !by && over, soon = !by && !!trail?.met[k];
      const x = (lamp % n - vx + 0.5) * c, y = (Math.floor(lamp / n) - vy + 0.5) * c, wide = (near + 0.5) * c;
      if (near && drawing && !by && !dark) {
        g.lineWidth = Math.max(1.5, px / 360); g.strokeStyle = '#FFE08A'; g.fillStyle = '#FFE08A24'; g.setLineDash([px / 80, px / 110]);
        for (const dx of [-n * c, 0, n * c]) for (const dy of [-n * c, 0, n * c]) { // the board has no edges, so the lines may go on at the other side
          if (x + dx + wide < 0 || x + dx - wide > px || y + dy + wide < 0 || y + dy - wide > px) continue;
          g.fillRect(x + dx - wide, y + dy - wide, wide * 2, wide * 2); g.strokeRect(x + dx - wide, y + dy - wide, wide * 2, wide * 2);
        }
        g.setLineDash([]);
      }
      lampOn(g, x, y, s, by, dark, soon, beeps);
    });
  }
  /** @type {Uint8Array | null} */
  let firstLand = null;
  /** Works out the ground under the board, with what the running world adds to it. @param {Uint8Array} [seen] */
  function lay(seen) {
    let { marks } = w;
    if (seen) { marks = marks.slice(); leaveMarks(marks, seen); }
    floor = kindsOf(ground, marks, size());
    if (w.wide?.first) { // the land of the six boards before
      firstLand ??= kindsOf(groundIn(w.world), w.wide.first, GROUND);
      firstLand.forEach((kind, i) => { const k = Math.floor(i / GROUND) * size() + i % GROUND; floor[k] = Math.max(kind, floor[k]); });
    }
    soilOn(soil, floor);
  }
  const litNow = () => w.lit.filter((by) => by && by !== BEEP_CELL).length;
  /** @param {Uint8Array} b */
  function counts(b) {
    const pips = held(b, PIP_CELL), beeps = held(b, BEEP_CELL), alive = b.reduce((sum, v) => sum + (v ? 1 : 0), 0), yours = alive - pips - beeps;
    const part = (/** @type {string} */ cls, /** @type {string} */ label, /** @type {number} */ n) => make('span', cls, [make('i', ''), make('span', '', [label]), make('b', '', [num(n)])]);
    const list = paired() ? [part('sw-mine', t('First friend'), held(b, color)), part('sw-friends', t('Second friend'), held(b, second))] : [part('sw-mine', t('You'), yours)];
    if (pips) list.push(part('sw-his', 'Pip', pips));
    if (beeps) list.push(part('sw-beeps', 'Beep', beeps));
    ink.textContent = t('Squares left: {n}', { n: num(left()) });
    list.push(w.mode === 'draw' ? ink : make('span', 'sw-when', [w.mode === 'watch' || w.mode === 'half' ? (kids ? t('Day {a} of {b}', { a: num(w.gen), b: num(total()) }) : t('Generation {a} of {b}', { a: num(w.gen), b: num(total()) })) : `${num(whole())} × ${num(whole())}`]));
    const lamp = make('span', 'sw-lamps', [make('i', ''), make('b', '', [`${litNow()} / ${lamps.length}`])]);
    lamp.setAttribute('role', 'img'); lamp.setAttribute('aria-label', lampWords());
    key.replaceChildren(...list, lamp);
    const life = /** @type {HTMLElement | null} */ (side.querySelector('.sw-life'));
    if (life) tug(life, yours, pips, beeps);
    for (const one of /** @type {NodeListOf<HTMLElement>} */ (side.querySelectorAll('.sw-shapes [data-cost]'))) one.classList.toggle('is-dear', w.mode === 'draw' && Number(one.dataset.cost) > left());
  }
  /** Which side has more squares. @param {HTMLElement} box @param {number} yours @param {number} pips @param {number} beeps */
  function tug(box, yours, pips, beeps) {
    const two = yours + pips;
    box.style.setProperty('--sw-now', `${two + beeps ? (two / (two + beeps)) * 100 : 50}%`);
    box.style.setProperty('--sw-share', `${two ? (yours / two) * 100 : 50}%`);
    box.replaceChildren(make('i', ''), make('span', '', [make('b', '', [paired() ? t('Friends and Pip') : t('You and Pip')]), ` ${num(two)}`]), make('span', '', [`Beep ${num(beeps)}`]));
  }
  /** Says why nothing was drawn, on the board's own line too. @param {string} why @param {number} [long] */
  function note(why, long = 1800) {
    if (short) { if (long < 1801) return; clearTimeout(short); }
    warning.textContent = why; warning.hidden = false;
    say(why);
    short = window.setTimeout(() => { short = 0; ink.classList.remove('is-short'); warning.hidden = true; }, long);
  }
  /** Says that a drawing needs more squares than there are left. */
  function tooFew() {
    if (short) return;
    ink.classList.add('is-short');
    note(t('Not enough squares left. Erase some first.'));
  }
  canvas.addEventListener('keydown', (e) => {
    if ((w.mode !== 'draw' && w.mode !== 'half') || asking || e.altKey) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); past.undo(); return; }
    if (e.ctrlKey || e.metaKey) return;
    const n = size(), move = /** @type {Record<string, [number, number]>} */ ({ ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] })[e.key];
    settle();
    if (move) { at = ((Math.floor(at / n) + move[1] + n) % n) * n + (at % n + move[0] + n) % n; hand.reveal(at); if (chosen) ghost = pieceSquares(turnedRows(chosen.rows), at, n); }
    else if (e.key === ' ' || e.key === 'Enter') { if (chosen) drop(turnedRows(chosen.rows), at); else if (w.mode === 'draw') { past.remember(); put(at, !w.mine[at]); ready(); } }
    else if (e.key === '+' || e.key === '=') { hand.zoomBy(1.5); hand.reveal(at); } else if (e.key === '-') hand.zoomBy(1 / 1.5); else if (e.key === '0') hand.fit();
    else return;
    e.preventDefault();
    paint();
    square.textContent = `${t('Row {r}, column {c}', { r: Math.floor(at / n) + 1, c: (at % n) + 1 })}, ${lamps.includes(at) ? t('lantern') : shown()[at] ? t('alive') : closed[at] ? t('inside a dashed line') : t('empty')}`;
  });
  canvas.addEventListener('pointerdown', () => settle(), true);
  canvas.addEventListener('focus', () => { framed = canvas.matches(':focus-visible'); paint(); });
  canvas.addEventListener('blur', () => { framed = false; paint(); });
  const resized = new ResizeObserver(() => paint());
  resized.observe(canvas);
  /** The board gets its new land: the old one shrinks into the middle of it. */
  function unfold() {
    if (calm) return;
    const from = performance.now(), n = size();
    const frame = (/** @type {number} */ now) => {
      const part = Math.min(1, Math.max(0, now - from) / (slow ? 1400 : 800)), wide = (n / 2) * (1 + (1 - (1 - part) ** 3));
      hand.view.zoom = n / wide; hand.view.x = hand.view.y = (n - wide) / 2;
      paint();
      if (part < 1) growing = requestAnimationFrame(frame); else settle();
    };
    frame(from);
    growing = requestAnimationFrame(frame);
  }
  function settle() { if (!growing) return; cancelAnimationFrame(growing); growing = 0; hand.view.zoom = 1; hand.view.x = hand.view.y = 0; paint(); }

  // ---------- playing ----------
  const pause = () => { clearInterval(timer); timer = 0; };
  const stopThinking = () => { clearTimeout(thinking); thinking = 0; };
  const halfway = () => total() / 2;
  /** Where the run stops next: at half-time, or at the end. */
  const until = () => (w.gen < halfway() ? halfway() : total());
  /** Runs the world on the board. A long life shows several generations at once, so no run takes much over ten seconds. */
  function run() {
    pause();
    const { wait } = rule(), usual = Math.max(1, Math.ceil(total() / 200)), pace = total() > 24 ? (slow ? 70 : 40) : slow ? 420 : kids ? 260 : 180;
    // While lanterns wait the world goes slowly enough to watch who gets there.
    timer = window.setInterval(() => { ahead(w.gen < wait && w.lit.includes(0) ? Math.max(1, Math.ceil(wait / 100)) : usual); }, pace);
  }
  /** @param {number} generations */
  function ahead(generations) {
    const from = w.gen < halfway() ? 0 : halfway(), to = until();
    if (!running) { running = field(from ? /** @type {Uint8Array} */ (w.half) : start(), color, lamps, paired()); running.run(w.gen - from); }
    running.run(Math.min(generations, to - w.gen));
    w.gen = from + running.gen; w.board = running.board();
    meet(running, from);
    if (w.gen < to) { if (size() < GROUND || !(ticks++ % (size() > GROUND ? 12 : 4))) lay(running.seen()); paint(); return; }
    leaveMarks(w.marks, running.seen()); lay();
    if (w.held && !w.wide) holdLand(w.held, w.board);
    if (from) ended(); else rest();
  }
  let ticks = 0;
  /** Lights the lanterns that life has reached in time. @param {import('./world-rules.js').Field} world @param {number} from the generation it began with */
  function meet(world, from) {
    const before = litNow();
    world.met.forEach(({ gen, cell }, k) => {
      if (!cell || w.lit[k] || from + gen > rule().wait) return;
      w.lit[k] = cell;
      if (cell !== BEEP_CELL) liftIsland(w.marks, lamps[k], w.step);
    });
    if (litNow() > before) say(lampWords());
  }
  /** Half-time: the world stands still, and everybody may add one pattern. */
  function rest() {
    pause(); running = null;
    w.half = w.board; w.extra = []; w.mode = 'half';
    if (paired()) w.pair = w.step % 2 ? 0 : 1; // the friends take turns at half-time
    show();
    chooseAgain();
    say(t('Half-time'), ...(paired() ? [turnWords()] : []), t('Add one pattern anywhere, or go on without.'));
  }
  async function goOn() {
    const said = moves ? await ask(() => moves.draw(w.step, 1, [...new Set(w.extra)])) : { choice: rivalIn(w.world) + w.step, squares: w.extra };
    if (!said) return;
    w.extra = said.squares;
    const b = withExtra();
    w.added = [...new Set(w.extra)];
    for (const who of /** @type {const} */ (['pip', 'beep'])) for (const i of rivalAdds(who, b, color, total() - w.gen, said.choice, closed, true, w.beep, lamps)) b[i] = cellOf(who); // each on free ground
    w.half = w.board = b; w.extra = []; w.mode = 'watch'; running = null;
    if (calm) { ahead(total()); return; }
    run(); show();
  }
  function ended() {
    pause(); running = null;
    if (w.held && !w.wide) holdLamps(w.held, lamps, w.lit, size());
    const [two, beep] = sidesOf(/** @type {Uint8Array} */ (w.board));
    w.won = two > beep;
    w.past.push({ start: /** @type {Uint8Array} */ (w.first), half: /** @type {Uint8Array} */ (w.half), drawn: [...w.mine.keys()].filter((i) => w.mine[i]), added: w.added || [] });
    w.rounds.push(w.won ? 'both' : 'beep');
    w.stars.push(starsOf(w.step, w.won, litNow(), drawnNow(), lamps.length));
    w.mode = 'result';
    show();
    say(...[...side.querySelectorAll('h3, .sw-verdict, .sw-beep-says')].map((n) => n.textContent || ''));
  }
  const starsNow = () => (w.wide?.stars ?? 0) + w.stars.flat().filter(Boolean).length;
  const wins = () => (w.wide?.won ?? 0) + w.rounds.filter((r) => r === 'both').length;
  /** Waits for the chain. It gives nothing when the chain said no, or when the game is gone. @template T @param {() => Promise<T>} move @returns {Promise<T | undefined>} */
  async function ask(move) {
    if (asking) return undefined;
    asking = true; show();
    try {
      const said = await move();
      asking = false;
      return gone ? undefined : said;
    } catch (e) {
      asking = false;
      if (!gone) { show(); note(e instanceof Error ? e.message : String(e), 9000); }
      return undefined;
    }
  }
  /** The next friend draws, or the one before once more. @param {0 | 1} turn */
  const passTo = (turn) => () => { past.forget(); settle(); trail = null; w.pair = turn; show(); say(turnWords()); };
  const turnWords = () => (w.pair ? t('Second friend, it is your turn!') : t('First friend, it is your turn!'));
  /** Pip draws, and then Beep. */
  async function think() {
    past.forget(); settle(); trail = null;
    w.gen = 0; w.half = null; w.extra = [];
    const said = moves && await ask(() => moves.draw(w.step, 0, [...w.mine.keys()].filter((i) => w.mine[i])));
    if (moves && !said) return;
    if (said) { w.mine.fill(0); for (const i of said.squares) w.mine[i] = 1; }
    const drawing = othersDraw(start(), color, drawnNow(), total(), said ? said.choice : rivalIn(w.world) + w.step, closed, w.beep, lamps), from = performance.now(), least = calm ? 0 : slow ? 2600 : 1700;
    w.mode = 'think'; shownPart = 0;
    let ready = 0; // since when his drawing is known
    const work = () => {
      if (!ready) { const now = drawing.next(); if (now.done) { w.his = now.value; ready = performance.now(); } }
      if (ready) {
        shownPart = Math.min(1, least ? (performance.now() - ready) / (least * 0.6) : 1);
        paint();
        if (shownPart === 1 && performance.now() - from >= least) { thinking = 0; begin(); return; }
      }
      thinking = window.setTimeout(work, ready ? 16 : 0);
    };
    show();
    thinking = window.setTimeout(work, 0);
  }
  function begin() {
    w.first = w.board = start(); w.mode = 'watch'; running = null;
    if (calm) { ahead(total()); return; }
    run(); show();
  }
  /** The lanterns and the ground of this board. */
  function place() { lamps = lampsNow(); closed = closedIn(w.world, w.step, lamps); w.lit = lamps.map(() => 0); trail = null; lay(); }
  /** Shows for a moment where the drawing alone would go while the lanterns wait. Pip's and Beep's squares stay unknown. */
  function lookAhead() {
    if (w.mode !== 'draw' || asking || !w.looks || trail) return;
    const world = field(start(), color, lamps, paired());
    world.run(rule().wait);
    w.looks--; trail = { seen: world.seen(), met: world.met.map((m) => m.cell) };
    paint(); ready(); onState(w);
    say(t('The small dots show where your drawing alone would go.'), t('Lanterns lit: {a} of {b}', { a: trail.met.filter(Boolean).length, b: lamps.length }));
  }
  /** The next board, whoever won. Everything that lives moves on. */
  async function bigger() {
    if (moves && await ask(() => moves.grow(w.step).then(() => true)) === undefined) return;
    if (w.step >= LAST_STEP) { await wider(); return; }
    w.land = grownBoard(/** @type {Uint8Array} */ (w.board));
    w.step++; place(); w.looks = LOOKS; if (paired()) w.pair = 0; w.mode = 'draw'; w.board = null; w.half = null; w.gen = 0;
    w.mine = new Uint8Array(size() ** 2); w.his = new Uint8Array(size() ** 2);
    at = (size() / 2) * size() + size() / 2; past.forget();
    show(); unfold();
  }
  /** Past 256 the world goes on by the same rules, up to a planet. A round is played on 512 by 512 of its squares, around the
   * corner where the old board ends. On the practice chain a computer has to find the new ground first, and here it is there at once. */
  async function wider() {
    const from = w, seed = rivalIn(w.world) + 7919 * (w.step + 1);
    const land = await ask(async () => {
      const life = field(widerBoard(/** @type {Uint8Array} */ (w.board), color, seed), color);
      while (life.gen < SETTLES && !gone && w === from) { life.run(100); await new Promise((ok) => setTimeout(ok)); }
      return life.board().slice();
    });
    if (!land || w !== from) return;
    const { wide } = w, step = w.step + 1, corner = WIDE_STEPS[step - STEPS.length].side / 512 - 1, cells = land.length;
    Object.assign(w, { step, land, mode: 'draw', board: null, half: null, first: null, gen: 0, looks: LOOKS, mine: new Uint8Array(cells), his: new Uint8Array(cells),
      wide: { east: corner, south: corner, lamps: lampsAmong(land, dice(seed + 1)), won: wins(), stars: starsNow(), islands: wide?.islands ?? { board: /** @type {Uint8Array} */ (w.board), marks: w.marks }, ...(!wide && { first: w.marks }) },
      rounds: [], past: [], stars: [], marks: new Uint8Array(GROUND * GROUND) });
    ground = groundNow(); place();
    at = cells / 2 + size() / 2; past.forget();
    show(); unfold();
  }
  const visit = (/** @type {SharedState['mode']} */ mode) => () => { w.mode = mode; show(); };
  function again(/** @type {number} */ world, /** @type {boolean} */ two = paired()) { away = false; hush(); pause(); stopThinking(); settle(); running = null; if (world !== w.world || w.wide) ground = groundIn(world); w = freshWorld(world, w.units, world === w.world ? w.beep : undefined); if (two) { w.pair = 0; w.mine = new Uint8Array(64); } place(); at = 0; past.forget(); show(); }

  /** Puts a piece where it was dropped. @param {readonly string[]} rows @param {number} spot */
  function drop(rows, spot) {
    if (asking) return;
    const spots = pieceSquares(rows, spot, size());
    at = spot;
    if (w.mode === 'half') { const now = /** @type {Uint8Array} */ (w.half); if (spots.some((i) => closed[i])) { note(t('Nobody can draw inside the dashed lines.')); return; } if (spots.length > stepAt(w.step).ink) { tooFew(); return; } w.extra = spots.filter((i) => !now[i]); }
    else {
      const fresh = spots.filter((i) => !w.land[i] && !w.mine[i]);
      if (fresh.some((i) => closed[i])) { note(t('Nobody can draw inside the dashed lines.')); return; }
      if (fresh.length > left()) { tooFew(); return; }
      past.remember();
      for (const i of fresh) put(i, true);
    }
    paint(); ready();
  }
  /** Fills the board by chance with patterns, as many as there are squares for. */
  function byChance() {
    if (asking) return;
    past.remember(); wipe(); trail = null;
    const all = patternsOf(wins()).filter((u) => u.rows.length <= size() && u.rows[0].length <= size() && costOf(u.rows) <= Math.max(6, stepAt(w.step).ink / 4));
    for (let look = 0; look < 400 && left() > 2; look++) {
      let { rows } = all[Math.floor(Math.random() * all.length)];
      for (let k = Math.floor(Math.random() * 4); k > 0; k--) rows = turned(rows);
      const spots = pieceSquares(rows, Math.floor(Math.random() * w.mine.length), size());
      if (spots.length <= left() && !spots.some((i) => w.land[i] || w.mine[i] || closed[i])) for (const i of spots) w.mine[i] = who();
    }
    paint(); ready();
  }

  // ---------- the words and the buttons ----------
  /** @param {string} label @param {() => void} press @param {string} [cls] @param {Node[]} [before] */
  const button = (label, press, cls = '', before = []) => {
    const b = /** @type {HTMLButtonElement} */ (make('button', ('btn ' + cls).trim(), [...before, make('span', '', [label])]));
    b.type = 'button';
    b.addEventListener('click', press);
    return b;
  };
  const row = (/** @type {Node[]} */ ...list) => make('div', 'sw-row', list);
  /** Each sentence is a text of its own, because the young pages look sentences up whole (playground/shell.js). */
  const text = (/** @type {string | string[]} */ words, cls = '') => make('p', cls, [words].flat().flatMap((one, i) => (i ? [' ', one] : [one])));
  const ending = () => (w.step >= LAST_STEP ? finish(w) : null);
  const last = () => { const end = ending(); return end && { label: end.label, press: () => { if (moves) void ask(async () => { await end.press(); }).then(() => { if (!gone) show(); }); else void end.press(); } }; };
  /** The way back and on. @returns {{ back: (() => void) | null, next: { label: string, ready: boolean, press: () => void } | null }} */
  function ways() {
    if (away) return { back: () => { away = false; show(); }, next: null };
    if (asking) return { back: null, next: { label: '…', ready: false, press: () => {} } };
    if (w.mode === 'draw') return { back: w.pair ? passTo(0) : null, next: { label: t('Next'), ready: w.mine.some(Boolean) || w.land.some(Boolean), press: w.pair === 0 ? passTo(1) : think } };
    if (w.mode === 'half') return { back: null, next: { label: t('Go on'), ready: true, press: goOn } };
    if (w.mode === 'result' && paired() && w.step >= PAIR_LAST) return { back: null, next: { label: t('New game'), ready: true, press: () => again(w.world) } };
    if (w.mode === 'result') return { back: null, next: w.step < LAST_STEP || !ending() && w.step < BOARDS - 1 ? { label: t('Grow the world') + (moves ? ' · ' + moves.price() : ''), ready: true, press: bigger } : { ready: true, ...(last() || { label: t('See its planet'), press: visit('planet') }) } };
    if (w.mode === 'planet') return { back: visit('result'), next: { label: t('New game'), ready: true, press: () => again(w.world) } };
    return { back: null, next: null };
  }
  /** Shows the way on: in the page's own bar, or under the words, always in reach at the bottom of a phone. */
  function ready() {
    const way = ways(), now = `${away} ${asking} ${w.mode} ${w.step} ${w.pair} ${way.next?.ready}`;
    const keep = /** @type {HTMLButtonElement | null} */ (side.querySelector('.sw-keep')); if (keep) keep.disabled = w.units.length >= OWN_UNITS || !unitOf(w.mine);
    const look = /** @type {HTMLButtonElement | null} */ (side.querySelector('.sw-look')); if (look) { look.setAttribute('aria-disabled', String(!w.looks || !!trail || !way.next?.ready)); /** @type {HTMLElement} */ (look.lastElementChild).textContent = lookLabel(); }
    if (now === barred) return;
    barred = now;
    /** @param {() => void} press */
    const from = (press) => () => { pressed = true; press(); };
    if (bar) { bar({ back: way.back && from(way.back), next: way.next && { ...way.next, press: from(way.next.press) } }); return; }
    const go = /** @type {HTMLButtonElement | null} */ (side.querySelector('.sw-go')); if (go) go.disabled = !way.next?.ready;
  }
  function steps() {
    const way = ways();
    if (bar || (!way.back && !way.next)) return [];
    const next = way.next && button(way.next.label, way.next.press, 'go primary sw-go');
    if (next) next.disabled = !way.next?.ready;
    return [make('div', 'sw-steps', [...(way.back ? [button(t('Back'), way.back)] : []), ...(w.mode === 'draw' && !away && !asking ? [button(lookLabel(), lookAhead, 'sw-look')] : []), ...(next ? [next] : [])])];
  }
  /** @param {readonly string[]} rows */
  function picture(rows) { const c = pieceArt(rows); c.className = 'sw-shape'; return c; }
  /** The animal of the player's passport. @type {Unit | null} */
  const star = animal !== null && WEEK_ANIMALS[animal] || null;
  const labelOf = (/** @type {Unit} */ u) => (u.n ? t('My unit {n}', { n: u.n }) : t(u.name));
  const keyOf = (/** @type {Unit} */ u) => u.name + (u.n || '');
  let lastChosen = 'Glider';
  /** At half-time a pattern is in the hand at once, so one tap on the board is enough. */
  function chooseAgain() { const list = unitsNow(), u = list.find((one) => keyOf(one) === lastChosen) || list.find((one) => one.name === 'Glider'); if (u) { tools.pick('piece'); chosen = u; markChosen(); } }
  function unitsNow() {
    /** @type {Unit[]} */
    const animals = kids ? [0, 3, 5, 8, 6, 10].map((k) => animalOf(w.world % 12 + 1 + k)).filter((u) => u !== star) : [];
    return /** @type {Unit[]} */ ([...(star ? [star] : []), ...w.units, ...patternsOf(wins()), ...animals]).filter((u) => u.rows.length <= size() && u.rows[0].length <= size());
  }
  function markChosen() {
    for (const b of side.querySelectorAll('.sw-shapes .btn')) b.setAttribute('aria-pressed', String(!!chosen && /** @type {HTMLElement} */ (b).dataset.unit === keyOf(chosen)));
  }
  /** The units: tap one and then the board, or drag it there. */
  function tray() {
    const box = make('div', 'sw-shapes');
    box.setAttribute('role', 'group'); box.setAttribute('aria-label', t('Units'));
    const lay = () => {
      box.replaceChildren(...unitsNow().map((u) => {
        const b = button(labelOf(u), () => {
          if (chosen === u) { if (w.mode === 'draw') tools.pick('pencil'); return; }
          tools.pick('piece'); // lets go of the pencil, and of the piece before
          chosen = u; lastChosen = keyOf(u); markChosen();
        }, '', [picture(turnedRows(u.rows))]);
        b.dataset.unit = keyOf(u); b.dataset.cost = String(costOf(u.rows));
        b.append(make('small', 'sw-cost', [String(costOf(u.rows))]));
        if (u === star) { b.classList.add('is-star'); b.dataset.tip = t('Your star animal'); }
        carryPiece(b, { rows: () => turnedRows(u.rows), square: () => (canvas.clientWidth / size()) * hand.view.zoom, over: (e) => hand.squareAt(e), drop: (i) => drop(turnedRows(u.rows), i),
          show: (i) => { ghost = i < 0 ? [] : pieceSquares(turnedRows(u.rows), i, size()); paint(); }, ink: () => getComputedStyle(root).getPropertyValue('--sw-you').trim() });
        return b;
      }));
      const next = PRIZES[wins()];
      if (next && w.step < LAST_STEP) { // what the next round won brings
        const b = button(t(next[0].name), () => {}, 'sw-prize', [picture(next[0].rows)]);
        b.disabled = true; b.append(make('small', '', [t('Win a round')]));
        box.append(b);
      }
      markChosen();
    };
    lay();
    const keep = button(t('Save as my unit'), () => {
      const rows = unitOf(w.mine);
      if (!rows || w.units.length >= OWN_UNITS) return;
      w.units.push({ name: 'own', n: w.units.length + 1, rows });
      lay(); ready(); onState(w); box.scrollTo({ left: 0 });
      say(t('My unit {n}', { n: w.units.length }));
    }, 'sw-keep');
    return { box, keep, turn: toolButton('turn', t('Turn the pieces'), () => { turns++; lay(); }) };
  }
  const goalWords = () => [t('Together you win with more living squares than Beep.'), ...((paired() ? w.step < PAIR_LAST : w.step !== LAST_STEP || !ending()) && whole() < WIDE_STEPS[WIDE_STEPS.length - 1].side ? [t('After this round the world grows to {n} × {n}.', { n: num(whole() * 2) })] : [])];
  const lampWords = () => t('Lanterns lit: {a} of {b}', { a: litNow(), b: lamps.length });
  const lampGoal = () => [kids ? t('Life must reach the lanterns within {n} days.', { n: num(rule().wait) }) : t('Life must reach the lanterns within {n} generations.', { n: num(rule().wait) }),
    ...(w.step ? [t('Nobody can draw inside the dashed lines.')] : [])];
  const lookLabel = () => t('Look ahead ({n} left)', { n: w.looks });
  /** The three stars of the round that ended. */
  function starred() {
    const names = [t('Round won'), t('All lanterns lit'), t('Won with at least {n} squares left', { n: num(stepAt(w.step).ink - thriftOf(w.step)) })];
    return make('ul', 'sw-stars', w.stars[w.stars.length - 1].map((has, i) => make('li', has ? 'has' : '', [make('i', '', [has ? '★' : '☆']), make('span', '', [names[i]])])));
  }
  /** Who plays: the player's and Pip's faces, the words, and Beep's. */
  function sides() {
    const face = (/** @type {string} */ who) => make('i', 'sw-face is-' + who);
    /** @type {Node[]} */
    const team = [face('you'), ...(paired() ? [face('friend')] : []), face('pip')];
    if (star && !paired()) { const c = pieceArt(star.rows, 8, '#FFCE63'); c.className = 'sw-star'; c.setAttribute('aria-hidden', 'true'); team.push(c); } // it stands by its pilot
    return make('h3', 'sw-sides', [make('span', 'sw-team', team), make('span', '', [paired() ? turnWords() : t('You and Pip against Beep')]), face('beep')]);
  }
  /** Beep's one line before a round, and after it: proud, surprised or a bad loser, and never mean. Which one follows from the world and the
   * round, so the same game always says the same. */
  function beepSays() {
    if (!BEEP_SPEAKS) return [];
    const lines = w.mode === 'draw'
      ? [t('I have a plan. It is a very good plan.'), t('My squares are ready. Are yours?'), t('I practised all night. I never sleep.'), t('Today I win. I have told everybody.'), ...(w.step ? [t('A bigger board needs a bigger Beep!')] : [])]
      : w.won ? [t('That cannot be right. Count again!'), t('I was only warming up.'), t('My squares were tired. That is all.'), t('That was a good one. Do not tell anybody I said so.')]
        : [t('Beep, beep, hooray! I won!'), t('I knew it. Well, I hoped it.'), t('You were good. I was a little better.'), t('Did you see that? Please say you saw that.')];
    return [make('p', 'sw-beep-says', [make('i', 'sw-face is-beep'), make('b', 'sr-only', ['Beep: ']), make('span', '', [lines[(w.world + w.step * 3) % lines.length]])])];
  }
  /** Stops the music of a world. */
  function hush() { music?.stop(); }
  /** The world of this round as music, played through once. Pip dances to it. It begins only with a tap, and the notes are made on the device. */
  function tune() {
    const box = make('div', 'sw-tune');
    const lay = () => {
      const key = button(music ? t('Stop the music') : t('Play this world as music'), () => { if (music) hush(); else begins(); }, 'sw-tune-key');
      const pace = (/** @type {number} */ by, /** @type {string} */ label) => {
        const b = button(label, () => { beatPace = Math.max(0, Math.min(PACES.length - 1, beatPace + by)); lay(); }, by < 0 ? 'sw-slower' : 'sw-faster');
        b.disabled = beatPace + by < 0 || beatPace + by >= PACES.length;
        return b;
      };
      const had = box.contains(document.activeElement) || (root.getRootNode() instanceof ShadowRoot && box.contains(/** @type {ShadowRoot} */ (root.getRootNode()).activeElement));
      const was = had ? /** @type {HTMLElement} */ (box.querySelector(':focus'))?.className : '';
      box.replaceChildren(...(music ? [make('i', 'sw-face is-pip sw-dancer')] : []), key, ...(music ? [pace(-1, t('Slower')), pace(1, t('Faster'))] : []));
      if (had) (/** @type {HTMLButtonElement | null} */ (was ? [...box.querySelectorAll('button')].find((b) => b.className === was && !b.disabled) : null) || key).focus({ preventScroll: true });
    };
    const begins = () => {
      const notes = tuneOf(/** @type {Uint8Array} */ (w.board));
      try { audio ||= new AudioContext(); void audio.resume(); } catch { /* a browser without sound still shows the beats */ }
      let at = -1, clock = 0, going = true;
      const next = () => {
        if (++at >= notes.length) { hush(); return; }
        const ms = PACES[beatPace] * (slow ? 1.4 : 1);
        beat = at; paint();
        if (audio) soundBeat(audio, notes[at], ms / 1000);
        const dancer = /** @type {HTMLElement | null} */ (box.querySelector('.sw-dancer'));
        if (dancer && !calm) dancer.classList.toggle('is-up', at % 2 === 0);
        clock = window.setTimeout(next, ms);
      };
      music = { stop: () => { if (!going) return; going = false; clearTimeout(clock); music = null; beat = -1; if (box.isConnected) { lay(); paint(); } } };
      lay(); next();
    };
    lay();
    return box;
  }
  // Scrubbing runs a separate field on demand and keeps at most 25 snapshots.
  function replay() {
    const history = w.past[w.past.length - 1];
    if (!review || !history) return [];
    const summary = make('summary', '', [review.title]);
    summary.dataset.tip = review.tip;
    const range = document.createElement('input'), caption = make('span', '');
    const last = Math.min(24, total()), spacing = total() / last;
    Object.assign(range, { type: 'range', min: '0', max: String(last), value: '0' });
    range.setAttribute('aria-label', review.title);
    const box = /** @type {HTMLDetailsElement} */ (make('details', 'sw-replay', [summary, caption, range]));
    const frames = [history.start];
    let run = field(history.start, color);
    const display = () => {
      const index = range.valueAsNumber, generation = index * spacing;
      const label = t('Generation {a} of {b}', { a: num(generation), b: num(total()) });
      caption.textContent = label;
      range.setAttribute('aria-valuetext', label);
      if (frames[index]) { preview = frames[index]; paint(); }
    };
    const sample = () => {
      const until = performance.now() + 8;
      while (frames.length <= range.valueAsNumber && performance.now() < until) {
        const gen = frames.length * spacing;
        // The saved half includes both players’ extra patterns.
        if (gen === halfway()) {
          run = field(history.half, color);
          frames.push(history.half);
          continue;
        }
        const target = gen > halfway() ? gen - halfway() : gen;
        run.run(Math.min(64, target - run.gen));
        if (run.gen === target) frames.push(run.board().slice());
      }
      if (frames.length > range.valueAsNumber) { reviewing = 0; display(); }
      else reviewing = requestAnimationFrame(sample);
    };
    range.addEventListener('input', () => { if (!reviewing) sample(); });
    box.addEventListener('toggle', () => {
      if (!side.contains(box)) return;
      if (box.open) sample();
      else { cancelAnimationFrame(reviewing); reviewing = 0; preview = null; paint(); }
    });
    return [box];
  }
  function panel() {
    if (globe) return [...globe.side, ...steps()];
    if (asking && w.mode !== 'result') return [make('h3', '', [t('Pip and Beep are drawing…')]), text(moves?.waits || ''), text(goalWords(), 'sw-goal'), ...steps()];
    if (w.mode === 'draw') {
      const units = tray();
      return [sides(), ...beepSays(), text(goalWords(), 'sw-goal'), text(lampGoal(), 'sw-goal sw-lampgoal' + (w.step ? '' : ' is-first')), ...(bar ? [button(lookLabel(), lookAhead, 'sw-look')] : []),
        units.box, make('div', 'sw-hint', [text(t('Tap a unit, then the board. You can also drag it.'), 'sw-small'), units.turn]),
        row(button(t('Random'), byChance), button(t('Clear'), () => { if (asking) return; past.remember(); wipe(); trail = null; paint(); ready(); }), units.keep),
        ...(star && !w.step ? [text(t('The animal from your passport can play too.'), 'sw-small sw-star-note')] : []),
        text(paired() ? t('Two friends draw one after the other, and Pip helps you both.') : !w.step ? (weekWith(w.world, Date.now()) === thisWeek ? t('This week everyone gets the same start, at every age. Tap squares to change it.') : t('The same code gives everyone the same start, lanterns and ground. Your drawing makes the rest.'))
          : w.land.some(Boolean) ? t('Everything that lived moved here in its own colour. Draw around it.') : t('Nothing was left alive. Draw a new world.'), 'sw-small'),
        ...steps()];
    }
    if (w.mode === 'think') return [make('h3', '', [t('Pip and Beep are drawing…')]), text(goalWords(), 'sw-goal')];
    const line = make('div', 'sw-life');
    if (w.mode === 'half') {
      const units = tray();
      return [make('h3', '', [t('Half-time')]), ...(paired() ? [text(turnWords(), 'sw-verdict')] : []), text(t('Add one pattern anywhere, or go on without.')), line, ...(w.gen < rule().wait && w.lit.includes(0) ? [text(lampGoal(), 'sw-small')] : []), units.box, make('div', 'sw-hint', [text(goalWords(), 'sw-small'), units.turn]), ...steps()];
    }
    if (w.mode === 'watch') {
      const hold = button(timer ? t('Pause') : t('Play'), () => { if (timer) pause(); else run(); show(); });
      return [make('h3', '', [t('Watching it play out')]), text(goalWords(), 'sw-goal'), line,
        row(hold, button(w.gen < halfway() ? t('Skip to half-time') : t('Skip to the end'), () => ahead(total())))];
    }
    const won = wins(), prize = w.won && w.step < LAST_STEP ? PRIZES[won - 1] : null;
    const title = w.won ? (paired() ? t('You all won together') : t('You and Pip both won')) : t('Beep won the round');
    return [make('h3', w.won ? 'sw-yes' : 'sw-no', [title]), ...beepSays(), line, ...(w.board?.some(Boolean) && !asking ? [tune()] : []), kids ? text(lampWords(), 'sw-verdict') : starred(), text([t('Land: {n}%', { n: landShare(floor) }), t('Where life has been, the sea turns into land.')], 'sw-small'),
      ...(prize ? [make('div', 'sw-new sw-verdict', [...prize.map((u) => picture(u.rows)), make('span', '', [t('New pattern: {name}', { name: t(prize[0].name) })])])] : []),
      ...(w.step >= LAST_STEP || paired() && w.step >= PAIR_LAST ? [text(t('Won {a} of {b}', { a: won, b: w.step + 1 }), 'sw-verdict')] : []), ...(paired() ? [] : [...replay(), ...after(w)]), ...((ending() || w.step >= LAST_STEP && w.step < BOARDS - 1) && !asking && !w.wide?.on ? [row(button(t('See its planet'), visit('planet')))] : []), ...steps()];
  }

  // ---------- the game menu ----------
  function week() {
    const now = weekWith(w.world, Date.now()) || thisWeek + 1; // a world of its own comes after all the weeks
    const line = make('div', 'sw-week', [make('b', '', [now > thisWeek ? codeOf(w.world) : t('World {n}', { n: now }), ' · ', t(animalIn(w.world).name)])]);
    if (thisWeek > 1 || now > thisWeek) {
      const turn = (/** @type {number} */ by, /** @type {string} */ sign, /** @type {string} */ label) => {
        const b = button(sign, () => { again(worldOfWeek(now + by)); fill(); }, 'sw-turn');
        b.setAttribute('aria-label', label); b.dataset.tip = label;
        b.disabled = now + by < 1 || now + by > thisWeek;
        return b;
      };
      line.prepend(turn(-1, '←', t('An earlier world'))); line.append(turn(1, '→', t('A later world')));
    }
    return line;
  }
  /** The code of this world, and the way into another one. Nothing is sent: a code is only a number written short. */
  function codes() {
    const box = make('form', 'sw-code'), typed = document.createElement('input'), wrong = make('p', 'sw-small');
    typed.type = 'text'; typed.id = 'sw-code'; typed.maxLength = 12; typed.autocomplete = 'off'; typed.spellcheck = false; typed.setAttribute('autocapitalize', 'characters'); typed.placeholder = codeOf(w.world); typed.dir = 'ltr';
    wrong.setAttribute('role', 'alert');
    const name = make('label', '', [t('World code')]);
    name.setAttribute('for', 'sw-code');
    const open = button(t('Open'), () => {});
    open.type = 'submit';
    box.addEventListener('submit', (e) => {
      e.preventDefault();
      const world = worldOf(typed.value);
      if (world === null) { wrong.textContent = t('This code is not right. Check it and try again.'); typed.focus(); return; }
      sheet.close(); again(world);
    });
    const code = make('b', 'sw-code-now', [codeOf(w.world)]);
    code.dir = 'ltr';
    box.append(name, code, make('div', 'sw-code-row', [typed, open]), wrong, text(t('The same code gives everyone the same start, lanterns and ground. Your drawing makes the rest.'), 'sw-small'),
      button(t('A new world'), () => { sheet.close(); again(Math.floor(Math.random() * WORLDS)); }));
    return box;
  }
  function fill() {
    const about = make('details', 'sw-about', [make('summary', '', [t('How this game works')]),
      text(t('Draw with patterns or by hand. Every round has a set number of squares.')),
      text(t('Pip draws with you, and Beep draws against you both. The side with more living squares at the end wins.')),
      text(t('At half-time everyone may add one pattern. Then the board becomes twice as wide, whoever won, and everything alive moves on.')),
      text(t('Every round you win brings a new pattern.')),
      text([...(kids ? lampGoal() : [t('Every round has three stars: win it, light all its lanterns, and win with squares to spare.')]), t('Where life has been, the sea turns into land.')]),
      text(t('A square lives on with two or three neighbours. An empty one with exactly three comes alive.')),
      text(kids ? t('Each step is twice as wide. The number says how many days a world can live there.') : t('Each step is twice as wide. The number says how many generations a world can live there.')),
      make('ul', '', (w.wide ? [...STEPS, ...WIDE_STEPS.map((s) => ({ ...s, size: s.side }))] : STEPS).map((s) => make('li', '', [make('b', '', [t(s.name)]), make('span', '', [`${num(s.size)} × ${num(s.size)} · ${num(s.gens)}`])])))]);
    const close = button(t('Close'), () => sheet.close());
    sheet.setAttribute('aria-label', t('Game menu'));
    sheet.replaceChildren(make('div', 'sw-menu-head', [make('h2', '', [t('Game menu')]), close]), ...(moves ? [] : [button(t('New game'), () => { sheet.close(); again(w.world); }), button(paired() ? t('Play alone with Pip') : t('Two friends, one phone'), () => { sheet.close(); again(w.world, !paired()); })]), ...(shelf && !isEmpty(shelf.list()) ? [button(t('Your planets'), () => { sheet.close(); pressed = true; away = true; show(); })] : []), about, ...menu(), ...(moves ? [] : [codes(), week()]));
  }
  sheet.addEventListener('click', (e) => { if (e.target === sheet || (e.target instanceof Element && e.target.closest('a'))) sheet.close(); });
  const opener = button(t('Game menu'), () => { if (timer) { pause(); show(); } fill(); sheet.showModal(); }, 'sw-menu-key');
  opener.setAttribute('aria-haspopup', 'dialog');
  root.append(make('header', 'sw-top', [ladder, score, opener]), play, sheet);

  function show() {
    hush(); cancelAnimationFrame(reviewing); reviewing = 0; preview = null;
    // The pressed button goes away with its step, so the keyboard goes to the new heading.
    const { activeElement } = /** @type {Document | ShadowRoot} */ (root.isConnected ? root.getRootNode() : document); // the game may stand in a shadow root
    const kept = side.contains(activeElement) || pressed;
    pressed = false;
    ladder.setAttribute('aria-label', t('One shared world'));
    ladder.replaceChildren(...(w.wide ? WIDE_STEPS : paired() ? STEPS.slice(0, PAIR_LAST + 1) : STEPS).map((s, at) => {
      const i = w.wide ? at + STEPS.length : at, won = w.rounds[w.wide ? i - w.step : i], li = make('li', i < w.step ? 'past' : i === w.step ? 'now' : '', [make('i', ''), make('b', '', [t(s.name)])]);
      if (won) li.dataset.won = won;
      if (i === w.step) li.setAttribute('aria-current', 'step');
      return li;
    }));
    const played = w.wide?.islands ? w.step + (w.mode === 'result' || w.mode === 'planet' ? 1 : 0) : w.rounds.length;
    score.hidden = !played;
    if (kids) score.textContent = t('Won {a} of {b}', { a: wins(), b: played }); // children see no points
    const stars = starsNow();
    if (!kids) { score.textContent = `★ ${stars} / ${played * STARS}`; score.setAttribute('role', 'img'); score.setAttribute('aria-label', t('Stars: {a} of {b}', { a: stars, b: played * STARS })); }
    canvas.setAttribute('aria-label', t('{n} by {n} drawing board', { n: size() }));
    canvas.classList.toggle('is-drawing', !asking && (w.mode === 'draw' || w.mode === 'half'));
    root.dataset.mode = away ? 'planet' : w.mode;
    tools.el.hidden = away || asking || (w.mode !== 'draw' && w.mode !== 'half');
    if (chosen) tools.pick('pencil');
    tools.large(size() > 8);
    settle(); hand.view.zoom = 1; hand.view.x = hand.view.y = 0; ghost = [];
    barred = '';
    globe?.stop(); globe = null;
    const islands = w.wide?.islands ?? (w.board && { board: w.board, marks: w.marks });
    const own = !away && w.mode === 'planet' && islands ? { board: islands.board, seed: shapedSeed(planetHeights(groundIn(w.world), islands.marks, lampsIn(w.world, LAST_STEP)), islands.board, w.held && holdersOf(w.held)),
      ink: (/** @type {number} */ v) => getComputedStyle(root).getPropertyValue(v === PIP_CELL ? '--sw-pip' : v === BEEP_CELL ? '--sw-beep' : '--sw-you').trim() } : null;
    if (away || own) globe = planetRoom({ t, shelf, calm, button, own });
    play.replaceChildren(globe?.el || desk, side);
    side.replaceChildren(...panel());
    if (view === 'adults' && !globe) {
      side.prepend(make('p', 'sw-stage', [`${t(stepAt(w.step).name)} · ${w.step + 1} / ${w.wide ? BOARDS : paired() ? PAIR_LAST + 1 : STEPS.length} · ${t(animalIn(w.world).name)}`]));
      if (!tools.el.hidden) side.querySelector('.sw-shapes')?.before(tools.el);
    }
    const head = /** @type {HTMLElement} */ (side.querySelector('h3'));
    head.tabIndex = -1;
    if (kept) {
      head.focus({ preventScroll: true });
      root.scrollIntoView({ block: 'start', behavior: calm ? 'auto' : 'smooth' }); // the next round begins on the board
    }
    ready(); paint(); onState(w);
  }
  if (w.mode === 'think') { w.mode = 'draw'; w.his = new Uint8Array(size() ** 2); } // Pip starts his drawing again
  if (w.mode === 'watch') run();
  lay();
  show();
  if (w.mode === 'half') chooseAgain();
  return { el: root, recolour: (colour) => { root.style.setProperty('--sw-you', colour); paint(); }, stop: () => { gone = true; hush(); void audio?.close(); globe?.stop(); pause(); stopThinking(); clearTimeout(short); cancelAnimationFrame(reviewing); cancelAnimationFrame(growing); growing = 0; resized.disconnect(); if (sheet.open) sheet.close(); } };
}
