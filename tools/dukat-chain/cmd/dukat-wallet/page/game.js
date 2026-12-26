// The game page: a match against Pip, the worlds it leaves, and the search that makes them grow.
// The chain decides every match and checks every answer. This page only draws and asks.
import { BEEP_JOINS, LINES } from './beep.js';
import { met, playBeep } from './beep-room.js';
import { $, ask, begin, block, el, fromBase64, landed, nice, number, page, press, replace, sends, tell, whyNot } from './keplr.js';
import { isOpen, isOver, lastPicked, midnight, most as mostOf, noon, pick, picks, stands } from './day-pick.js';
import { drawing, easel, lines } from './easel.js';
import { CORNER, HAND, handCells, handText, onNew } from './hand.js';
import { inside, KINDS, onChain } from './palette.js';
import { colours, held as inHand, ink, serve, show as showMenu, tellHand, zoomBar } from './shape-menu.js';
import { FIRST, first, nextStep, PLANET, WIDTHS } from './steps.js';
import { trimmed } from './testing.js';

let seen = null; // the last answer to "game"
let chosen = null; // the world an open form is about
const boards = new Map(); // what a world's board looked like at a generation, so it is asked for once

const name = (id) => 'World ' + id.slice(0, 6);
const count = (n) => Number(n).toLocaleString('en');
const plural = (n, one, more) => count(n) + ' ' + (n === 1 ? one : more);
const time = (s) => (s < 1 ? 'less than a second' : s < 90 ? plural(s, 'second', 'seconds') : s < 5400 ? plural(Math.round(s / 60), 'minute', 'minutes') : plural(Math.round(s / 3600), 'hour', 'hours'));
const square = (n) => count(n) + ' × ' + count(n);

// ---------- drawing ----------

const probe = document.body.appendChild(el('i', { hidden: true }));
/** A colour of the page's style as a canvas understands it. */
const css = (name) => { probe.style.color = 'var(' + name + ')'; return getComputedStyle(probe).color; };
/** Fills the squares of a board that "of" gives a colour for. */
function squaresOn(g, c, cells, colour) {
  g.fillStyle = colour;
  const n = Math.sqrt(cells.length);
  cells.forEach((v, i) => { if (v) g.fillRect((i % n) * c, Math.floor(i / n) * c, c, c); });
}

// ---------- the first drawing ----------

const SIZES = [8, 16];
/** A chain with the version “fairer-pip” gives "hand". An older one asks only whether anything lives, and Pip answers on both boards. */
const fair = () => Boolean(seen?.hand);
/** The most squares on each board. A newer chain takes no more, because Pip needs room for his answer. */
const most = (k) => (fair() ? [32, 96] : [32, 128])[k];
const first2 = drawing(SIZES, () => tally());
const boards2 = ['small', 'big'].map((id, k) => easel($(id), {
  n: SIZES[k], hold: inHand, ink,
  paint: (g, c) => { squaresOn(g, c, first2.of(k), ink()); lines(g, SIZES[k], css('--rule'), 4); },
  free: (squares) => squares.every((i) => !first2.of(k)[i]),
  put: (squares) => {
    if (!squares.length) return tellHand('This shape is too large for a board of ' + square(SIZES[k]) + '.');
    if (squares.every((i) => first2.of(k)[i])) return tellHand('It lies there already.');
    const left = most(k) - first2.count(k);
    if (squares.filter((i) => !first2.of(k)[i]).length > left) return tellHand('Only ' + plural(left, 'square', 'squares') + ' left on this board.');
    tellHand(''); first2.put(k, squares);
  },
  pen: (squares, begins) => first2.pen(k, squares, begins, most(k)),
  tells: (x, y) => tellHand('Row ' + (y + 1) + ', column ' + (x + 1)),
}));
const forPlay = { undo: first2.undo, canUndo: first2.canUndo, clear: () => first2.all(SIZES.map((n) => new Uint8Array(n * n))),
  forMe: () => first2.all(SIZES.map((n) => Uint8Array.from({ length: n * n }, () => (Math.random() < 0.25 ? 1 : 0)))),
  keep: () => trimmed(first2.of(1), 16) ?? trimmed(first2.of(0), 8) };
const againPlay = () => boards2.forEach((b) => b.draw());

function tally() {
  $('play').querySelector('.wrong').hidden = true;
  $('drawn').textContent = plural(first2.count(0) + first2.count(1), 'square', 'squares');
  againPlay();
  if (!$('play').hidden) showMenu();
}
for (const b of $('play').querySelectorAll('[data-go]')) b.addEventListener('click', () => { $('play').elements.guess.value = b.value; });
colours($('colours')); colours($('now-colours'));

const sheet = document.createElement('canvas'); // one dot a cell, before it is drawn large

/** A wide board made small is pale, since most of it is empty. This gives its fullest places their whole colour again. */
function stronger(ctx, size) {
  const all = ctx.getImageData(0, 0, size, size), seen = [];
  for (let i = 3; i < all.data.length; i += 4) if (all.data[i]) seen.push(all.data[i]);
  const full = seen.sort((a, b) => a - b)[Math.floor(seen.length * 0.9)] || 255;
  for (let i = 3; i < all.data.length; i += 4) all.data[i] = Math.min(255, (all.data[i] / full) * 255);
  ctx.putImageData(all, 0, 0);
}

/** The colour of a player's own worlds is the one they chose on this computer. */
const mineOf = (w) => (w.owner === page.me?.address ? ink() : '');

/** Draws a board on a canvas. "at" says which colour a cell has, or 0, and "strong" how strong it is, from 0 to 1. The board can fill a part of the canvas, from its corner. "mine" is the colour to show for the player's. */
function paint(canvas, n, at, part = 1, strong = null, mine = '') {
  const style = getComputedStyle(document.documentElement);
  const colours = [1, 2, 3, 4, 5].map((c) => parseInt((c < 4 && mine ? mine : style.getPropertyValue('--c' + c).trim()).slice(1), 16));
  sheet.width = sheet.height = n;
  const small = sheet.getContext('2d'), dots = small.createImageData(n, n);
  for (let i = 0; i < n * n; i++) {
    const c = at(i);
    if (!c) continue;
    const colour = colours[c - 1];
    dots.data.set([colour >> 16, (colour >> 8) & 255, colour & 255, strong ? strong(i) * 255 : 255], i * 4);
  }
  small.putImageData(dots, 0, 0);
  const ctx = canvas.getContext('2d'), size = canvas.width * part;
  ctx.imageSmoothingEnabled = n > canvas.width; // a wide board on a small picture fades, and loses nothing
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(sheet, 0, 0, size, size);
  if (n > canvas.width) stronger(ctx, size);
}

// ---------- watching a world ----------

const says = { few: 'Far fewer', same: 'About as many', more: 'Clearly more', lives: 'Life goes on', dies: 'It dies out' }; // the last two are from before the version "fairer-pip"
const alive = (cells, i) => (cells[i >> 3] >> (i & 7)) & 1;
const WIDER = 4; // so often a world gets wider. Every later round stays on that board
const PIP = 4, SOLVERS = 5; // colours. 1 to 3 are the player's to choose from
let stages = []; // every board the open world had: its side, the generations there are pictures of, and those pictures
let moments = []; // what the replay shows, one after the other
let at = 0; // the moment on the slider
let place = { stage: 0, generation: 0 }; // what the canvas shows. Between two pictures it is worked out here
let worked = null; // the last board that was
let held = null; // how often each side held each square, for the heat map
let clock = 0; // runs while the replay does
let open = null; // the open world, and which part of its life is shown

