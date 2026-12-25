// What this browser remembers of the world: the shapes a player came close to, as stars, a painted egg for each trip, and the
// player's story. It is not on the chain and is worth nothing. No address and no coin is written on it.

const SKY = 'dukat-sky', VASES = 'dukat-vases', STORY = 'dukat-story', TASKS = 'dukat-tasks', RIDDLES = 'dukat-riddles', GODS = 'dukat-gods', TRIP = 'dukat-trip';
const MOST = 60; // eggs. The oldest goes first
const LINES = 300; // of the story

/** The stars, by the shape's name. A shape that blinks or travels has one name for each of its forms. */
export const STARS = [
  { sky: 'The Gusle', name: 'Block', shapes: ['oo/oo'], at: [22, 74] },
  { sky: 'The Gusle', name: 'Beehive', shapes: ['.o/o.o/o.o/.o'], at: [78, 74] },
  { sky: 'The Gusle', name: 'Loaf', shapes: ['..o/.o.o/o..o/.oo'], at: [14, 40] },
  { sky: 'The Gusle', name: 'Boat', shapes: ['.o/o.o/.oo'], at: [86, 40] },
  { sky: 'The Gusle', name: 'Ship', shapes: ['.oo/o.o/oo'], at: [34, 14] },
  { sky: 'The Gusle', name: 'Tub', shapes: ['.o/o.o/.o'], at: [66, 14] },
  { sky: 'The Boat', name: 'Pond', shapes: ['.oo/o..o/o..o/.oo'], at: [12, 56] },
  { sky: 'The Boat', name: 'Long boat', shapes: ['..o/.o.o/o.o/oo'], at: [30, 80] },
  { sky: 'The Boat', name: 'Barge', shapes: ['..o/.o.o/o.o/.o'], at: [70, 80] },
  { sky: 'The Boat', name: 'Two blocks', shapes: ['oo.oo/oo.oo'], at: [90, 54] },
  { sky: 'The Boat', name: 'Two ships', shapes: ['....oo/...o.o/...oo/.oo/o.o/oo'], at: [50, 52] },
  { sky: 'The Boat', name: 'Block and beehive', shapes: ['.....oo/.....oo/.oo/o..o/.oo'], at: [50, 14] },
  { sky: 'The Great Cart', name: 'Blinker', shapes: ['o/o/o'], at: [14, 26] },
  { sky: 'The Great Cart', name: 'Two blinkers', shapes: ['....o/....o/....o//ooo'], at: [38, 38] },
  { sky: 'The Great Cart', name: 'Three blinkers', shapes: ['....o/....o/....o//ooo...ooo', '..ooo//o.....o/o.....o/o.....o'], at: [60, 24] },
  { sky: 'The Great Cart', name: 'Four blinkers', shapes: ['....o/....o/....o//ooo...ooo//....o/....o/....o', '..ooo//o.....o/o.....o/o.....o//..ooo'], at: [88, 36] },
  { sky: 'The Great Cart', name: 'Toad', shapes: ['.o/oo/oo/o', '..o/o..o/o..o/.o'], at: [76, 74] },
  { sky: 'The Great Cart', name: 'Beacon', shapes: ['..oo/..oo/oo/oo', '..oo/...o/o/oo'], at: [42, 76] },
  { sky: 'The Star of Veles', name: 'Glider', shapes: ['..o/oo/.oo', '..o/o.o/.oo'], at: [50, 50] },
];

/** Writes a shape in the same way however it is turned or mirrored, as realm/habitat.go does: the least of its eight forms. */
export function shapeName(cells) {
  let best = null;
  for (let turn = 0; turn < 8; turn++) {
    const all = cells.map(([x, y]) => { const a = turn & 1 ? -x : x, b = turn & 2 ? -y : y; return turn & 4 ? [b, a] : [a, b]; });
    const left = Math.min(...all.map((c) => c[0])), top = Math.min(...all.map((c) => c[1]));
    const rows = [];
    for (const [x, y] of all) (rows[y - top] ||= [])[x - left] = true;
    const text = Array.from(rows, (row) => Array.from(row || [], (on) => (on ? 'o' : '.')).join('')).join('/');
    if (best === null || text < best) best = text;
  }
  return best;
}

function read(key, empty) {
  try { return JSON.parse(localStorage.getItem(key)) || empty; } catch { return empty; }
}
function write(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* this browser keeps nothing */ }
}

const today = () => new Date().toISOString().slice(0, 10);
/** What was found: { shape: { planet, day } }. */
export const sky = () => read(SKY, {});
export const vases = () => read(VASES, []);
export const starOf = (shape) => STARS.find((s) => s.shapes.includes(shape));

/** Lights the star of a shape. Gives it back only if it is new. */
export function light(cells, planet) {
  const shape = shapeName(cells), all = sky(), star = starOf(shape) || { shapes: [shape] };
  if (star.shapes.some((s) => Object.hasOwn(all, s))) return null;
  all[shape] = { planet, day: today() };
  write(SKY, all);
  return star;
}

function hash(key) {
  let id = 0;
  for (const c of key) id = Math.imul(id, 31) + c.charCodeAt(0) | 0;
  return id;
}
/** Keeps the egg of a trip once. They were vases first, so the browser still calls them that. The key only tells trips apart: a hash of it is kept, never an address. */
export function keepVase(key, trip) {
  const id = hash(key), all = vases();
  if (all.some((v) => v.id === id)) return;
  write(VASES, [...all, { id, day: today(), ...trip }].slice(-MOST));
}
export function breakVase(id) { write(VASES, vases().filter((v) => v.id !== id)); }

/** The player's story, line by line. A key tells the same line once. */
export const story = () => read(STORY, []);
export function remember(key, planet, text) {
  const all = story();
  if (all.some((l) => l.key === key)) return false;
  write(STORY, [...all, { key, day: today(), planet, text }].slice(-LINES));
  return true;
}

/** The days whose task is done. Only those of the last weeks are kept. */
export const tasksDone = () => read(TASKS, []);
export const finish = (day) => { if (!tasksDone().includes(day)) write(TASKS, [...tasksDone(), day].slice(-20)); };

/** How many riddles were solved, by planet and player. The key is hashed, as for an egg. */
export const riddles = (key) => read(RIDDLES, {})[hash(key)] || 0;
export const solve = (key) => write(RIDDLES, { ...read(RIDDLES, {}), [hash(key)]: riddles(key) + 1 });

/** What was said between a player and their god (patron.js), by planet and player. The key is hashed. */
export const talk = (key) => read(GODS, {})[hash(key)] || null;
export const keepTalk = (key, said) => write(GODS, { ...read(GODS, {}), [hash(key)]: said });

/** What the trip under way has done, so that a reload does not forget it. */
export const deeds = (key) => { const kept = read(TRIP, null); return kept?.id === hash(key) ? kept.did : null; };
export const keepDeeds = (key, did) => write(TRIP, { id: hash(key), did });

/** One picture per named star. A blinking or moving star shows the form actually met. */
export function constellationOf(name, found) {
  return STARS.filter((star) => star.sky === name).map((star) => {
    const shape = star.shapes.find((one) => Object.hasOwn(found, one));
    return { ...star, shape, seen: shape ? found[shape] : null };
  });
}

/** Read the journal backwards. Keep the order within a day, newest first. */
export function chapters(lines) {
  const pages = [];
  for (const line of lines.toReversed()) {
    if (pages.at(-1)?.day !== line.day) pages.push({ day: line.day, entries: [] });
    pages.at(-1).entries.push(line);
  }
  return pages;
}
