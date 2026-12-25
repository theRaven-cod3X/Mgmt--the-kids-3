// A stray dog and a stray cat live in every city. They belong to nobody and do dog things and cat things. The player has a
// dog too, with a red collar, which walks along with the figure. All three are only to look at: they take nothing from the store, stand in nobody's way, and no saved city knows of them.
import { ground, what, wide } from './city-rules.js';
import { Blocks } from './blocks.js';
import { doorstep, free, route } from './mayor.js';

const DARK = '#2B1D17', PINK = '#D98C8C', FISH = '#8FB9CE';
const COATS = { dog: [['#B9793F', '#F3E3C3'], ['#4A3A33', '#C98A4A'], ['#E8DCC4', '#8A5A38'], ['#8C8378', '#EDE6DA'], ['#D9AE62', '#F4E3BD'], ['#2F2C33', '#F4F0EA']], cat: [['#D9822F', '#FFE9C9'], ['#33303A', '#F4F0EA'], ['#8D8A88', '#E9E6E0'], ['#F4EEE3', '#C9762F']] };
/** The dogs that a player can choose from, in words. */
export const DOGS = ['Brown', 'Dark', 'White', 'Grey', 'Golden', 'Black'];
const COLLAR = '#C8352F', TAG = '#FFC857';
/** A dog or a cat in cubes, looking at +x. `pose` is `stand`, `step`, `sit` or `sleep`, `fish` is what a cat has in its mouth, and `own` puts a collar on. */
export function stray(kind, coat = 0, pose = 'stand', fish = false, own = false) {
  const dog = kind === 'dog', [fur, light] = COATS[kind][coat], m = new Blocks(12, 5, 13), tall = dog ? 3 : 2, long = dog ? 6 : 5;
  if (pose === 'sleep') { // rolled up, with the nose on the tail
    m.box(2, 0, 0, long, 5, 2, fur); m.box(3, 1, 2, long - 2, 3, 1, fur); m.box(2, 0, 0, 1, 1, 2, null); m.box(2, 4, 0, 1, 1, 2, null);
    m.box(long, 0, 1, 3, 3, 2, fur); m.set(long + 2, 1, 1, dog ? DARK : PINK); for (const y of [0, 2]) m.set(long, y, 3, dog ? light : fur);
    m.box(3, 4, 0, long, 1, 1, light); if (own) { m.box(long - 1, 0, 1, 1, 5, 2, COLLAR); m.set(long - 1, 0, 1, TAG); } return m;
  }
  const sits = pose === 'sit', neck = 2 + long - 1, high = sits ? 3 : tall;
  if (sits) { m.box(2, 1, 0, 3, 3, 3, fur); m.box(3, 1, 2, long - 2, 3, 3, fur); for (const y of [1, 3]) m.box(neck - 1, y, 0, 1, 1, 3, light); }
  else {
    m.box(2, 1, tall, long, 3, dog ? 3 : 2, fur); m.box(3, 1, tall, long - 2, 3, 1, light);
    const go = pose === 'step' ? 1 : 0; for (const [x, y, s] of [[2, 1, go], [2, 3, -go], [neck, 1, -go], [neck, 3, go]]) m.box(Math.max(1, x + s), y, 0, 1, 1, tall, x === 2 ? fur : light);
  }
  const top = high + (dog ? 2 : 1) + (sits ? 1 : 0); // where the head begins
  m.box(neck, 0, top, 3, 5, 3, fur); m.box(neck + 2, 1, top, 1, 3, 1, light); m.box(neck + 3, 2, top, 1, 1, dog ? 2 : 1, light); m.set(neck + 3, 2, top + (dog ? 1 : 0), dog ? DARK : PINK);
  for (const y of [1, 3]) m.set(neck + 2, y, top + (dog ? 2 : 1), DARK);
  for (const y of [0, 4]) if (dog) m.box(neck, y, top + 1, 1, 1, 3, light); else m.set(neck + 1, y, top + 3, fur);
  if (sits) m.box(0, 2, 0, 2, 1, 1, fur); else if (dog) { m.box(1, 2, tall + 2, 1, 1, 2, fur); m.set(0, 2, tall + 4, light); } else { m.box(1, 2, tall + 1, 1, 1, 4, fur); m.set(0, 2, tall + 5, light); }
  if (own) { m.box(neck - 1, 0, top - 1, 2, 5, 1, COLLAR); m.set(neck, 0, top - 1, TAG); m.set(neck + 1, 2, top - 1, TAG); }
  if (fish) m.box(neck + 3, 0, top, 1, 5, 1, FISH);
  return m;
}

