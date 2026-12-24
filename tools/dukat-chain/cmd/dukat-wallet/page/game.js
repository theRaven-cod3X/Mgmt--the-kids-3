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

/** Draws a board on a canvas. "at" says which colour a cell has, or 0. The board can fill a part of the canvas, from its corner. */
function paint(canvas, n, at, part = 1) {
  const style = getComputedStyle(document.documentElement);
  const colours = [1, 2, 3, 4, 5].map((c) => style.getPropertyValue('--c' + c));
  const ctx = canvas.getContext('2d'), size = (canvas.width * part) / n;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  for (let i = 0; i < n * n; i++) {
    const c = at(i);
    if (!c) continue;
    ctx.fillStyle = colours[c - 1];
    ctx.fillRect((i % n) * size, Math.floor(i / n) * size, size, size);
  }
}

// ---------- watching a world ----------

const says = { lives: 'Life goes on', dies: 'It dies out' };
const alive = (cells, i) => (cells[i >> 3] >> (i & 7)) & 1;
let moments = []; // of the open world: what to draw, what to say, and for how long
let at = 0;
let clock = 0; // runs while the replay does

/** The whole life of a world: the game it began with, and every bigger board after it. */
function life(world) {
  const film = $('film'), all = [], last = world.boards.length - 1;
  world.boards.forEach((board, t) => all.push({
    draw: () => paint(film, 32, (i) => Number(board[i])), stay: t === last ? 1200 : 220,
    words: square(32) + ' board · generation ' + t + ' of ' + last }));
  let before = (part) => paint(film, 32, (i) => Number(world.boards[last][i]), part);
  for (const { side, generations, boards } of world.grown) {
    const cells = boards.map(fromBase64), end = generations.at(-1), shrink = before;
    // The world so far moves into a corner of the new board.
    for (let step = 1; step <= 10; step++) all.push({ draw: () => shrink(1 - step / 20), stay: 60, words: 'The board grows to ' + square(side) + '.' });
    const old = (i) => i % side < side / 2 && i < (side * side) / 2;
    all.push({ draw: () => paint(film, side, (i) => (alive(cells[0], i) ? (old(i) ? 3 : 5) : 0)), stay: 2500,
      words: 'The board grows to ' + square(side) + '. The solver’s new squares are pink.' });
    generations.forEach((t, k) => all.push({
      draw: () => paint(film, side, (i) => (alive(cells[k], i) ? 3 : 0)), stay: k === cells.length - 1 ? 1200 : 50,
      words: square(side) + ' board · generation ' + count(t) + ' of ' + count(end) }));
    before = (part) => paint(film, side, (i) => (alive(cells.at(-1), i) ? 3 : 0), part);
  }
  return all;
}

function moment(i) {
  at = i;
  moments[i].draw();
  $('generation').textContent = moments[i].words;
  $('moment').value = i;
  $('moment').setAttribute('aria-valuetext', moments[i].words);
}

function pause() {
  clearTimeout(clock);
  clock = 0;
  $('again').textContent = at === moments.length - 1 ? 'Watch again' : 'Play';
}

function play() {
  $('again').textContent = 'Pause';
  clock = setTimeout(() => {
    if (at < moments.length - 1) moment(at + 1);
    if (at < moments.length - 1) play(); else pause();
  }, moments[at].stay);
}

$('again').onclick = () => {
  if (clock) { pause(); return; }
  if (at === moments.length - 1) moment(0);
  play();
};
$('moment').oninput = () => { moment(Number($('moment').value)); pause(); };
$('match').addEventListener('close', () => clearTimeout(clock));

async function watch(id) {
  const world = await ask('film?id=' + id);
  const m = world.match, mine = m?.player === page.me?.address, points = m?.points || 0, his = m?.pip_points || 0;
  const you = mine ? 'You' : 'The player';
  $('match-title').textContent = !m ? name(world.id) : m.winner === 'draw' ? 'A draw' : m.winner === 'pip' ? 'Pip wins' : mine ? 'You win' : 'The player wins';
  $('film').setAttribute('aria-label', 'The life of ' + name(world.id));
  $('score').hidden = !m;
  $('match-words').textContent = '';
  if (m) {
    $('score').replaceChildren(
      el('div', {}, el('b', { textContent: points }), you, el('p', { className: 'quiet small', textContent: '“' + says[m.guess] + '”' })),
      el('div', {}, el('b', { textContent: his }), 'Pip', el('p', { className: 'quiet small', textContent: '“' + says[m.pip_guess] + '”' })));
    $('match-words').textContent = (m.lived ? 'Life went on. ' : 'It died out. ') + 'A right prophecy is worth 10 points, and the squares left share 10 more. Up to 5 go to '
      + (mine ? 'you' : 'the player') + ' for how much of ' + (mine ? 'your' : 'their') + ' own life survived. Points are not coins.';
  }
  if (world.grown.length) $('match-words').textContent += ' On a bigger board the chain keeps which squares live, not whose they are, so all of them are blue.';
  moments = life(world);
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

/** A world's picture. The board changes only when the world grows. */
function picture(w) {
  const canvas = el('canvas', { width: 256, height: 256 });
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', 'The board now');
  if (!w.settled) return canvas;
  const key = w.id + w.generations;
  if (!boards.has(key)) boards.set(key, ask('world?id=' + w.id).catch(() => { boards.delete(key); return null; }));
  boards.get(key).then((got) => {
    if (!got) return;
    const cells = fromBase64(got.board), last = w.side === 32 && got.boards?.at(-1);
    paint(canvas, w.side, (i) => (last ? Number(last[i]) : (cells[i >> 3] >> (i & 7)) & 1 ? 3 : 0));
  });
  return canvas;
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
  if (w.asked) text.append(work(w) || '');
  if (mine && w.next) button('Ask for a bigger board', () => askToGrow(w), 'go');
  if (page.me && w.asked && !w.stake) button('Join with a stake', () => stake(w), mine ? '' : 'go');
  button(w.side > 32 ? 'Watch it grow' : m ? 'Watch the match' : 'Watch it live', async () => { try { await watch(w.id); } catch (e) { tell('Not done', whyNot(e)); } });
  if (w.stake) button('Take your stake back', press({ do: 'leave_world', world: w.id }, 'Your stake is back'));
  if (mine && w.asked) button('Close the request', press({ do: 'close_world', world: w.id }, 'Closed. The fee is back'));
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
