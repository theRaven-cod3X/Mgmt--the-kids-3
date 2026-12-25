// What a player can be in a city: mayor, ferryman, puzzle master, cat catcher or judge. One at a time, chosen freely and
// changed at any moment. Each has something in the hand, a few tasks and a title. The title belongs to the city, is worth
// nothing, and changes no rule. What was done counts in every role, so nobody misses anything by choosing another one.
import { here, personOf, bind, tie } from './folk.js';
import { people, stands } from './city-rules.js';

const hash = (...of) => { let h = 0x811C9DC5; for (const c of of.join('|')) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193); h ^= h >>> 15; h = Math.imul(h, 0x85EBCA77); return (h ^ (h >>> 13)) >>> 0; };
const done = (city, k) => city.polis?.deeds?.[k] || 0;
/** Things that are counted when somebody does them. */
const DEEDS = ['swap', 'boat', 'found', 'caught', 'played', 'judged', 'hands'];
export function deed(city, k) { const p = city.polis; p.deeds = { ...p.deeds, [k]: Math.min(9999, done(city, k) + 1) }; }

/** `far` tells how far a city is with a task, `need` how far it has to be. `puzzles` are the player's own, `{ solved, mine }`. */
export const ROLES = {
  mayor: { name: 'Mayor', about: 'You keep your word, and the city keeps its roofs.', holds: 'a chain with a coin of tin', title: 'Mayor whom nobody sent home', tasks: [
    { text: 'Choose a law.', need: 1, far: (c) => (c.polis?.law ? 1 : 0) },
    { text: 'Keep two promises to people with a name.', need: 2, far: (c) => c.folk.all.reduce((n, f) => n + f.kept, 0) },
    { text: 'Give 90 people a home.', need: 90, far: (c) => people(c) }] },
  ferryman: { name: 'Ferryman', about: 'You know every wave, and most of them know you.', holds: 'an oar', title: 'Ferryman who came back every time', tasks: [
    { text: 'Swap five times with travellers at the landing place.', need: 5, far: (c) => done(c, 'swap') },
    { text: 'Send three boats to another city of yours.', need: 3, far: (c) => done(c, 'boat') },
    { text: 'Send a ship that founds a city.', need: 1, far: (c) => done(c, 'found') }] },
  puzzler: { name: 'Puzzle master', about: 'You see the one square that is missing. In soup, too.', holds: 'a board with a missing square', title: 'Puzzle master of the last square', tasks: [
    { text: 'Solve three puzzles.', need: 3, far: (c, puzzles) => puzzles.solved },
    { text: 'Make a puzzle of your own.', need: 1, far: (c, puzzles) => puzzles.mine }] },
  catcher: { name: 'Cat catcher', about: 'You follow the cats that took the fish. You never hurt one, and they never say sorry.', holds: 'a basket on a stick', title: 'Cat catcher with all ten fingers', tasks: [
    { text: 'Walk after a cat and get the fish back, three times.', need: 3, far: (c) => done(c, 'caught') },
    { text: 'Let the strays play to the end, three times.', need: 3, far: (c) => done(c, 'played') }] },
  judge: { name: 'Judge', about: 'You hear both sides. In Kocúrkovo there are often three.', holds: 'a staff with a linden leaf', title: 'Judge who also heard the cat', tasks: [
    { text: 'Decide five quarrels.', need: 5, far: (c) => done(c, 'judged') },
    { text: 'Let two quarrels end with a handshake.', need: 2, far: (c) => done(c, 'hands') },
    { text: 'Finish a moot under the linden.', need: 1, far: (c) => (stands(c, 'moot') ? 1 : 0) }] },
};
export const roleOf = (city) => (Object.hasOwn(ROLES, city.polis?.role ?? '') ? city.polis.role : null);
export function become(city, role) { if (Object.hasOwn(ROLES, role)) city.polis.role = role; }
/** The title of a role in this city, once all its tasks are done, or null. */
export const titleOf = (city, role, puzzles) => (ROLES[role].tasks.every((t) => t.far(city, puzzles) >= t.need) ? ROLES[role].title : null);