/** One generation more. A new square takes the colour of most of its three parents, or of the first when all differ, as in the game (public/life.js). */
function step(cells, n) {
  const next = new Uint8Array(cells.length), count = new Uint8Array(cells.length);
  const around = (i) => {
    const x = i % n, up = (i - x + n * (n - 1)) % (n * n), row = i - x, down = (row + n) % (n * n), l = (x + n - 1) % n, r = (x + 1) % n;
    return [up + l, up + x, up + r, row + l, row + r, down + l, down + x, down + r];
  };
  const near = new Set(); // most of a wide board is empty, so only what lies beside life is looked at
  for (let i = 0; i < cells.length; i++) if (cells[i]) for (const j of around(i)) if (++count[j] === 3) near.add(j);
  for (let i = 0; i < cells.length; i++) if (cells[i] && (count[i] === 2 || count[i] === 3)) next[i] = cells[i];
  for (const i of near) {
    if (cells[i] || count[i] !== 3) continue;
    const [first, second, third] = around(i).map((j) => cells[j]).filter(Boolean);
    next[i] = second === third ? second : first;
  }
  return next;
}

/** The boards in one part of a world's life. The first part is the game it began with and every wider board. After that each round is a part. */
function lifeOf(world, part) {
  const first = world.boards.map((b) => Uint8Array.from(b, Number));
  const mine = world.match?.color || first[0].find((c) => c) || 3;
  const grown = world.grown.map(({ number, side, generations, boards, pip, solvers, own }) => ({
    side, generations, own, round: number - WIDER + 1, picture: (k) => {
      const all = fromBase64(boards[k]), his = fromBase64(pip[k]), theirs = fromBase64(solvers[k]), out = new Uint8Array(side * side);
      for (let i = 0; i < out.length; i++) if (alive(all, i)) out[i] = alive(his, i) ? PIP : alive(theirs, i) ? SOLVERS : mine;
      return out;
    } }));
  return part ? grown : [{ side: 32, generations: first.map((_, t) => t), picture: (k) => first[k] }, ...grown];
}

/** The replay: every picture, and between two boards the old one moves into a corner of the new. */
function replay() {
  return stages.flatMap(({ generations }, stage) => {
    const all = generations.map((generation, k) => ({ stage, generation,
      stay: k === generations.length - 1 ? 1200 : stages[stage].side > 32 ? (k ? 50 : 2500) : 220 }));
    if (stage < stages.length - 1) for (let i = 1; i <= 10; i++) all.push({ stage, generation: generations.at(-1), part: 1 - i / 20, stay: 60 });
    return all;
  });
}

const lastOf = (stage) => stages[stage].generations.at(-1);
const pictureBefore = ({ stage, generation }) => stages[stage].generations.findLastIndex((t) => t <= generation);

/** The board at any generation: the picture before it, and the steps from there. */
function boardAt(where) {
  const { stage, generation } = where, { side, generations, picture } = stages[stage], k = pictureBefore(where);
  if (worked?.stage !== stage || worked.generation > generation || worked.generation < generations[k]) worked = { stage, generation: generations[k], cells: picture(k) };
  while (worked.generation < generation) worked = { stage, generation: worked.generation + 1, cells: step(worked.cells, side) };
  return worked.cells;
}

/** Who held each square longest since this board began, and for how much of the time it was alive. */
function heatAt(where) {
  const { stage } = where, { side, picture } = stages[stage], k = pictureBefore(where), n = side * side;
  if (held?.stage !== stage || held.k > k) held = { stage, k: -1, times: new Uint16Array(n * 6) };
  const { times } = held;
  while (held.k < k) picture(++held.k).forEach((c, i) => { if (c) times[i * 6 + c]++; });
  const who = new Uint8Array(n), strong = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let most = 0, all = 0;
    for (let c = 1; c <= 5; c++) {
      const t = times[i * 6 + c];
      all += t;
      if (t > most) { most = t; who[i] = c; }
    }
    strong[i] = 0.15 + 0.85 * Math.sqrt(all / (k + 1));
  }
  return { who, strong };
}

const asHeat = () => $('match').querySelector('[name=view]:checked').value === 'heat';

/** Draws the place the replay is at, and says what it is and who has how many squares. */
function draw(part = 1) {
  const { stage, generation } = place, { side } = stages[stage], heat = asHeat() && heatAt(place), cells = heat ? heat.who : boardAt(place);
  paint($('film'), side, (i) => cells[i], part, heat && ((i) => heat.strong[i]), mineOf(open.world));
  const words = part < 1 ? 'The board grows to ' + square(side * 2) + '.'
    : side > 32 && !generation ? (stages[stage].round > 1 ? 'Round ' + count(stages[stage].round) + ' begins on the ' + square(side) + ' board' : 'The board grows to ' + square(side)) + '. Pip drew ' + (stages[stage].round > 1 ? 'the left half of the new squares, ' : 'the small drawing, ') + (stages[stage].own ? 'the player the rest.' : 'the solver the rest, in grey.')
      : square(side) + ' board · ' + (stages[stage].round > 1 ? 'round ' + count(stages[stage].round) + ' · ' : '') + 'generation ' + count(generation) + ' of ' + count(lastOf(stage));
  $('generation').textContent = words;
  $('moment').setAttribute('aria-valuetext', words);
  const has = [0, 0, 0, 0, 0, 0];
  for (const c of cells) has[c]++;
  for (const li of $('sides').children) {
    li.querySelector('b').textContent = count(has[li.dataset.color]);
  }
  const every = stages[stage].generations[1] || 1;
  $('view-words').textContent = heat ? 'Squares each side held longest. The stronger the colour, the longer the square was alive on this board'
    + (every > 1 ? ', counted once in ' + every + ' generations.' : '.') : 'Living squares now.';
}

function moment(i) {
  at = i;
  const { stage, generation, part } = moments[i];
  place = { stage, generation };
  $('moment').value = i;
  draw(part);
}

/** Stops at one generation, whether or not there is a picture of it. */
function go(stage, generation) {
  place = { stage, generation };
  const t = stages[stage].generations[pictureBefore(place)];
  at = moments.findIndex((m) => m.stage === stage && m.generation === t);
  $('moment').value = at;
  draw();
  pause();
}

/** Where the walk is after so many steps. It crosses from one board to the next. */
function onward({ stage, generation }, steps) {
  generation += steps;
  if (generation < 0) return stage ? { stage: stage - 1, generation: lastOf(stage - 1) } : null;
  if (generation > lastOf(stage)) return stage < stages.length - 1 ? { stage: stage + 1, generation: 0 } : null;
  return { stage, generation };
}

const atEnd = () => !onward(place, 1);

/** The next generations side by side. Each opens as the big picture. */
function screens() {
  const { stage, generation } = place, { side } = stages[stage], all = [];
  let cells = boardAt(place);
  for (let t = generation + 1; t <= Math.min(generation + 6, lastOf(stage)); t++) {
    cells = step(cells, side);
    const canvas = el('canvas', { width: Math.max(128, side), height: Math.max(128, side) }), now = cells;
    paint(canvas, side, (i) => now[i], 1, null, mineOf(open.world));
    all.push(el('button', { type: 'button', onclick: () => { go(stage, t); $('film').scrollIntoView({ block: 'nearest' }); $('next').focus({ preventScroll: true }); } },
      canvas, el('span', { textContent: 'Generation ' + count(t) })));
  }
  $('screens').replaceChildren(...all);
  $('screens-box').hidden = !all.length;
}

