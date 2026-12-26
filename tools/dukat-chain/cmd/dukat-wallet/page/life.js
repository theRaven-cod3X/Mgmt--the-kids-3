// Conway's Game of Life testing grounds: draw, put shapes on the board, keep presets of your own. No wallet and no chain.
import { practiseWithBeep } from './beep-room.js';
import { ANIMALS, KNOWN } from './shapes.js';
import { covered, MOST, moved, presetsIn, step, trimmed, turned, WIDEST } from './testing.js';

const $ = (id) => document.getElementById(id);
const KEEP = 'dukat-presets';
const canvas = $('board');
let n = 64, cells = new Uint8Array(n * n), start = cells, generation = 0;
let own = [];
try { own = presetsIn(localStorage.getItem(KEEP)); } catch { /* a browser that keeps nothing */ }
let hand = null; // the shape in the hand: { name, rows, own }
let at = null, line = null, last = null, clock = 0;

const styles = getComputedStyle(document.documentElement);
const living = () => cells.reduce((a, b) => a + b, 0);
const squares = (rows) => rows.join('').split('#').length - 1;

function draw() {
  const size = Math.max(3, Math.floor(1024 / n)), p = canvas.getContext('2d'), colour = (name) => styles.getPropertyValue(name);
  if (canvas.width !== size * n) canvas.width = canvas.height = size * n;
  p.clearRect(0, 0, canvas.width, canvas.height);
  p.fillStyle = colour('--life');
  for (let i = 0; i < cells.length; i++) if (cells[i]) p.fillRect((i % n) * size, Math.floor(i / n) * size, size, size);
  p.fillStyle = colour('--raise');
  for (let i = 1; i < n; i++) { p.fillRect(i * size, 0, 1, canvas.height); p.fillRect(0, i * size, canvas.width, 1); }
  if (at) {
    p.globalAlpha = 0.6;
    p.fillStyle = colour('--word');
    for (const i of hand ? covered(hand.rows, at.x, at.y, n) : [at.y * n + at.x]) p.fillRect((i % n) * size, Math.floor(i / n) * size, size, size);
    p.globalAlpha = 1;
  }
  const alive = living();
  $('now').textContent = `Generation ${generation} · Squares alive: ${alive}`;
  $('run').textContent = clock ? 'Pause' : 'Run';
  $('run').disabled = !clock && !alive;
  $('once').disabled = $('clear').disabled = !alive;
  $('back').disabled = !generation;
}
/** This board is generation 0. */
function put(next) { pause(); cells = start = next; generation = 0; draw(); }
function set(list, to) { const next = cells.slice(); for (const i of list) next[i] = to; put(next); }
function live() { cells = step(cells, n); generation++; if (!living()) pause(); draw(); }
function pause() { clearTimeout(clock); clock = 0; }
function run() { live(); if (clock) clock = setTimeout(run, 1000 / Number($('speed').value)); }

$('run').onclick = () => { if (clock) { pause(); draw(); } else { clock = -1; run(); } };
$('once').onclick = () => { pause(); live(); };
$('back').onclick = () => put(start);
$('clear').onclick = () => put(new Uint8Array(n * n));
$('chance').onclick = () => put(Uint8Array.from({ length: n * n }, () => (Math.random() < 0.3 ? 1 : 0)));
$('side').onchange = (e) => { const to = Number(e.target.value), next = moved(cells, n, to); n = to; at = null; take(null); put(next); };

// ---------- drawing ----------
const under = (e) => { const b = canvas.getBoundingClientRect(), on = (v, wide) => Math.max(0, Math.min(n - 1, Math.floor((v / wide) * n))); return { x: on(e.clientX - b.left, b.width), y: on(e.clientY - b.top, b.height) }; };
function stamp() { if (hand) set(covered(hand.rows, at.x, at.y, n), 1); else set([at.y * n + at.x], cells[at.y * n + at.x] ? 0 : 1); }
canvas.onpointerdown = (e) => {
  if (e.button) return;
  at = last = under(e);
  if (!hand) { canvas.setPointerCapture(e.pointerId); line = cells[at.y * n + at.x] ? 0 : 1; }
  stamp();
};
canvas.onpointermove = (e) => {
  at = under(e);
  if (line === null) return draw();
  // A fast hand skips squares, so the ones between are drawn too.
  const long = Math.max(Math.abs(at.x - last.x), Math.abs(at.y - last.y), 1), way = [];
  for (let k = 0; k <= long; k++) way.push(Math.round(last.y + ((at.y - last.y) * k) / long) * n + Math.round(last.x + ((at.x - last.x) * k) / long));
  last = at;
  set(way, line);
};
canvas.onpointerup = canvas.onpointercancel = () => { line = null; };
canvas.onpointerleave = canvas.onblur = () => { if (line === null) { at = null; draw(); } };
canvas.onkeydown = (e) => {
  const by = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
  if (!by && e.key !== ' ' && e.key !== 'Enter') return;
  e.preventDefault();
  at ??= { x: n >> 1, y: n >> 1 };
  if (by) { at = { x: (at.x + by[0] + n) % n, y: (at.y + by[1] + n) % n }; draw(); } else stamp();
};

