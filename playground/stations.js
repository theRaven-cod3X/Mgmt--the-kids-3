// Pip's workshop: twelve stations, one small Game of Life puzzle for each stage of Pip's journey
// (crossroads/roadmap.js), with the stage's animal and the line of its Greek story. A puzzle is checked here, on the
// device, by the same rules as everything else (life-toy.js). Nothing is kept and nothing is sent: a solved station
// is remembered by the page only until it is closed.
//
// This site cannot read crossroads/roadmap.js (each site serves only its own folder), so the animals, phases and
// story lines are repeated here; a test keeps them the same as the roadmap's.
import { step, settle, living } from './life-toy.js';

/** @typedef {{ ok: boolean, said: string }} Verdict */
/**
 * @typedef {object} Station
 * @property {string} id the roadmap's stage, '01' to '12'
 * @property {string} animal
 * @property {string} emoji
 * @property {string} phase where the stage sits on the road: A0, Alpha, Beta, Gamma or Omega, and its versions
 * @property {{ name: string, line: string }} myth
 * @property {string} task what to make
 * @property {string} hint
 * @property {(cells: number[], n: number) => Verdict} check
 */

/** @param {number[]} a @param {number[]} b */
export const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);

/** The board moved by (dx, dy), wrapping at the edges. @param {number[]} cells @param {number} n @param {number} dx @param {number} dy */
export function shift(cells, n, dx, dy) {
  const out = Array(cells.length).fill(0);
  cells.forEach((v, i) => { if (v) out[((Math.floor(i / n) + dy + n) % n) * n + ((i % n) + dx + n) % n] = 1; });
  return out;
}

/** The board after `g` generations. @param {number[]} cells @param {number} n @param {number} g */
export function after(cells, n, g) {
  let now = cells;
  for (let i = 0; i < g; i++) now = step(now, n);
  return now;
}

/** The smallest number of generations after which the board is exactly as it was (0: not within `max`). @param {number[]} cells @param {number} n @param {number} max */
export function period(cells, n, max) {
  let now = cells;
  for (let g = 1; g <= max; g++) { now = step(now, n); if (same(now, cells)) return g; }
  return 0;
}

/**
 * Does the board fly? The same shape again after `p` generations (1 to `max`), moved by (dx, dy). A board that looks
 * the same when moved (a row of blocks all the way round) does not count: it has to really travel.
 * @param {number[]} cells @param {number} n @param {number} [max]
 * @returns {{ p: number, dx: number, dy: number } | null}
 */
export function flight(cells, n, max = 8) {
  if (!living(cells)) return null;
  let now = cells;
  for (let p = 1; p <= max; p++) {
    now = step(now, n);
    if (living(now) !== living(cells)) continue;
    for (let dy = -Math.floor(n / 2); dy < Math.ceil(n / 2); dy++) for (let dx = -Math.floor(n / 2); dx < Math.ceil(n / 2); dx++) {
      if (!dx && !dy) continue;
      const moved = shift(cells, n, dx, dy);
      if (same(now, moved) && !same(moved, cells)) return { p, dx, dy };
    }
  }
  return null;
}

/** What a board does from here on, in one sentence; '' while it is still changing. @param {number[]} cells @param {number} n */
export function worldFact(cells, n) {
  if (!living(cells)) return 'Everything died out.';
  const p = period(cells, n, 12);
  if (p === 1) return 'A still life: it will not change again.';
  if (p) return `A loop: it repeats. Generations in one round: ${p}.`;
  const f = flight(cells, n);
  return f ? `It flies: the same shape again after ${f.p} generations, somewhere else.` : '';
}

/** How many separate groups of living cells (touching at a side or a corner counts as one group). @param {number[]} cells @param {number} n */
export function groups(cells, n) {
  const seen = new Uint8Array(cells.length);
  let count = 0;
  cells.forEach((v, i) => {
    if (!v || seen[i]) return;
    count++;
    const todo = [i];
    seen[i] = 1;
    while (todo.length) {
      const j = /** @type {number} */ (todo.pop()), x = j % n, y = Math.floor(j / n);
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const k = ((y + dy + n) % n) * n + ((x + dx + n) % n);
        if (cells[k] && !seen[k]) { seen[k] = 1; todo.push(k); }
      }
    }
  });
  return count;
}

/** Do any two living cells touch, at a side or a corner? @param {number[]} cells @param {number} n */
export function touching(cells, n) {
  return cells.some((v, i) => {
    if (!v) return false;
    const x = i % n, y = Math.floor(i / n);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && cells[((y + dy + n) % n) * n + ((x + dx + n) % n)]) return true;
    return false;
  });
}

const squares = (/** @type {number} */ k) => `${k} ${k === 1 ? 'square' : 'squares'}`;
const EMPTY = 'The board is empty. Draw something first, or pick a pattern.';
/** @param {string} said @returns {Verdict} */
const yes = (said) => ({ ok: true, said });
/** @param {string} said @returns {Verdict} */
const no = (said) => ({ ok: false, said });

