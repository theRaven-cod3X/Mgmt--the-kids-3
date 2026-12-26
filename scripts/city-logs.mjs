// Lets players of different kinds play cities as the chain would keep them, and writes down their logs and what became of the
// cities. Go plays the same logs again (tools/dukat-chain/realm/city/city_test.go), and both have to agree in every digit.
//   node scripts/city-logs.mjs      writes the examples of the tests anew, after a rule was changed
import { writeFileSync } from 'node:fs';
import { BREATH } from '../tools/dukat-chain/cmd/dukat-wallet/page/balance.js';
import { written } from './city-tables.mjs';
const page = new URL('../tools/dukat-chain/cmd/dukat-wallet/page/', import.meta.url).href;
const [rules, craft, view, polis, folk, journey, council, moves, roles, chain, guests] = await Promise.all(['city-rules', 'craft', 'city-view', 'polis', 'folk', 'journey', 'council', 'moves', 'roles', 'chain-city', 'guests'].map((n) => import(`${page}${n}.js`)));
const { act } = moves;
export const FILE = new URL('../tools/dukat-chain/realm/city/testdata/logs.json', import.meta.url);

/** Chance for a player, the same every time. */
const dice = (seed) => { let k = 0; return (n) => roll(`${seed}|${k++}`) % n; };
const roll = (s) => { let h = 0x811C9DC5; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193); h ^= h >>> 15; h = Math.imul(h, 0x85EBCA77); return (h ^ (h >>> 13)) >>> 0; };

