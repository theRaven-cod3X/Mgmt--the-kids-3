// The one shared world on the page: draw the Seed and the Patch, guess what happens in the Meadow against Pip, then
// grow the world to the Island, the Continent and the Planet. Children, teenagers and adults all get this same
// game, with the words and the pace that suit them. The rules are in world-rules.js, life.js and duel.js.
//
// The page that shows it gives the words (`t`) and may offer a search or ask for the finished match. Here nothing is
// kept and nothing is sent. Copied as it is into playground/ (scripts/shared-world.mjs).
import { boardHand, carryPiece, pieceArt, pieceSquares, stepsBack, toolButton, toolRow, turned } from './board-tools.js';
import { createWorld, step } from './life.js';
import { PIP_CELL, held, matchResult, newFoe, pipDraws, pipProphecy, placeMatch } from './duel.js';
import { LAST_STEP, LONGER, MATCH_STEP, STEPS, animalOf, drawingsOf, grownBoard, oldWorld, pipSeed, stampRows, tryNumber, weekOf, weekPuzzle, weekStart } from './world-rules.js';
/** @typedef {'kids' | 'teens' | 'adults'} View */
/** @typedef {import('./duel.js').Foe} Foe */
/** @typedef {import('./duel.js').Guess} Guess */
/** @typedef {import('./duel.js').Match} Match */
/** @typedef {import('./life.js').World} World */
/** @typedef {{ small: Uint8Array, big: Uint8Array, foe: Foe, guess: Guess, run: World, match: Match }} Finished a finished match, handed to the page */
/**
 * Where a player is in the shared world. The page may hold on to it and show the same world again.
 * @typedef {object} SharedState
 * @property {number} week
 * @property {number} step
 * @property {'draw' | 'guess' | 'watch' | 'result' | 'bags' | 'search' | 'grown'} mode
 * @property {Uint8Array} small
 * @property {Uint8Array} big
 * @property {Foe} foe
 * @property {Uint8Array | null} board the world now, once the drawings have met
 * @property {Uint8Array} old the world as it ended in the step before
 * @property {number} gen
 * @property {number} total how many generations this run has
 * @property {number} lived how long the world lived in its last step
 * @property {Guess | null} guess
 * @property {World | null} end
 * @property {Match | null} match
 * @property {number[]} bags the numbers on offer
 * @property {number} bag
 * @property {boolean} ok did the grown world last?
 * @property {number} tries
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
 * @property {(puzzle: import('./world-rules.js').Puzzle, tried: (count: number) => void, found: (number: number) => void, failed: () => void) => () => void} [search] looks for a number away from the page and gives back how to stop
 * @property {(message: string) => void} [announce]
 * @property {(way: { back: (() => void) | null, next: { label: string, ready: boolean, press: () => void } | null }) => void} [bar] a page with a bar of its own shows the way back and on there
 */

/** The ready-made pieces for everyone but the children, who plant animals. */
export const PIECES = [
  { name: 'Block', rows: ['##', '##'] }, { name: 'Blinker', rows: ['###'] },
  { name: 'Glider', rows: ['.#.', '..#', '###'] }, { name: 'Toad', rows: ['.###', '###.'] },
  { name: 'Spaceship', rows: ['.#..#', '#....', '#...#', '####.'] }, { name: 'R-pentomino', rows: ['.##', '##.', '.#.'] },
];
/** @param {string} text @param {Record<string, string | number>} [values] */
const english = (text, values = {}) => text.replace(/\{(\w+)\}/g, (_, key) => String(values[key] ?? ''));
/** @param {string} tag @param {string} name @param {(Node | string)[]} [kids] */
const make = (tag, name, kids = []) => { const n = document.createElement(tag); if (name) n.className = name; n.append(...kids); return n; };

