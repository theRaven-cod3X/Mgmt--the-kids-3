// What a day in the big world offers besides: Pip's tasks, the golden hind and the riddles of the Oracle. All of it
// follows from the calendar, the world and the player, so nothing is sent and nothing is on the chain. It earns no
// coins and no NFTs. Nothing is lost by staying away.

const DAY = 86_400_000, HOUR = 3_600_000;
export const dayNumber = (now = Date.now()) => Math.floor(now / DAY);
export const hourNumber = (now = Date.now()) => Math.floor(now / HOUR);

/** A number from words, the same in every browser. */
export function chance(...words) {
  let h = 2166136261;
  for (const c of words.join('|')) h = Math.imul(h ^ c.codePointAt(0), 16777619);
  h = Math.imul(h ^ h >>> 15, 0x2C1B3C6D);
  h = Math.imul(h ^ h >>> 12, 0x297A2D39);
  return (h ^ h >>> 15) >>> 0;
}

// ---------- Pip's tasks ----------

/** What one trip has done. The page counts it while the player walks. */
export const nothingYet = () => ({ foes: [], beaten: 0, wood: 0, stone: 0, animals: 0, camps: 0, temples: [], far: 0, stars: 0, hurt: 0, hind: false, riddle: false });

/** Each counts when the player comes home from the trip on which it was done. */
export const TASKS = [
  ['Beat three enemies on one trip', (d) => d.beaten >= 3],
  ['Gather six pieces of wood', (d) => d.wood >= 6],
  ['Visit a temple that is not the one you left', (d) => d.temples.length > 0],
  ['Bring an animal home', (d) => d.animals > 0],
  ['Go two lands away and come back', (d) => d.far >= 2],
  ['Gather four stones', (d) => d.stone >= 4],
  ['Light a new star in your sky', (d) => d.stars > 0],
  ['Beat an enemy without being hit on the whole trip', (d) => d.beaten > 0 && !d.hurt],
  ['Build a camp', (d) => d.camps > 0],
  ['Come close to the golden hind', (d) => d.hind],
  ['Gather three pieces of wood and three stones', (d) => d.wood >= 3 && d.stone >= 3],
  ['Solve a riddle of the Oracle', (d) => d.riddle],
  ['Beat a harpy', (d) => d.foes.includes('harpy')],
];
const WEEK = 7;
/** The tasks that are open now, today's first. Each stays open for a week, and none comes twice in that time. */
export const openTasks = (today = dayNumber()) => Array.from({ length: WEEK }, (_, ago) => ({ day: today - ago, left: WEEK - ago, id: (today - ago) % TASKS.length, words: TASKS[(today - ago) % TASKS.length][0] }));
export const isDone = (task, did) => TASKS[task.id][1](did);

// ---------- places ----------

/** Looks for a land around a temple on which "right" finds a habitat. "land" asks for one, and answers with its habitats. */
async function near(gate, lands, reach, land, right, ...words) {
  const gx = Math.floor(gate.x / 256), gy = Math.floor(gate.y / 256);
  for (let k = 0; k < 40; k++) {
    const luck = chance(...words, k), wide = 2 * reach + 1;
    const dx = luck % wide - reach, dy = Math.floor(luck / wide) % wide - reach;
    const x = gx + dx, y = gy + dy;
    if ((!dx && !dy) || Math.min(x, y) < 0 || Math.max(x, y) >= lands) continue;
    const here = await land(y * lands + x), habitat = here.ownable && right(here.habitats, luck);
    if (habitat) return { land: y * lands + x, dx, dy, x: x * 256 + habitat.x, y: y * 256 + habitat.y, habitat };
  }
  return null;
}
const animal = (habitats, luck) => { const all = habitats.filter((h) => h.kind === 0); return all[luck % all.length]; };

/** Where the golden hind grazes in this hour: one temple a day, and another land around it each hour. */
export async function hindAt(world, land, hour = hourNumber()) {
  const gate = chance('hind', world.seed, Math.floor(hour / 24)) % world.gates.length;
  const at = await near(world.gates[gate], world.side / 256, 1, land, animal, 'hind', world.seed, hour);
  return at && { hour, gate, land: at.land, x: at.x + 2, y: at.y };
}

const BEASTS = ['the one whose house became the first lyre', 'the one who fed young Zeus with gold', 'the one who runs with Artemis and hears you first', 'the one whom Proteus counts at noon', 'the one who gave young Zeus her milk',
  'those who were farmers until Leto was thirsty', 'those from whom Zeus made an army', 'the one who sits on Athena’s shoulder', 'Apollo’s messenger, once white'];
const WINDS = { north: 'Boreas', south: 'Notos', west: 'Zephyros', east: 'Euros' };
const steps = (n) => (n === 1 ? 'one land' : ['', '', 'two', 'three'][n] + ' lands');

/** The riddle a player has now. "solved" is how many they have solved on this planet. */
export async function riddleOf(world, player, solved, land) {
  for (let k = 0; k < 8; k++) {
    const gate = chance('riddle', world.seed, player, solved, k) % world.gates.length;
    const at = await near(world.gates[gate], world.side / 256, 2, land, animal, 'riddle', world.seed, player, solved, k);
    if (!at) continue;
    const ways = [at.dy < 0 && steps(-at.dy) + ' towards the home of ' + WINDS.north, at.dy > 0 && steps(at.dy) + ' towards the home of ' + WINDS.south,
      at.dx < 0 && steps(-at.dx) + ' towards the home of ' + WINDS.west, at.dx > 0 && steps(at.dx) + ' towards the home of ' + WINDS.east].filter(Boolean).join(' and ');
    return { number: solved + 1, land: at.land, species: at.habitat.species, words: 'Leave the temple of ' + world.temples[gate] + '. Go ' + ways + '. There lives ' + BEASTS[at.habitat.species] + '. Stand beside its home.' };
  }
  return null;
}

/** What the Oracle tells for each solved riddle: the old story, in twelve verses. */
export const VERSES = [
  'Zeus looked down and saw no kindness left. He called the rain.',
  'Prometheus heard it first, and whispered to his son: build.',
  'Deucalion cut the trees. Pyrrha counted the bread.',
  'The neighbours laughed, until the river stood in their doors.',
  'For nine days there was no land and no sky, only grey.',
  'Dolphins swam between the oaks, and seals slept on the roofs.',
  'On the tenth day the keel touched stone. It was the last peak.',
  'Two people stood alone, and the whole world was quiet.',
  'They asked the goddess: how do we fill it again?',
  'Throw the bones of your mother behind you, she said.',
  'Pyrrha was afraid. Then she understood: our mother is the earth, and her bones are stones.',
  'They threw, and did not look back. Behind them somebody laughed. Then somebody sang.',
];
