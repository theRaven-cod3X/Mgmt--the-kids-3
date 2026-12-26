// A world on the chain, on the lantern game's own screen: the board as the game leaves it, with its ground, its lanterns
// and its stars, and the drawing board for every step on from there. The player and Pip go on against Beep: on the chain
// Pip answers a drawing with half as many squares, and Beep with as many as the two together (../../../mining/hand.go).
// The page around it says what the chain does with the world, and signs. Here nothing is sent.
import { CORNER, HAND, handText, onNew } from './hand.js';
import { boardHand, carryPiece, pieceArt, pieceSquares, stepsBack, toolButton, toolRow, turned } from './rules/board-tools.js';
import { sidesOf } from './lantern-land.js';
import { worldMap } from './world-map.js';
import { PIP_CELL } from './rules/duel.js';
import { BEEP_CELL, STEPS, costOf, patternsOf } from './rules/world-rules.js';
import { GROUND, STARS, codeOf, groundIn, kindsOf, lampsIn } from './rules/world-seed.js';
import { lampOn, soilOn, squaresOn } from './rules/shared-world.js';

/**
 * @typedef {{ number: number, color: number, won: number, stars: number, land: number, rounds: { won: boolean }[] }} Lanterns
 * @typedef {{ title: string, says: string, progress?: { done: number, of: number } | null, press?: { label: string, act: (e: Event) => unknown } | null }} Now what the world waits for, and the one key for it
 * @typedef {object} Kept
 * @property {string} id
 * @property {number} side
 * @property {Lanterns} [lanterns] the game it began with
 * @property {Now} now
 * @property {number} [stage] while the world grows: how many of STAGES are done
 * @property {import('./world-map.js').WorldMap | null} [map] where the world lies, once the chain has given it its place
 * @property {{ side: number, squares: number, grow: (drawing: string) => unknown } | null} [next] the wider board to draw on, how many squares there are for it, and what to do with the drawing
 * @typedef {object} Looks how the board looks now, as the wallet's program tells it
 * @property {number} side
 * @property {string} [now] whose each square is, one digit each
 * @property {string} [points] a wider board, as 512 by 512 points
 * @property {string} [pips] the same for Pip's squares, and for Beep's
 * @property {string} [beeps]
 * @property {number[]} [held] how many squares of it the player, Pip and Beep hold
 * @property {string} [corner] the last squares of a wider board, where the next drawing begins
 * @property {string} [land] where life has been in the game
 * @property {string} [lamps] whose life lit each lantern
 */
/** What the boards after the game are called, by their side. Each step is opened by a transaction, mined by a computer and checked by all
 * validators. */