function pause() {
  clearTimeout(clock);
  clock = 0;
  $('again').textContent = atEnd() ? 'Watch again' : 'Play';
  $('back').disabled = !onward(place, -1);
  $('next').disabled = atEnd();
  screens();
}

function play() {
  $('again').textContent = 'Pause';
  $('screens-box').hidden = true;
  $('back').disabled = $('next').disabled = false;
  clock = setTimeout(() => {
    if (at < moments.length - 1) moment(at + 1);
    if (at < moments.length - 1) play();
    else if (open.part < lastPart()) openPart(open.part + 1, true).catch(lost);
    else pause();
  }, moments[at].stay);
}

$('again').onclick = () => {
  if (clock) { pause(); return; }
  if (atEnd()) moment(0);
  play();
};
for (const [id, steps] of [['back', -1], ['next', 1]]) {
  $(id).onclick = () => { const to = onward(place, steps); if (to) go(to.stage, to.generation); else pause(); };
}
$('moment').oninput = () => { moment(Number($('moment').value)); pause(); };
for (const input of $('match').querySelectorAll('[name=view]')) input.onchange = () => draw(clock ? moments[at].part : 1);
$('match').addEventListener('close', () => { clearTimeout(clock); clock = 0; open = null; });

const lastPart = () => open.world.rounds || 0;

/** Shows one part of the open world's life. Where the history is long, the program may first have to play what came before. */
async function openPart(part, playing) {
  const here = open;
  clearTimeout(clock);
  clock = 0;
  $('part').disabled = true;
  try {
    if (part !== here.part) {
      $('generation').textContent = 'Working out this round.';
      const world = await ask('film?id=' + here.world.id + '&round=' + (part ? part + WIDER : 0));
      if (open !== here) return; // closed meanwhile
      Object.assign(here, { world, part });
    }
  } finally { $('part').disabled = false; }
  stages = lifeOf(here.world, part);
  worked = held = null;
  moments = replay();
  $('part').value = part;
  $('moment').max = moments.length - 1;
  if (playing) { moment(0); play(); } else { moment(moments.length - 1); pause(); }
}

const lost = (e) => { if (open) { pause(); $('generation').textContent = whyNot(e); } };
$('part').onchange = () => openPart(Number($('part').value), !matchMedia('(prefers-reduced-motion: reduce)').matches).catch(lost);

async function watch(id) {
  const world = await ask('film?id=' + id);
  const m = world.match, mine = m?.player === page.me?.address, points = m?.points || 0, his = m?.pip_points || 0;
  const you = mine ? 'You' : 'The player', theirs = world.owner === page.me?.address ? 'yours' : 'its owner’s';
  $('match-title').textContent = !m ? name(world.id) : m.winner === 'draw' ? 'A draw' : m.winner === 'pip' ? 'Pip wins' : mine ? 'You win' : 'The player wins';
  $('film').setAttribute('aria-label', 'The life of ' + name(world.id));
  $('match').dataset.won = !m ? '' : m.winner === 'pip' ? 'pip' : m.winner === 'draw' ? '' : 'you';
  $('score').hidden = !m;
  $('match-words').textContent = '';
  if (m) {
    $('score').replaceChildren(
      el('div', {}, el('b', { textContent: points }), you, el('p', { className: 'quiet small', textContent: '“' + says[m.guess] + '”' })),
      el('div', {}, el('b', { textContent: his }), 'Pip', el('p', { className: 'quiet small', textContent: '“' + says[m.pip_guess] + '”' })));
    $('match-words').textContent = (m.lived ? 'Life went on. ' : 'It died out. ') + 'A right prophecy is worth 10 points, and the squares left share 10 more. '
      + (m.guess === 'lives' || m.guess === 'dies' ? 'Up to 5 go to ' + (mine ? 'you' : 'the player') + ' for how much of ' + (mine ? 'your' : 'their') + ' own life survived. ' : 'Each side gets up to 5 for how much of its own life survived. ')
      + (m.winner === 'pip' ? 'Pip takes nothing else: no coins move, and the world is still ' + theirs + (world.next || world.asked ? ' and can still grow.' : '.') : 'Points are not coins, and the world is ' + theirs + ' whoever wins.');
  }
  if (world.grown.length) $('match-words').textContent += ' The match ended on the first board. On the bigger ones the chain keeps which squares live, not whose they are. Their colours follow the game’s own rule: a new square takes the colour of most of its parents.';
  if (world.side > 512) $('match-words').textContent += ' This shows its life up to ' + square(512) + '. The chain plays the wider boards itself, and the picture beside the world shows how they look now.';
  const colour = world.match?.color || Number([...world.boards[0]].find(Number)) || 3;
  $('sides').replaceChildren(...[[colour, m ? you : 'The player', true], [PIP, 'Pip', m || world.grown.length], [SOLVERS, 'Solvers', world.grown.some((g) => !g.own) || world.rounds]].filter((side) => side[2]).map(([c, who]) => {
    const li = el('li', {}, el('span', { textContent: who }), ' ', el('b'));
    li.dataset.color = c;
    li.style.setProperty('--c', c < 4 && mineOf(world) || 'var(--c' + c + ')');
    return li;
  }));
  $('match').querySelector('[name=view][value=squares]').checked = true;
  open = { world, part: 0 };
  $('part').replaceChildren(...Array.from({ length: lastPart() + 1 }, (_, i) => el('option', { value: i, textContent: i ? 'Round ' + count(i + 1) : 'From the match to ' + square(512) })));
  $('part-box').hidden = !lastPart();
  $('match').showModal();
  $('match-title').focus();
  // Who asked for less motion sees the end, and can start the replay.
  await openPart(0, !matchMedia('(prefers-reduced-motion: reduce)').matches);
}

