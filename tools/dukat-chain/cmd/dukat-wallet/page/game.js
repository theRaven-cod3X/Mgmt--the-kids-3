// The game page: a match against Pip, the worlds it leaves, and the search that makes them grow.
// The chain decides every match and checks every answer. This page only draws and asks.
import { $, ask, begin, block, el, fromBase64, landed, nice, number, page, press, replace, sends, tell, whyNot } from './keplr.js';

let seen = null; // the last answer to "game"
let chosen = null; // the world an open form is about
const boards = new Map(); // what a world's board looked like at a generation, so it is asked for once

const name = (id) => 'World ' + id.slice(0, 6);
const count = (n) => Number(n).toLocaleString('en');
const plural = (n, one, more) => count(n) + ' ' + (n === 1 ? one : more);
const time = (s) => (s < 1 ? 'less than a second' : s < 90 ? plural(s, 'second', 'seconds') : plural(Math.round(s / 60), 'minute', 'minutes'));
const square = (n) => count(n) + ' × ' + count(n);

// ---------- drawing ----------

/** A board of buttons. The arrow keys move, and a finger or a mouse draws a line. */
function grid(host, n) {
  const cells = Array.from({ length: n * n }, (_, i) => el('button', { type: 'button', tabIndex: i ? -1 : 0 }));
  const on = new Uint8Array(n * n);
  const set = (i, value) => {
    on[i] = value;
    cells[i].setAttribute('aria-pressed', String(Boolean(value)));
  };
  cells.forEach((c, i) => { c.setAttribute('aria-label', 'Row ' + (Math.floor(i / n) + 1) + ', column ' + ((i % n) + 1)); set(i, 0); });
  host.append(...cells);
  let paint = null; // what a line draws: alive or empty, whichever its first square was not
  const under = (e) => cells.indexOf(document.elementFromPoint(e.clientX, e.clientY));
  host.addEventListener('pointerdown', (e) => {
    const i = under(e);
    if (i < 0 || e.button) return;
    host.setPointerCapture(e.pointerId);
    paint = on[i] ? 0 : 1;
    set(i, paint);
    tally();
  });
  host.addEventListener('pointermove', (e) => { const i = paint === null ? -1 : under(e); if (i >= 0 && on[i] !== paint) { set(i, paint); tally(); } });
  for (const end of ['pointerup', 'pointercancel']) host.addEventListener(end, () => { paint = null; });
  // The pointer has done its work above. A click without one comes from the keyboard or a screen reader.
  host.addEventListener('click', (e) => { const i = cells.indexOf(e.target); if (i >= 0 && e.detail === 0) { set(i, on[i] ? 0 : 1); tally(); } });
  host.addEventListener('keydown', (e) => {
    const i = cells.indexOf(e.target), x = i % n, y = Math.floor(i / n);
    const to = { ArrowLeft: [x - 1, y], ArrowRight: [x + 1, y], ArrowUp: [x, y - 1], ArrowDown: [x, y + 1] }[e.key];
    if (!to || i < 0) return;
    e.preventDefault();
    if (Math.min(...to) < 0 || Math.max(...to) >= n) return;
    const next = to[1] * n + to[0];
    cells[i].tabIndex = -1;
    cells[next].tabIndex = 0;
    cells[next].focus();
  });
  return { text: () => on.join(''), count: () => on.reduce((a, b) => a + b, 0), fill: (pick) => on.forEach((_, i) => set(i, pick() ? 1 : 0)) };
}
const small = grid($('small'), 8);
const big = grid($('big'), 16);

function tally() {
  $('play').querySelector('.wrong').hidden = true;
  $('drawn').textContent = plural(small.count() + big.count(), 'square', 'squares');
}
tally();
$('random').onclick = () => { for (const g of [small, big]) g.fill(() => Math.random() < 0.3); tally(); };
$('clear').onclick = () => { for (const g of [small, big]) g.fill(() => false); tally(); };

/** Draws a board on a canvas. "at" says which colour a cell has, or 0, and "strong" how strong it is, from 0 to 1. The board can fill a part of the canvas, from its corner. */
function paint(canvas, n, at, part = 1, strong = null) {
  const style = getComputedStyle(document.documentElement);
  const colours = [1, 2, 3, 4, 5].map((c) => style.getPropertyValue('--c' + c));
  const ctx = canvas.getContext('2d'), size = (canvas.width * part) / n;
  ctx.globalAlpha = 1;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  for (let i = 0; i < n * n; i++) {
    const c = at(i);
    if (!c) continue;
    if (strong) ctx.globalAlpha = strong(i);
    ctx.fillStyle = colours[c - 1];
    ctx.fillRect((i % n) * size, Math.floor(i / n) * size, size, size);
  }
}

