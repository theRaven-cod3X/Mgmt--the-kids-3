// The menu below the boards: what to draw with. There is one of it, and it moves to where somebody draws.
import { el } from './keplr.js';
import { chanceSeed, COLOURS, costs, isColour, KINDS, PEN, taken } from './palette.js';
import { MOST, presetsIn, turned } from './testing.js';

const KEEP = 'dukat-presets', INK = 'dukat-colour'; // the shapes are the same that the testing grounds keep
const read = (/** @type {string} */ key) => { try { return localStorage.getItem(key); } catch { return null; } };
const write = (/** @type {string} */ key, /** @type {string} */ text) => { try { localStorage.setItem(key, text); } catch { /* this browser keeps nothing */ } };

let own = presetsIn(read(KEEP));
let kind = 'zodiac', hand = PEN, chance = chanceSeed();
let host = null; // what the board in use can do: { most, undo, clear, forMe, keep }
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
root.append(kinds, tiles, hands, says);

const same = (a, b) => a.name === b.name && Boolean(a.own) === Boolean(b.own);
const listOf = () => (kind === 'own' ? own.map((s) => ({ ...s, own: true })) : kind === 'seeds' ? [chance, ...KINDS.seeds] : KINDS[kind]);
function take(shape) { hand = shape; show(); changed(); }

/** Draws the menu again. */
export function show() {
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
  if (kind === 'own') tiles.append(...(own.length ? [] : [el('p', { className: 'quiet small', textContent: 'Draw something on the board, then keep it here.' })]));
  tiles.scrollLeft = from;
  const single = hand === PEN, tools = [button('Turn', () => take({ ...hand, rows: turned(hand.rows) }), { disabled: single }), button('Undo', () => host?.undo(), { disabled: !host?.canUndo?.() }),
    button('Clear', () => host?.clear(), { hidden: !host?.clear }), button('Draw for me', () => host?.forMe())];
  if (kind === 'own') tools.push(button('Keep my drawing', keep, { hidden: !host?.keep }), button('Forget it', forget, { hidden: !hand.own }));
  tools.forEach((b) => { b.dataset.is = 'tool ' + b.textContent; });
  hands.replaceChildren(...tools);
  if (focus) [...root.querySelectorAll('button')].find((b) => b.dataset.is === focus && !b.disabled)?.focus({ preventScroll: true });
}
/** Says something about the last press. */
export const tellHand = (words) => { says.textContent = words; };

function keep() {
  const rows = host?.keep();
  if (!rows) return tellHand('Draw something first.');
  if (own.length >= MOST) return tellHand('There is room for ' + MOST + ' shapes. Forget one first.');
  let k = own.length + 1;
  while (own.some((s) => s.name === 'Shape ' + k)) k++;
  own = [...own, { name: 'Shape ' + k, rows }];
  write(KEEP, JSON.stringify(own));
  tellHand('Kept on this computer as “Shape ' + k + '”.');
  take({ ...own.at(-1), own: true });
}
function forget() {
  own = own.filter((s) => s.name !== hand.name);
  write(KEEP, JSON.stringify(own));
  take(PEN);
}

/** Moves the menu below the boards that somebody draws on now. "again" draws those boards again after another shape or colour. */
export function serve(place, what, again) {
  if (root.parentElement === place && host === what) return;
  host = what; changed = again;
  if (root.parentElement !== place) place.append(root);
  tellHand('');
  show();
}

const marks = []; // every place that shows which colour is chosen
/** The colours, for a fieldset. */
export function colours(box) {
  const wrong = el('p', { className: 'wrong small', hidden: true });
  wrong.setAttribute('role', 'alert');
  const pick = (hex) => {
    const bad = taken(hex);
    wrong.textContent = { pip: 'Too close to Pip’s orange. Choose another.', beep: 'Too close to Beep’s violet. Choose another.', pale: 'Too hard to see. Choose another.' }[bad] || '';
    wrong.hidden = !bad;
    if (bad) return;
    colour = hex; write(INK, hex); marks.forEach((m) => m()); changed();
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