const WALK = 1.9, RUN = 4.8; // plots in a second
/** What each of them can be doing, in words. */
const TELL = {
  dog: { sun: 'It sleeps in the sun.', bed: 'It sleeps against a warm wall.', walk: 'It trots along with a plan of its own.', sniff: 'It reads the news with its nose.', beg: 'It sits at a door and looks hungry. It has eaten twice.', follow: 'It follows somebody who does not know it yet.', mayor: 'It walks behind you, as if you were its mayor.', chase: 'It chases the cat. It has never caught her.', puzzled: 'It wonders where the cat went.', heel: 'It walks where you walk.', waits: 'It waits until you go on.', naps: 'It has fallen asleep at your feet.' },
  cat: { sun: 'She sleeps in the sun.', bed: 'She sleeps against a warm wall.', walk: 'She goes where she likes.', wash: 'She washes a paw. Do not disturb.', mouse: 'She watches a hole in the wall.', steal: 'She looks at the fish. The fish is not looking back.', carry: 'She carries a fish. Nobody saw anything.', eat: 'She eats a fish that nobody will miss.', tease: 'She walks past the dog, slowly, on purpose.', flee: 'She runs from the dog. She could run faster.', smug: 'She looks down at the dog and yawns.' },
};
export const nameOf = (a) => (a.own ? 'Your dog' : `Stray ${a.kind}`);
/** What one of them is up to, and `short` leaves out what is always so. */
export const about = (a, short) => `${TELL[a.kind][a.doing]}${short ? '' : ` ${a.kind === 'dog' ? 'It belongs' : 'She belongs'} to nobody.`}`;
const SLEEPS = ['sun', 'bed', 'naps'], SITS = ['waits', 'beg', 'wash', 'mouse', 'steal', 'eat', 'smug', 'puzzled'];
export const poseOf = (a, time = 0) => (a.path.length ? (Math.floor(time * (a.runs ? 9 : 5)) % 2 ? 'step' : 'stand') : SLEEPS.includes(a.doing) ? 'sleep' : SITS.includes(a.doing) ? 'sit' : 'stand');

const plot = (a) => [Math.floor(a.x), Math.floor(a.y)];
const apart = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
/** The free plot closest to a place. */
function nearest(ok, x, y) {
  for (let r = 0; r < 96; r++) for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) if (Math.max(Math.abs(a), Math.abs(b)) === r && ok(x + a, y + b)) return { x: x + a + 0.5, y: y + b + 0.5 };
  return null;
}
/** The two of a city, asleep and awake beside the market square. The seed of the city picks their coats. */
export function strays(city) {
  const door = doorstep(city), seed = Math.abs(Math.floor(city.folk?.seed ?? 0)), ok = (x, y) => free(city, x, y) && [1, 2, 3, 4].every((k) => !what(city, x + k, y + k)); // not behind a house, when north is up
  const one = (kind, dx, doing, left, coat) => ({ kind, coat, ...(nearest(ok, Math.floor(door.x) + dx, Math.floor(door.y) + 1) || door), way: [0, 1], path: [], doing, next: doing, left, fish: false, runs: false, who: null });
  return [one('dog', -2, 'puzzled', 3, seed % 4), one('cat', 3, 'sun', 9, (seed >> 2) % 4)];
}
/** Moves an animal aside if somebody has built on its place, or the water stands there. */
export function aside(city, all, wet = () => false) {
  const ok = (x, y) => free(city, x, y) && !wet(x, y);
  for (const a of all) if (!ok(...plot(a))) { const to = nearest(ok, ...plot(a)); if (to) Object.assign(a, to, { path: [], who: null }); }
}

