// The puzzle of the day (docs/PUZZLE-OF-THE-DAY.md). A miner found it, and it has exactly one answer. The page plays it, and
// dukat-wallet on this computer proves a solution without telling the squares to the chain.
import { $, ask, begin, block, carry, page, tell, whyNot } from './keplr.js';
import { board } from './puzzle-board.js';
import { SIDE, next } from './puzzles.js';

const MISSING = 2, STEPS = 24, EDGE = 2;
const still = matchMedia('(prefers-reduced-motion: reduce)');
const framed = (i) => { const x = i % SIDE, y = Math.floor(i / SIDE); return Math.min(x, y) >= EDGE && Math.max(x, y) < SIDE - EDGE; };
let now = null; // what the chain said last
let mine = [], runs = false, right = false, sending = false;

const show = board($('board'), (i) => {
  if (runs || right || now.open.given.includes(i)) return;
  if (!framed(i)) { $('news').textContent = 'Both squares belong inside the frame.'; return; }
  mine = mine.includes(i) ? mine.filter((m) => m !== i) : [...mine, i].slice(-MISSING); // the oldest moves
  table();
});
[...$('board').children].forEach((b, i) => { b.dataset.framed = framed(i) ? '1' : ''; });

/** The whole board as it has to end, so that the place can be seen too. */
function goal(places) {
  const c = $('end').getContext('2d'), q = Math.floor($('end').width / SIDE), at = (i) => [i % SIDE * q, Math.floor(i / SIDE) * q];
  for (let i = 0; i < SIDE * SIDE; i++) { c.fillStyle = places.includes(i) ? '#5CE6F2' : framed(i) ? '#1c3a73' : '#10234a'; c.fillRect(...at(i), q, q); }
}
const same = (a, b) => a.length === b.length && a.every((n) => b.includes(n));
const words = ['Press two empty squares inside the frame.', 'One more square.', 'Both are there. Let it live!'];
function table(news) { show(now.open.given, mine, 'added'); $('news').textContent = news || words[mine.length]; }

function proof() {
  const done = now.done, own = now.open?.mine;
  $('prove').hidden = !right || done || own;
  $('send').hidden = !page.me; $('connect').hidden = Boolean(page.me);
  $('cost').textContent = `It costs ${now.fee} and the network’s fee. The miner who found the puzzle gets six ninths of it, the validators two and the pool for contributors one.`;
}

const people = (n) => (n === 0 ? 'Nobody has solved it yet.' : n === 1 ? 'One player has solved it.' : `${n.toLocaleString('en')} players have solved it.`);
async function look() {
  const v = await ask('puzzle' + (page.me ? '?address=' + page.me.address : ''));
  block(v.height);
  const other = now?.open?.day !== v.open?.day || now?.chainId !== v.chainId;
  now = v;
  if (other && !runs) { mine = []; right = false; if (v.open) { goal(v.open.end); table(); } }
  $('table').hidden = !v.open;
  $('lead').textContent = v.older ? 'This chain has no puzzle of the day yet.' : !v.open ? 'No puzzle is found yet. The computers of miners search for one, while no owner asks for a bigger board.'
    : v.wanted ? 'This is the last puzzle that was found. Miners still search for today’s.' : 'Two squares are missing, and there is exactly one way to put them back.';
  if (v.open) $('goal').textContent = `Put them back inside the frame. After ${STEPS} steps the Game of Life has to stand still as in the picture, at the same place. ${people(v.open.solved)}`;
  $('count').textContent = v.open?.mine ? 'This wallet’s computer found the puzzle, so it cannot solve it.' : v.done ? `You solved this one. So far you have solved ${v.count}.` : v.count ? `You have solved ${v.count} so far.` : '';
  proof();
}

$('try').addEventListener('click', async () => {
  if (runs || right) return;
  if (mine.length < MISSING) { table(); return; }
  runs = true;
  const { day, given, end } = now.open;
  let places = [...given, ...mine];
  $('news').textContent = 'Life goes on …';
  for (let t = 0; t < STEPS; t++) {
    if (!still.matches) { show(places); await new Promise((r) => setTimeout(r, 110)); }
    places = next(places);
  }
  show(places);
  runs = false;
  if (now.open?.day !== day) { mine = []; goal(now.open.end); table('A new puzzle is there.'); return; }
  right = same(places, end);
  $('news').textContent = right ? 'Solved!' : 'It ended in another way. Try other squares.';
  if (right) { proof(); if (!$('prove').hidden) $('prove-title').focus(); return; }
  await new Promise((r) => setTimeout(r, 1200));
  if (!runs && !right) table('It ended in another way. Try other squares.');
});
$('clear').addEventListener('click', () => { if (runs) return; mine = []; right = false; table(); proof(); });

$('send').addEventListener('click', async () => {
  if (sending || !right) return;
  sending = true; $('send').disabled = true; $('wrong').hidden = true;
  const day = now.open.day, squares = [...mine];
  try {
    tell('Making the proof', 'Your computer works on it. This can take half a minute.', true);
    while ((await ask('puzzle/prove', { address: page.me.address, day, squares })).making) await new Promise((r) => setTimeout(r, 700));
    await carry({ do: 'solve_puzzle' }, (_, fee) => { proof(); tell('Your proof is on the chain', `You have solved ${now.count === 1 ? 'your first puzzle' : now.count + ' puzzles'}. The network’s fee was at most ${fee}.`); });
  } catch (e) {
    if ($('told').open) $('told').close();
    $('wrong').textContent = whyNot(e); $('wrong').hidden = false; $('send').disabled = false; $('send').focus();
  } finally { sending = false; $('send').disabled = false; }
});

begin(look);
