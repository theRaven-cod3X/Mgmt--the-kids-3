// The player's own figure: how it looks, where it can walk in a city, and what people say to it. It is only a look. Every
// choice is there from the first minute, none can be bought or sold, and none changes a rule of the city. The costume of the
// spirit animal is the exception: its small gift counts in the player's cities (soul.js).
import { KINDS, SIZE, angry, doing, fed, ground, paved, supply, what, wide } from './city-rules.js';
import { Blocks, luck } from './blocks.js';
import { daylight } from './city-view.js';
import { carry } from './roles.js';

/** Each choice has a name and what it stands for: a colour, or a word for the shape. The first of each is the free figure that everybody starts with. */
export const LOOKS = {
  skin: { name: 'Skin', all: [['Light', '#EDBB94'], ['Fair', '#F6D3B5'], ['Golden', '#D9A06F'], ['Brown', '#B97F55'], ['Dark brown', '#8A5A3C'], ['Deep brown', '#774B34']] },
  hair: { name: 'Hair', all: [['Short', 'short'], ['Long', 'long'], ['Bun', 'bun'], ['Curls', 'curls'], ['None', 'none']] },
  shade: { name: 'Colour of the hair', all: [['Chestnut', '#6E4526'], ['Black', '#2B2420'], ['Straw', '#D9A13A'], ['Copper', '#A8431F'], ['Grey', '#8D8F93'], ['White', '#E9E6E0']] },
  beard: { name: 'Beard', all: [['None', 'none'], ['Beard', 'beard']] },
  coat: { name: 'Waistcoat', all: [['Blue', '#2C62B4'], ['Red', '#C8352F'], ['Green', '#3F8F4B'], ['Violet', '#7A5AA0'], ['Yellow', '#E9B23C'], ['Black', '#33302E'], ['Teal', '#2F8F83'], ['Rose', '#D8708A']] },
  dress: { name: 'Below it', all: [['Trousers', 'trousers'], ['Skirt', 'skirt']] },
  head: { name: 'On the head', all: [['Feather hat', 'hat'], ['Wreath', 'wreath'], ['Scarf', 'scarf'], ['Fur cap', 'fur'], ['Nothing', 'none']] },
};
export const plain = () => Object.fromEntries(Object.keys(LOOKS).map((k) => [k, 0]));
/** Reads a saved figure. Whatever is not a known choice becomes the first one. */
export function readLook(text) {
  let raw = null;
  try { raw = JSON.parse(text); } catch { /* then the free figure */ }
  return Object.fromEntries(Object.entries(LOOKS).map(([k, { all }]) => [k, Number.isInteger(raw?.[k]) && all[raw[k]] ? raw[k] : 0]));
}
export const anyLook = (random = Math.random) => Object.fromEntries(Object.entries(LOOKS).map(([k, { all }]) => [k, Math.floor(random() * all.length)]));
const of = (look, k) => LOOKS[k].all[look[k]][1];
/** The figure in the words of `person` in city-draw.js: `[hair, clothes, skin, what the hair and the head are like]`. */
export const faceOf = (look) => [of(look, 'shade'), of(look, 'coat'), of(look, 'skin'), [of(look, 'hair'), of(look, 'beard') === 'beard' && 'beard', of(look, 'head')].filter(Boolean).join(' ').replaceAll('none', of(look, 'hair') === 'none' ? 'bald' : '')];

