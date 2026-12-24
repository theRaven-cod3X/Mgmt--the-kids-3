// The one shared world on the page. Six rounds on one growing board: draw, let Pip draw, say whether life survives, and
// watch it run. Whoever was right wins the round, and the board becomes twice as wide, from the Seed to the Planet.
// The same tools draw on every size. Children, teenagers and adults all get this same game, with the words and the pace
// that suit them. The rules are in world-rules.js, life.js and duel.js.
//
// The page that shows it gives the words (`t`) and may ask for the finished Meadow. Here nothing is kept and nothing is
// sent. Copied as it is into playground/ (scripts/shared-world.mjs).
import { boardHand, carryPiece, pieceArt, pieceSquares, stepsBack, toolButton, toolRow, turned } from './board-tools.js';
import { createWorld } from './life.js';
import { PIP_CELL, held, newFoe, pipDraws, together } from './duel.js';
import { LAST_STEP, MATCH_STEP, STEPS, animalOf, field, grownBoard, measureBar, pipSeed, weekOf, weekStart } from './world-rules.js';
/** @typedef {'kids' | 'teens' | 'adults'} View */
/** @typedef {import('./duel.js').Foe} Foe */
/** @typedef {import('./duel.js').Guess} Guess */
/** @typedef {import('./life.js').World} World */
/** @typedef {{ name: string, n?: number, rows: readonly string[] }} Unit a ready-made piece, or the player's own with its number */
/** @typedef {{ small: Uint8Array, big: Uint8Array, foe: Foe, guess: Guess, run: World, start: Uint8Array, won: boolean }} Finished the Meadow's finished round, handed to the page */
/**
 * Where a player is in the shared world. The page may hold on to it and show the same world again.
 * @typedef {object} SharedState
 * @property {number} week
 * @property {number} step
 * @property {'draw' | 'think' | 'guess' | 'watch' | 'result'} mode
 * @property {Uint8Array} land the world from the round before, in the middle of this board
 * @property {Uint8Array} mine what the player draws in this round
 * @property {Uint8Array} his what Pip answers
 * @property {Uint8Array} small the player's drawings on the Seed and the Patch, for the finished Meadow
 * @property {Uint8Array} big
 * @property {Foe} foe
 * @property {Uint8Array | null} board the world now, once Pip has drawn
 * @property {number} gen
 * @property {number} bar how many squares must be alive at the end
 * @property {number} alive how many were
 * @property {Guess | null} guess
 * @property {boolean} survived did life survive the last round?
 * @property {boolean} won was the player right in it?
 * @property {{ you: number, pip: number }} rounds rounds won
 * @property {Unit[]} units the player's own units, for this visit
 */
/**
 * @typedef {object} SharedOptions
 * @property {View} view
 * @property {(text: string, values?: Record<string, string | number>) => string} [t] the page's words
 * @property {string} [you] the player's colour
 * @property {number} [color] the player's colour as a cell, 1 to 3 (life.js)
 * @property {boolean} [larger] bigger squares and words
 * @property {boolean} [calm] no motion: a run shows only its end
 * @property {SharedState | null} [state]
 * @property {(state: SharedState) => void} [onState]
 * @property {(finished: Finished) => void} [onMatch]
 * @property {() => Node[]} [menu] what the page adds to the game menu
 * @property {(message: string) => void} [announce]
 * @property {(way: { back: (() => void) | null, next: { label: string, ready: boolean, press: () => void } | null }) => void} [bar] a page with a bar of its own shows the way back and on there
 */