/** Small quarrels for the judge. All are made up, and no answer is the wrong one. `hands` marks where the two shake hands. */
export const CASES = [
  { about: 'The apples of {a} fall into the garden of {b}.', a: 'My tree, so my apples.', b: 'My grass, so my apples.', say: [['The apples belong to the tree.', '{b} brings the apples back, one at a time, for three days.'], ['The apples belong to the ground.', '{a} now ties every apple to its branch with a thread.'], ['Bake a cake from them.', 'The cake was small. They argued about the last piece, laughed, and shared it.', true]] },
  { about: '{a} says that the rooster of {b} crows too early.', a: 'He crows in the middle of the night.', b: 'He crows on time. The sun is late.', say: [['The rooster has to wait for the sun.', 'The rooster was told. He listened with great attention and crowed.'], ['The sun has to come earlier.', 'Both went up the hill to tell the sun. It was a beautiful morning, and they came home as friends.', true], ['Everybody gets up with the rooster.', 'The whole street is tired now, but it is tired together.']] },
  { about: '{a} lent {b} a ladder. That was two years ago.', a: 'I want my ladder back.', b: 'What ladder? The house leans on it now.', say: [['The ladder goes back today.', 'The ladder went back. The house has leaned ever since, and people come to look at it.'], ['The ladder stays, the house pays.', '{a} now has a room there with a view, one rung up.', true], ['Build a second ladder.', 'They built one. Now {b} has two ladders.']] },
  { about: 'Both want to sit on the bench in the sun.', a: 'I was here first, yesterday.', b: 'I will be here first tomorrow.', say: [['{a} sits in the morning, {b} in the evening.', 'It works well. Each says that the other has the better half.'], ['Nobody sits there.', 'A cat sits there now. Both bring her milk and talk about the weather.', true], ['Make the bench longer.', 'It is so long now that they have to shout. They like that.']] },
  { about: '{a} sowed salt in the field, and nothing grew. {b} had sold the salt.', a: 'It was bad salt.', b: 'It was very good salt. It was a bad field.', say: [['Sow it once more, but deeper.', 'They dug so deep that they found a well. Nobody remembers the salt.', true], ['Give the salt back.', '{a} is still picking it up. It is a large field.'], ['Wait until spring.', 'In spring there was nothing. But it was very clean.']] },
  { about: '{b} painted the fence of {a} blue, as a surprise.', a: 'I liked it brown.', b: 'That was the surprise.', say: [['Paint it brown again.', 'It is brown now, with a little blue on every nail. {a} has not said anything.'], ['The fence stays blue.', '{a} has bought a blue hat. It looks intended now.', true], ['One side each.', 'From one side the fence is a success.']] },
  { about: '{a} and {b} both say that the grey goose is theirs.', a: 'She answers to her name.', b: 'She answers to every name.', say: [['Let the goose decide.', 'The goose went to the brewhouse. Both go there now to visit her.', true], ['The goose belongs to {a}.', 'She walks over to {b} every morning, for breakfast.'], ['The goose belongs to nobody.', 'She has begun to give orders.']] },
  { about: '{b} tells a story about {a}. It is a good story, and it is not true.', a: 'I never fell into the soup.', b: 'You did in my story.', say: [['The story must stop.', 'Nobody tells it now. Everybody asks {a} why not.'], ['The story must be true.', '{a} jumped into the soup. The two have never laughed so much.', true], ['Tell one about {b} as well.', 'It is a very long one. {b} asks for it at every feast.']] },
];
const fill = (text, k) => text.replaceAll('{a}', personOf({ id: k.a }).name).replaceAll('{b}', personOf({ id: k.b }).name);
/** The quarrel that waits for the judge, in words, or null. The order of the answers changes from case to case. */
export function quarrel(city) {
  const k = city.polis?.case; if (!k || roleOf(city) !== 'judge') return null;
  const c = CASES[k.n], from = hash(k.n, k.a, k.b) % 3;
  return { about: fill(c.about, k), a: { name: fill('{a}', k), says: c.a }, b: { name: fill('{b}', k), says: c.b }, say: [0, 1, 2].map((i) => (i + from) % 3).map((at) => ({ at, text: fill(c.say[at][0], k) })) };
}
/** city-rules.js lets this happen once an hour: by day a new quarrel comes before the judge, one a day at most. It waits for as long as it likes. */
export function hear(city, news, today) {
  const p = city.polis; if (roleOf(city) !== 'judge' || p.case || p.court === today || city.minutes % 1440 < 540) return;
  const all = here(city); if (all.length < 2) return;
  const a = all[hash(p.seed, 'a', today) % all.length], rest = all.filter((c) => c !== a), b = rest[hash(p.seed, 'b', today) % rest.length], n = (done(city, 'judged') + p.seed) % CASES.length;
  p.case = { n, a: a.id, b: b.id }; p.court = today;
  news.push(`${personOf(a).name} and ${personOf(b).name} have a quarrel and ask for the judge.`);
}
/** The judge decides. Returns how it ended, or null if there was nothing to decide. */
export function decide(city, at) {
  const p = city.polis, k = p?.case; if (!k || !quarrel(city) || !CASES[k.n].say[at]) return null;
  const [, end, hands] = CASES[k.n].say[at], [a, b] = [k.a, k.b].map((id) => ({ id }));
  p.case = null; deed(city, 'judged'); if (hands) { deed(city, 'hands'); bind(city, a, b, Math.max(1, tie(city, a, b))); }
  return fill(end, k) + (hands ? ' They shook hands.' : '');
}
/** If what a saved city says about roles can be used. An older one says nothing. */
export const fits = (p) => (p.role === undefined || Object.hasOwn(ROLES, p.role)) && (p.court === undefined || Number.isInteger(p.court))
  && (p.deeds === undefined || Boolean(p.deeds && typeof p.deeds === 'object' && Object.entries(p.deeds).every(([k, n]) => DEEDS.includes(k) && Number.isInteger(n) && n >= 0)))
  && (p.case === undefined || p.case === null || Boolean(CASES[p.case.n] && p.case.a !== p.case.b && [p.case.a, p.case.b].every((id) => typeof id === 'string' && personOf({ id }))));

