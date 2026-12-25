// The one shared world on the page. Six rounds on one growing board: pick who to play, draw with a set number of
// squares, let Pip or Beep draw, and watch it run. At half-time everybody may add one pattern. Then the board becomes
// twice as wide, from the Seed to the Continent, and everything that lives moves on in its own colour. A round won
// brings a new pattern. At the end the world becomes the first land of a planet, to look at (planet-map.js). The same tools draw on every size. Children, teenagers and adults all get this same game, with the
// words and the pace that suit them. The rules are in world-rules.js and life.js.
//
// The page that shows it gives the words (`t`). Here nothing is kept and nothing is sent. Copied as it is into
// playground/ (scripts/shared-world.mjs).
import { boardHand, carryPiece, pieceArt, pieceSquares, stepsBack, toolButton, toolRow, turned } from './board-tools.js';
import { PIP_CELL, held } from './duel.js';
import { PLANET, planetView } from './planet-map.js';
import { BEEP_CELL, LAST_STEP, OWN_UNITS, PRIZES, RIVALS, STEPS, animalOf, cellOf, costOf, field, grownBoard, patternsOf, rivalAdds, rivalDraws, rivalSeed, unitOf, weekOf, weekStart } from './world-rules.js';
/** @typedef {'kids' | 'teens' | 'adults'} View */
/** @typedef {import('./world-rules.js').Rival} Rival */
/** @typedef {import('./world-rules.js').Unit} Unit */
/**
 * Where a player is in the shared world. The page may hold on to it and show the same world again.
 * @typedef {object} SharedState
 * @property {number} week
 * @property {number} step
 * @property {'draw' | 'think' | 'watch' | 'half' | 'result' | 'planet'} mode
 * @property {Rival} who the round is played with Pip, against the world or against Beep
 * @property {Uint8Array} land the world from the round before, in the middle of this board
 * @property {Uint8Array} mine what the player draws in this round
 * @property {Uint8Array} his what Pip or Beep answers
 * @property {Uint8Array | null} board the world now, once it runs
 * @property {Uint8Array | null} half the world at half-time, with nobody's new pattern on it yet
 * @property {number[]} extra the player's pattern at half-time
 * @property {number} gen
 * @property {number} alive how many squares were alive at the end
 * @property {boolean} won did the player win the last round?
 * @property {(Rival | 'you' | 'both')[]} rounds who won each round so far
 * @property {Unit[]} units the player's own patterns, for this visit
 * @property {Uint8Array | null} first the board when this round began to run
 * @property {{ start: Uint8Array, half: Uint8Array }[]} past every finished round, to show it again
 */
/**
 * @typedef {object} SharedOptions
 * @property {View} view
 * @property {(text: string, values?: Record<string, string | number>) => string} [t] the page's words
 * @property {string} [you] the player's colour
 * @property {number} [color] the player's colour as a cell, 1 to 3 (life.js)
 * @property {boolean} [larger] bigger squares and words
 * @property {boolean} [calm] no motion: a run shows only its end
 * @property {{ title: string, tip: string }} [review] offer a local replay of a finished round
 * @property {SharedState | null} [state]
 * @property {(state: SharedState) => void} [onState]
 * @property {() => Node[]} [menu] what the page adds to the game menu
 * @property {(state: SharedState) => Node[]} [after] what the page adds below the result of a round
 * @property {(message: string) => void} [announce]
 * @property {(way: { back: (() => void) | null, next: { label: string, ready: boolean, press: () => void } | null }) => void} [bar] a page with a bar of its own shows the way back and on there
 */

/** @param {string} text @param {Record<string, string | number>} [values] */
const english = (text, values = {}) => text.replace(/\{(\w+)\}/g, (_, key) => String(values[key] ?? ''));
/** @param {string} tag @param {string} name @param {(Node | string)[]} [kids] */
const make = (tag, name, kids = []) => { const n = document.createElement(tag); if (name) n.className = name; n.append(...kids); return n; };

/** @param {number} week @param {Unit[]} [units] @returns {SharedState} */
export const freshWorld = (week, units = []) => ({ week, step: 0, mode: 'draw', who: RIVALS[0], land: new Uint8Array(64), mine: weekStart(week), his: new Uint8Array(64),
  board: null, half: null, extra: [], gen: 0, alive: 0, won: false, rounds: [], units, first: null, past: [] });

