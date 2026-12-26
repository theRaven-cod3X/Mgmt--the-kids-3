// Everything that a player can do in a city, as one short list. The page does each of them through `act`. In a city on the
// chain `act` also writes it down, together with the time that went by before it. That log is all that is handed in: every
// validator plays it again with the same rules (tools/dukat-chain/realm/city) and comes to the same city, or refuses it.
import { KINDS, build, clear, feast, goOn, swap, what } from './city-rules.js';
import { STEPS, bake, learn, recipe } from './craft.js';
import { give, pickWish, WANTED } from './council.js';
import { act as doDeed } from './deeds.js';
import { answers, here, live, personOf, reply, FOLK, SAYS } from './folk.js';
import { ORDERS, PLACES, UNITS, depart, train } from './journey.js';
import { caught, fetch as sendDog } from './mischief.js';
import { LAWS, TOLLS, answer, chain, decree, letCome } from './polis.js';
import { ROLES, become, decide as judge, deed } from './roles.js';

const TICK = 5; // minutes that the rules work out at once
const keys = { law: Object.keys(LAWS), step: Object.keys(STEPS), unit: Object.keys(UNITS), place: Object.keys(PLACES), order: Object.keys(ORDERS), wish: Object.keys(WANTED), role: Object.keys(ROLES), who: FOLK.map((f) => f.id), kind: ['market', ...Object.keys(KINDS)] };
const at = (list) => ({ list, to: (v) => list.indexOf(v), from: (n) => list[n] }), num = { to: Number, from: Number }, yes = { to: (v) => (v ? 1 : 0), from: Boolean }, maybe = { to: (v) => (v === null ? 0 : keys.wish.indexOf(v) + 1), from: (n) => (n ? keys.wish[n - 1] : null) };
/** Each move: the arguments it takes, and what it does. `does` returns why not, as a sentence, or null. `out` may take what there is to tell. */
const MOVES = {
  wait: { args: [], does: () => null },
  build: { args: [at(keys.kind), num, num], does: (c, _, kind, x, y) => (Object.hasOwn(KINDS, kind) ? build(c, kind, x, y) : 'Nobody can build that.') },
  clear: { args: [num, num], does: (c, _, x, y) => { const i = what(c, x, y); return i ? clear(c, i) : 'Nothing stands here.'; } },
  goOn: { args: [num, num], does: (c, _, x, y) => goOn(c, what(c, x, y)) },
  gate: { args: [num, num], does: (c, _, x, y) => chain(c, what(c, x, y)) },
  bake: { args: [num, num, yes], does: (c, _, x, y, cakes) => bake(c, what(c, x, y), cakes) },
  law: { args: [at(keys.law)], does: (c, _, law) => decree(c, law) },
  toll: { args: [num], does: (c, _, n) => { if (!TOLLS[n]) return 'There is no such toll.'; c.polis.toll = n; return null; } },
  feast: { args: [yes], does: (c, _, great) => feast(c, great) },
  swap: { args: [num], does: (c, _, k) => { const no = swap(c, k); if (!no) deed(c, 'swap'); return no; } },
  learn: { args: [at(keys.step)], does: (c, _, id) => learn(c, id) },
  train: { args: [at(keys.unit)], does: (c, _, kind) => train(c, kind) },
  depart: { args: [at(keys.place), num, num, num, num, at(keys.order)], does: (c, _, goal, scouts, guards, riders, spare, order) => depart(c, { goal, units: { scouts, guards, riders }, spare, order }) },
  answer: { args: [num, yes], does: (c, out, k, ok) => { const a = c.polis.asks[k], gone = ok && a?.kind === 'move' && !c.items.some((i) => i.id === a.home); if (gone) out.push('This family is gone.'); return answer(c, k, ok && !gone); } },
  letCome: { args: [yes], does: (c, _, ok) => { letCome(c, ok); return null; } },
  wish: { args: [maybe], does: (c, _, id) => pickWish(c, id) },
  give: { args: [], does: (c, out) => give(c, out) },
  role: { args: [at(keys.role)], does: (c, _, role) => { become(c, role); return null; } },
  judge: { args: [num], does: (c, out, n) => { const end = judge(c, n); if (end) out.push(end); return end ? null : 'There is nothing to decide.'; } },
  say: { args: [at(keys.who), at(SAYS)], does: (c, out, id, word) => { const one = here(c).find((o) => personOf(o).id === id); if (!one || !answers(one).some((a) => a.id === word)) return 'Nobody waits for that.'; out.push(...reply(c, one, word)); return null; } },
  deed: { args: [], does: (c) => doDeed(c) },
  dog: { args: [], does: (c, out) => { const did = sendDog(c); if (did) out.push(did); return did ? null : 'All is quiet.'; } },
  caught: { args: [], does: (c, out) => { const did = caught(c); if (did) out.push(did); return did ? null : 'No cat has a fish.'; } },
  rest: { args: [num, num], does: (c, _, x, y) => { const i = what(c, x, y); if (!i || i.left || !(recipe(c, i) || KINDS[i.kind]?.uses)) return 'Nobody works here.'; if (i.rest) delete i.rest; else i.rest = true; return null; } },
};
/** The moves by the number that stands for them in a log. New ones only at the end. */
export const CODES = Object.keys(MOVES);

/** The log of a city on the chain since it was saved last: numbers from 0 to 255. */
let log = [], since = 0;
export const logOf = () => log;
/** Begins a new log for a city as it is now, or goes on with one that was kept. */
export function begin(city, old = [], from = city.minutes) { log = [...old]; since = from; }
/** From when on the log counts the time. */
export const counted = () => since;
const wait = (city) => { const out = []; let n = (city.minutes - since) / TICK; do { out.push(n % 128 + (n > 127 ? 128 : 0)); n = Math.floor(n / 128); } while (n); return out; };
/** Does a move. Returns why not, as a sentence, or null. `out` takes what there is to tell. */
export function act(city, name, args = [], out = []) {
  const m = MOVES[name], line = city.chain && [...wait(city), CODES.indexOf(name), ...m.args.map((a, i) => a.to(args[i]))], no = m.does(city, out, ...args);
  if (!no && line) { log.push(...line); since = city.minutes; }
  return no;
}
/** The log with the time that has gone by since the last move, ready to be handed in. */
export const finished = (city) => (city.minutes > since ? [...log, ...wait(city), 0] : [...log]);
/** How many moves are in a log. */
export function movesIn(bytes) {
  let n = 0; for (let k = 0; k < bytes.length; n++) { while (bytes[k++] & 128); k += 1 + MOVES[CODES[bytes[k]]].args.length; }
  return n;
}
/** Plays a log on a city. Throws if something in it was not possible. */
export function replay(city, bytes) {
  const news = []; let k = 0;
  while (k < bytes.length) {
    let n = 0, by = 1, b; do { b = bytes[k++]; n += (b & 127) * by; by *= 128; } while (b & 128);
    if (n) news.push(...live(city, n * TICK));
    const m = MOVES[CODES[bytes[k++]]], args = m.args.map((a) => a.from(bytes[k++])), no = m.does(city, news, ...args); if (no) throw new Error(no);
  }
  return news;
}