/** @type {Station[]} */
const RAW = [
  { id: '01', animal: 'Rat', emoji: '🐀', phase: 'A0, the preparation', myth: { name: 'The riddle of the Sphinx', line: 'Name the problem before you try to solve it.' },
    task: 'The riddle: make a shape that never changes.', hint: 'Four squares in a square never move.',
    check(cells, n) {
      if (!living(cells)) return no(EMPTY);
      return same(step(cells, n), cells) ? yes('It never changes: a still life. The riddle is answered.') : no('It changed after one generation. A still life looks the same in every generation.');
    } },
  { id: '02', animal: 'Ox', emoji: '🐂', phase: 'A0, the preparation', myth: { name: 'Jason yokes the bronze bulls', line: 'Plough the field first, and agree who holds the yoke.' },
    task: 'Plough a steady field: a still life of exactly six squares.', hint: 'Like a beehive: two on top, one on each side, two below.',
    check(cells, n) {
      const k = living(cells);
      if (!k) return no(EMPTY);
      const still = same(step(cells, n), cells);
      if (still && k === 6) return yes('Six squares, and they never move. The field is ploughed.');
      if (still) return no(`It never changes, well done, but it has ${squares(k)}. This station needs exactly six.`);
      return no(`It has ${squares(k)}, and it changes. A still life looks the same in every generation.`);
    } },
  { id: '03', animal: 'Tiger', emoji: '🐅', phase: 'A0, the preparation', myth: { name: 'Heracles and the Nemean lion', line: 'Face the hardest test first.' },
    task: 'The hardest test: a shape that beats in three steps, and is back where it started after exactly three generations.', hint: 'One of the patterns is a star that beats in three.',
    check(cells, n) {
      if (!living(cells)) return no(EMPTY);
      const p = period(cells, n, 12);
      if (p === 3) return yes('One, two, three, and back again. The lion is beaten.');
      if (p) return no(`It comes back after ${p === 1 ? 'every generation: it never moves' : `${p} generations`}. This station needs exactly three.`);
      return no('It does not come back to how it started. Look for a shape that beats in three.');
    } },
  { id: '04', animal: 'Rabbit', emoji: '🐇', phase: 'A0, the preparation', myth: { name: 'Ariadne’s thread', line: 'Make the way through easy to follow.' },
    task: 'Hop on the spot: a shape that flips, and flips back.', hint: 'Three in a row.',
    check(cells, n) {
      if (!living(cells)) return no(EMPTY);
      const p = period(cells, n, 12);
      if (p === 2) return yes('Flip, and flip back: it hops on the spot.');
      if (p === 1) return no('It never moves. A hopper changes, then comes back.');
      if (p) return no(`It comes back after ${p} generations. This station needs a shape that is back after two.`);
      return no('It does not come back to how it started. Try a smaller shape.');
    } },
  { id: '05', animal: 'Dragon', emoji: '🐉', phase: 'A0, the preparation', myth: { name: 'Cadmus sows the dragon’s teeth', line: 'From what was sown, the first version stands up.' },
    task: 'Sow the dragon’s teeth: put down squares so that no two touch, not even at a corner. Something must still be alive after ten generations.',
    hint: 'Five can do it: three in a row with a gap between each, and two more in the row after next, in the gaps.',
    check(cells, n) {
      if (!living(cells)) return no(EMPTY);
      if (touching(cells, n)) return no('Two of your squares touch. Every tooth must stand alone, with space all round it.');
      const later = living(after(cells, n, 10));
      return later ? yes(`From lonely teeth, ${squares(later)} stand up after ten generations.`) : no('Everything was gone before ten generations. Try teeth a little closer, but still not touching.');
    } },
  { id: '06', animal: 'Snake', emoji: '🐍', phase: 'A0, the preparation', myth: { name: 'The staff of Asclepius', line: 'Heal what hurts, and shed the skin that no longer fits.' },
    task: 'Heal it: three squares that grow into a still life of four.', hint: 'A block with one corner missing.',
    check(cells, n) {
      const k = living(cells);
      if (!k) return no(EMPTY);
      if (k !== 3) return no(`Start with exactly three squares. Yours has ${squares(k)}.`);
      const end = settle(cells, n, 50);
      const last = after(cells, n, end.generations);
      if (end.ending === 'still' && living(last) === 4) return yes('Three squares healed into four that never change.');
      if (end.ending === 'empty') return no('They died out. Put the three closer together.');
      return no('They did not settle into four squares that never change.');
    } },
  { id: '07', animal: 'Horse', emoji: '🐎', phase: 'Alpha, versions 0.1 and 0.2', myth: { name: 'The first flight of Pegasus', line: 'Take off for real, and learn from the wind.' },
    task: 'Take off: make a shape that flies across the board.', hint: 'Five squares can walk on the slant.',
    check(cells, n) {
      if (!living(cells)) return no(EMPTY);
      const f = flight(cells, n);
      return f ? yes(`It flies: the same shape again after ${f.p} generations, somewhere else.`) : no('It does not fly. A flyer is the same shape again a few generations later, somewhere else.');
    } },
  { id: '08', animal: 'Goat', emoji: '🐐', phase: 'Alpha, version 0.3', myth: { name: 'Amalthea’s horn of plenty', line: 'Many hands, and more than enough for everyone.' },
    task: 'The horn of plenty: start with six squares or fewer, and at some moment in the next hundred generations have forty or more alive at once.',
    hint: 'One of the patterns has only five squares and a very long story.',
    check(cells, n) {
      const k = living(cells);
      if (!k) return no(EMPTY);
      if (k > 6) return no(`Start with six squares or fewer. Yours has ${squares(k)}.`);
      let now = cells, most = k;
      for (let g = 0; g < 100; g++) { now = step(now, n); most = Math.max(most, living(now)); }
      return most >= 40 ? yes(`From ${squares(k)} to ${most} alive at once. Plenty for everyone.`) : no(`At the most, ${squares(most)} were alive at once. This station needs forty.`);
    } },
  { id: '09', animal: 'Monkey', emoji: '🐒', phase: 'Beta, versions 0.4 to 0.6', myth: { name: 'The workshop of Daedalus', line: 'Invent, test the wings, and keep away from the sun.' },
    task: 'Test new wings: a shape that flies straight, along a row or a column, not on the slant.', hint: 'A glider flies on the slant. One of the patterns flies straight.',
    check(cells, n) {
      if (!living(cells)) return no(EMPTY);
      const f = flight(cells, n);
      if (f && (!f.dx || !f.dy)) return yes(`Straight and true: it moves ${Math.abs(f.dx || f.dy)} ${Math.abs(f.dx || f.dy) === 1 ? 'square' : 'squares'} every ${f.p} generations.`);
      return f ? no('It flies, well done, but on the slant. These wings must fly straight.') : no('It does not fly yet.');
    } },
  { id: '10', animal: 'Rooster', emoji: '🐓', phase: 'Gamma, versions 0.7 and 0.8', myth: { name: 'Eos opens the gates of dawn', line: 'Announce the day only when it is ready.' },
    task: 'Wait for the dawn: a shape that keeps changing for at least ten generations, then stops and never changes again.',
    hint: 'Six squares can do it: a row of three, an empty row, then three more in a little hook below.',
    check(cells, n) {
      if (!living(cells)) return no(EMPTY);
      const end = settle(cells, n, 300);
      if (end.ending === 'still' && end.generations - 1 >= 10) return yes(`It changed for ${end.generations - 1} generations, then the day was ready.`);
      if (end.ending === 'still') return no(end.generations - 1 ? `It stopped after ${end.generations - 1 === 1 ? 'one generation' : `${end.generations - 1} generations`}. Too early: it must change for at least ten.` : 'It never changed at all. It must change for at least ten generations first.');
      if (end.ending === 'empty') return no('It died out before the dawn.');
      return no('It never stops: something keeps moving. Here the morning must come and stay still.');
    } },
  { id: '11', animal: 'Dog', emoji: '🐕', phase: 'Gamma, version 0.9', myth: { name: 'Argos waits for Odysseus', line: 'Loyalty is a promise kept for a long time.' },
    task: 'Come home: a shape that changes, travels or grows, and is back exactly as it started after twenty generations or more.',
    hint: 'This board wraps: what flies off one side comes back on the other.',
    check(cells, n) {
      if (!living(cells)) return no(EMPTY);
      const p = period(cells, n, 200);
      if (p >= 20) return yes(`Home again, exactly as it left, after ${p} generations. Argos knew it at once.`);
      if (p) return no(`It is home after only ${p === 1 ? 'one generation' : `${p} generations`}. This station needs twenty or more.`);
      return no('It never comes back to exactly how it started.');
    } },
  { id: '12', animal: 'Pig', emoji: '🐖', phase: 'Omega, version 1.0', myth: { name: 'The Calydonian hunt', line: 'All the heroes together, and the honour shared.' },
    task: 'All the heroes together: three or more separate groups. After a hundred generations, three or more must still be there, and something must still be moving.',
    hint: 'Two blocks and a blinker, far enough apart.',
    check(cells, n) {
      if (!living(cells)) return no(EMPTY);
      const start = groups(cells, n);
      if (start < 3) return no(`There ${start === 1 ? 'is one group' : `are ${start} groups`}. Bring at least three, with space between them.`);
      const later = after(cells, n, 100), left = groups(later, n);
      if (left < 3) return no(`After a hundred generations only ${left === 0 ? 'nothing' : left === 1 ? 'one group is' : `${left} groups are`} left. Keep the heroes further apart.`);
      if (same(step(later, n), later)) return no('All still there, but nothing moves any more. Bring one that keeps moving.');
      return yes(`After a hundred generations, ${left} groups are still there, and something still moves. The honour is shared.`);
    } },
];

export const STATIONS = Object.freeze(RAW.map((s) => Object.freeze({ ...s, myth: Object.freeze({ ...s.myth }) })));