const BESIDE = { beg: ['home'], bed: ['home', 'brewery', 'bloomery'], sniff: ['orchard', 'well', 'spikes', 'camp', 'market'], mouse: ['granary', 'farm', 'market'], steal: ['fishery'], wash: ['home', 'market', 'well'] };
/** Lets both live for a few seconds. `see` is { walkers, me, hour, winter, wet, shown }: who is in the streets, the player's
 * own figure if it walks, the time, and which plots are under water or not hidden behind a house. Nothing in `city` is changed. */
export function roam(city, all, seconds, see = {}, random = Math.random) {
  const [dog, cat] = all, { walkers = [], me = null, hour = 12, winter = false, wet = () => false, shown = () => true } = see;
  const one = (list) => list[Math.floor(random() * list.length)], ok = (x, y) => free(city, x, y) && !wet(x, y), night = hour < 5.5 || hour > 21;
  const go = (a, x, y, next, runs = false) => {
    const path = route(city, a, x, y, free(city, x, y) ? undefined : shown); if (!path) return false;
    Object.assign(a, { path, next, runs, doing: 'walk', who: null }); if (a.fish) a.doing = 'carry';
    return true;
  };
  /** A place for something: beside a building that fits, or out in the open. The closest of three keeps the ways short. */
  const seek = (a, does) => {
    const near = (list) => Array.from({ length: Math.min(3, list.length) }, () => one(list)).sort((i, j) => apart(a, i) - apart(a, j))[0];
    const at = BESIDE[does] && near(city.items.filter((i) => BESIDE[does].includes(i.kind) && !i.left));
    if (at) return go(a, at.x, at.y, does);
    if (BESIDE[does] && does !== 'bed') return false;
    const m = near(city.items.filter((i) => ['home', 'market'].includes(i.kind))), w = wide(m.kind);
    for (let k = 0; k < 12; k++) { const x = Math.floor(m.x + w / 2 + (random() - 0.5) * 16), y = Math.floor(m.y + w / 2 + (random() - 0.5) * 16); if (ground(x, y) && !what(city, x, y) && ok(x, y) && (k > 7 || shown(x, y))) return go(a, x, y, does); }
    return false;
  };
  const chase = () => {
    const from = route(city, dog, ...plot(cat)); if (!from || !seek(cat, 'smug')) return false;
    const run = cat.path; if (run.length < 6) { cat.path = []; return false; }
    Object.assign(cat, { runs: true, doing: 'flee' }); Object.assign(dog, { path: [...from, ...run.slice(0, -3)], next: 'puzzled', runs: true, doing: 'chase', who: null });
    return true;
  };
  const rest = (a, doing) => Object.assign(a, { doing, next: doing, path: [], runs: false, who: null, left: (SLEEPS.includes(doing) ? 14 : 4) + random() * (SLEEPS.includes(doing) ? 22 : 6) });
  const decide = (a) => {
    if (a.fish) { if (seek(a, 'eat')) return; a.fish = false; }
    const sleep = night || winter ? 'bed' : 'sun', roll = random();
    if (a === dog) {
      if (!night && roll < 0.3) { // somebody to follow, the player first
        const who = me && apart(a, me) < 14 ? me : one(walkers.filter((w) => apart(a, w) < 12));
        if (who && go(a, ...plot(who), 'follow')) { a.who = who; a.left = 10 + random() * 12; return; }
      }
      if (roll < 0.45 && !SLEEPS.includes(cat.doing) && apart(dog, cat) < 14 && chase()) return;
      if (seek(a, night ? 'bed' : one(['sniff', 'sniff', 'beg', sleep]))) return;
    } else {
      if (roll < 0.25 && SLEEPS.includes(dog.doing) && !dog.path.length && go(a, ...plot(dog), 'tease')) { a.doing = 'tease'; return; }
      if (roll < 0.5 && seek(a, 'steal')) return;
      if (seek(a, night ? one(['mouse', 'bed']) : one(['wash', 'mouse', sleep, sleep]))) return;
    }
    rest(a, sleep);
  };
  aside(city, all, wet);
  for (const a of all) {
    if (a.who) { // the way goes on to wherever that person is now
      const end = a.path.at(-1) || plot(a), at = plot(a.who); a.left -= seconds;
      if (a.left <= 0 || (a.who !== me && !walkers.includes(a.who)) || Math.hypot(end[0] - at[0], end[1] - at[1]) > 5) { rest(a, 'puzzled'); continue; }
      if (end[0] !== at[0] || end[1] !== at[1]) { const more = route(city, { x: end[0], y: end[1] }, ...at); if (more) a.path.push(...more); }
      a.doing = a.who === me ? 'mayor' : 'follow'; a.runs = a.path.length > 4;
      if (a.path.length < 2) continue; // it keeps one step behind
    }
    if (a.path.length) {
      let left = seconds * (a.runs ? RUN : WALK) * (a.doing === 'chase' ? 0.94 : 1);
      while (left > 0 && a.path.length > (a.who ? 1 : 0)) {
        const [x, y] = a.path[0]; if (!ok(x, y)) { rest(a, a.kind === 'dog' ? 'puzzled' : 'wash'); break; }
        const dx = x + 0.5 - a.x, dy = y + 0.5 - a.y, far = Math.hypot(dx, dy); if (far > 0.01) a.way = [dx / far, dy / far];
        if (far <= left) { a.x = x + 0.5; a.y = y + 0.5; a.path.shift(); left -= far; } else { a.x += dx / far * left; a.y += dy / far * left; left = 0; }
      }
      if (a.path.length || a.who || SITS.includes(a.doing)) continue;
      if (a.next === 'tease') { if (SLEEPS.includes(dog.doing) && apart(a, dog) < 3 && chase()) continue; rest(a, 'wash'); } else rest(a, a.next);
      if (a.doing === 'steal') a.left = 2.5;
      continue;
    }
    a.left -= seconds; if (a.left > 0) continue;
    if (a.doing === 'steal') a.fish = true; else if (a.doing === 'eat') a.fish = false;
    decide(a);
  }
}