/** @param {SharedOptions} options @returns {{ el: HTMLElement, stop: () => void }} */
export function sharedWorld({ view, larger = false, t = english, you, color = 1, calm = false, state = null, onState = () => {}, menu = () => [], after = () => [], announce, bar, review }) {
  const kids = view === 'kids', slow = larger, thisWeek = weekOf(Date.now());
  let w = state || freshWorld(thisWeek);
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
  /** @type {{ el: HTMLElement, stop: () => void } | null} the map of the planet, while it is open */
  let globe = null;
  let short = 0; // the clock of the note that there are too few squares left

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
  const past = stepsBack(() => w.mine, (cells) => { w.mine.set(cells); paint(); ready(); });
  const left = () => STEPS[w.step].ink - held(w.mine, 1);
  /** Only free ground can be drawn on, and only while there are squares left. @param {number} i @param {boolean} on */
  const put = (i, on) => { if (w.mode !== 'draw' || w.land[i]) return; if (on && !w.mine[i] && left() < 1) tooFew(); else w.mine[i] = on ? 1 : 0; };
  const hand = boardHand(canvas, { size: () => size(), open: () => w.mode === 'draw' || (w.mode === 'half' && !!chosen), alive: (i) => !!w.mine[i], put: (i, on) => { put(i, on); paint(); ready(); },
    redraw: () => paint(), remember: () => past.remember(), takeBack: () => { past.undo(); }, touched: (i) => { at = i; },
    stamp: (i) => { if (chosen) drop(turnedRows(chosen.rows), i); },
    aim: (i) => { ghost = i < 0 || !chosen ? [] : pieceSquares(turnedRows(chosen.rows), i, size()); paint(); } });
  const tools = toolRow({ t, take: (tool) => { chosen = null; ghost = []; hand.take(tool); markChosen(); }, undo: () => { past.undo(); }, zoom: (times) => { settle(); hand.zoomBy(times); }, fit: () => { settle(); hand.fit(); } });
  const desk = make('div', 'sw-desk', [make('div', 'sw-frame', [canvas]), key, tools.el, square, news]);
  const play = make('div', 'sw-play', [desk, side]);
  const sheet = /** @type {HTMLDialogElement} */ (make('dialog', 'sw-menu'));

  const say = (/** @type {string} */ text) => { if (announce) announce(text); else news.textContent = text; };
  const num = (/** @type {number} */ n) => n.toLocaleString(document.documentElement.lang || 'en', { numberingSystem: 'latn' });
  const size = () => STEPS[w.step].size, total = () => STEPS[w.step].gens;
  const turnedRows = (/** @type {readonly string[]} */ rows) => { for (let k = 0; k < turns % 4; k++) rows = turned(rows); return rows; };
  const start = () => w.land.map((v, i) => v || (w.mine[i] ? color : w.his[i] ? cellOf(w.who) : 0));
  /** The rival's squares come one after the other, in no particular order. */
  const shown = () => (w.mode === 'half' ? withExtra() : w.board || (w.mode === 'think' ? start().map((v, i) => (w.his[i] && ((i * 7919) % 1009) / 1009 >= shownPart ? 0 : v)) : start()));
  const withExtra = () => { const b = /** @type {Uint8Array} */ (w.half).slice(); for (const i of w.extra) if (!b[i]) b[i] = color; return b; };

  // ---------- the board ----------
  function paint() {
    const css = canvas.clientWidth || 320, px = Math.round(css * Math.min(2, window.devicePixelRatio || 1)), b = preview || shown(), n = Math.sqrt(b.length), { zoom, x: vx, y: vy } = hand.view, c = (px / n) * zoom;
    if (canvas.width !== px) canvas.width = canvas.height = px;
    const look = getComputedStyle(root), of = (/** @type {string} */ v) => look.getPropertyValue(v).trim();
    const mine = of('--sw-you'), pips = of('--sw-pip'), beeps = of('--sw-beep'), soil = of('--sw-soil'), gap = c > 9 ? Math.max(1, c * 0.08) : 0;
    g.fillStyle = gap ? of('--sw-well') : soil; g.fillRect(0, 0, px, px);
    if (!gap) { // squares too small for lines of their own: the board keeps its colour, in eight by eight fields
      const wide = (n / 8) * c;
      g.fillStyle = of('--sw-well');
      for (let k = 0; k <= 8; k++) { g.fillRect(k * wide - vx * c - 1, 0, 2, px); g.fillRect(0, k * wide - vy * c - 1, px, 2); }
    }
    if (gap) {
      const y1 = Math.min(n, Math.ceil(vy + n / zoom)), x1 = Math.min(n, Math.ceil(vx + n / zoom));
      for (let row = Math.floor(vy); row < y1; row++) for (let col = Math.floor(vx); col < x1; col++) {
        const v = b[row * n + col], x = (col - vx) * c, y = (row - vy) * c;
        g.fillStyle = !v ? soil : v === PIP_CELL ? pips : v === BEEP_CELL ? beeps : mine;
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
        }
      }
    } else for (const [colour, side] of /** @type {[string, number][]} */ ([[mine, color], [pips, PIP_CELL], [beeps, BEEP_CELL]])) { // small squares, one path for each side
      g.fillStyle = colour; g.beginPath();
      for (let i = 0; i < b.length; i++) if (b[i] === side) {
        const x = (i % n - vx) * c, y = (Math.floor(i / n) - vy) * c;
        if (x > -c && y > -c && x < px && y < px) g.rect(x, y, Math.max(c, 1), Math.max(c, 1));
      }
      g.fill();
    }
    if (w.step && w.mode === 'draw') { // where the old board ended
      g.lineWidth = Math.max(1.5, px / 320); g.strokeStyle = of('--sw-edge'); g.setLineDash([px / 60, px / 90]);
      g.strokeRect((n / 4 - vx) * c, (n / 4 - vy) * c, (n / 2) * c, (n / 2) * c); g.setLineDash([]);
    }
    g.lineWidth = Math.max(2, Math.min(px / 140, c / 4)); g.strokeStyle = '#FFFFFF';
    const mark = (/** @type {number} */ i) => { const s = Math.max(c - 4, 3); g.strokeRect((i % n - vx) * c + (c - s) / 2, (Math.floor(i / n) - vy) * c + (c - s) / 2, s, s); };
    for (const i of ghost) mark(i);
    if (w.mode === 'half') for (const i of w.extra) mark(i);
    if (framed && (w.mode === 'draw' || w.mode === 'half')) mark(at);
    counts(b);
  }
  /** @param {Uint8Array} b */
  function counts(b) {
    const pips = held(b, PIP_CELL), beeps = held(b, BEEP_CELL), alive = b.reduce((sum, v) => sum + (v ? 1 : 0), 0), yours = alive - pips - beeps;
    const part = (/** @type {string} */ cls, /** @type {string} */ label, /** @type {number} */ n) => make('span', cls, [make('i', ''), make('span', '', [label]), make('b', '', [num(n)])]);
    const list = [part('sw-mine', t('You'), yours)];
    if (pips) list.push(part('sw-his', 'Pip', pips));
    if (beeps) list.push(part('sw-beeps', 'Beep', beeps));
    ink.textContent = t('Squares left: {n}', { n: num(left()) });
    list.push(w.mode === 'draw' ? ink : make('span', 'sw-when', [w.mode === 'watch' || w.mode === 'half' ? (kids ? t('Day {a} of {b}', { a: num(w.gen), b: num(total()) }) : t('Generation {a} of {b}', { a: num(w.gen), b: num(total()) })) : `${size()} × ${size()}`]));
    key.replaceChildren(...list);
    const life = /** @type {HTMLElement | null} */ (side.querySelector('.sw-life'));
    if (life) { if (w.who === 'beep') tug(life, yours, beeps); else lifeline(life, alive); }
    for (const one of /** @type {NodeListOf<HTMLElement>} */ (side.querySelectorAll('.sw-shapes [data-cost]'))) one.classList.toggle('is-dear', w.mode === 'draw' && Number(one.dataset.cost) > left());
  }
  /** How much is alive, and the line it has to reach. @param {HTMLElement} box @param {number} alive */
  function lifeline(box, alive) {
    const goal = goalNow(), most = goal * 2;
    box.style.setProperty('--sw-now', `${Math.min(100, (alive / most) * 100)}%`);
    box.classList.toggle('is-enough', alive >= goal);
    box.replaceChildren(make('i', ''), make('span', '', [t('{a} alive, {b} needed', { a: num(alive), b: num(goal) })]));
  }
  /** Against Beep: whose squares are more. @param {HTMLElement} box @param {number} yours @param {number} beeps */
  function tug(box, yours, beeps) {
    box.classList.add('sw-tug');
    box.style.setProperty('--sw-now', `${yours + beeps ? (yours / (yours + beeps)) * 100 : 50}%`);
    box.replaceChildren(make('i', ''), make('span', '', [make('b', '', [t('You')]), ` ${num(yours)}`]), make('span', '', [`Beep ${num(beeps)}`]));
  }
  const goalNow = () => (w.who === 'beep' ? 0 : STEPS[w.step].goals[w.who]);
  /** Says that a drawing needs more squares than there are left. */
  function tooFew() {
    if (short) return;
    ink.classList.add('is-short');
    say(t('Not enough squares left. Erase some first.'));
    short = window.setTimeout(() => { short = 0; ink.classList.remove('is-short'); }, 900);
  }
  canvas.addEventListener('keydown', (e) => {
    if ((w.mode !== 'draw' && w.mode !== 'half') || e.altKey) return;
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
    square.textContent = `${t('Row {r}, column {c}', { r: Math.floor(at / n) + 1, c: (at % n) + 1 })}, ${shown()[at] ? t('alive') : t('empty')}`;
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
    const each = Math.max(1, Math.ceil(total() / 200)), pace = total() > 24 ? (slow ? 70 : 40) : slow ? 420 : kids ? 260 : 180;
    timer = window.setInterval(() => { ahead(each); }, pace);
  }
  /** @param {number} generations */
  function ahead(generations) {
    const from = w.gen < halfway() ? 0 : halfway(), to = until();
    if (!running) { running = field(from ? /** @type {Uint8Array} */ (w.half) : start(), color); running.run(w.gen - from); }
    running.run(Math.min(generations, to - w.gen));
    w.gen = from + running.gen; w.board = running.board();
    if (w.gen < to) paint(); else if (from) ended(); else rest();
  }
  /** Half-time: the world stands still, and everybody may add one pattern. */
  function rest() {
    pause(); running = null;
    w.half = w.board; w.extra = []; w.mode = 'half';
    show();
    chooseAgain();
    say(`${t('Half-time')}. ${t('Add one pattern anywhere, or go on without.')}`);
  }
  function goOn() {
    const b = withExtra(), before = b.slice();
    if (w.who !== 'world') for (const i of rivalAdds(w.who, b, color, total() - w.gen, rivalSeed(w.week) + w.step)) if (!before[i]) b[i] = cellOf(w.who);
    w.half = w.board = b; w.extra = []; w.mode = 'watch'; running = null;
    if (calm) { ahead(total()); return; }
    run(); show();
  }
  function ended() {
    pause(); running = null;
    const b = /** @type {Uint8Array} */ (w.board);
    w.alive = b.reduce((sum, v) => sum + (v ? 1 : 0), 0);
    w.won = w.who === 'beep' ? held(b, color) > held(b, BEEP_CELL) : w.alive >= goalNow();
    w.past.push({ start: /** @type {Uint8Array} */ (w.first), half: /** @type {Uint8Array} */ (w.half) });
    w.rounds.push(!w.won ? w.who : w.who === 'pip' ? 'both' : 'you');
    w.mode = 'result';
    show();
    say([...side.querySelectorAll('h3, .sw-verdict')].map((n) => n.textContent).join('. '));
  }
  const wins = () => w.rounds.filter((r) => r === 'you' || r === 'both').length;
  /** Pip or Beep draws. The world does not, so its round begins at once. */
  function think() {
    past.forget(); settle();
    w.gen = 0; w.half = null; w.extra = [];
    if (w.who === 'world') { begin(); return; }
    const drawing = rivalDraws(w.who, start(), color, held(w.mine, 1), total(), rivalSeed(w.week) + w.step), from = performance.now(), least = calm ? 0 : slow ? 1800 : 1100;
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
  /** The next board, whoever won. Everything that lives moves on. */
  function bigger() {
    w.land = grownBoard(/** @type {Uint8Array} */ (w.board));
    w.who = RIVALS[(RIVALS.indexOf(w.who) + 1) % RIVALS.length];
    w.step++; w.mode = 'draw'; w.board = null; w.half = null; w.gen = 0;
    w.mine = new Uint8Array(size() ** 2); w.his = new Uint8Array(size() ** 2);
    at = (size() / 2) * size() + size() / 2; past.forget();
    show(); unfold();
  }
  const visit = (/** @type {SharedState['mode']} */ mode) => () => { w.mode = mode; show(); };
  function again(/** @type {number} */ week) { pause(); stopThinking(); settle(); running = null; w = freshWorld(week, w.units); at = 0; past.forget(); show(); }

  /** Puts a piece where it was dropped. @param {readonly string[]} rows @param {number} spot */
  function drop(rows, spot) {
    const spots = pieceSquares(rows, spot, size());
    at = spot;
    if (w.mode === 'half') { const now = /** @type {Uint8Array} */ (w.half); w.extra = spots.filter((i) => !now[i]); }
    else {
      const fresh = spots.filter((i) => !w.land[i] && !w.mine[i]);
      if (fresh.length > left()) { tooFew(); return; }
      past.remember();
      for (const i of fresh) put(i, true);
    }
    paint(); ready();
  }
  /** Fills the board by chance with patterns, as many as there are squares for. */
  function byChance() {
    past.remember(); w.mine.fill(0);
    const all = patternsOf(wins()).filter((u) => u.rows.length <= size() && u.rows[0].length <= size() && costOf(u.rows) <= Math.max(6, STEPS[w.step].ink / 4));
    for (let look = 0; look < 400 && left() > 2; look++) {
      let { rows } = all[Math.floor(Math.random() * all.length)];
      for (let k = Math.floor(Math.random() * 4); k > 0; k--) rows = turned(rows);
      const spots = pieceSquares(rows, Math.floor(Math.random() * w.mine.length), size());
      if (spots.length <= left() && !spots.some((i) => w.land[i] || w.mine[i])) for (const i of spots) w.mine[i] = 1;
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
  const text = (/** @type {string} */ words, cls = '') => make('p', cls, [words]);
  /** The way back and on. @returns {{ back: (() => void) | null, next: { label: string, ready: boolean, press: () => void } | null }} */
  function ways() {
    if (w.mode === 'draw') return { back: null, next: { label: t('Next'), ready: w.mine.some(Boolean) || w.land.some(Boolean), press: think } };
    if (w.mode === 'half') return { back: null, next: { label: t('Go on'), ready: true, press: goOn } };
    if (w.mode === 'result') return { back: null, next: w.step < LAST_STEP ? { label: t('Grow the world'), ready: true, press: bigger } : { label: t('See its planet'), ready: true, press: visit('planet') } };
    if (w.mode === 'planet') return { back: visit('result'), next: { label: t('New game'), ready: true, press: () => again(w.week) } };
    return { back: null, next: null };
  }
  /** Shows the way on: in the page's own bar, or under the words, always in reach at the bottom of a phone. */
  function ready() {
    const way = ways(), now = `${w.mode} ${w.step} ${way.next?.ready}`;
    const keep = /** @type {HTMLButtonElement | null} */ (side.querySelector('.sw-keep')); if (keep) keep.disabled = w.units.length >= OWN_UNITS || !unitOf(w.mine);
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
    return [make('div', 'sw-steps', [...(way.back ? [button(t('Back'), way.back)] : []), ...(next ? [next] : [])])];
  }
  /** @param {readonly string[]} rows */
  function picture(rows) { const c = pieceArt(rows); c.className = 'sw-shape'; return c; }
  const labelOf = (/** @type {Unit} */ u) => (u.n ? t('My unit {n}', { n: u.n }) : t(u.name));
  const keyOf = (/** @type {Unit} */ u) => u.name + (u.n || '');
  let lastChosen = 'Glider';
  /** At half-time a pattern is in the hand at once, so one tap on the board is enough. */
  function chooseAgain() { const list = unitsNow(), u = list.find((one) => keyOf(one) === lastChosen) || list.find((one) => one.name === 'Glider'); if (u) { tools.pick('piece'); chosen = u; markChosen(); } }
  function unitsNow() {
    /** @type {Unit[]} */
    const animals = kids ? [0, 3, 5, 8, 6, 10].map((k) => animalOf(w.week + k)) : [];
    return /** @type {Unit[]} */ ([...w.units, ...patternsOf(wins()), ...animals]).filter((u) => u.rows.length <= size() && u.rows[0].length <= size());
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
  /** @param {Rival} who */
  const rivalName = (who) => (who === 'pip' ? t('With Pip') : who === 'world' ? t('The world') : t('Against Beep'));
  const goalWords = () => (w.who === 'pip' ? t('Pip helps. You both win with {n} living squares at the end.', { n: num(goalNow()) })
    : w.who === 'world' ? t('You draw alone. You win with {n} living squares at the end.', { n: num(goalNow()) }) : t('Beep draws against you. Win with more living squares than Beep at the end.'));
  /** Who this round is played with. */
  function picker() {
    const box = make('div', 'sw-rivals'), goal = text(goalWords(), 'sw-goal');
    box.setAttribute('role', 'group'); box.setAttribute('aria-label', t('Who do you play this round?'));
    goal.setAttribute('role', 'status');
    for (const who of RIVALS) {
      const b = button(rivalName(who), () => {
        w.who = who; goal.textContent = goalWords();
        for (const other of box.children) other.setAttribute('aria-pressed', String(other === b));
        onState(w);
      }, '', [make('i', 'sw-face is-' + who)]);
      b.setAttribute('aria-pressed', String(w.who === who));
      box.append(b);
    }
    return [box, goal];
  }
  // Scrubbing runs a separate field on demand and keeps at most 25 snapshots.
  function replay() {
    const history = w.past[w.step];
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
    if (w.mode === 'draw') {
      const units = tray();
      return [make('h3', '', [t('Who do you play this round?')]), ...picker(),
        units.box, make('div', 'sw-hint', [text(t('Tap a unit, then the board. You can also drag it.'), 'sw-small'), units.turn]),
        row(button(t('Random'), byChance), button(t('Clear'), () => { past.remember(); w.mine.fill(0); paint(); ready(); }), units.keep),
        text(!w.step ? t('This week everyone gets the same start, at every age. Tap squares to change it.')
          : w.land.some(Boolean) ? t('Everything that lived moved here in its own colour. Draw around it.') : t('Nothing was left alive. Draw a new world.'), 'sw-small'),
        ...steps()];
    }
    if (w.mode === 'think') return [make('h3', '', [w.who === 'pip' ? t('Pip is drawing…') : t('Beep is drawing…')]), text(goalWords(), 'sw-goal')];
    const line = make('div', 'sw-life');
    if (w.mode === 'half') {
      const units = tray();
      return [make('h3', '', [t('Half-time')]), text(t('Add one pattern anywhere, or go on without.')), line, units.box, make('div', 'sw-hint', [text(goalWords(), 'sw-small'), units.turn]), ...steps()];
    }
    if (w.mode === 'watch') {
      const hold = button(timer ? t('Pause') : t('Play'), () => { if (timer) pause(); else run(); show(); });
      return [make('h3', '', [t('Watching it play out')]), text(goalWords(), 'sw-goal'), line,
        row(hold, button(w.gen < halfway() ? t('Skip to half-time') : t('Skip to the end'), () => ahead(total())))];
    }
    if (w.mode === 'planet') return [make('h3', '', [t('Your planet')]), text(t('Your continent is the first land of a whole planet, {n} squares wide. The golden frame shows where it lies.', { n: num(PLANET) })), text(t('Tap the map to look closer.'), 'sw-small'), ...steps()];
    const won = wins(), prize = w.won && w.step < LAST_STEP ? PRIZES[won - 1] : null;
    const title = w.won ? (w.who === 'pip' ? t('You and Pip both won') : t('You won the round')) : w.who === 'beep' ? t('Beep won the round') : w.who === 'world' ? t('The world won the round') : t('Not enough life this time');
    return [make('h3', w.won ? 'sw-yes' : 'sw-no', [title]), line,
      ...(prize ? [make('div', 'sw-new sw-verdict', [...prize.map((u) => picture(u.rows)), make('span', '', [t('New pattern: {name}', { name: t(prize[0].name) })])])] : []),
      ...(w.step === LAST_STEP ? [text(t('Your world is a continent now. Rounds won: {a} of {b}.', { a: won, b: STEPS.length }), 'sw-verdict')] : []), ...replay(), ...after(w), ...steps()];
  }

  // ---------- the game menu ----------
  function week() {
    const line = make('div', 'sw-week', [make('b', '', [t('World {n}', { n: w.week }) + ' · ' + t(animalOf(w.week).name)])]);
    if (thisWeek > 1) {
      const turn = (/** @type {number} */ by, /** @type {string} */ sign, /** @type {string} */ label) => {
        const b = button(sign, () => { again(w.week + by); fill(); }, 'sw-turn');
        b.setAttribute('aria-label', label); b.dataset.tip = label;
        b.disabled = w.week + by < 1 || w.week + by > thisWeek;
        return b;
      };
      line.prepend(turn(-1, '←', t('An earlier world'))); line.append(turn(1, '→', t('A later world')));
    }
    return line;
  }
  function fill() {
    const about = make('details', 'sw-about', [make('summary', '', [t('How this game works')]),
      text(t('Pick who you play, then draw with patterns or by hand. Every round has a set number of squares.')),
      text(t('Pip helps life to last, and you both win. The world only waits to see if you can do it alone. Beep draws against you and wants more squares than you.')),
      text(t('At half-time everyone may add one pattern. Then the board becomes twice as wide, whoever won, and everything alive moves on.')),
      text(t('Every round you win brings a new pattern.')),
      text(t('A square lives on with two or three neighbours. An empty one with exactly three comes alive.')),
      text(kids ? t('Each step is twice as wide. The number says how many days a world can live there.') : t('Each step is twice as wide. The number says how many generations a world can live there.')),
      make('ul', '', STEPS.map((s) => make('li', '', [make('b', '', [t(s.name)]), make('span', '', [`${s.size} × ${s.size} · ${num(s.gens)}`])])))]);
    const close = button(t('Close'), () => sheet.close());
    sheet.setAttribute('aria-label', t('Game menu'));
    sheet.replaceChildren(make('div', 'sw-menu-head', [make('h2', '', [t('Game menu')]), close]), button(t('New game'), () => { sheet.close(); again(w.week); }), about, ...menu(), week());
  }
  sheet.addEventListener('click', (e) => { if (e.target === sheet || (e.target instanceof Element && e.target.closest('a'))) sheet.close(); });
  const opener = button(t('Game menu'), () => { if (timer) { pause(); show(); } fill(); sheet.showModal(); }, 'sw-menu-key');
  opener.setAttribute('aria-haspopup', 'dialog');
  root.append(make('header', 'sw-top', [ladder, score, opener]), play, sheet);

  function show() {
    cancelAnimationFrame(reviewing); reviewing = 0; preview = null;
    // The pressed button goes away with its step, so the keyboard goes to the new heading.
    const kept = side.contains(document.activeElement) || pressed;
    pressed = false;
    ladder.setAttribute('aria-label', t('One shared world'));
    ladder.replaceChildren(...STEPS.map((s, i) => {
      const won = w.rounds[i], li = make('li', i < w.step ? 'past' : i === w.step ? 'now' : '', [make('i', ''), make('b', '', [t(s.name)])]);
      if (won) li.dataset.won = won;
      if (i === w.step) li.setAttribute('aria-current', 'step');
      return li;
    }));
    score.hidden = !w.rounds.length;
    score.textContent = t('Won {a} of {b}', { a: wins(), b: w.rounds.length });
    canvas.setAttribute('aria-label', t('{n} by {n} drawing board', { n: size() }));
    canvas.classList.toggle('is-drawing', w.mode === 'draw' || w.mode === 'half');
    root.dataset.mode = w.mode;
    tools.el.hidden = w.mode !== 'draw' && w.mode !== 'half';
    if (chosen) tools.pick('pencil');
    tools.large(size() > 8);
    settle(); hand.view.zoom = 1; hand.view.x = hand.view.y = 0; ghost = [];
    barred = '';
    globe?.stop(); globe = null;
    if (w.mode === 'planet' && w.board) globe = planetView({ t, board: w.board, calm, label: t('Your planet'), button: (label, press) => button(label, press),
      ink: (v) => getComputedStyle(root).getPropertyValue(v === PIP_CELL ? '--sw-pip' : v === BEEP_CELL ? '--sw-beep' : '--sw-you').trim() });
    play.replaceChildren(globe?.el || desk, side);
    side.replaceChildren(...panel());
    if (view === 'adults' && w.mode !== 'planet') {
      side.prepend(make('p', 'sw-stage', [`${t(STEPS[w.step].name)} · ${w.step + 1} / ${STEPS.length} · ${t(animalOf(w.week).name)}`]));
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
  show();
  if (w.mode === 'half') chooseAgain();
  return { el: root, stop: () => { globe?.stop(); pause(); stopThinking(); clearTimeout(short); cancelAnimationFrame(reviewing); cancelAnimationFrame(growing); growing = 0; resized.disconnect(); if (sheet.open) sheet.close(); } };
}