/** The costume of a spirit animal: a hood with ears over the head, and a tail. `[fur, inside, tail]`. The rabbit can go as a cat. */
const FURS = { rat: ['#8C8794', '#EFA3A0', '#EFA3A0'], ox: ['#7A4A2B', '#E9DFC8', '#5E3720'], tiger: ['#E8892B', '#FFFAEE', '#24130A'], rabbit: ['#F3EADC', '#EFA3A0', '#FFFFFF'], dragon: ['#2F8F5B', '#F0B63A', '#C8352F'], snake: ['#4E9B57', '#D9E8B0', '#4E9B57'], horse: ['#A8642F', '#3A2418', '#3A2418'], goat: ['#EDE6DA', '#8A7A66', '#FFFAEE'], monkey: ['#7B4A2A', '#F0CFA6', '#7B4A2A'], rooster: ['#FFFAEE', '#C8352F', '#2F8F83'], dog: ['#B9793F', '#8A5630', '#F3E3C3'], pig: ['#EFA3A0', '#D98280', '#D98280'], cat: ['#8D8A88', '#EFA3A0', '#33303A'] };
/** The colours of the five elements, for a scarf around the neck. */
export const TINTS = { wood: '#3F8F4B', fire: '#D4472F', earth: '#D9A13A', metal: '#C9CED6', water: '#2C62B4' };
const EARS = {
  rat: (m, f, i) => { for (const y of [0, 5]) { m.box(1, y, 16, 1, 2, 3, f); m.box(2, y, 16, 1, 2, 3, i); } },
  ox: (m, f, i) => { for (const y of [0, 6]) { m.box(2, y, 15, 1, 1, 1, i); m.box(2, y, 16, 1, 1, 3, i); } m.box(3, 2, 16, 1, 3, 1, '#C8352F'); },
  tiger: (m, f, i) => { for (const y of [1, 5]) m.box(2, y, 17, 1, 1, 2, f); for (const x of [0, 2]) m.box(x, 2, 16, 1, 3, 1, '#24130A'); for (const y of [0, 6]) for (const z of [12, 14]) m.box(1, y, z, 2, 1, 1, '#24130A'); m.set(3, 3, 16, i); },
  rabbit: (m, f, i) => { for (const y of [1, 5]) { m.box(1, y, 17, 1, 1, 4, f); m.box(2, y, 17, 1, 1, 4, i); } },
  dragon: (m, f, i) => { for (const y of [1, 5]) { m.box(2, y, 17, 1, 1, 3, i); m.set(1, y, 19, i); } for (let x = 0; x < 4; x += 2) m.set(x, 3, 17, '#C8352F'); m.box(0, 3, 11, 1, 1, 5, '#C8352F'); },
  snake: (m, f, i) => { m.set(2, 3, 16, '#F0B63A'); m.set(1, 2, 16, i); m.set(1, 4, 16, i); m.set(5, 3, 10, '#C8352F'); for (const y of [0, 6]) m.box(1, y, 10, 2, 1, 1, i); },
  horse: (m, f, i) => { for (const y of [1, 5]) m.box(2, y, 17, 1, 1, 2, f); m.box(0, 3, 9, 1, 1, 8, i); m.box(1, 3, 17, 3, 1, 1, i); },
  goat: (m, f, i) => { for (const y of [2, 4]) { m.set(2, y, 17, i); m.set(1, y, 18, i); m.set(0, y, 18, i); } m.box(4, 3, 8, 1, 1, 2, '#FFFFFF'); },
  monkey: (m, f, i) => { for (const y of [0, 6]) { m.box(1, y, 12, 1, 1, 3, f); m.box(2, y, 12, 1, 1, 3, i); } m.box(1, 2, 17, 2, 3, 1, '#C8352F'); },
  rooster: (m, f, i) => { m.box(1, 3, 17, 3, 1, 2, i); m.set(2, 3, 19, i); m.set(5, 3, 11, '#F0B63A'); m.set(4, 3, 10, i); },
  dog: (m, f, i) => { for (const y of [0, 6]) m.box(1, y, 11, 2, 1, 5, i); m.set(3, 3, 16, '#F3E3C3'); },
  cat: (m, f, i) => { for (const [y, h] of [[0, 4], [1, 3], [2, 1], [4, 1], [5, 3], [6, 4]]) m.box(2, y, 16, 1, 1, h, f); for (const y of [1, 5]) m.box(3, y, 17, 1, 1, 1, i); for (const x of [0, 2]) m.box(x, 3, 17, 1, 1, 1, '#33303A'); for (const y of [0, 6]) m.box(3, y, 12, 2, 1, 1, '#FFFFFF'); },
  pig: (m, f, i) => { for (const y of [1, 5]) m.box(3, y, 16, 1, 1, 2, i); m.box(5, 2, 11, 1, 3, 1, i); },
};
function hood(m, soul, skin) {
  const [fur, inside, tail] = FURS[soul];
  m.box(0, 0, 16, 6, 7, 5, null); m.box(4, 0, 15, 2, 7, 1, null); m.box(0, 0, 11, 4, 7, 5, fur); m.box(0, 1, 16, 4, 5, 1, fur); m.box(4, 1, 15, 1, 5, 1, fur);
  m.box(1, 1, 11, 4, 5, 4, skin); m.set(5, 3, 12, skin); for (const y of [2, 4]) m.set(4, y, 13, '#24130A');
  EARS[soul](m, fur, inside); m.box(0, 3, 5, 1, 1, 3, tail);
}
/** The figure in cubes, looking at +x, with what belongs to a role from roles.js, if it has one. */
export function mayor(look, role) {
  const m = new Blocks(6, 7, 21), [skin, hair, shade, beard, coat, dress, head] = Object.keys(LOOKS).map((k) => of(look, k));
  const WHITE = '#FFFAEE', RED = '#C8352F', BOOT = '#3A2A1E';
  for (const y of [2, 4]) { m.box(1, y, 0, 3, 1, 1, BOOT); m.box(1, y, 1, 2, 1, 4, dress === 'skirt' ? BOOT : '#F1E7D2'); }
  if (dress === 'skirt') { m.box(0, 1, 2, 5, 5, 2, coat); m.box(0, 1, 2, 5, 5, 1, RED); m.box(1, 1, 4, 3, 5, 1, coat); m.box(4, 2, 3, 1, 3, 2, WHITE); }
  m.box(1, 2, 5, 3, 3, 5, coat); m.box(1, 2, 5, 3, 3, 1, RED); m.box(3, 3, 6, 1, 1, 4, WHITE); m.set(3, 3, 8, RED); // the shirt has a red seam
  for (const y of [1, 5]) { m.box(1, y, 6, 2, 1, 4, WHITE); m.set(2, y, 7, RED); m.box(1, y, 5, 2, 1, 1, skin); }
  m.box(1, 1, 10, 4, 5, 5, skin); m.set(5, 3, 12, skin);
  for (const y of [2, 4]) m.set(4, y, 13, '#24130A');
  if (hair !== 'none') {
    m.box(1, 1, 15, 4, 5, 1, shade); m.box(0, 1, 12, 1, 5, 4, shade);
    for (const y of [0, 6]) m.box(1, y, 12, 2, 1, 3, shade);
    if (hair === 'long') { m.box(0, 1, 6, 1, 5, 7, shade); for (const y of [0, 6]) m.box(1, y, 8, 2, 1, 5, shade); }
    if (hair === 'bun') m.box(0, 2, 16, 3, 3, 2, shade);
    if (hair === 'curls') for (const [x, y, z] of [[4, 0, 14], [4, 6, 14], [5, 2, 15], [5, 4, 15], [2, 0, 15], [2, 6, 15], [1, 2, 16], [3, 4, 16], [3, 1, 16]]) m.set(x, y, z, shade);
  }
  if (beard === 'beard') { m.box(4, 1, 10, 1, 5, 2, shade); m.box(4, 2, 9, 1, 3, 1, shade); }
  if (head === 'hat') { m.box(0, 0, 15, 6, 7, 1, '#2F2A28'); m.box(1, 1, 16, 4, 5, 2, '#2F2A28'); m.box(1, 1, 16, 4, 5, 1, RED); m.box(1, 6, 16, 1, 1, 4, '#FFFFFF'); }
  if (head === 'wreath') for (const [k, [x, y]] of [[0, 1], [0, 3], [0, 5], [2, 0], [4, 0], [5, 2], [5, 4], [4, 6], [2, 6]].entries()) m.set(x, y, 15, [RED, '#FFFFFF', '#FFC857', '#7FA6DE'][k % 4]);
  if (head === 'scarf') { m.box(0, 0, 11, 4, 7, 5, RED); m.box(1, 1, 16, 3, 5, 1, RED); m.box(1, 1, 11, 4, 5, 4, skin); for (const y of [2, 4]) m.set(4, y, 13, '#24130A'); for (const y of [1, 3, 5]) m.set(3, y, 15, '#FFC857'); m.box(4, 1, 15, 1, 5, 1, RED); }
  if (head === 'fur') { m.box(0, 0, 15, 6, 7, 2, '#7A5B3A'); m.box(1, 1, 17, 4, 5, 2, coat); }
  if (look.soul) hood(m, look.soul, skin);
  if (look.soul && TINTS[look.element]) { m.box(0, 1, 9, 5, 5, 1, TINTS[look.element]); m.box(4, 4, 7, 1, 1, 2, TINTS[look.element]); }
  return carry(m, role);
}