// ---------- the player's own dog ----------

export const readDog = (text) => (/^[0-5]$/.test(text ?? '') ? Number(text) : 0);
export const ownDog = (coat) => ({ kind: 'dog', own: true, coat, x: null, y: null, way: [1, 0], path: [], doing: 'waits', runs: false, idle: 0, trail: [] });
/** Lets the dog walk behind the player's figure, on the same free ground. `jumps` puts it there at once, where nothing moves. */
export function heel(city, dog, me, seconds, jumps = false) {
  const ok = (x, y) => free(city, x, y), last = dog.trail.at(-1), far = dog.x === null ? Infinity : apart(dog, me);
  if (jumps ? !last || last[0] !== me.x || last[1] !== me.y || !ok(...plot(dog)) : far > 8 || !ok(...plot(dog))) { // it appears beside the figure
    const [x, y] = plot(me), [a, b] = me.way.map((n) => Math.sign(Math.round(n)));
    const to = [[-a, -b], [b, a], [-b, -a], [1, 0], [0, 1], [-1, 0], [0, -1]].find(([u, v]) => (u || v) && ok(x + u, y + v)) || [0, 0];
    Object.assign(dog, { x: x + to[0] + 0.5, y: y + to[1] + 0.5, way: [...me.way], trail: [[me.x, me.y]], path: [], doing: 'waits', idle: 0 });
    return;
  }
  if (jumps) return;
  if (Math.hypot(me.x - last[0], me.y - last[1]) > 0.3) dog.trail.push([me.x, me.y]);
  let left = seconds * (far > 2.4 ? 6 : 4), went = false;
  while (left > 0 && dog.trail.length && apart(dog, me) > 1.15) { // where the figure went, up to its heel
    const [x, y] = dog.trail[0], a = x - dog.x, b = y - dog.y, way = Math.hypot(a, b);
    if (way > 0.01) dog.way = [a / way, b / way];
    if (way <= left) { dog.x = x; dog.y = y; left -= way; if (dog.trail.length > 1) dog.trail.shift(); else break; } else { dog.x += a / way * left; dog.y += b / way * left; left = 0; }
    went = true;
  }
  dog.idle = went ? 0 : dog.idle + seconds; dog.runs = far > 2.4;
  dog.path = dog.idle < 0.15 ? [plot(me)] : []; dog.doing = dog.idle < 1.2 ? 'heel' : dog.idle < 14 ? 'waits' : 'naps';
}