// ---------- the shapes ----------
function picture(rows) {
  const wide = Math.max(5, rows[0].length), high = Math.max(5, rows.length), svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), path = document.createElementNS(svg.namespaceURI, 'path');
  svg.setAttribute('viewBox', `${(rows[0].length - wide) / 2} ${(rows.length - high) / 2} ${wide} ${high}`);
  for (const [k, v] of [['width', 36], ['height', 36], ['aria-hidden', 'true']]) svg.setAttribute(k, v);
  path.setAttribute('fill', 'currentColor');
  path.setAttribute('d', rows.flatMap((r, y) => [...r].flatMap((c, x) => (c === '#' ? [`M${x} ${y}h1v1h-1z`] : []))).join(''));
  svg.append(path);
  return svg;
}
function shelf(box, list) {
  box.replaceChildren(...list.map((s) => {
    const b = document.createElement('button'), words = document.createElement('span'), small = document.createElement('small'), held = hand?.name === s.name && hand.own === s.own;
    b.type = 'button';
    b.setAttribute('aria-pressed', held);
    b.disabled = Math.max(s.rows.length, s.rows[0].length) > n;
    small.textContent = s.does;
    words.append(s.name, small);
    b.append(picture(held ? hand.rows : s.rows), words);
    b.onclick = () => { take(held ? null : s); [...box.children][list.indexOf(s)]?.focus(); };
    return b;
  }));
}
const ready = (list) => list.map((s) => ({ ...s, own: false, rows: s.rows.split('/') }));
const animals = ready(ANIMALS), known = ready(KNOWN);
function shelves() {
  $('own').hidden = !own.length;
  shelf($('presets'), own.map((p) => ({ ...p, own: true, does: squares(p.rows) + ' squares' })));
  shelf($('animals'), animals);
  shelf($('known'), known);
  $('hold').hidden = !hand;
  $('forget').hidden = !hand?.own;
  $('hand').textContent = hand ? 'Now click on the board, and it is there.' : 'Choose a shape, then click on the board. Or draw your own and keep it as a template.';
}
function take(s) { hand = s && { name: s.name, own: s.own, rows: s.rows }; shelves(); draw(); }
$('turn').onclick = () => { hand.rows = turned(hand.rows); shelves(); };
$('single').onclick = () => take(null);
$('forget').onclick = () => { if (store(own.filter((p) => p.name !== hand.name))) take(null); };

// ---------- presets ----------
function wrong(text) { $('wrong').textContent = text; $('wrong').hidden = !text; }
function store(list) {
  try { localStorage.setItem(KEEP, JSON.stringify(list)); } catch { wrong('This browser does not keep anything for this page.'); return false; }
  own = list;
  return true;
}
$('keep').onsubmit = (e) => {
  e.preventDefault();
  wrong('');
  const name = $('title').value.trim(), rows = trimmed(cells, n), others = own.filter((p) => p.name !== name);
  if (!name) return;
  if (!rows) return wrong('The board is empty. Draw something first.');
  if (Math.max(rows.length, rows[0].length) > WIDEST) return wrong(`A template can be ${WIDEST} squares wide and high at most.`);
  if (others.length >= MOST) return wrong(`There is room for ${MOST} templates. Forget one first.`);
  if (!store([...others, { name, rows }])) return;
  $('title').value = '';
  shelves();
};

matchMedia('(prefers-color-scheme: light)').addEventListener('change', draw);
take(null);

$('play-beep').onclick = practiseWithBeep;
for (const b of document.querySelectorAll('[data-close]')) b.onclick = () => b.closest('dialog').close();