// ---------- walking ----------

/** A plot on which somebody can walk: dry land, a road, or a gate that stands open. */
export function free(city, x, y) {
  const g = ground(x, y);
  if (!g || g.ground === 'sea') return false;
  const i = what(city, x, y);
  return !i || i.kind === 'road' || paved(i);
}
/** The plots around a building, corners too. */
const around = (i) => { const w = wide(i.kind), out = []; for (let k = -1; k <= w; k++) out.push([i.x + k, i.y - 1], [i.x + k, i.y + w], [i.x - 1, i.y + k], [i.x + w, i.y + k]); return out; };
const EIGHT = [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [-1, -1], [1, -1]];
/** The quickest way to a plot, or to a building's side: a list of plots without the first, or null. `shows` can say which
 * sides of a building are better to stand on, because the player sees them. Roads are quicker than grass, and nobody squeezes through a corner. */
export function route(city, from, x, y, shows) {
  const goal = new Set(), i = what(city, x, y), at = (a, b) => b * SIZE + a;
  if (i && !free(city, x, y)) for (const [a, b] of around(i)) { if (free(city, a, b)) goal.add(at(a, b)); } else if (free(city, x, y)) goal.add(at(x, y));
  if (!goal.size) return null;
  if (shows) { const seen = [...goal].filter((n) => shows(n % SIZE, Math.floor(n / SIZE))); if (seen.length) { const path = quickest(city, from, new Set(seen)); if (path) return path; } }
  return quickest(city, from, goal);
}
/** The quickest way to any plot of a set. */
function quickest(city, from, goal) {
  const at = (a, b) => b * SIZE + a;
  const cost = new Float64Array(SIZE * SIZE).fill(Infinity), back = new Int32Array(SIZE * SIZE).fill(-1), rows = [], first = at(Math.floor(from.x), Math.floor(from.y));
  cost[first] = 0; rows[0] = [first];
  for (let c = 0; c < rows.length; c++) for (const n of rows[c] || []) {
    if (cost[n] !== c) continue;
    if (goal.has(n)) { const path = []; for (let k = n; k !== first; k = back[k]) path.unshift([k % SIZE, Math.floor(k / SIZE)]); return path; }
    const a = n % SIZE, b = Math.floor(n / SIZE);
    for (const [u, v] of EIGHT) {
      if (!free(city, a + u, b + v) || (u && v && !(free(city, a + u, b) && free(city, a, b + v)))) continue;
      const road = what(city, a + u, b + v) ? 5 : 8, to = at(a + u, b + v), sum = c + (u && v ? Math.round(road * 1.4) : road) + 2 * Math.abs(ground(a + u, b + v).height - ground(a, b).height);
      if (sum < cost[to]) { cost[to] = sum; back[to] = n; (rows[sum] ||= []).push(to); }
    }
  }
  return null;
}
/** Where a walk begins: beside the market square, or on the free plot nearest to it. */
export function doorstep(city) {
  const m = city.items.find((i) => i.kind === 'market'), mid = m.x + wide('market') / 2, low = m.y + wide('market');
  for (let r = 0; r < SIZE; r++) for (let y = low - r; y <= low + r; y++) for (let x = Math.floor(mid) - r; x <= mid + r; x++) if (Math.max(Math.abs(y - low), Math.abs(x - Math.floor(mid))) === r && free(city, x, y)) return { x: x + 0.5, y: y + 0.5 };
  return { x: mid, y: low + 0.5 };
}
/** One step of the walk by hand. It slides along whatever is in the way. */
export function step(city, me, dx, dy) {
  const ok = (x, y) => free(city, Math.floor(x), Math.floor(y)), x = me.x + dx, y = me.y + dy;
  if (ok(x, y) && (ok(x, me.y) || ok(me.x, y))) return { x, y };
  if (dx && ok(x, me.y)) return { x, y: me.y };
  if (dy && ok(me.x, y)) return { x: me.x, y };
  return null;
}
/** What stands beside the figure: whatever it came for or looks at, else a home, else any other building. */
export function beside(city, me, wish) {
  const x = Math.floor(me.x), y = Math.floor(me.y), all = new Set(EIGHT.map(([u, v]) => what(city, x + u, y + v)).filter((i) => i && !KINDS[i.kind]?.line));
  const under = what(city, x, y); if (under && under.kind !== 'road') all.add(under);
  const looks = what(city, Math.floor(me.x + Math.sign(Math.round(me.way[0]))), Math.floor(me.y + Math.sign(Math.round(me.way[1]))));
  return [...all].find((i) => i.id === wish) || (all.has(looks) && looks) || [...all].find((i) => i.kind === 'home') || [...all][0] || null;
}

