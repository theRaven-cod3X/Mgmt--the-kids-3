// The menu below the boards: what to draw with. There is one of it, and it moves to where somebody draws.
import { el } from './parts.js';
import { drawing, easel, lines } from './easel.js';
import { chanceSeed, COLOURS, costs, inside, isColour, KINDS, PEN, taken } from './palette.js';
import { MOST, presetsIn, trimmed, turned } from './testing.js';

const KEEP = 'dukat-presets', INK = 'dukat-colour'; // the shapes are the same that the testing grounds keep
const read = (/** @type {string} */ key) => { try { return localStorage.getItem(key); } catch { return null; } };
const write = (/** @type {string} */ key, /** @type {string} */ text) => { try { localStorage.setItem(key, text); } catch { /* this browser keeps nothing */ } };

let own = presetsIn(read(KEEP));
let kind = 'zodiac', hand = PEN, chance = chanceSeed();
let host = null; // what the board in use can do: { most, zooms, undo, canUndo, clear, forMe, keep }
let changed = () => {};
let colour = isColour(read(INK)) ? read(INK) : COLOURS[0].is;

/** The shape in the player's hand. */
export const held = () => hand;
/** The player's colour. */
export const ink = () => colour;

const picture = ({ rows }) => {
  const wide = rows[0].length, high = rows.length, size = Math.max(wide, high, 5);
  const d = rows.flatMap((r, y) => [...r].flatMap((c, x) => (c === '#' ? ['M' + (x + (size - wide) / 2) + ' ' + (y + (size - high) / 2) + 'h.92v.92h-.92z'] : []))).join('');
  const svg = (/** @type {string} */ name, /** @type {Record<string, string>} */ has) => {
    const node = document.createElementNS('http://www.w3.org/2000/svg', name);
    for (const [key, value] of Object.entries(has)) node.setAttribute(key, value);
    return node;
  };
  const box = el('span', { className: 'pic' }), all = svg('svg', { viewBox: '0 0 ' + size + ' ' + size, 'aria-hidden': 'true' });
  all.append(svg('path', { d }));
  box.append(all);
  return box;
};
const button = (words, act, props = {}) => el('button', { type: 'button', textContent: words, onclick: act, ...props });
const NAMES = { zodiac: 'Zodiac', conway: 'Conway', seeds: 'Seeds', own: 'Mine' };

const root = el('div', { className: 'menu' });
const kinds = el('div', { className: 'kinds' }), tiles = el('div', { className: 'tiles' }), hands = el('div', { className: 'hands' }), says = el('p', { className: 'quiet small says-hand' });
kinds.setAttribute('role', 'group'); kinds.setAttribute('aria-label', 'Kinds of shapes');
tiles.setAttribute('role', 'group'); tiles.setAttribute('aria-label', 'Shapes');
says.setAttribute('role', 'status');
const maker = el('div', { className: 'maker', hidden: true }); // where a template is drawn and gets its name
root.append(kinds, tiles, hands, maker, says);

const same = (a, b) => a.name === b.name && Boolean(a.own) === Boolean(b.own);
const listOf = () => (kind === 'own' ? own.map((s) => ({ ...s, own: true })) : kind === 'seeds' ? [chance, ...KINDS.seeds] : KINDS[kind]);
function take(shape) { hand = shape; show(); changed(); }