/** Pip's squares come out of the block after the player's, so this waits for that one. */
async function settled(id) {
  first2.forget();
  choose(id);
  tell('Pip is drawing', 'His squares come out of the next block.', true);
  for (let tries = 0; tries < 60; tries++) {
    const world = await ask('world?id=' + id);
    if (world.settled) {
      await page.look();
      $('told').close();
      await watch(id);
      return;
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error('The next block takes long. The match will be among your worlds.');
}

sends($('play'), (f) => {
  const now = first2.count(0), next = first2.count(1);
  if (!now || !next) throw new Error('Draw on both boards, now and next.');
  // On an older chain a few squares in a row beat Pip nearly every time.
  if (now + next < (fair() ? 3 : 12)) throw new Error('Draw at least ' + (fair() ? 'three' : '12') + ' squares.');
  if (now > most(0) || next > most(1)) throw new Error('Draw at most ' + most(0) + ' squares now and ' + most(1) + ' next' + (fair() ? ', so that Pip has room for his answer.' : '.'));
  return [{ do: 'play', small: first2.text(0), big: first2.text(1), color: onChain(ink()), guess: f.guess }, ({ world }) => settled(world)];
});

// ---------- growing ----------

function form(id, world) {
  chosen = world;
  const f = $(id).querySelector('form');
  f.reset();
  f.querySelector('.wrong').hidden = true;
  $(id).showModal();
}

function askToGrow(w) {
  const { side, target, round, play, fee } = w.next;
  $('grow-title').textContent = round > 1 ? 'Let it live on' : 'Grow to ' + square(side);
  $('grow-words').textContent = 'Your computer looks for new squares that keep your world alive. You sign now, and once more when it has found them.'
    + (side === BEEP_JOINS ? ' On this board Beep comes to play against you.' : side === PLANET ? ' This is the last step: as wide as a planet.' : '');
  const row = (n, words) => [el('dt', { textContent: nice(n) + ' DUKT' }), el('dd', { textContent: words })];
  $('grow-price').replaceChildren(...row(fee, 'Set aside. It comes back if your computer finds the board.'),
    ...(w.stake ? [] : row(seen.minStake, 'Staked behind this world. You can take it back at any time.')));
  $('grow-task').textContent = play ? 'The new squares have to go on developing for ' + count(target) + ' generations. Each step is about four times as hard to find as the one before. The chain then plays the whole board for '
    + count(play) + ' generations, a little in every block. On the planet that all validators grow, only its first ' + square(512) + ' squares are planted.'
    : round > 1 ? 'The board stays ' + square(side) + '. New squares join a quarter of it, and life has to develop for ' + count(target) + ' more generations. The more rounds, the longer the search and the higher the fee.'
      : 'Life on the new board has to develop for ' + count(target) + ' generations' + (round ? '.' : ', ' + seen.times + ' times as many as now.');
  form('grow', w);
}
sends($('grow').querySelector('form'), (f) => {
  const { id, next, stake: has } = chosen;
  const drawing = sowing(chosen) ? handText(sowing(chosen).of(0)) : '';
  return [{ do: 'open_world', world: id, maxFee: next.maxFee, ...(drawing && { drawing }), ...(f.mine && !has && { amount: number(seen.minStake) }) }, f.mine ? looks(id) : 'Your world wants to grow'];
});

function automate(w) {
  $('auto-words').textContent = 'When your part of the waiting fees covers what growing costs, the world asks for a bigger board by itself. Pip’s purse helps, and your deposit pays the rest. Growing costs '
    + nice(w.carries.cost) + ' DUKT now.';
  form('auto', w);
}
sends($('auto').querySelector('form'), (f) => [{ do: 'automate_world', world: chosen.id, amount: f.amount }, 'Your world grows by itself']);

function stake(w) {
  $('join-words').textContent = 'Only who stakes at least ' + nice(seen.minStake) + ' DUKT can hand in an answer. You can take it back at any time. A false answer burns ' + seen.burned
    + '% of it, and this program checks each answer before you sign.';
  form('join', w);
  $('join').querySelector('input').value = number(seen.minStake);
}
sends($('join').querySelector('form'), (f) => [{ do: 'join_world', world: chosen.id, amount: f.amount }, looks(chosen.id)]);

/** After a stake: this computer begins to look at once. */
const looks = (id) => async (block, fee) => {
  await search(id);
  tell('Your computer is looking', 'When it has found the board, press “Finish growing” on the world. ' + landed(block, fee));
};
sends($('give').querySelector('form'), (f) => [{ do: 'give_world', world: chosen.id, to: f.to }, 'Given']);

// ---------- a world from the website's game ----------

let saved = null; // the text of the chosen file, once it looks like a world

function unpick() {
  saved = null;
  $('bring-board').hidden = true;
  $('bring-words').textContent = '';
  $('bring').querySelector('.wrong').hidden = true;
}
$('bring-open').onclick = () => {
  $('bring').querySelector('form').reset();
  unpick();
  $('bring-cost').textContent = 'The NFT costs ' + nice(seen.mintFee) + ' DUKT, which is burned, and the network’s fee.';
  $('bring').showModal();
};
$('bring').querySelector('input').onchange = async ({ currentTarget: input }) => {
  unpick();
  const file = input.files[0];
  if (!file) return;
  try {
    // A real one is far smaller. dukat-wallet and the chain check what is in it.
    const text = file.size < 200_000 ? await file.text() : '';
    if (file !== input.files[0]) return; // another file was picked meanwhile
    const worlds = JSON.parse(text), last = worlds.at(-1), side = 32 * 2 ** last.level;
    if (last.end.length !== side * side) throw new Error('not a board');
    paint($('bring-board'), side, (i) => Number(last.end[i]));
    $('bring-board').setAttribute('aria-label', 'How the world ended');
    $('bring-board').hidden = false;
    $('bring-words').textContent = square(side) + ' board · ' + plural(last.generations, 'generation', 'generations')
      + (worlds.length > 1 ? '. The ' + square(32) + ' board it began with becomes your NFT, and the bigger ones are kept as its history.' : '');
    saved = text;
  } catch {
    const wrong = $('bring').querySelector('.wrong');
    wrong.textContent = 'This is not a world the game saved.';
    wrong.hidden = false;
  }
};
sends($('bring').querySelector('form'), () => {
  if (!saved) throw new Error('Pick the file the game saved.');
  return [{ do: 'bring_world', file: saved }, 'Your world is on the chain'];
});

const search = async (world, planet = false) => { await ask('search', { address: page.me.address, world, planet }); await page.look(); };

const solved = ({ accepted, paid, ...block }, fee) => (accepted
  ? tell('That is the answer', 'You were paid ' + nice(paid) + ' DUKT. ' + landed(block, fee))
  : tell('That was no answer', 'The board settled too early, and a part of your stake was burned. ' + landed(block, fee)));
const opened = ({ planet, ...block }, fee) => tell('A new planet', 'It is planet ' + count(planet) + ' in the big world, and its first land is yours. ' + landed(block, fee));

let naming = null; // the world whose planet the open form is about
function openPlanet(w) {
  naming = w;
  const form = $('open').querySelector('form');
  form.reset();
  form.querySelector('.wrong').hidden = true;
  $('open-words').textContent = 'You set ' + nice(seen.planetFee) + ' DUKT aside, and can take it back until the planet opens. Then half is burned, and half goes to Pip’s purse. The NFT of the first land costs ' + nice(seen.landFee) + ' DUKT, and the network’s fee comes on top.';
  $('open').showModal();
}
sends($('open').querySelector('form'), (f) => [{ do: 'ask_planet', world: naming.id, name: f.name }, 'Now look for your planet']);

/** What this computer is doing for a world that wants to grow, or to open its planet. */
function work(w, planet = false) {
  if (!page.me || !(planet ? w.sought?.mine : w.stake)) return null;
  const s = seen.search?.world === w.id && seen.search.address === page.me.address && Boolean(seen.search.planet) === planet ? seen.search : null;
  const box = el('div', { className: 'search' });
  const acts = el('div', { className: 'acts' });
  const button = (text, className, act) => acts.append(el('button', { type: 'button', textContent: text, className, onclick: act }));
  const quietly = (act) => async () => { try { await act(); } catch (e) { tell('Not done', whyNot(e)); } };
  if (!s) {
    box.append(el('p', { textContent: planet ? 'Your computer can look for the planet. It often takes less than a minute.' : 'You are in. Your computer can look for the board now.' }));
    button('Start the search', 'go', quietly(() => search(w.id, planet)));
  } else if (s.found) {
    box.append(el('p', { textContent: (planet ? 'The planet is found.' : 'The board is found.') + ' It waits here until you sign it.' }), el('p', { className: 'quiet', textContent: 'Found after ' + plural(s.tries, 'try', 'tries') + ' in ' + time(s.seconds) + '.' }));
    button(planet ? 'Open its planet' : 'Finish growing', 'go', press({ do: planet ? 'find_planet' : 'solve_world', world: w.id, nonce: s.nonce }, planet ? opened : solved));
  } else {
    box.append(el('p', { textContent: 'Looking. ' + plural(s.tries, 'try', 'tries') + ' in ' + time(s.seconds) + '.' }));
    if (!planet) box.append(el('p', { textContent: 'Each try plays a new board, which has to live for ' + count(w.asked.target) + ' generations.' }));
    if (s.usual && s.tries > 9 && s.seconds) box.append(el('p', { textContent: 'On average it takes about ' + count(s.usual) + ' tries: ' + time(Math.round(s.usual * s.seconds / s.tries)) + ' on this computer. Luck decides, so it can end at once or take several times longer.' }));
    box.append(el('p', { className: 'quiet small', textContent: 'It goes on when you close this page, until you stop it or end dukat-wallet. When you open that again, it goes on from here.' }));
    button('Stop', 'cancel', quietly(() => search('')));
  }
  box.append(acts);
  return box;
}

// ---------- the worlds ----------

/** A world's picture, in the colours of who holds the squares, on a new canvas or on the one that is there. The board changes only when the world grows. */
function picture(w, canvas = null) {
  if (canvas) canvas.dataset.world = w.id;
  else {
    canvas = el('canvas', { width: Math.max(256, Math.min(512, w.side)), height: Math.max(256, Math.min(512, w.side)) });
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', 'The board now');
  }
  if (!w.settled) return canvas;
  const show = (got) => {
    if (canvas.dataset.world && canvas.dataset.world !== w.id) return; // another world is there now
    if (got?.points) {
      // A point stands for up to 1,024 squares, and few of them live at once.
      const points = fromBase64(got.points), colour = w.match?.color || 3;
      paint(canvas, 512, (i) => (points[i] ? colour : 0), 1, (i) => Math.min(1, 0.15 + Math.sqrt(points[i] / 100)), mineOf(w));
    } else if (got?.now) paint(canvas, got.side, (i) => Number(got.now[i]), 1, null, mineOf(w));
  };
  const key = [w.side, w.generations, w.walked, w.playing?.done].join(), had = boards.get(w.id);
  if (had?.key === key) had.got.then(show);
  else {
    const now = { key, got: ask('world?id=' + w.id).catch(() => { boards.delete(w.id); return null; }) };
    boards.set(w.id, now);
    if (had) had.got.then((got) => { show(got); return now.got; }).then(show); // the picture before stays until the new one is here
    else now.got.then(show);
  }
  return canvas;
}

const holds = { alive: 'It still has room for payments, so it does not ask yet. To grow it now, press “Grow it”.', growing: 'It is growing now.', waiting: 'The waiting fees do not cover the cost yet.', deposit: 'The deposit is too small. Add to it.', biggest: 'This is the biggest board there is.' };

/** What a world does for payments, for its owner. */
function carrying(k) {
  const box = el('div', { className: 'search' });
  const line = (words, className = 'quiet') => box.append(el('p', { className, textContent: words }));
  line('Carried ' + plural(k.carried, 'payment', 'payments') + ' · ' + (k.rests ? 'It rests until it grows' : 'Room for ' + count(k.room) + ' more'), '');
  line('You earn ' + k.share + '% of each carrying fee. Not collected yet: ' + nice(k.earned) + ' DUKT');
  if (k.cost) {
    line(plural(k.waiting, 'fee waits', 'fees wait') + ' for it to grow, of at most ' + count(k.mostWaiting) + '. They would bring you ' + nice(k.worth) + ' DUKT.');
    line('Growing costs ' + nice(k.cost) + ' DUKT' + (number(k.helps) === '0' ? '.' : ', and Pip’s purse gives ' + nice(k.helps) + ' of it.'));
  }
  if (k.automatic) line('Grows by itself · Deposit ' + nice(k.deposit) + ' DUKT. ' + (holds[k.holds] || ''));
  return box;
}

/** A world of somebody else that wants to grow, or that this wallet has a stake in. */
function card(w) {
  const text = el('div', {}, el('h3', { textContent: name(w.id) }));
  const line = (words, className = 'quiet') => text.append(el('p', { className, textContent: words }));
  const acts = el('div', { className: 'acts' });
  const button = (words, act, className = '', title = '') => acts.append(el('button', { type: 'button', textContent: words, className, title, onclick: act }));
  line(square(w.side) + ' board · ' + plural(w.generations, 'generation', 'generations'));
  if (w.asked) line('Wants ' + (w.asked.side > w.side ? square(w.asked.side) : 'round ' + count(w.asked.round)) + ', and pays ' + nice(w.asked.fee) + ' DUKT to whoever finds it.', '');
  if (w.stake) line('Your stake: ' + nice(w.stake) + ' DUKT');
  if (w.asked) text.append(work(w) || '');
  if (page.me && w.asked && !w.stake) button('Help it grow', () => stake(w), 'go', 'You stake a little, and your computer searches for the bigger board. If it finds one first, the fee is yours.');
  button('Watch its life', look_at(w));
  if (w.stake) button('Take your stake back', press({ do: 'leave_world', world: w.id }, 'Your stake is back'), '', 'Without it you cannot finish a search here.');
  text.append(acts);
  return el('li', { className: 'block world' }, picture(w), text);
}

// ---------- your world, one step at a time ----------

const CHOSEN = 'dukat-world';
let shown = localStorage.getItem(CHOSEN) || ''; // the world on the page, or "new" for the drawing
function choose(id) {
  shown = id;
  localStorage.setItem(CHOSEN, id);
}
const look_at = (w) => async () => { try { await watch(w.id); } catch (e) { tell('Not done', whyNot(e)); } };
const quietly = (act) => async () => { try { await act(); } catch (e) { tell('Not done', whyNot(e)); } };
const searching = (s) => 'Your computer has tried ' + plural(s.tries, 'board', 'boards') + ' in ' + time(s.seconds) + '.'
  + (s.usual && s.tries > 9 && s.seconds ? ' It usually takes about ' + time(Math.round(s.usual * s.seconds / s.tries)) + ', sometimes much longer.' : '');

/** The drawing for the next board of the world on the page. Nothing of it is sent before “Grow it” is signed. */
let sown = null;
const sowing = (w) => sown?.key === w.id + '/' + w.next?.side ? sown.draw : null;
let corner = null; // the old board's last squares, which lie in the corner of the field
const zoomField = $('next-state').querySelector('figcaption');
const field = easel($('next-draw'), {
  n: HAND, hold: inHand, ink, zoomed: zoomBar(zoomField, (by) => field.zoom(by)), open: () => Boolean(sown),
  paint: (g, c) => {
    if (corner) for (const [who, colour] of [[1, ink()], [4, css('--c4')], [5, css('--c5')]]) squaresOn(g, c, corner.map((v) => (v === who ? 1 : 0)), colour);
    else { // of a wide board the page has only a small picture
      g.save(); g.beginPath(); g.rect(0, 0, CORNER * c, CORNER * c); g.clip(); g.strokeStyle = css('--rule'); g.lineWidth = 2;
      for (let k = -CORNER; k < CORNER; k += 2) { g.beginPath(); g.moveTo(k * c, 0); g.lineTo((k + CORNER) * c, CORNER * c); g.stroke(); }
      g.restore();
    }
    squaresOn(g, c, sown ? sown.draw.of(0) : given ?? [], ink());
    lines(g, HAND, css('--rule'));
    g.strokeStyle = css('--hue'); g.lineWidth = 4; g.strokeRect(-4, -4, CORNER * c + 4, CORNER * c + 4);
  },
  free: (squares) => squares.every((i) => onNew(i) && !sown.draw.of(0)[i]) && squares.length + sown.draw.count(0) <= seen.hand,
  put: (squares) => {
    const left = seen.hand - sown.draw.count(0);
    if (squares.length > left) return tellHand('Only ' + plural(left, 'square', 'squares') + ' left. Undo something first.');
    if (squares.some((i) => !onNew(i))) return tellHand('Your world lives there. Choose new ground.');
    if (squares.some((i) => sown.draw.of(0)[i])) return tellHand('You drew there already.');
    tellHand(''); sown.draw.put(0, squares);
  },
  pen: (squares, begins) => {
    if (begins && !onNew(squares[0])) tellHand('Your world lives there. Choose new ground.');
    sown.draw.pen(0, squares.filter(onNew), begins, seen.hand);
  },
  tells: (x, y) => tellHand('Row ' + (y + 1) + ', column ' + (x + 1)),
});
let given = null; // a drawing that is signed already
/** One animal and a few seeds, on free places. */
function sowByChance() {
  const cells = new Uint8Array(HAND * HAND), any = (list) => list[Math.floor(Math.random() * list.length)];
  let left = seen.hand;
  for (let turn = 0; turn < 60 && left > 4; turn++) {
    const { rows } = left === seen.hand ? any(KINDS.zodiac) : any([...KINDS.seeds, ...KINDS.conway.slice(0, 3)]);
    const at = inside(rows, Math.floor(Math.random() * HAND), Math.floor(Math.random() * HAND), HAND);
    if (at.length <= left && at.every((i) => onNew(i) && !cells[i])) { for (const i of at) cells[i] = 1; left -= at.length; }
  }
  sown.draw.all([cells]);
}
const forField = { zooms: true, undo: () => sown.draw.undo(), canUndo: () => sown?.draw.canUndo(), clear: () => sown.draw.all([new Uint8Array(HAND * HAND)]), forMe: sowByChance, keep: () => trimmed(sown.draw.of(0), HAND),
  get most() { return seen.hand; } };
function sownNow() {
  if (sown && seen) { $('next-left').textContent = seen.hand - sown.draw.count(0) + ' left'; showMenu(); }
  field.draw();
}
function recolour(w) { picture(w, $('now-board')); picture(w, $('next-board')); field.draw(); shelf(seen.worlds.filter((o) => o.owner === page.me.address)); }

/** The next board: to draw on when the world can grow, and to look at while it does. The chain says whether it takes drawings ("hand"). */
function nextBoard(w, step) {
  const wider = (w.playing || w.asked || w.next)?.side, more = wider > w.side, draws = Boolean(more && seen.hand && step === 'grow');
  $('next-state').hidden = !more;
  $('now').classList.toggle('alone', !more);
  given = w.asked?.drawing ? handCells(w.asked.drawing) : null;
  if (!draws) sown = null;
  else if (!sowing(w)) sown = { key: w.id + '/' + w.next.side, draw: drawing([HAND], sownNow) };
  $('next-draw').hidden = !draws && !given; $('next-plain').hidden = draws || Boolean(given);
  $('now-colours').hidden = $('now-menu').hidden = !draws;
  $('next-words').hidden = zoomField.querySelector('.zoom').hidden = !draws;
  $('next-left').textContent = draws ? seen.hand - sown.draw.count(0) + ' left' : '';
  if (!more) return;
  $('next-wide').textContent = square(wider);
  if (!draws && !given) { picture(w, $('next-board')); return; }
  $('next-words').textContent = (w.side === CORNER ? 'Your world keeps its corner. Draw on the new ground.' : 'Close up: the corner of your world. Draw on the new ground.') + ' Pip answers here with up to 5% fewer squares.';
  if (draws) serve($('now-menu'), forField, () => recolour(w));
  const key = w.id + '/' + w.side;
  if (field.key === key) { field.draw(); return; }
  field.key = key; corner = null; field.zoom(0);
  boards.get(w.id)?.got.then((got) => {
    if (field.key !== key || !got?.now || got.side !== w.side) return;
    corner = new Uint8Array(HAND * HAND);
    for (let i = 0; i < CORNER * CORNER; i++) {
      const who = Number(got.now[(w.side - CORNER + Math.floor(i / CORNER)) * w.side + w.side - CORNER + (i % CORNER)]);
      corner[Math.floor(i / CORNER) * HAND + (i % CORNER)] = who && who < 4 ? 1 : who;
    }
    field.draw();
  });
}

/** The match against Beep on a real piece of this world, which the wallet reads from the chain. */
const againstBeep = (w) => playBeep(w, show, async (place) => {
  try {
    const got = await ask('ground?id=' + w.id + '&place=' + place);
    return { ...got, board: fromBase64(got.board) };
  } catch (e) { throw new Error(whyNot(e)); }
});

/** The one thing to do now: a title, a sentence, and at most one button. */
const STEPS = {
  pip: () => ['Pip is drawing', 'He answers in the next block.'],
  grow: (w) => [w.next.round > 1 ? 'It can live on' : 'Ready to grow', w.next.round > 1 ? 'The next round puts new squares on the board.' : seen.hand ? 'Draw on the next board, then let it grow.' : 'The next board is ' + square(w.next.side) + '.', 'Grow it', () => askToGrow(w)],
  stake: (w) => ['Somebody has to look', 'Your world wants to grow, and your computer can look for the board.', 'Start the search', () => stake(w)],
  look: (w) => ['Ready to look', 'Your computer can look for the bigger board now.', 'Start the search', quietly(() => search(w.id))],
  looking: (w, s) => ['Your computer is looking', searching(s) + ' You can close this page meanwhile.'],
  finish: (w, s) => ['The board is found', 'Sign once more, and your world grows to ' + square(w.asked.side) + '.', 'Finish growing', press({ do: 'solve_world', world: w.id, nonce: s.nonce }, solved)],
  playing: (w) => ['Your world is growing', 'The chain plays the new board of ' + square(w.playing.side) + ': generation ' + count(w.playing.done) + ' of ' + count(w.playing.of) + '. You have nothing to do.'],
  beep: (w) => ['Beep wants to play', 'Your world is ' + square(w.side) + ' now. Pip says: “' + LINES.pip + '”', 'Play Beep', () => againstBeep(w)],
  vote: (w) => ['As wide as it gets here', 'This chain allows boards up to ' + square(w.side) + ' today. Boards up to ' + square(PLANET) + ' come with an upgrade that the members vote on.', 'To the votes', () => { location.href = '/'; }],
  empty: () => ['Nothing lived here', 'This world cannot grow. Draw another one.', 'Begin another world', () => { choose('new'); show(); }],
  planet: (w) => ['As wide as a planet', 'Your world is finished. Now it can become the first land of a planet in the big world.', 'Open its planet', () => openPlanet(w)],
  'planet-look': (w) => ['Now find your planet', 'It often takes less than a minute.', 'Start the search', quietly(() => search(w.id, true))],
  'planet-looking': (w, s) => ['Looking for your planet', searching(s)],
  'planet-found': (w, s) => ['Your planet is found', 'Sign once more, and it opens.', 'Open its planet', press({ do: 'find_planet', world: w.id, nonce: s.nonce }, opened)],
  join: (w) => ['As wide as a planet', 'Your world is finished. Now it becomes a planet of its own. Give it a name, and pick its place on the map of all planets.', 'Name your planet', () => { location.href = 'map.html#world=' + w.id; }],
  visit: (w) => ['Your planet is open', w.planet.name + ' waits for you in the big world.', 'Go there', () => { location.href = 'realm.html#planet=' + w.planet.id; }],
  done: () => ['As wide as a planet', 'Your world is finished, and it stays yours.', 'Begin another world', () => { choose('new'); show(); }],
};

/** Changes a part of the page only when it would look different, so that a refresh takes nobody's focus. */
function part(host, nodes) {
  const next = el('div', {}, ...nodes);
  const old = host.childNodes, same = old.length === next.childNodes.length && [...old].every((n, i) => n.isEqualNode(next.childNodes[i]));
  if (same && host.dataset.for === shown) return;
  const at = [...host.querySelectorAll('button')].indexOf(document.activeElement);
  host.dataset.for = shown;
  host.replaceChildren(...next.childNodes);
  if (at >= 0) (host.querySelectorAll('button')[at] || $('now-title')).focus();
}

const ROBOT = '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 3v5M2.5 15v6M29.5 15v6"/><rect x="5" y="8" width="22" height="19" rx="5"/><path class="eyes" d="M10 14h4v5h-4zM18 14h4v5h-4z"/></svg>';
const RING = '<svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="9"/><path d="M8.5 21C3 24.5 1 26 2 27.5c2 2.5 27-15 27.5-19C30 6 26 7.500 23 9.300"/></svg>';
function ladder(side) {
  part($('ladder'), WIDTHS.map((n) => {
    const li = el('li', { className: (n < side ? 'done' : n === side ? 'now' : '') + (n === BEEP_JOINS ? ' beep' : n === PLANET ? ' planet' : ''), title: square(n) });
    if (n === side) li.setAttribute('aria-current', 'step');
    li.append(el('span', { className: 'unseen', textContent: square(n) + (n === BEEP_JOINS ? ', Beep joins' : n === PLANET ? ', a planet' : '') }));
    if (n === BEEP_JOINS || n === PLANET) li.insertAdjacentHTML('beforeend', n === PLANET ? RING : ROBOT);
    return li;
  }));
  $('way').textContent = side >= PLANET ? 'All the way: ' + square(PLANET) + '.' : (side ? 'Now ' + square(side) : 'It begins with ' + square(FIRST)) + ' · '
    + (side < BEEP_JOINS ? 'Beep joins at ' + square(BEEP_JOINS) : 'Beep plays now') + ' · A planet at ' + square(PLANET);
}

function stand(w) {
  const s = seen.search?.address === page.me.address ? seen.search : null, all = met(w.id), step = nextStep(w, s, all);
  const [title, words, press_, act] = STEPS[step](w, s);
  if ($('now-title').textContent !== title) $('now-title').textContent = title;
  if ($('now-words').textContent !== words) $('now-words').textContent = words;
  $('now-bar').hidden = !w.playing;
  if (w.playing) Object.assign($('now-bar'), { max: w.playing.of, value: w.playing.done });
  const button = (words, act, className = '', title = '') => el('button', { type: 'button', textContent: words, className, title, onclick: act });
  // The number of the answer belongs to the button, so the button changes with it.
  const go = press_ ? [button(press_, act, 'go')] : [];
  if (go[0]) go[0].dataset.step = step + (s?.nonce || '') + (w.next?.maxFee || '');
  part($('now-go'), go);
  picture(w, $('now-board'));
  $('now-wide').textContent = square(w.side);
  nextBoard(w, step);

  const m = w.match, facts = [], line = (words) => facts.push(el('p', { textContent: words })), acts = [];
  line(name(w.id) + ' · ' + square(w.side) + ' · ' + (w.rounds && w.side === 512 ? 'round ' + count(w.rounds + 1) + ' · ' : '') + plural(w.generations, 'generation', 'generations'));
  if (m) line('The match with Pip: you ' + (m.points || 0) + ', Pip ' + (m.pip_points || 0));
  for (const [side, r] of Object.entries(all)) line('Beep on ' + square(side) + ': won ' + r.wins + ' of ' + r.played);
  if (w.asked) line('You set ' + nice(w.asked.fee) + ' DUKT aside for whoever finds the board. The new one has to develop for ' + plural(w.asked.target, 'generation', 'generations') + '.');
  if (w.stake) line('Your stake: ' + nice(w.stake) + ' DUKT');
  if (w.carries) facts.push(carrying(w.carries));
  const add = (when, ...of) => { if (when) acts.push(button(...of)); };
  add(w.settled, 'Watch its life', look_at(w), '', 'Plays the whole life of this world. It costs nothing.');
  add(step === 'looking' || step === 'planet-looking', 'Stop looking', quietly(() => search('')));
  add(w.settled && w.side >= BEEP_JOINS && !w.playing && step !== 'beep', 'Play Beep', () => againstBeep(w));
  add(step === 'beep' && w.next, 'Grow it', () => askToGrow(w), '', 'You need not play Beep first.');
  add(w.opens && step !== 'planet', 'Open its planet', () => openPlanet(w), '', 'Your world becomes the first land of a new planet in the big world. You see the fee first.');
  add(w.planet && step !== 'visit', 'Go to its planet', () => { location.href = 'realm.html#planet=' + w.planet?.id; });
  add(w.settled, 'Lay it in your city', () => { location.href = 'city.html#mosaic=' + w.id; }, '', 'Your world becomes a mosaic on the market square of your city. It costs nothing and changes nothing else.');
  add(w.carries && number(w.carries.earned) !== '0', 'Collect ' + nice(w.carries?.earned || '0') + ' DUKT', press({ do: 'collect_world', world: w.id }, 'Collected'), '', 'Brings what this world has earned into your wallet.');
  add(w.asked, 'Take the request back', press({ do: 'close_world', world: w.id }, 'Closed. The fee is back'), '', 'The fee you set aside returns to you, and the world stays as it is.');
  add(w.sought?.mine, 'Take the planet request back', press({ do: 'drop_planet', world: w.id }, 'Stopped. The fee is back'), '', 'The fee you set aside returns to you, and the world stays as it is.');
  add(w.stake, 'Take your stake back', press({ do: 'leave_world', world: w.id }, 'Your stake is back'), '', 'Without it you cannot finish a search here.');
  add(w.carries?.cost, w.carries?.automatic ? 'Add to the deposit' : 'Grow automatically', () => automate(w), '', 'The world asks for bigger boards by itself and pays from a deposit. You can stop at any time.');
  add(w.carries?.automatic, 'Stop growing automatically', press({ do: 'pause_world', world: w.id }, 'Paused. The unused deposit is back'));
  add(w.settled && !w.asked && !w.playing, 'Give it away', () => form('give', w));
  part($('now-facts'), facts);
  part($('now-acts'), acts);
}

/** Small pictures of all worlds, and the way to a new one. */
function shelf(own) {
  $('all-worlds').hidden = !own.length;
  const item = (id, picture, words) => {
    const b = el('button', { type: 'button', onclick: () => { choose(id); show(); $('ladder').scrollIntoView({ block: 'nearest' }); } }, picture, el('span', { textContent: words }));
    b.setAttribute('aria-pressed', String(shown === id));
    return el('li', {}, b);
  };
  replace($('mine'), [...own.map((w) => item(w.id, picture(w), square(w.side))), item('new', el('b', { textContent: '+' }), 'Begin another')]);
}

const nothing = (words) => [el('li', { className: 'block quiet', textContent: words })];

function show() {
  const me = page.me;
  block(seen.height);
  $('closed').hidden = Boolean(me);
  $('table').hidden = !me;
  document.body.classList.toggle('ready', Boolean(me));
  $('bringing').hidden = !me;
  $('cost').textContent = number(seen.balance || '0') === '0' && me ? 'You have no test coins yet. Someone has to send you some first.' : 'It costs ' + nice(seen.mintFee) + ' DUKT and the network’s fee. You have ' + nice(seen.balance || '0') + ' test DUKT.';
  for (const span of document.querySelectorAll('[data-rule]')) span.textContent = nice(String(seen[span.dataset.rule]));
  $('rule').textContent = 'A bigger board has to develop for ' + seen.times + ' times as many generations as the world has lived. From ' + square(512) + ' on, each step is about four times as hard to find as the one before, until the board is as wide as a planet, ' + square(PLANET) + '. Whoever finds one is paid the owner’s fee.';
  // The biggest first. A match that waits for Pip comes before them.
  const worlds = seen.worlds.toSorted((a, b) => Number(a.settled) - Number(b.settled) || b.generations - a.generations || (a.id < b.id ? -1 : 1));
  const own = worlds.filter((w) => w.owner === me?.address);
  const others = worlds.filter((w) => w.owner !== me?.address && (w.asked || w.stake));
  if (me) {
    if (shown !== 'new' && !own.some((w) => w.id === shown)) shown = first(own, seen.search)?.id || 'new';
    const w = own.find((o) => o.id === shown);
    $('now').hidden = !w;
    $('play').hidden = Boolean(w);
    ladder(w ? w.side : 0);
    if (w) stand(w);
    else {
      $('ask').textContent = fair() ? 'How many squares live after 24 generations?' : 'Will anything still live after 24 generations?';
      $('ends-fair').hidden = $('ends-words').hidden = !fair(); $('ends-old').hidden = fair();
      $('pip-words').textContent = fair() ? 'Pip answers only here: with as many squares as you drew on both boards, or up to 5% fewer.' : 'Pip answers on both boards, never with more squares than you.';
      serve($('play-menu'), forPlay, againPlay);
      againPlay();
    }
    shelf(own);
  }
  $('help-title').textContent = 'Help others grow' + (others.length ? ' (' + others.length + ')' : '');
  replace($('asked'), others.length ? others.map(card) : nothing('Nobody else asks for a bigger board now.'));
}

async function look() {
  const who = page.me?.address;
  const next = await ask('game' + (who ? '?address=' + who : ''));
  if (who !== page.me?.address) return;
  if (page.me && next.chainId !== page.me.chainId) { page.me = null; return look(); } // another chain began: connect again
  seen = next;
  show();
}

await begin(look);
// While this computer looks for a board, the page counts along.
setInterval(() => { if (seen?.search && !seen.search.found && !page.busy && !document.hidden) page.look(); }, 1000);

// ---------- the world of the day ----------

let day = null; // the day on the screen
let dayRuns = 0; // the film that plays, or 0

const dateOf = (number) => new Date(number * 86_400_000).toLocaleDateString('en', { dateStyle: 'long', timeZone: 'UTC' });

function showDay(v) {
  day = v;
  $('daily').hidden = false;
  paint($('daily-board'), v.side, (i) => Number(v.board[i]));
  const alive = ['red', 'green', 'blue'].map((colour, i) => count(v.alive[i]) + ' ' + colour).join(', ');
  $('daily-date').textContent = dateOf(v.number);
  $('daily-words').textContent = 'Generation ' + count(v.generation) + ' of ' + count(v.generations) + '. Alive: ' + alive + '.' + (v.settled ? ' Since generation ' + count(v.settled) + ' it only repeats itself.' : '');
  $('daily-board').setAttribute('aria-label', 'The board at generation ' + count(v.generation));
  $('daily-back').disabled = v.number <= v.first;
  $('daily-next').disabled = v.number >= v.newest;
  showPick(v);
}

// ---------- the pick: red, green or blue, before noon ----------

const NAMES = ['', 'red', 'green', 'blue'];
const named = (colours) => colours.map((c) => NAMES[c]).join(' and ') || 'none, nothing lives';
const clockAt = (at) => at.toLocaleTimeString('en', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const verdict = (v, mine) => 'You picked ' + NAMES[mine] + '. The most squares at midnight: ' + named(mostOf(v)) + '. ' + (stands(v, mine) === 'right' ? 'You were right.' : 'Not this time.');

function showPick(v) {
  const mine = picks()[v.number] || 0, now = stands(v, mine);
  for (const one of $('daily-picks').querySelectorAll('input')) { one.checked = Number(one.value) === mine; one.disabled = !isOpen(v); }
  $('daily-picks').hidden = isOver(v) && !mine;
  const end = 'The day ends at midnight UTC, ' + clockAt(midnight(v.number)) + ' on your clock.';
  $('daily-says').textContent = now === 'right' || now === 'wrong' ? verdict(v, mine)
    : now === 'none' ? 'The most squares at midnight: ' + named(mostOf(v)) + '. You did not pick that day.'
    : now === 'late' ? 'Picking has ended for today. ' + end + ' Then a new world begins, and you can pick again.'
    : (now === 'waits' ? 'You picked ' + NAMES[mine] + '. ' : '') + (isOpen(v) ? (mine ? 'You can change it' : 'Pick') + ' until noon UTC, ' + clockAt(noon(v.number)) + ' on your clock. ' : '') + end;
  $('daily-title').textContent = 'The world of the day' + (now === 'open' ? ': pick a colour' : '');
  showLast(v);
}

const ends = new Map(); // how earlier days ended, asked for once
/** How the last day with a pick ended. It stands beside the newest day, because that is where somebody comes back to. */
async function showLast(v) {
  const all = picks(), n = v.number === v.newest ? lastPicked(all, v.number) : 0;
  if (n && !ends.has(n)) await ask('today?day=' + n).then((d) => ends.set(n, d), () => {});
  if (day !== v) return;
  const then = ends.get(n);
  $('daily-last').hidden = !then;
  if (then) $('daily-last').textContent = dateOf(n) + ': ' + verdict(then, all[n]);
}
$('daily-picks').addEventListener('change', (e) => {
  if (!isOpen(day)) return showPick(day);
  if (!pick(day.number, Number(e.target.value))) { $('daily-says').textContent = 'This browser keeps nothing, so your pick is lost.'; e.target.checked = false; return; }
  showPick(day);
});

/** Asks for a day and shows it. A step to a day on which the chain stood still goes on to the one after it. */
async function askDay(number, step = 0) {
  stopDay();
  for (let n = number; ; n += step) {
    try { return showDay(await ask('today' + (n ? '?day=' + n : ''))); } catch { if (!step || n <= day.first || n >= day.newest) return; }
  }
}

function stopDay() {
  clearInterval(dayRuns);
  dayRuns = 0;
  $('daily-film').textContent = 'Watch it from midnight';
}

$('daily-back').addEventListener('click', () => askDay(day.number - 1, -1));
$('daily-next').addEventListener('click', () => askDay(day.number + 1, 1));
$('daily-film').addEventListener('click', async () => {
  if (dayRuns) { stopDay(); showDay(day); return; }
  const v = await ask('today?film&day=' + day.number).catch(() => null);
  if (!v) return;
  stopDay();
  $('daily-film').textContent = 'Stop';
  let at = 0;
  const next = () => {
    if (at >= v.film.length) { stopDay(); showDay(v); return; }
    const cells = v.film[at];
    paint($('daily-board'), v.side, (i) => Number(cells[i]));
    at++;
  };
  dayRuns = setInterval(next, 120);
  next();
});
askDay(0);
setInterval(() => { if (!document.hidden && !dayRuns && (!day || day.number === day.newest)) askDay(0); }, 60_000);