/** @param {number} week @param {number} [mark] @returns {SharedState} */
export const freshWorld = (week, mark = 0) => ({ week, step: 0, mode: 'draw', small: weekStart(week), big: new Uint8Array(256), foe: newFoe(pipSeed(week), mark),
  board: null, old: new Uint8Array(0), gen: 0, total: 0, lived: 0, guess: null, end: null, match: null, bags: [0, 1, 2], bag: 0, ok: false, tries: 0 });

/** @param {SharedOptions} options @returns {{ el: HTMLElement, stop: () => void }} */
export function sharedWorld({ view, larger = false, t = english, you, color = 1, calm = false, state = null, onState = () => {}, onMatch = () => {}, search, announce, bar }) {
  const kids = view === 'kids', slow = larger, thisWeek = weekOf(Date.now());
  let w = state || freshWorld(thisWeek);
  let timer = 0, at = 0, framed = false;
  /** @type {(() => void) | null} */
  let quit = null;
  /** @type {readonly number[]} where a piece would land */
  let ghost = [];
  let barred = ''; // what the page's bar shows now
  let pressed = false; // the way on was pressed in the page's own bar
  let turns = 0; // how often the pieces were turned

  const root = make('section', 'shared-world');
  root.dataset.view = view;
  root.classList.toggle('sw-larger', larger);
  if (you) root.style.setProperty('--sw-you', you);
  const title = make('h2', 'sw-title', [t('One shared world')]), about = make('p', 'sw-about');
  const ladder = make('ol', 'sw-ladder');
  const canvas = /** @type {HTMLCanvasElement} */ (make('canvas', 'sw-board')), g = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d'));
  const key = make('p', 'sw-key'), square = make('p', 'sw-said'), news = make('p', 'sw-said'), side = make('div', 'sw-side');
  square.setAttribute('aria-live', 'polite');
  news.setAttribute('role', 'status');
  canvas.tabIndex = 0;
  canvas.setAttribute('role', 'application');
  const past = stepsBack(() => drawing(), (cells) => { drawing().set(cells); paint(); ready(); });
  const hand = boardHand(canvas, { size: () => size(), open: () => w.mode === 'draw', alive: (i) => !!drawing()[i], put: (i, on) => { drawing()[i] = on ? 1 : 0; paint(); ready(); },
    redraw: () => paint(), remember: () => past.remember(), takeBack: () => { past.undo(); }, touched: (i) => { at = i; } });
  const tools = toolRow({ t, take: (tool) => hand.take(tool), undo: () => { past.undo(); }, zoom: (times) => hand.zoomBy(times), fit: () => hand.fit() });
  const desk = make('div', 'sw-desk', [make('div', 'sw-frame', [canvas]), key, tools.el, square, news]);
  const calendar = make('div', 'sw-calendar'), play = make('div', 'sw-play', [desk, side]);
  root.append(title, ladder, play, calendar, about); // the board as near the top as it can be

  const say = (/** @type {string} */ text) => { if (announce) announce(text); else news.textContent = text; };
  const num = (/** @type {number} */ n) => n.toLocaleString(document.documentElement.lang || 'en', { numberingSystem: 'latn' });
  const size = () => STEPS[w.step].size, drawing = () => (w.step ? w.big : w.small);
  const name = () => t(STEPS[w.step].name);
  const shown = () => w.board || drawing().map((v) => (v ? color : 0));

  // ---------- the board ----------
  function paint() {
    const css = canvas.clientWidth || 320, px = Math.round(css * Math.min(2, window.devicePixelRatio || 1)), b = shown(), n = Math.sqrt(b.length), { zoom, x: vx, y: vy } = hand.view, c = (px / n) * zoom;
    if (canvas.width !== px) canvas.width = canvas.height = px;
    const look = getComputedStyle(root), of = (/** @type {string} */ v) => look.getPropertyValue(v).trim();
    const mine = of('--sw-you'), his = of('--sw-pip'), soil = of('--sw-soil'), gap = c > 9 ? Math.max(1, c * 0.08) : 0;
    g.fillStyle = of('--sw-well'); g.fillRect(0, 0, px, px);
    for (let i = 0; i < b.length; i++) {
      if (!b[i] && !gap) continue;
      const x = (i % n - vx) * c, y = (Math.floor(i / n) - vy) * c, s = Math.max(c - gap, 1);
      if (x <= -c || y <= -c || x >= px || y >= px) continue;
      g.fillStyle = !b[i] ? soil : b[i] === PIP_CELL ? his : mine;
      g.fillRect(x + gap / 2, y + gap / 2, s, s);
      if (b[i] === PIP_CELL && c > 9) { // Pip's squares have his eyes, so nobody needs the colours
        g.fillStyle = '#14173A';
        g.fillRect(x + c * 0.28, y + c * 0.32, c * 0.14, c * 0.22); g.fillRect(x + c * 0.58, y + c * 0.32, c * 0.14, c * 0.22);
      }
    }
    g.lineWidth = Math.max(3, px / 140); g.strokeStyle = '#FFFFFF';
    const mark = (/** @type {number} */ i) => g.strokeRect((i % n - vx) * c + 2, (Math.floor(i / n) - vy) * c + 2, c - 4, c - 4);
    for (const i of ghost) mark(i);
    if (framed && w.mode === 'draw') mark(at);
    counts();
  }
  function counts() {
    const b = shown(), his = held(b, PIP_CELL), alive = b.reduce((sum, v) => sum + (v ? 1 : 0), 0);
    const part = (/** @type {string} */ cls, /** @type {string} */ label, /** @type {number} */ n) => make('span', cls, [make('i', ''), make('span', '', [label]), make('b', '', [num(n)])]);
    const limit = w.step === MATCH_STEP ? STEPS[MATCH_STEP].gens : w.total; // never how long this world will really last
    const list = [part('sw-mine', t('You'), alive - his)];
    if (his) list.push(part('sw-his', 'Pip', his));
    list.push(make('span', 'sw-when', [w.mode === 'watch' ? (kids ? t('Day {a} of {b}', { a: num(w.gen), b: num(limit) }) : t('Generation {a} of {b}', { a: num(w.gen), b: num(limit) })) : `${size()} × ${size()}`]));
    key.replaceChildren(...list);
  }
  canvas.addEventListener('keydown', (e) => {
    if (w.mode !== 'draw' || e.altKey) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); past.undo(); return; }
    if (e.ctrlKey || e.metaKey) return;
    const n = size(), move = /** @type {Record<string, [number, number]>} */ ({ ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] })[e.key];
    if (move) { at = ((Math.floor(at / n) + move[1] + n) % n) * n + (at % n + move[0] + n) % n; hand.reveal(at); }
    else if (e.key === ' ' || e.key === 'Enter') { past.remember(); drawing()[at] = drawing()[at] ? 0 : 1; ready(); }
    else if (e.key === '+' || e.key === '=') { hand.zoomBy(1.5); hand.reveal(at); } else if (e.key === '-') hand.zoomBy(1 / 1.5); else if (e.key === '0') hand.fit();
    else return;
    e.preventDefault();
    paint();
    square.textContent = `${t('Row {r}, column {c}', { r: Math.floor(at / n) + 1, c: (at % n) + 1 })}, ${drawing()[at] ? t('alive') : t('empty')}`;
  });
  canvas.addEventListener('focus', () => { framed = canvas.matches(':focus-visible'); paint(); });
  canvas.addEventListener('blur', () => { framed = false; paint(); });
  const resized = new ResizeObserver(() => paint());
  resized.observe(canvas);

  // ---------- playing ----------
  const pause = () => { clearInterval(timer); timer = 0; };
  /** Runs the world on the board to its end. A long life shows several generations at once, so no run takes over ten seconds. */
  function run() {
    pause();
    const each = Math.max(1, Math.ceil(w.total / 200)), pace = w.total > 24 ? (slow ? 70 : 40) : slow ? 330 : kids ? 190 : 120;
    timer = window.setInterval(() => { ahead(each); }, pace);
  }
  /** @param {number} generations */
  function ahead(generations) {
    if (w.step === LAST_STEP && generations > 1000) return ended(); // the Planet's end is known from the try itself
    for (let i = 0; i < generations && w.gen < w.total; i++) { w.board = step(/** @type {Uint8Array} */ (w.board), size()); w.gen++; }
    if (w.gen >= w.total) ended(); else paint();
  }
  function ended() {
    pause();
    w.gen = w.total;
    if (w.step === MATCH_STEP) {
      const end = /** @type {World} */ (w.end), guess = /** @type {Guess} */ (w.guess);
      w.board = end.board; w.lived = end.gen;
      w.match = matchResult(end, guess, /** @type {Guess} */ (w.foe.guess), color, held([...w.small, ...w.big], 1));
      w.mode = 'result';
      onMatch({ small: w.small, big: w.big, foe: w.foe, guess, run: end, match: w.match });
    } else {
      if (w.end) w.board = w.end.board;
      if (w.ok) w.lived = w.total;
      w.mode = 'grown';
    }
    show();
    say(/** @type {HTMLElement} */ (side.querySelector('h3')).textContent || '');
  }
  function start(/** @type {number} */ total) {
    w.gen = 0; w.total = total; w.mode = 'watch';
    if (calm) { ahead(total); return; }
    run();
    show();
  }
  function drawn() {
    if (w.step === 0) { w.foe.small = pipDraws(w.small, 8, w.foe.seed); w.step = 1; } else {
      w.foe.big = pipDraws(w.big, 16, w.foe.seed);
      w.step = MATCH_STEP;
      w.board = placeMatch(w.small, w.big, w.foe, color);
      w.foe.guess = pipProphecy(w.board); // before the player says anything
      w.mode = 'guess';
    }
    at = 0; past.forget();
    show();
  }
  /** Back to the drawing before. Pip lets go of what he drew after it. */
  function back() {
    if (w.mode === 'guess') { w.mode = 'draw'; w.step = 1; w.board = null; w.foe.big = new Uint8Array(256); w.foe.guess = null; } else { w.step = 0; w.foe.small = new Uint8Array(64); }
    at = 0; past.forget();
    show();
  }
  function prophesy(/** @type {Guess} */ guess) {
    w.guess = guess;
    w.end = createWorld(/** @type {Uint8Array} */ (w.board)).finish();
    start(w.end.gen);
  }
  const puzzle = () => weekPuzzle(w.week, w.step, w.lived, w.old);
  function bigger() {
    w.old = /** @type {Uint8Array} */ (w.board);
    w.step++; w.bags = [0, 1, 2]; w.end = null; w.mode = 'bags';
    w.board = oldWorld(puzzle());
    show();
  }
  function grow(/** @type {number} */ number) {
    const p = puzzle(), answer = tryNumber(p, number);
    w.bag = number; w.ok = answer.ok; w.board = grownBoard(p, number, color);
    // Only the Planet is too big to play square by square to its end; there the finished try fills it in.
    w.end = w.step === LAST_STEP ? /** @type {World} */ ({ board: answer.end.map((v) => (v ? color : 0)) }) : null;
    start(p.target);
  }
  function otherBags() { w.bags = w.bags.map((k) => k + 3); w.mode = 'bags'; w.board = oldWorld(puzzle()); show(); }
  function look() {
    if (!search) return;
    w.tries = 0; w.mode = 'search';
    quit = search(puzzle(), (count) => { w.tries = count; const n = side.querySelector('.sw-tries'); if (n) n.textContent = num(count); },
      (number) => { stopLooking(); grow(number); }, () => { stopLooking(); w.mode = 'bags'; show(); say(t('That did not work. Try again.')); });
    show();
  }
  const stopLooking = () => { quit?.(); quit = null; };
  function again(/** @type {number} */ week) { pause(); stopLooking(); w = freshWorld(week, w.foe.mark + 1); at = 0; past.forget(); show(); }

  /** Puts a piece where it was dropped. @param {readonly string[]} rows @param {number} spot */
  function drop(rows, spot) {
    past.remember();
    for (const i of pieceSquares(rows, spot, size())) drawing()[i] = 1;
    at = spot; paint(); ready();
  }
  /** Puts a shape on the first free place of the drawing. @param {readonly string[]} rows */
  function plant(rows) {
    past.remember();
    const n = size(), d = drawing(), width = rows[0].length, height = rows.length;
    let spot = 0;
    for (let k = 0; k < n * n; k++) {
      const i = (k * 37 + n + 1) % (n * n), x0 = i % n, y0 = Math.floor(i / n);
      if (x0 + width > n || y0 + height > n) continue;
      let free = true;
      for (let y = -1; y <= height; y++) for (let x = -1; x <= width; x++) if (d[((y0 + y + n) % n) * n + (x0 + x + n) % n]) free = false;
      if (free) { spot = i; break; }
    }
    stampRows(d, n, rows, spot % n, Math.floor(spot / n));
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
  const go = (/** @type {string} */ label, /** @type {() => void} */ press) => button(label, press, 'go primary sw-go');
  const row = (/** @type {Node[]} */ ...kinds) => make('div', 'sw-row', kinds);
  /** The way on, always in reach at the bottom of a phone. @param {Node} next @param {boolean} [before] is there a way back? */
  const steps = (next, before = false) => make('div', 'sw-steps', [...(before ? [button(t('Back'), back)] : []), next]);
  const text = (/** @type {string} */ words, cls = '') => make('p', cls, [words]);
  function ready() {
    const can = w.small.some(Boolean), now = `${w.mode} ${w.step} ${can}`;
    if (bar && now !== barred) bar({ back: w.mode === 'guess' || (w.mode === 'draw' && w.step > 0) ? () => { pressed = true; back(); } : null, next: w.mode === 'draw' ? { label: t('Next'), ready: can, press: () => { pressed = true; drawn(); } } : null });
    barred = now;
    const b = /** @type {HTMLButtonElement | null} */ (side.querySelector('.sw-go')); if (b && w.mode === 'draw') b.disabled = !can;
  }
  /** @param {readonly string[]} rows */
  function picture(rows) { const c = pieceArt(rows); c.className = 'sw-shape'; return c; }
  /** The ready-made pieces: tap one, or drag it onto the board. @param {readonly { name: string, rows: readonly string[] }[]} shapes */
  function pieces(shapes) {
    const tray = make('div', 'sw-shapes');
    const lay = () => tray.replaceChildren(...shapes.map((s) => {
      let rows = s.rows;
      for (let k = 0; k < turns % 4; k++) rows = turned(rows);
      const b = button(t(s.name), () => plant(rows), '', [picture(rows)]);
      carryPiece(b, { rows: () => rows, square: () => (canvas.clientWidth / size()) * hand.view.zoom, over: (e) => hand.squareAt(e), drop: (i) => drop(rows, i),
        show: (i) => { ghost = i < 0 ? [] : pieceSquares(rows, i, size()); paint(); }, ink: () => getComputedStyle(root).getPropertyValue('--sw-you').trim() });
      return b;
    }));
    lay();
    return { tray, turn: toolButton('turn', t('Turn the pieces'), () => { turns++; lay(); }) };
  }
  function bagPicture(/** @type {number} */ number) {
    const p = puzzle(), { big } = drawingsOf(p, number), half = p.size / 2;
    return picture(Array.from({ length: 16 }, (_, y) => Array.from({ length: 16 }, (_, x) => (big[y * half + x] ? '#' : '.')).join('')));
  }
  function panel() {
    const living = kids ? t('It stays awake') : t('Life continues'), dying = kids ? t('It falls asleep') : t('Life dies out');
    if (w.mode === 'draw') {
      const shapes = pieces(kids ? [0, 3, 5, 8, 6, 10].map((k) => animalOf(w.week + k)) : PIECES);
      return [make('h3', '', [w.step ? t('Now the bigger square') : t('Draw on the small square')]),
        text(w.step ? t('Your first drawing waits beside it. Pip adds orange squares of his own, never more than you.')
          : t('This week everyone gets the same start, at every age. Tap squares to change it.')),
        shapes.tray, make('div', 'sw-hint', [text(t('Hold and drag to draw. Drag a piece onto the board, or tap it.'), 'sw-small'), shapes.turn]),
        row(button(t('Random'), () => { past.remember(); const d = drawing(); for (let i = 0; i < d.length; i++) d[i] = Math.random() < (w.step ? 0.22 : 0.32) ? 1 : 0; paint(); ready(); }),
          button(t('Clear'), () => { past.remember(); drawing().fill(0); paint(); ready(); })),
        ...(bar ? [] : [steps(go(t('Next'), drawn), w.step > 0)])];
    }
    if (w.mode === 'guess') return [make('h3', '', [t('What will happen?')]),
      text(kids ? t('Pip’s orange squares joined yours. Will anything still be awake after {n} days?', { n: 24 }) : t('Pip’s orange squares joined yours. Will anything be alive after {n} generations?', { n: 24 })),
      make('div', 'sw-two', [button(living, () => prophesy('lives'), 'sw-choice'), button(dying, () => prophesy('dies'), 'sw-choice')]),
      text(t('Pip has already made his guess.'), 'sw-small'), ...(bar ? [] : [row(button(t('Back'), back))])];
    if (w.mode === 'watch') {
      const hold = button(timer ? t('Pause') : t('Play'), () => { if (timer) pause(); else run(); show(); });
      return [make('h3', '', [w.step === MATCH_STEP ? t('Watching it play out') : name()]),
        text(w.step === MATCH_STEP ? t('A square lives on with two or three neighbours. An empty one with exactly three comes alive.')
          : kids ? t('What will happen?') : t('It must still be changing after {n} generations.', { n: num(w.total) })),
        row(hold, button(t('Skip to the end'), () => ahead(w.total)))];
    }
    if (w.mode === 'result') {
      const m = /** @type {Match} */ (w.match), alive = !!(/** @type {World} */ (w.end).alive);
      const score = make('div', 'sw-score', /** @type {[string, number][]} */ ([[t('You'), m.you.points], ['Pip', m.pip.points]]).map(([who, n]) => make('div', '', [make('b', '', [String(n)]), make('span', '', [who])])));
      return [make('h3', '', [kids ? (m.you.prophecy ? t('You guessed it!') : t('What a surprise!')) : m.won === null ? t('It’s a draw') : m.won ? t('You won') : t('{ai} won', { ai: 'Pip' })]),
        ...(kids ? [text(alive ? t('Your world is awake after {n} days.', { n: w.lived }) : t('Your world fell asleep. Draw more squares and try again.'))]
          : [text(alive ? t('Life continues') : t('Life dies out')), score,
            text(t('10 points for a right prophecy. 10 shared out by the squares at the end. Up to 5 more for you alone: how much of your own life survived.'), 'sw-small')]),
        alive ? go(t('Grow the world'), bigger) : go(t('Try again'), () => again(w.week))];
    }
    if (w.mode === 'bags') {
      const target = LONGER * w.lived;
      if (w.step === LAST_STEP && !search) return [make('h3', '', [name()]), text(t('The whole planet is too big to grow by hand. Only one bag in thousands lasts that long.')), go(t('New game'), () => again(w.week))];
      return [make('h3', '', [t('Pick a bag of seeds')]),
        text(kids ? t('Which bag keeps your world awake for {n} days? That is nine times as long.', { n: num(target) })
          : t('Your world lived for {a} generations. On the bigger board it must still be changing after nine times as many: {b}.', { a: num(w.lived), b: num(target) })),
        ...(w.step === LAST_STEP ? [] : [make('div', 'sw-bags', w.bags.map((k) => button(t('Bag {n}', { n: k + 1 }), () => grow(k), '', [bagPicture(k)])))]),
        ...(search ? [text(w.step === LAST_STEP ? t('The whole planet is too big to grow by hand. Only one bag in thousands lasts that long.') : '', 'sw-small'), (w.step === LAST_STEP ? go : button)(t('Let this computer look'), look)] : [])].filter((n) => n.textContent);
    }
    if (w.mode === 'search') return [make('h3', '', [t('Let this computer look')]),
      text(t('This computer tries one bag after another until a world lasts {n} generations.', { n: num(puzzle().target) })),
      make('div', 'sw-score', [make('div', '', [make('b', 'sw-tries', [num(w.tries)]), make('span', '', [t('Tried so far')])])]),
      ...(w.step === LAST_STEP ? [text(t('This can take a quarter of an hour or more.'), 'sw-small')] : []),
      button(t('Stop'), () => { stopLooking(); w.mode = 'bags'; show(); }, 'cancel clay')];
    if (w.ok) return [make('h3', '', [kids ? t('It stays awake') : t('Life continues')]),
      text(kids ? t('Your world is awake after {n} days.', { n: num(w.lived) }) : t('Your world is still changing after {n} generations.', { n: num(w.lived) })),
      w.step < LAST_STEP ? go(t('Grow the world'), bigger) : go(t('New game'), () => again(w.week))];
    return [make('h3', '', [t('It went quiet')]), text(t('Now it only repeats itself. Another bag may last longer.')), go(t('Try another bag'), w.step === LAST_STEP && search ? look : otherBags)];
  }
  function week() {
    const line = make('div', 'sw-week', [make('b', '', [t('World {n}', { n: w.week }) + ' · ' + t(animalOf(w.week).name)])]);
    if (w.step === 0 && thisWeek > 1) {
      const turn = (/** @type {number} */ by, /** @type {string} */ sign, /** @type {string} */ label) => {
        const b = button(sign, () => { again(w.week + by); }, 'sw-turn');
        b.setAttribute('aria-label', label); b.dataset.tip = label;
        b.disabled = w.week + by < 1 || w.week + by > thisWeek;
        return b;
      };
      line.prepend(turn(-1, '←', t('An earlier world'))); line.append(turn(1, '→', t('A later world')));
    }
    return line;
  }
  function show() {
    // The pressed button goes away with its step, so the keyboard goes to the new heading.
    const kept = side.contains(document.activeElement) || calendar.contains(document.activeElement) || pressed;
    pressed = false;
    ladder.setAttribute('aria-label', t('One shared world'));
    ladder.replaceChildren(...STEPS.map((s, i) => {
      const li = make('li', i < w.step ? 'past' : i === w.step ? 'now' : '', [make('i', ''), make('b', '', [t(s.name)]), make('small', '', [num(s.gens)])]);
      if (i === w.step) li.setAttribute('aria-current', 'step');
      return li;
    }));
    about.textContent = kids ? t('Each step is twice as wide. The number says how many days a world can live there.') : t('Each step is twice as wide. The number says how many generations a world can live there.');
    canvas.setAttribute('aria-label', t('{n} by {n} drawing board', { n: size() }));
    canvas.classList.toggle('is-drawing', w.mode === 'draw');
    tools.el.hidden = w.mode !== 'draw';
    tools.large(size() > 8);
    hand.view.zoom = 1; hand.view.x = hand.view.y = 0; ghost = [];
    calendar.replaceChildren(week());
    side.replaceChildren(...panel());
    const head = /** @type {HTMLElement} */ (side.querySelector('h3'));
    head.tabIndex = -1;
    if (kept) {
      head.focus({ preventScroll: true });
      if (play.getBoundingClientRect().top < 0) play.scrollIntoView({ block: 'start', behavior: calm ? 'auto' : 'smooth' }); // the next step begins on the board
    }
    ready(); paint(); onState(w);
  }
  if (w.mode === 'search') w.mode = 'bags'; // a search ends with its page
  if (w.mode === 'watch') run();
  show();
  return { el: root, stop: () => { pause(); stopLooking(); resized.disconnect(); } };
}