/** Draws the menu again. */
export function show() {
  for (const part of [kinds, tiles, hands]) part.hidden = !maker.hidden;
  if (!maker.hidden) return;
  const focus = root.contains(document.activeElement) ? document.activeElement.dataset.is : null, from = tiles.scrollLeft;
  kinds.replaceChildren(...Object.entries(NAMES).map(([is, name]) => {
    const b = button(name, () => { kind = is; show(); tiles.scrollLeft = 0; });
    b.dataset.is = 'kind ' + is; b.setAttribute('aria-pressed', String(is === kind));
    return b;
  }));
  const tile = (shape) => {
    const mine = same(shape, hand), now = mine ? hand : shape, n = costs(now.rows), chances = shape === chance;
    const b = button('', () => { if (chances && mine) { chance = chanceSeed(); take(chance); } else take(mine ? PEN : shape); }, { title: chances ? 'Press again for another one' : '' });
    b.append(picture(now), el('span', { textContent: now.name }), el('small', { textContent: String(n) }));
    b.setAttribute('aria-label', now.name + ', ' + n + (n === 1 ? ' square' : ' squares'));
    b.setAttribute('aria-pressed', String(mine));
    b.disabled = Boolean(host?.most && n > host.most);
    b.dataset.is = 'tile ' + now.name;
    return b;
  };
  const list = listOf();
  tiles.replaceChildren(tile(PEN), ...list.map(tile));
  if (kind === 'own') tiles.append(...(own.length ? [] : [el('p', { className: 'quiet small', textContent: 'Press “New template”, or save what you drew on the board.' })]));
  tiles.scrollLeft = from;
  const single = hand === PEN, tools = [button('Turn', () => take({ ...hand, rows: turned(hand.rows) }), { disabled: single }), button('Undo', () => host?.undo(), { disabled: !host?.canUndo?.() }),
    button('Clear', () => host?.clear(), { hidden: !host?.clear }), button('Draw for me', () => host?.forMe())];
  tools.push(button(single ? 'New template' : 'Adjust', () => make(single ? [] : hand.rows, single ? '' : hand.name, hand.own)),
    button('Save as template', keep, { hidden: !host?.keep, title: 'Makes a template of what you drew on the board' }), button('Forget it', forget, { hidden: !hand.own }));
  tools.forEach((b) => { b.dataset.is = 'tool ' + b.textContent; });
  hands.replaceChildren(...tools);
  if (focus) [...root.querySelectorAll('button')].find((b) => b.dataset.is === focus && !b.disabled)?.focus({ preventScroll: true });
}
/** Says something about the last press, or how to look closer when there is nothing to say. */
export const tellHand = (words) => { says.textContent = words || (host?.zooms ? 'Pinch the board to look closer, and move it with two fingers. Or use + and −.' : ''); };

function keep() {
  const rows = host?.keep();
  if (rows) make(rows, ''); else tellHand('Draw something first.');
}
/** A name that no template has yet. */
function unused(name) {
  const base = (name || 'Template').slice(0, 20);
  let k = name ? 2 : 1;
  while (own.some((s) => s.name === base + ' ' + k)) k++;
  return base + ' ' + k;
}
/** Opens a small board to change a shape square by square and save it as a template. */
function make(rows, name, mine = false) {
  const wide = Math.max(rows.length, rows[0]?.length ?? 0), n = [16, 32].find((size) => size >= wide + 2) ?? 64;
  const canvas = el('canvas', { className: 'easel', width: 768, height: 768, tabIndex: 0 }), count = el('span', { className: 'count' });
  canvas.setAttribute('role', 'application'); canvas.setAttribute('aria-label', 'Your template. The arrow keys move, and Enter draws a square.');
  const back = button('Undo', () => cells.undo()), top = el('div', { className: 'maker-top' }, el('b', { textContent: 'Template' }), count);
  const cells = drawing([n], draw);
  const room = easel(canvas, {
    n, hold: () => PEN, ink: () => colour, free: () => true, put: () => {}, pen: (squares, first) => cells.pen(0, squares, first), zoomed: zoomBar(top, (by) => room.zoom(by)),
    paint: (g, c) => {
      g.fillStyle = colour;
      cells.of(0).forEach((v, i) => { if (v) g.fillRect((i % n) * c, Math.floor(i / n) * c, c, c); });
      lines(g, n, getComputedStyle(canvas).borderTopColor, 4);
    },
    tells: (x, y) => tellHand('Row ' + (y + 1) + ', column ' + (x + 1)),
  });
  function draw() {
    const squares = cells.count(0);
    count.textContent = squares + (squares === 1 ? ' square' : ' squares'); back.disabled = !cells.canUndo();
    room.draw();
  }
  const title = el('input', { value: mine ? name : unused(name), maxLength: 24, autocomplete: 'off', onkeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); save(); } } });
  const close = () => { maker.hidden = true; maker.replaceChildren(); tellHand(''); show(); };
  function save() {
    const made = trimmed(cells.of(0), n), called = title.value.trim(), others = own.filter((s) => s.name !== called);
    if (!made) return tellHand('Draw something first.');
    if (!called) { tellHand('Give it a name.'); return title.focus(); }
    if (others.length >= MOST) return tellHand('There is room for ' + MOST + ' templates. Forget one first.');
    own = [...others, { name: called, rows: made }];
    write(KEEP, JSON.stringify(own));
    kind = 'own'; hand = { ...own.at(-1), own: true };
    close(); changed();
    tellHand('Saved as “' + called + '”. Press the board to place it.');
    const tile = tiles.querySelector('[aria-pressed=true]');
    tile?.scrollIntoView({ block: 'nearest', inline: 'center' }); tile?.focus({ preventScroll: true });
  }
  maker.replaceChildren(top, canvas, el('div', { className: 'hands' }, back, button('Clear', () => cells.all([new Uint8Array(n * n)]))),
    el('label', {}, 'Name', title), el('div', { className: 'hands' }, button('Cancel', close), button('Save template', save, { className: 'go' })));
  maker.hidden = false;
  show();
  const on = new Set(rows.length ? inside(rows, n >> 1, n >> 1, n) : []);
  if (on.size) cells.all([Uint8Array.from({ length: n * n }, (_, i) => (on.has(i) ? 1 : 0))]);
  draw();
  tellHand('Press single squares to draw them or to take them away.');
  maker.scrollIntoView({ block: 'nearest' });
}
function forget() {
  own = own.filter((s) => s.name !== hand.name);
  write(KEEP, JSON.stringify(own));
  take(PEN);
}