/** Does what Pip says, as scripts/try-city.mjs does, but through the moves. */
function follow(c, step, law, order) {
  if (step.path) { for (const [x, y] of step.path) act(c, 'build', ['road', x, y]); return; }
  if (step.kind) { const at = view.suggestion(c, step.kind); if (at) act(c, 'build', [step.kind, ...rules.fit(c, step.kind, at.x, at.y)]); return; }
  if (step.small) { (c.polis.tried ||= []).push(step.small); c.polis.rest = c.minutes + BREATH; }
  if (step.chore) (c.polis.did ||= {})[step.chore] = polis.today(c);
  if (step.item?.kind === 'temple') act(c, 'goOn', [step.item.x, step.item.y]);
  if (step.at === 'deed-title') act(c, 'deed');
  if (step.at === 'feast') act(c, 'feast', [!step.chore]);
  if (step.dialog === 'hall-box') {
    if (c.polis.trouble) act(c, 'letCome', [true]);
    if (c.polis.asks.length && act(c, 'answer', [0, true])) act(c, 'answer', [0, false]);
    if (c.best && !c.polis.law) act(c, 'law', [law]);
    const wishes = council.councilOf(c); if (wishes?.offer.length && !wishes.pick) act(c, 'wish', [wishes.offer[c.minutes / 60 % wishes.offer.length | 0]]);
    if (council.progress(c)?.ready) act(c, 'give');
  }
  if (step.dialog === 'study-box') { const next = Object.keys(craft.STEPS).find((id) => !craft.hindered(c, id)); if (next) act(c, 'learn', [next]); }
  if (step.dialog === 'trip-box') sendOut(c, order);
  if (/Tap the bakehouse/.test(step.text)) { const i = c.items.find((o) => o.kind === 'bakehouse'); act(c, 'bake', [i.x, i.y, !/bread again/.test(step.text)]); }
}
function sendOut(c, order) {
  const units = { scouts: 0, guards: 0, riders: 0 }; for (const u of journey.ready(c)) units[u.kind]++;
  for (const goal of Object.keys(journey.PLACES).reverse()) {
    const plan = { goal, units, spare: 2, order }, o = journey.outfit(c, plan), g = journey.PLACES[goal];
    if ((order !== 'safe' || goal === 'forest' || (o.way >= g.way && o.hold >= g.hold)) && !act(c, 'depart', [goal, units.scouts, units.guards, units.riders, 2, order])) return;
  }
  act(c, 'train', [['scouts', 'guards', 'riders'][(c.band?.length || 0) % 3]]);
}
/** Does something by chance that Pip would never ask for: walls, gates, swaps, answers, quarrels, and things that can't be done. */
function fuss(c, pick) {
  const some = (list) => list[pick(list.length)], x = 20 + pick(60), y = 20 + pick(60), work = some(c.items);
  [
    () => act(c, 'build', [some(Object.keys(rules.KINDS)), ...rules.fit(c, 'home', x, y)]), () => { const k = some(['wall', 'spikes', 'dike', 'road']); for (let n = 0; n < 12; n++) act(c, 'build', [k, x + n, y]); },
    () => { const r = some(c.items.filter((i) => i.kind === 'road')); if (r) act(c, 'build', [some(rules.GATES), r.x - 1, r.y - 1]); }, () => { const t = c.items.find((i) => i.kind === 'tower'); if (t) act(c, 'gate', [t.x, t.y]); },
    () => { if (!pick(3)) act(c, 'clear', [work.x, work.y]); }, () => act(c, 'swap', [pick(6)]), () => act(c, 'toll', [pick(3)]), () => act(c, 'feast', [pick(2) === 1]), () => act(c, 'law', [some(Object.keys(polis.LAWS))]),
    () => act(c, 'role', [some(Object.keys(roles.ROLES))]), () => act(c, 'role', ['judge']), () => act(c, 'judge', [pick(3)]), () => act(c, 'dog'), () => act(c, 'caught'), () => act(c, 'deed'), () => sendOut(c, some(Object.keys(journey.ORDERS))),
    () => { for (const p of folk.here(c)) { const can = folk.answers(p); if (can.length) act(c, 'say', [p.id, some(can).id]); } }, () => { if (c.polis.asks.length) act(c, 'answer', [pick(c.polis.asks.length), pick(3) > 0]); },
    () => { const i = c.items.find((o) => o.kind === 'bakehouse'); if (i) act(c, 'bake', [i.x, i.y, pick(2) === 1]); }, () => { const w = council.councilOf(c); if (w) act(c, 'wish', [pick(4) ? some([...w.offer, null]) : null]); },
    () => { const i = some(c.items.filter((o) => rules.KINDS[o.kind]?.hands)); if (i) act(c, 'rest', [i.x, i.y]); },
  ][pick(21)]();
}
export const PLAYERS = [
  { name: 'follows Pip', land: 0, law: 'mixed', days: 34, seed: 137 }, { name: 'follows Pip and makes a fuss', land: 1, law: 'cynic', days: 34, seed: 5, fuss: 3, spirit: { animal: 'snake', yours: true }, turn: { at: 8640, seed: 4_100_000_000, spirit: { animal: 'ox', yours: false } } },
  { name: 'follows Pip and makes a fuss', land: 2, law: 'stoic', days: 34, seed: 77, fuss: 2, spirit: { animal: 'dragon', yours: false }, turn: { at: 20160, seed: 12 } }, { name: 'follows Pip and makes a fuss', land: 3, law: 'mixed', days: 34, seed: 4_000_000_000, fuss: 1 },
  { name: 'does whatever', land: 0, law: 'mixed', days: 12, seed: 9, fuss: 6, alone: true },
];
/** Plays one of them. `each` is called after every hour. Returns the city and its log. */
export function play({ land, law, days, seed, fuss: much = 0, alone, spirit, turn, ground = written(land) }, each = () => {}) {
  rules.settleOn(rules.landFrom(...ground));
  const c = chain.found({ planet: 0, land }, seed), pick = dice(seed); if (spirit) c.spirit = spirit; if (turn) c.turn = { ...turn }; rules.tread(c); moves.begin(c); // its own yields are those of everywhere
  for (let hour = 0; hour < days * 24; hour++) {
    if (!alone) for (let k = 0; k < 2; k++) follow(c, view.nextStep(c), law, much ? Object.keys(journey.ORDERS)[(hour >> 5) % 3] : 'safe');
    for (let k = 0; k < much; k++) if (!pick(4)) fuss(c, pick);
    folk.live(c, 60); each(c, hour);
  }
  return { city: c, log: moves.finished(c) };
}
if (process.argv[1]?.endsWith('city-logs.mjs')) {
  // With a file, the number of the first player and how many, it lets that many others play instead, to look for differences.
  const [file = FILE, first = 0, many = 0] = process.argv.slice(2);
  const others = Array.from({ length: +many }, (_, k) => k + +first).map((k) => ({ name: `player ${k}`, land: k % 4, law: ['mixed', 'stoic', 'cynic'][k % 3], days: 24 + k % 3 * 10, seed: roll(`${k}`), fuss: k % 7, alone: k % 9 === 8, spirit: k % 13 ? { animal: Object.keys(guests.ANIMALS)[k % 13 - 1], yours: k % 2 === 1 } : undefined, turn: k % 3 ? { at: (k % 9 + 1) * 1440, seed: roll(`turn ${k}`), spirit: k % 2 ? { animal: 'pig', yours: k % 4 === 1 } : undefined } : undefined }));
  const all = (+many ? others : PLAYERS).map((p) => { const { city, log } = play(p); return { name: p.name, land: p.land, seed: p.seed, spirit: p.spirit, turn: p.turn, days: p.days, log: Buffer.from(log).toString('base64'), city: chain.bare(city) }; });
  writeFileSync(file, JSON.stringify({ grounds: rules.LANDS.map((_, n) => written(n)), logs: all }) + '\n');
}