/** What a role has in the hand or around the neck, in cubes, on the figure of mayor.js. */
export function carry(m, role) {
  const wood = '#8A5A38', gold = '#FFC857';
  if (role === 'mayor') { for (const y of [1, 5]) m.set(4, y, 9, gold); for (const y of [2, 4]) m.set(4, y, 8, gold); m.box(4, 3, 6, 1, 1, 2, gold); }
  if (role === 'ferryman') { m.box(4, 6, 0, 1, 1, 21, wood); m.box(4, 5, 0, 1, 2, 5, '#C98A4A'); }
  if (role === 'puzzler') { m.box(4, 1, 5, 1, 5, 5, '#24130A'); for (const [y, z] of [[2, 6], [3, 7], [4, 8], [2, 8], [4, 6]]) m.set(5, y, z, '#7BE8BF'); m.set(5, 3, 9, gold); }
  if (role === 'catcher') { m.box(4, 6, 3, 1, 1, 14, wood); m.box(3, 4, 16, 3, 3, 1, '#C98A4A'); m.box(3, 4, 17, 3, 3, 2, '#D9AE62'); m.set(4, 5, 18, null); m.set(4, 5, 19, '#8FB9CE'); }
  if (role === 'judge') { m.box(4, 6, 0, 1, 1, 18, wood); for (const [x, z] of [[4, 18], [4, 19], [3, 18], [5, 18], [4, 20]]) m.set(x, 6, z, '#5F9C3F'); }
  return m;
}