// ---------- watching a world ----------

const says = { lives: 'Life goes on', dies: 'It dies out' };
const alive = (cells, i) => (cells[i >> 3] >> (i & 7)) & 1;
const PIP = 4, SOLVERS = 5; // colours. 1 to 3 are the player's to choose from
let stages = []; // every board the open world had: its side, the generations there are pictures of, and those pictures
let moments = []; // what the replay shows, one after the other
let at = 0; // the moment on the slider
let place = { stage: 0, generation: 0 }; // what the canvas shows. Between two pictures it is worked out here
let worked = null; // the last board that was
let held = null; // how often each side held each square, for the heat map
let clock = 0; // runs while the replay does

/** One generation more. A new square takes the colour of most of its three parents, or of the first when all differ, as in the game (public/life.js). */
function step(cells, n) {
  const next = new Uint8Array(cells.length), near = new Uint8Array(3);
  for (let y = 0; y < n; y++) {
    const rows = [((y + n - 1) % n) * n, y * n, ((y + 1) % n) * n];
    for (let x = 0; x < n; x++) {
      const l = (x + n - 1) % n, r = (x + 1) % n, i = rows[1] + x;
      let count = 0;
      for (const j of [rows[0] + l, rows[0] + x, rows[0] + r, rows[1] + l, rows[1] + r, rows[2] + l, rows[2] + x, rows[2] + r]) {
        if (cells[j]) { if (count < 3) near[count] = cells[j]; count++; }
      }
      if (cells[i] && (count === 2 || count === 3)) next[i] = cells[i];
      else if (count === 3) next[i] = near[1] === near[2] ? near[1] : near[0];
    }
  }
  return next;
}

/** The boards of a world: the game it began with, and every bigger one after it. */
function lifeOf(world) {
  const first = world.boards.map((b) => Uint8Array.from(b, Number));
  const mine = world.match?.color || first[0].find((c) => c) || 3;
  return [{ side: 32, generations: first.map((_, t) => t), picture: (k) => first[k] }, ...world.grown.map(({ side, generations, boards, pip, solvers, own }) => ({
    side, generations, own, picture: (k) => {
      const all = fromBase64(boards[k]), his = fromBase64(pip[k]), theirs = fromBase64(solvers[k]);
      return Uint8Array.from({ length: side * side }, (_, i) => (!alive(all, i) ? 0 : alive(his, i) ? PIP : alive(theirs, i) ? SOLVERS : mine));
    } }))];
}