// ---------- what people say ----------

const SAY = {
  thrives: ['Good day, mayor. Come in, the bread is still warm.', 'My neighbours sing too loudly. I would not want it any other way.', 'My grandmother painted these flowers. I only paint over them.', 'Sit down for a moment. Nobody ever sits down.'],
  lone: ['It is quiet here. A bit too quiet for me.', 'If somebody built next door, I would bring them dumplings.', 'I have started to talk to the fence. It listens well.'],
  crowded: ['Mind the washing. And the children. And the goat.', 'I always know what my neighbours have for supper.', 'One more home here, and we will have to sleep in turns.'],
  angry: ['Today we have nothing to say to you, mayor.', 'Ah, the mayor. Look at that. They can walk.'],
  hungry: ['The pot is empty, mayor. Is yours?', 'We are cooking soup from yesterday’s soup.'],
  night: ['Who is out there? Ah, your lantern. Good night, mayor.', 'Shh. The little ones have only just fallen asleep.'],
  party: ['There you are! Dance with us!', 'Hold my cup. No, drink it.'],
  snow: ['Knock the snow off your boots, mayor. In here it is warm.'],
  camp: ['Look out! Not you, mayor. The tree.'], quarry: ['This stone has waited for a thousand years. It can wait until after lunch.'], farm: ['The rain comes when it wants. I only listen.', 'Walk around the field, please. Yes, mayors too.'],
  fishery: ['Mind the nets. And the cat.'], brewery: ['Taste this. For a mayor it is a duty.'], flax: ['It is blue for one week a year. Everything else is patience.'], bloomery: ['Stand back. Sparks love new clothes.'],
  amber: ['There is a fly in this one. It looks surprised.'], granary: ['I count the sacks. The mouse counts them too. We don’t agree.'], quay: ['A mayor who comes down to the boats! I will tell them at home.'],
  moot: ['Under this linden everybody may speak. Even you.'], masks: ['Behind the mask I say what I think. Without it I am polite.'], temple: ['Walk softly. The beams are still listening.'], tower: ['Nobody gets past me. Except you, the ox, and my aunt.'], toll: ['Goods, please. Oh. Good day, mayor.'],
  lodge: ['Quiet. The deer are listening. So is my stomach.'], mill: ['The wheel turns, the stone turns, and I turn the sacks.'], bakehouse: ['Careful, hot! That one is for the academy. That one is for me.'],
  smokehouse: ['Come in, if you like to smell of dinner for a week.'], sawmill: ['Count your fingers before you go in. And after.'], smithy: ['Hold this for a moment. No, not at that end.'],
  armoury: ['Shield on the left. The other left.'], provisions: ['It keeps for a month. Nobody has ever let it.'], drill: ['One, two, one, two! Mayor, you are out of step.'],
  academy: ['We know a lot of things here. Today we found out which of them are true.', 'Sit down, mayor. The last bench is still free, as always.'], sports: ['Two of three falls! Ears are not for pulling, and nobody bites.', 'He was faster yesterday. Yesterday there were dumplings at the finish.'],
  market: ['Fresh news! It is not all true, but it is all fresh.', 'Every road begins here. Some of them even end here.'],
};
const still = { well: 'The water is cold and clear. Your face looks back at you.', orchard: 'The branches hang low. One apple more or less won’t matter.', shrine: 'Somebody has put fresh flowers here.' };
/** What the figure hears or sees beside a building: `{ text, said }`, where `said` tells that somebody speaks. The same person says the same thing all day. */
export function greeting(city, i) {
  if (i.left) return { text: 'People carry beams and shout numbers. It is not ready yet.' };
  if (i.hurt) return { text: 'Nobody works here today.' };
  if (still[i.kind]) return { text: still[i.kind] };
  const { day, hour, season } = daylight(city.minutes), home = i.kind === 'home';
  if (home && !i.people) return { text: 'You knock. Nobody lives here yet.' };
  if (i.rest) return { text: 'The tools hang on the wall. Everybody has the day off.' };
  if (i.kind === 'tower' && i.shut) return { text: 'The gate is closed. Somebody waves from the top.' };
  const kind = !home ? i.kind : city.party ? 'party' : angry(i) ? 'angry' : !fed(city) || !supply(city, i) ? 'hungry' : hour >= 22 || hour < 5 ? 'night' : season.name === 'Winter' && luck(day, i.id, 4) < 0.4 ? 'snow' : doing(city, i).word;
  const lines = SAY[kind];
  return lines ? { text: lines[Math.floor(luck(day, i.id, 9) * lines.length)], said: true } : { text: '' };
}