/** The ready-made pieces for everyone but the children, who plant animals. */
export const PIECES = [
  { name: 'Block', rows: ['##', '##'] }, { name: 'Blinker', rows: ['###'] },
  { name: 'Glider', rows: ['.#.', '..#', '###'] }, { name: 'Toad', rows: ['.###', '###.'] },
  { name: 'Spaceship', rows: ['.#..#', '#....', '#...#', '####.'] }, { name: 'R-pentomino', rows: ['.##', '##.', '.#.'] },
];
/** Those that need more room come with the bigger boards. */
export const LARGE_PIECES = [
  { name: 'Beacon', rows: ['##..', '##..', '..##', '..##'] },
  { name: 'Acorn', rows: ['.#.....', '...#...', '##..###'] },
  { name: 'Big spaceship', rows: ['...##..', '.#....#', '#......', '#.....#', '######.'] },
  { name: 'Pulsar', rows: ['..###...###..', '.............', '#....#.#....#', '#....#.#....#', '#....#.#....#', '..###...###..', '.............',
    '..###...###..', '#....#.#....#', '#....#.#....#', '#....#.#....#', '.............', '..###...###..'] },
  { name: 'Glider gun', rows: ['........................#...........', '......................#.#...........', '............##......##............##', '...........#...#....##............##',
    '##........#.....#...##..............', '##........#...#.##....#.#...........', '..........#.....#.......#...........', '...........#...#....................', '............##......................'] },
];
const OWN_UNITS = 6, OWN_WIDEST = 40;
/** The squares of a drawing as a piece, without the empty rows and columns around them. @param {ArrayLike<number>} cells @returns {string[] | null} null when it is empty or too large */
export function unitOf(cells) {
  const n = Math.sqrt(cells.length);
  let left = n, right = -1, top = n, bottom = -1;
  for (let i = 0; i < cells.length; i++) if (cells[i]) { const x = i % n, y = Math.floor(i / n); left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = y; }
  if (right < 0 || right - left >= OWN_WIDEST || bottom - top >= OWN_WIDEST) return null;
  return Array.from({ length: bottom - top + 1 }, (_, y) => Array.from({ length: right - left + 1 }, (__, x) => (cells[(top + y) * n + left + x] ? '#' : '.')).join(''));
}
/** @param {string} text @param {Record<string, string | number>} [values] */
const english = (text, values = {}) => text.replace(/\{(\w+)\}/g, (_, key) => String(values[key] ?? ''));
/** @param {string} tag @param {string} name @param {(Node | string)[]} [kids] */
const make = (tag, name, kids = []) => { const n = document.createElement(tag); if (name) n.className = name; n.append(...kids); return n; };

/** @param {number} week @param {number} [mark] @param {Unit[]} [units] @returns {SharedState} */
export const freshWorld = (week, mark = 0, units = []) => ({ week, step: 0, mode: 'draw', land: new Uint8Array(64), mine: weekStart(week), his: new Uint8Array(64), small: new Uint8Array(64), big: new Uint8Array(256),
  foe: newFoe(pipSeed(week), mark), board: null, gen: 0, bar: 0, alive: 0, guess: null, survived: false, won: false, rounds: { you: 0, pip: 0 }, units });