export const WIDE = Object.freeze(/** @type {[number, string][]} */ ([[256, 'Islands'], [512, 'Continent'], [1024, 'Continents'], [2048, 'Pangea'], [4096, 'Ocean'], [8192, 'Half a planet'], [16384, 'Planet']]));
const STAGES = ['Opened', 'Mined', 'Checked by the validators'];
const POINTS = 512, FIELD = HAND * HAND;
/** @param {string} tag @param {string} name @param {(Node | string)[]} [kids] */
const make = (tag, name, kids = []) => { const n = document.createElement(tag); if (name) n.className = name; n.append(...kids); return n; };
const bytes = (/** @type {string} */ text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

/** @param {{ you: string, t: import('./rules/board-tools.js').Say, calm?: boolean, fresh: () => void }} options "fresh" begins a new game */
export function keptWorld({ you, t, calm = false, fresh }) {
  /** @type {Kept | null} */
  let kept = null;
  /** @type {Looks | null} */
  let looks = null;
  let drawing = false, mapped = false, said = ''; // on the drawing board, and what the panel says now
  let board = new Uint8Array(0), floor = new Uint8Array(0);
  /** @type {ReturnType<typeof sidesOf> | null} how much lives behind each point of a wide board, and whose it is */
  let points = null;
  let field = new Uint8Array(FIELD), fieldFloor = new Uint8Array(FIELD); // the corner where the old board ends
  let mine = new Uint8Array(FIELD), plot = ''; // the drawing, and which board it is for
  let turns = 0, at = CORNER * HAND + CORNER, framed = false, short = 0;
  /** @type {readonly number[]} */
  let ghost = [];
  /** @type {import('./rules/world-rules.js').Unit | null} */
  let chosen = null;
  const soil = document.createElement('canvas'), fieldSoil = document.createElement('canvas'), dots = document.createElement('canvas');

  const root = make('section', 'shared-world is-kept');
  root.dataset.view = 'teens';
  root.style.setProperty('--sw-you', you);
  root.setAttribute('aria-label', t('One shared world'));
  const ladder = make('ol', 'sw-ladder'), score = make('p', 'sw-rounds'), side = make('div', 'sw-side'), key = make('p', 'sw-key'), ink = make('span', 'sw-ink');
  const canvas = /** @type {HTMLCanvasElement} */ (make('canvas', 'sw-board')), g = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d'));
  const warning = make('p', 'sw-warning'), square = make('p', 'sw-said');
  warning.hidden = true; warning.setAttribute('role', 'status'); square.setAttribute('aria-live', 'polite');
  canvas.tabIndex = 0;

  const num = (/** @type {number} */ n) => n.toLocaleString(document.documentElement.lang || 'en', { numberingSystem: 'latn' });
  const wide = (/** @type {number} */ n) => `${num(n)} × ${num(n)}`;
  const used = () => mine.reduce((sum, v) => sum + v, 0), left = () => (kept?.next?.squares ?? 0) - used();
  const turnedRows = (/** @type {readonly string[]} */ rows) => { for (let k = 0; k < turns % 4; k++) rows = turned(rows); return rows; };
  const css = (/** @type {string} */ name) => getComputedStyle(root).getPropertyValue(name).trim();
  /** @param {string} label @param {(e: Event) => unknown} press @param {string} [cls] @param {Node[]} [before] */
  function button(label, press, cls = '', before = []) {
    const b = /** @type {HTMLButtonElement} */ (make('button', ('btn ' + cls).trim(), [...before, make('span', '', [label])]));
    b.type = 'button';
    b.addEventListener('click', press);
    return b;
  }
  const text = (/** @type {string[]} */ words, cls = '') => make('p', cls, words.flatMap((one, i) => (i ? [' ', one] : [one])));

  // ---------- drawing on the next board ----------
  const past = stepsBack(() => mine, (cells) => { mine.set(cells); paint(); ready(); });
  function note(/** @type {string} */ why) {
    clearTimeout(short);
    warning.textContent = why; warning.hidden = false;
    short = window.setTimeout(() => { ink.classList.remove('is-short'); warning.hidden = true; }, 1800);
  }
  const closedNote = () => note(t('Nobody can draw inside the dashed lines.'));
  function tooFew() { note(t('Not enough squares left. Erase some first.')); ink.classList.add('is-short'); }
  /** @param {number} i @param {boolean} on */
  function put(i, on) { if (on && !onNew(i)) closedNote(); else if (on && !mine[i] && left() < 1) tooFew(); else if (onNew(i)) mine[i] = on ? 1 : 0; }
  const spotsOf = (/** @type {readonly string[]} */ rows, /** @type {number} */ i) => pieceSquares(turnedRows(rows), i, HAND);
  /** @param {readonly string[]} rows @param {number} i */
  function drop(rows, i) {
    const spots = spotsOf(rows, i), more = spots.filter((s) => !mine[s]);
    at = i;
    if (spots.some((s) => !onNew(s))) { closedNote(); return; }
    if (more.length > left()) { tooFew(); return; }
    past.remember();
    for (const s of more) mine[s] = 1;
    paint(); ready();
  }
  const units = () => patternsOf(kept?.lanterns?.won ?? 0).filter((u) => costOf(u.rows) <= (kept?.next?.squares ?? 0));
  function byChance() {
    past.remember(); mine.fill(0);
    const all = units().filter((u) => costOf(u.rows) <= 12);
    for (let look = 0; look < 400 && left() > 2; look++) {
      let { rows } = all[Math.floor(Math.random() * all.length)];
      for (let k = Math.floor(Math.random() * 4); k > 0; k--) rows = turned(rows);
      const spots = pieceSquares(rows, Math.floor(Math.random() * FIELD), HAND);
      if (spots.length <= left() && spots.every((i) => onNew(i) && !mine[i])) for (const i of spots) mine[i] = 1;
    }
    paint(); ready();
  }
  const hand = boardHand(canvas, { size: () => HAND, open: () => drawing, alive: (i) => !!mine[i], put: (i, on) => { put(i, on); paint(); ready(); },
    redraw: () => paint(), remember: () => past.remember(), takeBack: () => { past.undo(); }, touched: (i) => { at = i; },
    stamp: (i) => { if (chosen) drop(chosen.rows, i); }, aim: (i) => { ghost = i < 0 || !chosen ? [] : spotsOf(chosen.rows, i); paint(); } });
  const tools = toolRow({ t, take: (tool) => { chosen = null; ghost = []; hand.take(tool); mark(); }, undo: () => { past.undo(); }, zoom: (times) => hand.zoomBy(times), fit: () => hand.fit() });
  tools.large(true);
  canvas.addEventListener('keydown', (e) => {
    if (!drawing || e.altKey) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); past.undo(); return; }
    if (e.ctrlKey || e.metaKey) return;
    const move = /** @type {Record<string, [number, number]>} */ ({ ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] })[e.key];
    if (move) { at = ((Math.floor(at / HAND) + move[1] + HAND) % HAND) * HAND + (at % HAND + move[0] + HAND) % HAND; hand.reveal(at); if (chosen) ghost = spotsOf(chosen.rows, at); }
    else if (e.key === ' ' || e.key === 'Enter') { if (chosen) drop(chosen.rows, at); else { past.remember(); put(at, !mine[at]); ready(); } }
    else if (e.key === '+' || e.key === '=') { hand.zoomBy(1.5); hand.reveal(at); } else if (e.key === '-') hand.zoomBy(1 / 1.5); else if (e.key === '0') hand.fit();
    else return;
    e.preventDefault();
    paint();
    square.textContent = `${t('Row {r}, column {c}', { r: Math.floor(at / HAND) + 1, c: at % HAND + 1 })}, ${mine[at] || field[at] ? t('alive') : onNew(at) ? t('empty') : t('inside a dashed line')}`;
  });
  canvas.addEventListener('focus', () => { framed = canvas.matches(':focus-visible'); paint(); });
  canvas.addEventListener('blur', () => { framed = false; paint(); });
  const resized = new ResizeObserver(() => paint());
  resized.observe(canvas);

  function mark() { for (const b of side.querySelectorAll('.sw-shapes .btn')) b.setAttribute('aria-pressed', String(chosen?.name === /** @type {HTMLElement} */ (b).dataset.unit)); }
  /** The patterns that the game's rounds brought. */
  function tray() {
    const box = make('div', 'sw-shapes');
    box.setAttribute('role', 'group'); box.setAttribute('aria-label', t('Units'));
    const lay = () => {
      box.replaceChildren(...units().map((u) => {
        const art = pieceArt(turnedRows(u.rows));
        art.className = 'sw-shape';
        const b = button(t(u.name), () => { if (chosen?.name === u.name) { tools.pick('pencil'); return; } tools.pick('piece'); chosen = u; mark(); }, '', [art]);
        b.dataset.unit = u.name; b.dataset.cost = String(costOf(u.rows));
        b.append(make('small', 'sw-cost', [String(costOf(u.rows))]));
        carryPiece(b, { rows: () => turnedRows(u.rows), square: () => (canvas.clientWidth / HAND) * hand.view.zoom, over: (e) => hand.squareAt(e), drop: (i) => drop(u.rows, i),
          show: (i) => { ghost = i < 0 ? [] : spotsOf(u.rows, i); paint(); }, ink: () => css('--sw-you') });
        return b;
      }));
      mark();
    };
    lay();
    return { box, turn: toolButton('turn', t('Turn the pieces'), () => { turns++; lay(); }) };
  }

  // ---------- the board ----------
  function paint() {
    const css_ = canvas.clientWidth || 320, px = Math.round(css_ * Math.min(2, window.devicePixelRatio || 1));
    if (canvas.width !== px) canvas.width = canvas.height = px;
    const colours = { mine: css('--sw-you'), pips: css('--sw-pip'), beeps: css('--sw-beep'), well: css('--sw-well') };
    if (drawing) {
      const { view } = hand, c = (px / HAND) * view.zoom, all = field.map((v, i) => v || mine[i]);
      squaresOn(g, { board: all, px, view, floor: fieldFloor, soil: fieldSoil, color: 1, colours });
      g.lineWidth = Math.max(1.5, px / 320); g.strokeStyle = css('--sw-edge'); g.setLineDash([px / 60, px / 90]); // where the old board ends
      g.strokeRect(-view.x * c, -view.y * c, CORNER * c, CORNER * c); g.setLineDash([]);
      g.lineWidth = Math.max(2, Math.min(px / 140, c / 4));
      const frame = (/** @type {number} */ i) => { const s = Math.max(c - 4, 3); g.strokeStyle = onNew(i) || !ghost.length ? '#FFFFFF' : '#FF8A6B'; g.strokeRect((i % HAND - view.x) * c + (c - s) / 2, (Math.floor(i / HAND) - view.y) * c + (c - s) / 2, s, s); };
      for (const i of ghost) frame(i);
      if (framed) frame(at);
    } else if (looks) {
      const view = { zoom: 1, x: 0, y: 0 };
      squaresOn(g, { board, px, view, floor, soil, color: 1, colours });
      if (points) { g.imageSmoothingEnabled = true; g.drawImage(dots, 0, 0, px, px); }
      if (kept?.lanterns && looks.lamps && looks.side < 2 * POINTS) { // the lanterns stay where they stood
        const c = px / looks.side, lit = bytes(looks.lamps), s = Math.max(c * 0.86, px / 26 * GROUND / looks.side);
        lampsIn(kept.lanterns.number, STEPS.length - 1).forEach((lamp, k) => lampOn(g, (lamp % GROUND + 0.5) * c, (Math.floor(lamp / GROUND) + 0.5) * c, s, lit[k], !lit[k], false, colours.beeps));
      }
    }
    counts();
  }
  const held = (/** @type {number} */ who) => (points ? (looks?.held ?? [])[[1, PIP_CELL, BEEP_CELL].indexOf(who)] ?? 0 : board.reduce((sum, v) => sum + (v === who ? 1 : 0), 0));
  function counts() {
    const part = (/** @type {string} */ cls, /** @type {string} */ label, /** @type {number} */ n) => make('span', cls, [make('i', ''), make('span', '', [label]), make('b', '', [num(n)])]);
    const list = [];
    if (drawing) { ink.textContent = t('Squares left: {n}', { n: num(left()) }); list.push(part('sw-mine', t('You'), used()), ink); }
    else {
      if (looks && (!points || looks.held)) list.push(part('sw-mine', t('You'), held(1)), part('sw-his', 'Pip', held(PIP_CELL)), ...(kept?.lanterns ? [part('sw-beeps', 'Beep', held(BEEP_CELL))] : []));
      list.push(make('span', 'sw-when', [wide(looks?.side ?? kept?.side ?? 0)]));
      if (kept?.lanterns && looks?.lamps) {
        const lit = bytes(looks.lamps), ours = lit.filter((by) => by && by !== BEEP_CELL).length, lamp = make('span', 'sw-lamps', [make('i', ''), make('b', '', [`${ours} / ${lit.length}`])]);
        lamp.setAttribute('role', 'img'); lamp.setAttribute('aria-label', t('Lanterns lit: {a} of {b}', { a: ours, b: lit.length }));
        list.push(lamp);
      }
    }
    key.replaceChildren(...list);
    const life = /** @type {HTMLElement | null} */ (side.querySelector('.sw-life'));
    if (life) {
      const [yours, pips, beeps] = [1, PIP_CELL, BEEP_CELL].map(held), two = yours + pips;
      life.style.setProperty('--sw-now', `${two + beeps ? (two / (two + beeps)) * 100 : 50}%`);
      life.style.setProperty('--sw-share', `${two ? (yours / two) * 100 : 50}%`);
      life.replaceChildren(make('i', ''), make('span', '', [make('b', '', [t('You and Pip')]), ` ${num(two)}`]), make('span', '', [`Beep ${num(beeps)}`]));
    }
    for (const one of /** @type {NodeListOf<HTMLElement>} */ (side.querySelectorAll('.sw-shapes [data-cost]'))) one.classList.toggle('is-dear', Number(one.dataset.cost) > left());
  }
  const cell = (/** @type {string | undefined} */ c) => { const v = Number(c || 0); return v && v < PIP_CELL ? 1 : v; };
  /** What lies under the board, and the corner of it where the next drawing goes. */
  function lay() {
    if (!kept || !looks) return;
    const { side: n } = looks, shown = looks.points ? POINTS : n;
    // The finished game is the first land of every wider board, in its corner, with the sea around it.
    const land = kept.lanterns && looks.land ? kindsOf(groundIn(kept.lanterns.number), bytes(looks.land), GROUND) : null;
    const kind = (/** @type {number} */ x, /** @type {number} */ y) => (land && x < GROUND && y < GROUND ? land[y * GROUND + x] : 0);
    floor = Uint8Array.from({ length: shown * shown }, (_, i) => kind(Math.floor((i % shown) * n / shown), Math.floor(Math.floor(i / shown) * n / shown)));
    soilOn(soil, floor);
    points = looks.points ? sidesOf(looks) : null;
    board = points || !looks.now ? new Uint8Array(shown * shown) : Uint8Array.from(looks.now, cell);
    if (points) tint();
    const from = n - CORNER, spot = (/** @type {number} */ i) => [from + i % HAND, from + Math.floor(i / HAND)];
    fieldFloor = Uint8Array.from({ length: FIELD }, (_, i) => { const [x, y] = spot(i); return kind(x, y); });
    soilOn(fieldSoil, fieldFloor);
    field = Uint8Array.from({ length: FIELD }, (_, i) => { const [x, y] = spot(i); return onNew(i) ? 0 : points ? cell(looks?.corner?.[Math.floor(i / HAND) * CORNER + i % HAND]) : board[y * n + x]; });
  }
  /** A point of a wide board stands for up to 1,024 squares, and few of them live at once. It takes the colour of whoever has the most there. */
  function tint() {
    if (!points) return;
    const { lives, whose } = points, of = (/** @type {string} */ name) => parseInt(css(name).slice(1), 16), all = new ImageData(POINTS, POINTS);
    const mine = of('--sw-you') || 0x7FE9D8, pips = of('--sw-pip'), beeps = of('--sw-beep');
    lives.forEach((v, i) => { const colour = whose[i] === BEEP_CELL ? beeps : whose[i] === PIP_CELL ? pips : mine; if (v) all.data.set([colour >> 16, (colour >> 8) & 255, colour & 255, Math.min(255, 38 + Math.sqrt(v / 100) * 255)], i * 4); });
    dots.width = dots.height = POINTS;
    /** @type {CanvasRenderingContext2D} */ (dots.getContext('2d')).putImageData(all, 0, 0);
  }

  // ---------- the words and the keys ----------
  function sides() {
    const face = (/** @type {string} */ who) => make('i', 'sw-face is-' + who);
    return make('h3', 'sw-sides', [make('span', 'sw-team', [face('you'), face('pip')]), make('span', '', [t('You and Pip against Beep')]), face('beep')]);
  }
  function ready() { const go = /** @type {HTMLButtonElement | null} */ (side.querySelector('.sw-go')); if (go && drawing) go.disabled = !mine.some(Boolean); }
  /** The next step by its name, and how far it has come. */
  function stages() {
    const next = kept?.stage === undefined ? undefined : WIDE.find(([n]) => n > (kept?.side ?? 0)), done = kept?.stage ?? 0;
    if (!next) return [];
    return [make('p', 'sw-small', [make('b', '', [t(next[1])]), ' ' + wide(next[0])]), make('ol', 'sw-stages', STAGES.map((name, i) => {
      const li = make('li', i < done ? 'done' : '', [(i < done ? '✓ ' : `${i + 1}. `) + t(name)]);
      if (i === done) li.setAttribute('aria-current', 'step');
      return li;
    }))];
  }
  /** Changes between the board and the map. @param {boolean} on */
  function turn(on) {
    mapped = on && !!kept?.map;
    if (mapped && kept?.map) { chart ??= worldMap({ t }); chart.show(kept.map); }
    desk.replaceChildren(...(mapped && chart ? [chart.el] : [frame, key, tools.el, square]));
    fill();
    if (!mapped) paint();
  }
  function panel() {
    if (!kept) return [];
    if (mapped && kept.map) {
      const { here, spots, go } = kept.map, own = spots.find((p) => p.e === here.e && p.s === here.s);
      return [make('h3', '', [own?.name ?? t('See the map')]), ...(own?.block ? [text([t('Block {n}', { n: own.block })], 'sw-verdict')] : []), text([t('The transaction that recorded your world chose its place on the map. Its neighbours were recorded before and after it.')]),
        make('div', 'sw-steps', [button(t('Back'), () => turn(false)), ...(go ? [button(go.label, go.act, 'go primary sw-go')] : [])])];
    }
    const { now, next, lanterns: game } = kept;
    const act = (/** @type {Event} */ e) => kept?.now.press?.act(e), grow = () => kept?.next?.grow(handText(mine)); // as the world is when somebody presses
    if (drawing && next) {
      const { box, turn } = tray();
      return [sides(), text([t('Together you win with more living squares than Beep.'), t('After this round the world grows to {n} × {n}.', { n: num(next.side) })], 'sw-goal'), text([t('Nobody can draw inside the dashed lines.')], 'sw-goal sw-lampgoal'),
        box, make('div', 'sw-hint', [text([t('Tap a unit, then the board. You can also drag it.')], 'sw-small'), turn]),
        make('div', 'sw-row', [button(t('Random'), byChance), button(t('Clear'), () => { past.remember(); mine.fill(0); paint(); ready(); })]),
        text([t('Everything that lived moved here in its own colour. Draw around it.')], 'sw-small'),
        make('div', 'sw-steps', [button(t('Back'), () => show(false)), button(t('Grow the world'), grow, 'go primary sw-go')])];
    }
    const status = text([now.says], 'sw-now-says');
    status.setAttribute('role', 'status');
    const bar = document.createElement('progress');
    if (now.progress) { bar.max = now.progress.of; bar.value = now.progress.done; bar.setAttribute('aria-label', now.title); }
    const press = next ? { label: t('Grow the world'), act: () => show(true) } : now.press && { label: now.press.label, act };
    const beeps = held(BEEP_CELL), won = looks?.held || board.some(Boolean) ? held(1) + held(PIP_CELL) > beeps : null;
    const head = !game ? [] : won === null ? [sides()] : [make('h3', won ? 'sw-yes' : 'sw-no', [won ? t('You and Pip both won') : t('Beep won the round')])];
    return [...head, ...(game && (looks?.now || looks?.held) ? [make('div', 'sw-life')] : []),
      game ? text([now.title], 'sw-verdict') : make('h3', '', [now.title]), ...(now.says ? [status] : []), ...(now.progress ? [bar] : []), ...stages(),
      ...(game ? [text([t('Won {a} of {b}', { a: game.won, b: game.rounds.length })]), text([t('Stars: {a} of {b}', { a: game.stars, b: game.rounds.length * STARS }) + ' · ' + t('Land: {n}%', { n: game.land }), t('Where life has been, the sea turns into land.')], 'sw-small'),
        text([t('World code') + ': ' + codeOf(game.number)], 'sw-small')] : []),
      ...(press || kept.map ? [make('div', 'sw-steps', [...(kept.map ? [button(t('See the map'), () => turn(true))] : []), ...(press ? [button(press.label, press.act, 'go primary sw-go')] : [])])] : [])];
  }
  function top() {
    if (!kept) return;
    const game = kept.lanterns, all = WIDE.map(([n, name]) => ({ name: t(name), step: Math.sign(n - (kept?.side ?? 0)) }));
    ladder.setAttribute('aria-label', t('One shared world'));
    if (kept.side < GROUND) all.unshift({ name: wide(kept.side), step: 0 }); // a world from before the lantern game
    ladder.replaceChildren(...all.map(({ name, step }) => {
      const li = make('li', step < 0 ? 'past' : step ? '' : 'now', [make('i', ''), make('b', '', [name])]);
      if (!step) li.setAttribute('aria-current', 'step');
      return li;
    }));
    score.hidden = !game;
    if (game) { score.textContent = `★ ${game.stars} / ${game.rounds.length * STARS}`; score.setAttribute('role', 'img'); score.setAttribute('aria-label', t('Stars: {a} of {b}', { a: game.stars, b: game.rounds.length * STARS })); }
  }
  /** Fills the panel, when it would say something else. */
  function fill() {
    const next = panel(), words = JSON.stringify([kept?.id, drawing, mapped, next.map((n) => /** @type {HTMLElement} */ (n).outerHTML)]);
    if (words === said) { counts(); return; }
    const had = side.contains(/** @type {Document | ShadowRoot} */ (root.getRootNode()).activeElement), bar = side.querySelector('progress');
    // The chain counts along in every block: only the words and the bar change then, and the keys stay.
    side.replaceChildren(...next);
    said = words;
    if (had) { const to = /** @type {HTMLElement | null} */ (side.querySelector(bar ? 'h3' : '.sw-go') || side.querySelector('h3')); if (to) { to.tabIndex = to.tagName === 'H3' ? -1 : 0; to.focus({ preventScroll: true }); } }
    counts();
  }
  /** @param {boolean} draws @param {boolean} [moves] brings the board to the top of the window */
  function show(draws, moves = true) {
    drawing = draws && !!kept?.next;
    root.dataset.mode = drawing ? 'draw' : 'result';
    canvas.classList.toggle('is-drawing', drawing);
    canvas.setAttribute('role', drawing ? 'application' : 'img');
    canvas.setAttribute('aria-label', drawing ? t('{n} by {n} drawing board', { n: HAND }) : t('One shared world'));
    tools.el.hidden = !drawing;
    tools.pick('pencil');
    hand.view.zoom = 1; hand.view.x = hand.view.y = 0; ghost = [];
    top(); fill(); ready(); paint();
    if (moves) root.scrollIntoView({ block: 'start', behavior: calm ? 'auto' : 'smooth' });
  }
  const frame = make('div', 'sw-frame', [canvas, warning]), desk = make('div', 'sw-desk', [frame, key, tools.el, square]);
  /** @type {ReturnType<typeof worldMap> | null} */
  let chart = null;
  root.append(make('header', 'sw-top', [ladder, score, button(t('New game'), fresh, 'sw-menu-key')]), make('div', 'sw-play', [desk, side]));

  return {
    el: root,
    /** What the chain says about the world now. @param {Kept} next */
    tell(next) {
      const other = kept?.id !== next.id, now = next.next ? next.id + '/' + next.next.side : '';
      kept = next;
      if (now !== plot) { plot = now; mine = new Uint8Array(FIELD); past.forget(); }
      if (other) { looks = null; said = ''; g.clearRect(0, 0, canvas.width, canvas.height); }
      if (other || (drawing && !next.next)) show(false, false);
      else { top(); fill(); ready(); }
      if (mapped) { if (next.map && !other) chart?.show(next.map); else turn(false); }
    },
    /** How its board looks. @param {string} id @param {Looks} next */
    picture(id, next) { if (kept?.id !== id) return; looks = next; lay(); fill(); paint(); },
    /** @param {string} colour */
    recolour(colour) { root.style.setProperty('--sw-you', colour); if (points) tint(); paint(); },
    stop() { chart?.stop(); resized.disconnect(); clearTimeout(short); },
  };
}