/** Moves the menu below the boards that somebody draws on now. "again" draws those boards again after another shape or colour. */
export function serve(place, what, again) {
  if (root.parentElement === place && host === what) return;
  host = what; changed = again; maker.hidden = true;
  if (root.parentElement !== place) place.append(root);
  tellHand('');
  show();
}

/** The two buttons to look closer at a board, at the end of its title. It gives what the board tells about its zoom. */
export function zoomBar(title, zoom) {
  const less = button('−', () => zoom(0.5), { disabled: true }), more = button('+', () => zoom(2));
  less.setAttribute('aria-label', 'Zoom out'); more.setAttribute('aria-label', 'Zoom in');
  title.append(el('span', { className: 'zoom' }, less, more));
  return (level, most) => { less.disabled = level <= 1; more.disabled = level >= most; };
}

const marks = []; // every place that shows which colour is chosen
/** The colours, for a fieldset. @param {HTMLElement} box @param {() => void} [then] what else looks different in another colour */
export function colours(box, then = () => {}) {
  const wrong = el('p', { className: 'off-colour small', hidden: true }); // not “wrong”: that is where the form around it says what is missing
  wrong.setAttribute('role', 'alert');
  const pick = (hex) => {
    const bad = taken(hex);
    wrong.textContent = { pip: 'Too close to Pip’s orange. Choose another.', beep: 'Too close to Beep’s violet. Choose another.', pale: 'Too hard to see. Choose another.' }[bad] || '';
    wrong.hidden = !bad;
    if (bad) return;
    colour = hex; write(INK, hex); marks.forEach((m) => m()); changed(); then();
  };
  const mixer = el('input', { type: 'color', value: colour, title: 'Your own colour', onchange: () => pick(mixer.value) });
  mixer.setAttribute('aria-label', 'Your own colour');
  const dots = COLOURS.map(({ name, is }) => {
    const input = el('input', { type: 'radio', name: 'colour', value: is, onchange: () => pick(is) });
    input.setAttribute('aria-label', name);
    const label = el('label', { title: name }, input, el('span'));
    label.style.setProperty('--dot', is);
    return label;
  });
  const own = el('label', { className: 'mixer', title: 'Your own colour' }, mixer, el('span'));
  const mark = () => {
    document.documentElement.style.setProperty('--mine', colour);
    let given = false;
    for (const d of dots) { const on = d.firstChild.value === colour; d.firstChild.checked = on; given ||= on; }
    own.classList.toggle('on', !given);
    own.style.setProperty('--dot', given ? 'transparent' : colour);
  };
  mark(); marks.push(mark);
  box.append(...dots, own);
  box.after(wrong);
}