/** @param {SharedOptions} options @returns {{ el: HTMLElement, stop: () => void }} */
export function sharedWorld({ view, larger = false, t = english, you, color = 1, calm = false, state = null, onState = () => {}, onMatch = () => {}, menu = () => [], announce, bar }) {
  const kids = view === 'kids', slow = larger, thisWeek = weekOf(Date.now());
  let w = state || freshWorld(thisWeek);
  let timer = 0, thinking = 0, growing = 0, at = 0, framed = false;
  /** @type {import('./world-rules.js').Field | null} */
  let running = null;
  let shownPart = 1; // how much of Pip's drawing is on the board while he draws
  /** @type {readonly number[]} where a piece would land */
  let ghost = [];
  /** @type {Unit | null} the piece in the hand */
  let chosen = null;
  let barred = ''; // what the page's bar shows now
  let pressed = false; // the way on was pressed in the page's own bar
  let turns = 0; // how often the pieces were turned

  const root = make('section', 'shared-world');
  root.dataset.view = view;
  root.classList.toggle('sw-larger', larger);
  if (you) root.style.setProperty('--sw-you', you);
  root.setAttribute('aria-label', t('One shared world'));
  const ladder = make('ol', 'sw-ladder'), score = make('p', 'sw-rounds');
  const canvas = /** @type {HTMLCanvasElement} */ (make('canvas', 'sw-board')), g = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d'));
  const key = make('p', 'sw-key'), square = make('p', 'sw-said'), news = make('p', 'sw-said'), side = make('div', 'sw-side');
  square.setAttribute('aria-live', 'polite');
  news.setAttribute('role', 'status');
  canvas.tabIndex = 0;
  canvas.setAttribute('role', 'application');
  const past = stepsBack(() => w.mine, (cells) => { w.mine.set(cells); paint(); ready(); });
  /** Only free ground can be drawn on: the old world stays as it is. @param {number} i @param {boolean} on */
  const put = (i, on) => { if (!w.land[i]) w.mine[i] = on ? 1 : 0; };
  const hand = boardHand(canvas, { size: () => size(), open: () => w.mode === 'draw', alive: (i) => !!w.mine[i], put: (i, on) => { put(i, on); paint(); ready(); },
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
  const start = () => { const drawn = together(w.mine, w.his, color); return w.land.map((v, i) => v || drawn[i]); };
  /** Pip's squares come one after the other, in no particular order. */
  const shown = () => w.board || (w.mode === 'think' ? start().map((v, i) => (w.his[i] && ((i * 7919) % 1009) / 1009 >= shownPart ? 0 : v)) : start());

  // ---------- the board ----------
  function paint() {
    const css = canvas.clientWidth || 320, px = Math.round(css * Math.min(2, window.devicePixelRatio || 1)), b = shown(), n = Math.sqrt(b.length), { zoom, x: vx, y: vy } = hand.view, c = (px / n) * zoom;
    if (canvas.width !== px) canvas.width = canvas.height = px;
    const look = getComputedStyle(root), of = (/** @type {string} */ v) => look.getPropertyValue(v).trim();
    const mine = of('--sw-you'), his = of('--sw-pip'), soil = of('--sw-soil'), gap = c > 9 ? Math.max(1, c * 0.08) : 0;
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
        g.fillStyle = !v ? soil : v === PIP_CELL ? his : mine;
        g.fillRect(x + gap / 2, y + gap / 2, c - gap, c - gap);
        if (v === PIP_CELL) { // Pip's squares have his eyes, so nobody needs the colours
          g.fillStyle = '#14173A';
          g.fillRect(x + c * 0.28, y + c * 0.32, c * 0.14, c * 0.22); g.fillRect(x + c * 0.58, y + c * 0.32, c * 0.14, c * 0.22);
        }
      }
    } else for (const [colour, his_] of /** @type {[string, boolean][]} */ ([[mine, false], [his, true]])) { // small squares, one path for each side
      g.fillStyle = colour; g.beginPath();
      for (let i = 0; i < b.length; i++) if (b[i] && (b[i] === PIP_CELL) === his_) {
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
    if (framed && w.mode === 'draw') mark(at);
    counts(b);
  }
  /** @param {Uint8Array} b */
  function counts(b) {
    const his = held(b, PIP_CELL), alive = b.reduce((sum, v) => sum + (v ? 1 : 0), 0);
    const part = (/** @type {string} */ cls, /** @type {string} */ label, /** @type {number} */ n) => make('span', cls, [make('i', ''), make('span', '', [label]), make('b', '', [num(n)])]);
    const list = [part('sw-mine', t('You'), alive - his)];
    if (his) list.push(part('sw-his', 'Pip', his));
    list.push(make('span', 'sw-when', [w.mode === 'watch' ? (kids ? t('Day {a} of {b}', { a: num(w.gen), b: num(total()) }) : t('Generation {a} of {b}', { a: num(w.gen), b: num(total()) })) : `${size()} × ${size()}`]));
    key.replaceChildren(...list);
    const life = side.querySelector('.sw-life');
    if (life) lifeline(/** @type {HTMLElement} */ (life), alive);
  }
  /** How much is alive, and the line it has to reach. @param {HTMLElement} box @param {number} alive */
  function lifeline(box, alive) {
    const most = w.bar * 2;
    box.style.setProperty('--sw-now', `${Math.min(100, (alive / most) * 100)}%`);
    box.classList.toggle('is-enough', alive >= w.bar);
    box.replaceChildren(make('i', ''), make('span', '', [t('{a} alive, {b} needed', { a: num(alive), b: num(w.bar) })]));
  }
  canvas.addEventListener('keydown', (e) => {
    if (w.mode !== 'draw' || e.altKey) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); past.undo(); return; }
    if (e.ctrlKey || e.metaKey) return;
    const n = size(), move = /** @type {Record<string, [number, number]>} */ ({ ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] })[e.key];
    settle();
    if (move) { at = ((Math.floor(at / n) + move[1] + n) % n) * n + (at % n + move[0] + n) % n; hand.reveal(at); if (chosen) ghost = pieceSquares(turnedRows(chosen.rows), at, n); }
    else if (e.key === ' ' || e.key === 'Enter') { if (chosen) drop(turnedRows(chosen.rows), at); else { past.remember(); put(at, !w.mine[at]); ready(); } }
    else if (e.key === '+' || e.key === '=') { hand.zoomBy(1.5); hand.reveal(at); } else if (e.key === '-') hand.zoomBy(1 / 1.5); else if (e.key === '0') hand.fit();
    else return;
    e.preventDefault();
    paint();
    square.textContent = `${t('Row {r}, column {c}', { r: Math.floor(at / n) + 1, c: (at % n) + 1 })}, ${w.mine[at] || w.land[at] ? t('alive') : t('empty')}`;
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
  /** Runs the world on the board to its end. A long life shows several generations at once, so no run takes much over ten seconds. */
  function run() {
    pause();
    const each = Math.max(1, Math.ceil(total() / 200)), pace = total() > 24 ? (slow ? 70 : 40) : slow ? 420 : kids ? 260 : 180;
    timer = window.setInterval(() => { ahead(each); }, pace);
  }
  /** @param {number} generations */
  function ahead(generations) {
    if (!running) { running = field(start(), color); running.run(w.gen); }
    running.run(Math.min(generations, total() - running.gen));
    w.gen = running.gen; w.board = running.board();
    if (w.gen >= total()) ended(); else paint();
  }
  function ended() {
    pause();
    const guess = /** @type {Guess} */ (w.guess);
    w.alive = /** @type {import('./world-rules.js').Field} */ (running).count(); running = null;
    w.survived = w.alive >= w.bar;
    w.won = (guess === 'lives') === w.survived;
    if (w.won) w.rounds.you++; else w.rounds.pip++;
    w.mode = 'result';
    if (w.step === MATCH_STEP) { const begun = start(); onMatch({ small: w.small, big: w.big, foe: w.foe, guess, run: createWorld(begun).finish(), start: begun, won: w.won }); }
    show();
    say([...side.querySelectorAll('h3, .sw-verdict')].map((n) => n.textContent).join('. '));
  }
  /** Pip draws, and while he does, the bar is measured. */
  function think() {
    past.forget(); settle();
    w.his = pipDraws(w.mine, size(), w.foe.seed + w.step, w.land);
    if (w.step === 0) { w.small = w.mine.slice(); w.foe.small = w.his.slice(); }
    if (w.step === 1) { w.big = w.mine.slice(); w.foe.big = w.his.slice(); }
    w.mode = 'think'; shownPart = calm ? 1 : 0;
    const measure = measureBar(start(), total()), from = performance.now(), least = calm ? 0 : slow ? 1600 : 900;
    /** @type {number | null} */
    let found = null;
    const work = () => {
      const busy = shownPart < 1 ? 12 : 30, until = performance.now() + busy; // once his squares stand still, the page has less to draw
      while (found === null && performance.now() < until) { const now = measure.next(); if (now.done) found = now.value; }
      const gone = performance.now() - from;
      if (found !== null && gone >= least) { thinking = 0; shownPart = 1; w.bar = found; w.mode = 'guess'; show(); return; }
      if (shownPart < 1) { shownPart = Math.min(1, gone / least); paint(); }
      thinking = window.setTimeout(work, shownPart < 1 ? 16 : 0);
    };
    show();
    thinking = window.setTimeout(work, 0);
  }
  /** Back to the drawing. Pip lets go of his. */
  function back() { stopThinking(); w.mode = 'draw'; w.board = null; w.his = new Uint8Array(size() ** 2); at = 0; show(); }
  function prophesy(/** @type {Guess} */ guess) {
    w.guess = guess;
    w.foe.guess = guess === 'lives' ? 'dies' : 'lives'; // Pip takes the other side, so somebody always wins
    w.gen = 0; w.board = start(); w.mode = 'watch'; running = null;
    if (calm) { ahead(total()); return; }
    run();
    show();
  }
  /** The next board, whoever won. A world that died out leaves it empty. */
  function bigger() {
    const old = /** @type {Uint8Array} */ (w.board);
    w.land = w.survived ? grownBoard(old) : new Uint8Array(old.length * 4);
    w.step++; w.mode = 'draw'; w.board = null; w.gen = 0; w.guess = null;
    w.mine = new Uint8Array(size() ** 2); w.his = new Uint8Array(size() ** 2);
    at = (size() / 2) * size() + size() / 2; past.forget();
    show(); unfold();
  }
  function again(/** @type {number} */ week) { pause(); stopThinking(); settle(); running = null; w = freshWorld(week, w.foe.mark + 1, w.units); at = 0; past.forget(); show(); }

  /** Puts a piece where it was dropped. @param {readonly string[]} rows @param {number} spot */
  function drop(rows, spot) {
    past.remember();
    for (const i of pieceSquares(rows, spot, size())) put(i, true);
    at = spot; paint(); ready();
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
    if (w.mode === 'result') return { back: null, next: w.step < LAST_STEP ? { label: t('Grow the world'), ready: true, press: bigger } : { label: t('New game'), ready: true, press: () => again(w.week) } };
    return { back: w.mode === 'guess' ? back : null, next: null };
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
  function unitsNow() {
    /** @type {Unit[]} */
    const animals = kids ? [0, 3, 5, 8, 6, 10].map((k) => animalOf(w.week + k)) : [];
    return /** @type {Unit[]} */ ([...w.units, ...animals, ...PIECES, ...LARGE_PIECES]).filter((u) => u.rows.length <= size() && u.rows[0].length <= size());
  }
  function markChosen() {
    for (const b of side.querySelectorAll('.sw-shapes .btn')) b.setAttribute('aria-pressed', String(!!chosen && /** @type {HTMLElement} */ (b).dataset.unit === chosen.name + (chosen.n || '')));
  }
  /** The units: tap one and then the board, or drag it there. */
  function tray() {
    const box = make('div', 'sw-shapes');
    box.setAttribute('role', 'group'); box.setAttribute('aria-label', t('Units'));
    const lay = () => {
      box.replaceChildren(...unitsNow().map((u) => {
        const b = button(labelOf(u), () => {
          if (chosen === u) { tools.pick('pencil'); return; }
          tools.pick('piece'); // lets go of the pencil, and of the piece before
          chosen = u; markChosen();
        }, '', [picture(turnedRows(u.rows))]);
        b.dataset.unit = u.name + (u.n || '');
        carryPiece(b, { rows: () => turnedRows(u.rows), square: () => (canvas.clientWidth / size()) * hand.view.zoom, over: (e) => hand.squareAt(e), drop: (i) => drop(turnedRows(u.rows), i),
          show: (i) => { ghost = i < 0 ? [] : pieceSquares(turnedRows(u.rows), i, size()); paint(); }, ink: () => getComputedStyle(root).getPropertyValue('--sw-you').trim() });
        return b;
      }));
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
  function panel() {
    const lives = kids ? t('It stays awake') : t('Life continues'), dies = kids ? t('It falls asleep') : t('Life dies out');
    if (w.mode === 'draw') {
      const units = tray(), old = w.land.some(Boolean);
      return [make('h3', '', [w.step ? t('The board grew. Draw again') : t('Draw on the small square')]),
        text(!w.step ? t('This week everyone gets the same start, at every age. Tap squares to change it.')
          : old ? t('Your world survived and waits in the middle. Draw around it.') : t('That world died out, so the new land is empty. Draw a new one.')),
        units.box, make('div', 'sw-hint', [text(t('Tap a unit, then the board. You can also drag it.'), 'sw-small'), units.turn]),
        row(button(t('Random'), () => { past.remember(); for (let i = 0; i < w.mine.length; i++) put(i, Math.random() < (w.step ? 0.22 : 0.32)); paint(); ready(); }),
          button(t('Clear'), () => { past.remember(); w.mine.fill(0); paint(); ready(); }), units.keep),
        ...steps()];
    }
    if (w.mode === 'think') return [make('h3', '', [t('Pip is drawing…')])];
    const line = make('div', 'sw-life');
    if (w.mode === 'guess') return [make('h3', '', [kids ? t('What will happen?') : t('Will life survive?')]),
      text(kids ? t('Your world stays awake if at least {a} squares are awake after {b} days.', { a: num(w.bar), b: num(total()) }) : t('Life survives if at least {a} squares are alive after {b} generations.', { a: num(w.bar), b: num(total()) })),
      line, make('div', 'sw-two', [button(lives, () => prophesy('lives'), 'sw-choice'), button(dies, () => prophesy('dies'), 'sw-choice')]),
      text(t('Pip takes the other side. Whoever is right wins the round.'), 'sw-small'), ...steps()];
    if (w.mode === 'watch') {
      const hold = button(timer ? t('Pause') : t('Play'), () => { if (timer) pause(); else run(); show(); });
      return [make('h3', '', [t('Watching it play out')]), make('p', 'sw-whole', [make('span', '', [t('You')]), make('b', '', [w.guess === 'lives' ? lives : dies])]), line,
        row(hold, button(t('Skip to the end'), () => ahead(total())))];
    }
    const last = w.step === LAST_STEP, { you: a, pip: b } = w.rounds;
    const verdict = text(w.survived ? (kids ? t('It stays awake') : t('Life continues')) : kids ? t('It falls asleep') : t('Life dies out'), 'sw-verdict');
    const whole = last && !kids ? [make('p', 'sw-whole', [make('span', '', [t('Planet')]), make('span', '', [t('You')]), make('b', '', [`${a} : ${b}`]), make('span', '', ['Pip'])])] : [];
    return [make('h3', w.won ? 'sw-yes' : 'sw-no', [kids ? (w.won ? t('You guessed it!') : t('What a surprise!')) : w.won ? t('You won the round') : t('Pip won the round')]), verdict, line, ...whole, ...steps()];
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
      text(t('You draw, then Pip draws. Then you say whether life survives.')), text(t('Pip takes the other side. Whoever is right wins the round.')),
      text(t('Then the board becomes twice as wide, up to the Planet. If life survived, your world stays in the middle. If not, the next board starts empty.')),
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
    // The pressed button goes away with its step, so the keyboard goes to the new heading.
    const kept = side.contains(document.activeElement) || pressed;
    pressed = false;
    ladder.setAttribute('aria-label', t('One shared world'));
    ladder.replaceChildren(...STEPS.map((s, i) => {
      const li = make('li', i < w.step ? 'past' : i === w.step ? 'now' : '', [make('i', ''), make('b', '', [t(s.name)])]);
      if (i === w.step) li.setAttribute('aria-current', 'step');
      return li;
    }));
    score.hidden = kids; // children play without points
    score.replaceChildren(make('span', '', [t('You')]), make('b', '', [String(w.rounds.you)]), make('b', '', [String(w.rounds.pip)]), make('span', '', ['Pip']));
    score.setAttribute('aria-label', `${t('You')}: ${w.rounds.you}. Pip: ${w.rounds.pip}.`); score.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', t('{n} by {n} drawing board', { n: size() }));
    canvas.classList.toggle('is-drawing', w.mode === 'draw');
    root.dataset.mode = w.mode;
    tools.el.hidden = w.mode !== 'draw';
    if (w.mode !== 'draw' && chosen) tools.pick('pencil');
    tools.large(size() > 8);
    settle(); hand.view.zoom = 1; hand.view.x = hand.view.y = 0; ghost = [];
    barred = '';
    side.replaceChildren(...panel());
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
  return { el: root, stop: () => { pause(); stopThinking(); cancelAnimationFrame(growing); growing = 0; resized.disconnect(); if (sheet.open) sheet.close(); } };
}