/** The replay: every picture, and between two boards the old one moves into a corner of the new. */
function replay() {
  return stages.flatMap(({ generations }, stage) => {
    const all = generations.map((generation, k) => ({ stage, generation,
      stay: k === generations.length - 1 ? 1200 : stage ? (k ? 50 : 2500) : 220 }));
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
  paint($('film'), side, (i) => cells[i], part, heat && ((i) => heat.strong[i]));
  const words = part < 1 ? 'The board grows to ' + square(side * 2) + '.'
    : stage && !generation ? 'The board grows to ' + square(side) + (stages[stage].own ? '. The player solved it, so the new squares have the player’s colour.' : '. The solver’s new squares are grey.')
      : square(side) + ' board · generation ' + count(generation) + ' of ' + count(lastOf(stage));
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
    paint(canvas, side, (i) => now[i]);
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
    if (at < moments.length - 1) play(); else pause();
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
$('match').addEventListener('close', () => { clearTimeout(clock); clock = 0; });

async function watch(id) {
  const world = await ask('film?id=' + id);
  const m = world.match, mine = m?.player === page.me?.address, points = m?.points || 0, his = m?.pip_points || 0;
  const you = mine ? 'You' : 'The player', theirs = world.owner === page.me?.address ? 'yours' : 'its owner’s';
  $('match-title').textContent = !m ? name(world.id) : m.winner === 'draw' ? 'A draw' : m.winner === 'pip' ? 'Pip wins' : mine ? 'You win' : 'The player wins';
  $('film').setAttribute('aria-label', 'The life of ' + name(world.id));
  $('score').hidden = !m;
  $('match-words').textContent = '';
  if (m) {
    $('score').replaceChildren(
      el('div', {}, el('b', { textContent: points }), you, el('p', { className: 'quiet small', textContent: '“' + says[m.guess] + '”' })),
      el('div', {}, el('b', { textContent: his }), 'Pip', el('p', { className: 'quiet small', textContent: '“' + says[m.pip_guess] + '”' })));
    $('match-words').textContent = (m.lived ? 'Life went on. ' : 'It died out. ') + 'A right prophecy is worth 10 points, and the squares left share 10 more. Up to 5 go to '
      + (mine ? 'you' : 'the player') + ' for how much of ' + (mine ? 'your' : 'their') + ' own life survived. '
      + (m.winner === 'pip' ? 'Pip takes nothing else: no coins move, and the world is still ' + theirs + (world.next || world.asked ? ' and can still grow.' : '.') : 'Points are not coins, and the world is ' + theirs + ' whoever wins.');
  }
  if (world.grown.length) $('match-words').textContent += ' The match ended on the first board. On the bigger ones the chain keeps which squares live, not whose they are. Their colours follow the game’s own rule: a new square takes the colour of most of its parents.';
  stages = lifeOf(world);
  worked = held = null;
  moments = replay();
  const colour = world.match?.color || stages[0].picture(0).find((c) => c) || 3;
  $('sides').replaceChildren(...[[colour, m ? you : 'The player', true], [PIP, 'Pip', m], [SOLVERS, 'Solvers', world.grown.some((g) => !g.own)]].filter((side) => side[2]).map(([c, who]) => {
    const li = el('li', {}, el('span', { textContent: who }), ' ', el('b'));
    li.dataset.color = c;
    li.style.setProperty('--c', 'var(--c' + c + ')');
    return li;
  }));
  $('match').querySelector('[name=view][value=squares]').checked = true;
  $('moment').max = moments.length - 1;
  $('match').showModal();
  $('match-title').focus();
  // Who asked for less motion sees the end, and can start the replay.
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { moment(moments.length - 1); pause(); } else { moment(0); play(); }
}

/** Pip's squares come out of the block after the player's, so this waits for that one. */
async function settled(id) {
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
  if (small.count() + big.count() < 3) throw new Error('Draw at least three squares.');
  return [{ do: 'play', small: small.text(), big: big.text(), color: Number(f.color), guess: f.guess }, ({ world }) => settled(world)];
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
  $('grow-words').textContent = 'The new board is ' + square(w.next.side) + '. Life on it has to develop for ' + count(w.next.target) + ' generations, '
    + seen.times + ' times as many as now. You set ' + nice(w.next.fee) + ' DUKT aside.';
  form('grow', w);
}
sends($('grow').querySelector('form'), () => [{ do: 'open_world', world: chosen.id, maxFee: chosen.next.maxFee }, 'Your world wants to grow']);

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
sends($('join').querySelector('form'), (f) => [{ do: 'join_world', world: chosen.id, amount: f.amount }, 'You are in']);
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

const search = async (world) => { await ask('search', { address: page.me.address, world }); await page.look(); };

const solved = ({ accepted, paid, ...block }, fee) => (accepted
  ? tell('The world has grown', 'You were paid ' + nice(paid) + ' DUKT. ' + landed(block, fee))
  : tell('That was no answer', 'The board settled too early, and a part of your stake was burned. ' + landed(block, fee)));

/** What this computer is doing for a world that wants to grow. */
function work(w) {
  if (!page.me || !w.stake) return null;
  const s = seen.search?.world === w.id && seen.search.address === page.me.address ? seen.search : null;
  const box = el('div', { className: 'search' });
  const acts = el('div', { className: 'acts' });
  const button = (text, className, act) => acts.append(el('button', { type: 'button', textContent: text, className, onclick: act }));
  const quietly = (act) => async () => { try { await act(); } catch (e) { tell('Not done', whyNot(e)); } };
  if (!s) {
    box.append(el('p', { textContent: 'You are in. Your computer can look for the board now.' }));
    button('Start looking', 'go', quietly(() => search(w.id)));
  } else if (s.found) {
    box.append(el('p', { textContent: 'Found after ' + plural(s.tries, 'try', 'tries') + ' in ' + time(s.seconds) + '.' }));
    button('Hand it in', 'go', press({ do: 'solve_world', world: w.id, nonce: s.nonce }, solved));
  } else {
    box.append(el('p', { textContent: 'Looking. ' + plural(s.tries, 'try', 'tries') + ' in ' + time(s.seconds) + '.' }),
      el('p', { className: 'quiet small', textContent: 'It goes on when you close this page, until you stop it or end dukat-wallet.' }));
    button('Stop', 'cancel', quietly(() => search('')));
  }
  box.append(acts);
  return box;
}

// ---------- the worlds ----------

/** A world's picture, in the colours of who holds the squares. The board changes only when the world grows. */
function picture(w) {
  const canvas = el('canvas', { width: 256, height: 256 });
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', 'The board now');
  if (!w.settled) return canvas;
  const key = w.id + w.generations + '+' + w.walked;
  if (!boards.has(key)) boards.set(key, ask('world?id=' + w.id).catch(() => { boards.delete(key); return null; }));
  boards.get(key).then((got) => {
    if (got?.now) paint(canvas, w.side, (i) => Number(got.now[i]));
  });
  return canvas;
}

const holds = { alive: 'It still has room.', growing: 'It is growing now.', waiting: 'The waiting fees do not cover the cost yet.', deposit: 'The deposit is too small. Add to it.', biggest: 'This is the biggest board there is.' };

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

function card(w) {
  const mine = w.owner === page.me?.address;
  const m = w.match;
  const text = el('div', {}, el('h3', { textContent: name(w.id) }));
  const line = (words, className = 'quiet') => text.append(el('p', { className, textContent: words }));
  const acts = el('div', { className: 'acts' });
  const button = (words, act, className = '') => acts.append(el('button', { type: 'button', textContent: words, className, onclick: act }));
  if (!w.settled) {
    line('Pip answers in the next block.');
    return el('li', { className: 'block world' }, picture(w), text);
  }
  line(square(w.side) + ' board · ' + plural(w.generations, 'generation', 'generations'));
  if (m) line((m.player === page.me?.address ? 'You ' : 'Player ') + (m.points || 0) + ', Pip ' + (m.pip_points || 0));
  if (w.asked) {
    line('Wants a ' + square(w.asked.side) + ' board that develops for ' + count(w.asked.target) + ' generations.', '');
    line((mine ? 'You set ' : 'Pays ') + nice(w.asked.fee) + ' DUKT' + (mine ? ' aside' : '') + ' · ' + plural(w.players, 'player has', 'players have') + ' a stake here');
  } else if (mine && !w.next) {
    line(w.generations ? 'This is the biggest board there is.' : 'Nothing lived here, so it cannot grow.');
  }
  if (w.stake) line('Your stake: ' + nice(w.stake) + ' DUKT');
  if (mine && w.carries) text.append(carrying(w.carries));
  if (w.asked) text.append(work(w) || '');
  if (mine && w.next) button('Ask for a bigger board', () => askToGrow(w), 'go');
  if (page.me && w.asked && !w.stake) button('Join with a stake', () => stake(w), mine ? '' : 'go');
  button(w.side > 32 ? 'Watch it grow' : m ? 'Watch the match' : 'Watch it live', async () => { try { await watch(w.id); } catch (e) { tell('Not done', whyNot(e)); } });
  if (w.stake) button('Take your stake back', press({ do: 'leave_world', world: w.id }, 'Your stake is back'));
  if (mine && w.asked) button('Close the request', press({ do: 'close_world', world: w.id }, 'Closed. The fee is back'));
  if (mine && w.carries && number(w.carries.earned) !== '0') button('Collect ' + nice(w.carries.earned) + ' DUKT', press({ do: 'collect_world', world: w.id }, 'Collected'));
  if (mine && w.carries?.cost) button(w.carries.automatic ? 'Add to the deposit' : 'Let it grow by itself', () => automate(w));
  if (mine && w.carries?.automatic) button('Pause growing by itself', press({ do: 'pause_world', world: w.id }, 'Paused. The unused deposit is back'));
  if (mine && !w.asked) button('Give it away', () => form('give', w));
  if (acts.childElementCount) text.append(acts);
  return el('li', { className: 'block world' }, picture(w), text);
}

const nothing = (words) => [el('li', { className: 'block quiet', textContent: words })];

function show() {
  const me = page.me;
  block(seen.height);
  $('closed').hidden = Boolean(me);
  $('table').hidden = !me;
  if (me) $('purse').textContent = 'You have ' + nice(seen.balance) + ' test DUKT.' + (number(seen.balance) === '0' ? ' A match costs a little, so someone with test coins has to send you some first.' : '');
  $('cost').textContent = 'A match costs ' + nice(seen.mintFee) + ' DUKT, which is burned, and the network’s fee. You win points, never coins.';
  for (const span of document.querySelectorAll('[data-rule]')) span.textContent = nice(String(seen[span.dataset.rule]));
  $('rule').textContent = 'A bigger board has to develop for ' + seen.times + ' times as many generations as the world has lived. Whoever finds one is paid the owner’s fee.';
  // The biggest first. A match that waits for Pip comes before them.
  const worlds = seen.worlds.toSorted((a, b) => Number(a.settled) - Number(b.settled) || b.generations - a.generations || (a.id < b.id ? -1 : 1));
  const own = worlds.filter((w) => w.owner === me?.address);
  const others = worlds.filter((w) => w.owner !== me?.address && (w.asked || w.stake));
  if (me) replace($('mine'), own.length ? own.map(card) : nothing('You have none yet. Your first match makes one.'));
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
