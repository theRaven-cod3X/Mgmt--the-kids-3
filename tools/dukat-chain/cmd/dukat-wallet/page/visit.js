// Visits to a friend's city. A city is given away as a short code or a file, a guest looks at it and leaves one flower or one
// line, and that is a code too, which the friend brings home. Nothing is sent by this page, and nobody's name is in a code.
// A code may come from anybody. So nothing in it is used as it is: a city is built anew from the few numbers that are allowed,
// and one wrong number is enough to refuse it all. The only words that can get in are the line of a guest.
import { plain } from './plain.js';
import { GATES, GOODS, KINDS, SIZE, LANDS, angry, doing, fed, ground, landIn, landOf, what, wide } from './city-rules.js';
import { FOLK } from './folk.js';
import { polisOf } from './polis.js';
import { LOOKS, doorstep, free, readLook } from './mayor.js';
import { Blocks, luck } from './blocks.js';
import { daylight } from './city-view.js';

/** A town to visit without a friend. */
export const EXAMPLE = 'dukat-city-1.TZJNbtwwDIXvovVbkOK_rzLwwkmmTZBOJ_WkGBRF717Q00Vh4HuQTD5JJH-Pz7EoVwSTeWHcxsISGC9jYcN4GsvE-BgLYbwevIzlRPjvWzHexvJ7vF4v57GcmM3F0KIEzhQ-xCoxK7Oqpcgwqzj0IXFIPqSkRX0-xCAhUv6QWjH26_YylpNUOpRyQjkSOkOhEgRVd6j5hLplo6Du1OBG_3BpaMMa3ohGZ3hntJVHZ0RnRGdEh_RpHh2SHZId0tfwFGiYQtMIWuow0gljSdgUhYkQTKfDbE6Yc8KCFZZMsCKHE004VcK5FD6L4JIO15xwi4R7KDyC4OkOL58IskSwKWIaIUQdoToRJolwUSRxIpkVOZmQQo5UmkitRFop0ouQkY7MnMiKRFEoiqNbfd2fX7e9q2-kvmLcz9--dS-ibMX4su09IC7JmJrc3XreLh9HxGHw4-e277-OQUleMZ728_18bGjpXDG-7tv37dgw43xkHL8te_V5Pc4zycqQY-N-3sdymuRZ3g737d-V2CDJDCkKKJFAqQrKZdBZDJUMqGb7vLy99_xq9hCUC4ysYGwGm8Yw0YCpCsykcEy5hfQbbh9v7-fbUZNuLM1oZKNg1B0n4cZstHWPAkmX7Pa6v33vk8Woy3XZbu-H19S-1uV6_eyV8lz_YHwZy-nkkCpacWpjzbXfPJbT-ucv.';
const PLOTS = SIZE * SIZE, LAST = 100000; // the last day that a code can name
export const LIMITS = { code: 60000, text: 250000, line: 80, gifts: 24 };
export const FLOWERS = [['Poppy', '#C8352F', '#2B2420'], ['Cornflower', '#2C62B4', '#7FA6DE'], ['Daisy', '#FFFFFF', '#FFC857'], ['Sunflower', '#FFC22E', '#6E4526']];

// ---------- codes ----------

const whole = (n, most, least = 0) => Number.isInteger(n) && n >= least && n <= most;
const list = (l, most) => Array.isArray(l) && l.length <= most;
const only = (o, keys) => Boolean(o) && typeof o === 'object' && !Array.isArray(o) && Object.keys(o).every((k) => keys.includes(k));
const looks = Object.values(LOOKS);
const lookIn = (l) => list(l, looks.length) && l.length === looks.length && l.every((n, i) => whole(n, looks[i].all.length - 1));
const lookOf = (l) => Object.fromEntries(Object.keys(LOOKS).map((k, i) => [k, l[i]]));
const numbers = (look) => Object.values(readLook(JSON.stringify(look)));

/** Reads a stream to its end, or stops as soon as it holds more than allowed. */
async function drain(stream, most) {
  const reader = stream.getReader(), parts = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > most) { reader.cancel().catch(() => {}); return null; }
    parts.push(value);
  }
  const all = new Uint8Array(size); let at = 0;
  for (const p of parts) { all.set(p, at); at += p.length; }
  return all;
}
async function write(kind, value, form = 1) {
  const bytes = await drain(new Blob([JSON.stringify(value)]).stream().pipeThrough(new CompressionStream('deflate-raw')), Infinity);
  let raw = ''; for (const b of bytes) raw += String.fromCharCode(b);
  return `dukat-${kind}-${form}.${btoa(raw).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')}.`;
}
/** Finds a code in a text and opens it: `{ city }` or `{ gift }`, or `{ why }`, a sentence that says what is wrong. */
export async function open(text) {
  if (typeof text !== 'string' || !text.trim()) return { why: 'Paste a code or choose a file first.' };
  if (text.length > LIMITS.code) return { why: 'This is too long for a code.' };
  const found = text.replace(/\s+/g, '').match(/dukat-(city|gift)-(\d+)\.([\w-]+)\./);
  if (!found) return { why: 'No whole code is in it. It begins with “dukat-” and ends with a full stop.' };
  if (found[2] !== '1' && !(found[1] === 'city' && found[2] === '2')) return { why: 'This code is from a newer game. Ask your friend for one after you have both updated.' };
  let made = null;
  try {
    const raw = atob(found[3].replaceAll('-', '+').replaceAll('_', '/')), bytes = Uint8Array.from(raw, (c) => c.charCodeAt(0));
    const plain = await drain(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw')), LIMITS.text);
    if (plain) { const value = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(plain)); made = found[1] === 'city' ? cityIn(value) : giftIn(value); }
  } catch { /* then it is broken */ }
  return made ? { [found[1]]: made } : { why: 'This code is broken, or somebody changed it. Ask your friend to copy it again.' };
}

// ---------- a city in a code ----------

/** Every plot of a gate that was a road before, as bits. */
const roads = (i) => (i.over || []).reduce((n, [x, y, kind]) => (kind === 'road' ? n | 1 << (y - i.y) * 3 + x - i.x : n), 0);
/** What a guest sees of something: whether it is a building site, and a few signs of its kind. The place comes on top. */
const signs = (i) => (i.left > 0 ? 1 : 0) + 2 * (i.kind === 'home' ? (angry(i) ? 1 : 0) + 2 * Math.min(10, Math.round(i.people)) : GATES.includes(i.kind) ? (i.shut ? 1 : 0) + 2 * roads(i) : (i.beast ? 1 : 0) + (i.rest ? 2 : 0) + (i.hurt ? 4 : 0));
const most = (kind) => (kind === 'home' ? 1 + 2 * 21 : GATES.includes(kind) ? 1 + 2 * 1023 : KINDS[kind].line ? 1 : 15);
export const tagOf = (city) => (whole(city.tag, 2 ** 32 - 1) ? city.tag : city.tag = crypto.getRandomValues(new Uint32Array(1))[0]);

/** Buildings that came later. A code that holds one is marked with a 2, so an older game asks for an update and does not call it broken. */
const NEWER = ['lodge', 'mill', 'bakehouse', 'smokehouse', 'sawmill', 'smithy', 'academy', 'sports', 'armoury', 'provisions', 'drill'];
/** The city as a code: buildings, citizens, the flowers of friends and the figure of the mayor. No goods, no talks, no lines and no names of anybody. */
export function give(city, look) {
  const items = {};
  for (const i of city.items) if (i.kind !== 'market') (items[i.kind] ||= []).push(i.y * SIZE + i.x + PLOTS * signs(i));
  for (const l of Object.values(items)) l.sort((a, b) => a - b);
  const homes = city.items.filter((i) => i.kind === 'home').sort((a, b) => a.y * SIZE + a.x - b.y * SIZE - b.x), folk = [];
  for (const c of city.folk?.all || []) { const home = homes.findIndex((h) => h.id === c.home); if (!c.away && home >= 0) folk.push([FOLK.findIndex((f) => f.id === c.id), homes[home].y * SIZE + homes[home].x]); }
  return write('city', { ...(landIn(city) ? { l: landIn(city) } : {}), t: tagOf(city), s: Math.abs(Math.floor(city.folk?.seed ?? 1)) % 2 ** 32, d: Math.min(LAST, daylight(city.minutes).day), b: city.best, p: city.party ? 1 : 0, h: fed(city) ? 0 : 1, m: numbers(look), i: items, f: folk, w: giftsOf(city).filter((g) => g.flower !== undefined).map((g) => [g.flower, g.y * SIZE + g.x]) }, Object.keys(items).some((k) => NEWER.includes(k)) ? 2 : 1);
}
/** Builds the city of a code, or returns null. Everything in it is a number within its limits, stands on dry land, and nothing stands on something else. */
function cityIn(v) {
  if (!only(v, ['l', 't', 's', 'd', 'b', 'p', 'h', 'm', 'i', 'f', 'w']) || (v.l !== undefined && !whole(v.l, LANDS.length - 1, 1)) || !whole(v.t, 2 ** 32 - 1) || !whole(v.s, 2 ** 32 - 1) || !whole(v.d, LAST, 1) || !whole(v.b, 3) || !whole(v.p, 1) || !whole(v.h, 1) || !lookIn(v.m) || !only(v.i, Object.keys(KINDS)) || !list(v.f, FOLK.length) || !list(v.w, LIMITS.gifts)) return null;
  const items = [{ id: 1, kind: 'market', x: 44, y: 44, left: 0 }], taken = new Set(), land = landOf(v.l || 0);
  const stands = (i) => {
    const w = wide(i.kind);
    for (let b = i.y; b < i.y + w; b++) for (let a = i.x; a < i.x + w; a++) { if (a >= SIZE || b >= SIZE || land[b * SIZE + a].ground === 'sea' || taken.has(b * SIZE + a)) return false; taken.add(b * SIZE + a); }
    return true;
  };
  if (!stands(items[0])) return null;
  for (const kind of Object.keys(KINDS)) {
    if (v.i[kind] === undefined) continue;
    if (!list(v.i[kind], PLOTS)) return null;
    for (const n of v.i[kind]) {
      if (!whole(n, PLOTS * (most(kind) + 1) - 1)) return null;
      const place = n % PLOTS, sign = Math.floor(n / PLOTS), more = sign >> 1;
      const i = { id: items.length + 1, kind, x: place % SIZE, y: Math.floor(place / SIZE), left: sign & 1 ? KINDS[kind].time / 2 : 0 };
      if (kind === 'home') Object.assign(i, { people: more >> 1, mood: more & 1 ? 10 : 70 });
      else if (GATES.includes(kind)) {
        if (kind !== 'tower' && more & 1) return null;
        i.over = []; for (let k = 0; k < 9; k++) if (more >> 1 & 1 << k) i.over.push([i.x + k % 3, i.y + Math.floor(k / 3), 'road']);
        if (kind === 'tower') i.shut = Boolean(more & 1);
      } else {
        if (more & 1) { if (!KINDS[kind].beast) return null; i.beast = true; }
        if (more & 2) i.rest = true;
        if (more & 4) i.hurt = 60;
        if (KINDS[kind].gives) i.pile = 12;
      }
      if (!stands(i)) return null;
      items.push(i);
    }
  }
  const city = { v: 6, ...(v.l ? { land: v.l } : {}), tag: v.t, minutes: (v.d - 1) * 1440 + 480, best: v.b, party: v.p, next: items.length + 1, walkers: [], done: [], swaps: { day: 1, gone: [] }, goods: { ...Object.fromEntries(GOODS.map((g) => [g, 0])), grain: v.h ? 0 : 1 }, items };
  const all = [], at = (place) => [place % SIZE, Math.floor(place / SIZE)];
  for (const f of v.f) {
    if (!list(f, 2) || !whole(f[0], FOLK.length - 1) || !whole(f[1], PLOTS - 1)) return null;
    const home = what(city, ...at(f[1])), { id } = FOLK[f[0]];
    if (home?.kind !== 'home' || all.some((c) => c.id === id || c.home === home.id)) return null;
    all.push({ id, home: home.id, heart: 4, kept: 0, away: 0, sails: 0, wish: null, had: [], glad: '', past: [], facts: [], now: null });
  }
  city.folk = { seed: v.s, next: Number.MAX_SAFE_INTEGER, count: 0, all, ties: {}, log: [], due: null };
  polisOf(city);
  city.gifts = [];
  for (const [k, w] of v.w.entries()) {
    if (!list(w, 2) || !whole(w[0], FLOWERS.length - 1) || !whole(w[1], PLOTS - 1)) return null;
    const [x, y] = at(w[1]); if (land[y * SIZE + x].ground === 'sea') return null;
    city.gifts.push({ n: k, x, y, flower: w[0], look: readLook(null) });
  }
  return { city, look: lookOf(v.m) };
}

// ---------- what a guest leaves ----------

/** A line as it may stand in a city: letters, numbers and signs of any language, in one row, without anything that can't be seen. */
export const clean = (text) => plain(text, LIMITS.line);
/** A gift that is all right, with nothing else in it, or null. */
function sound(g) {
  if (!g || !whole(g.n, 2 ** 32 - 1) || !whole(g.x, SIZE - 1) || !whole(g.y, SIZE - 1)) return null;
  const base = { n: g.n, x: g.x, y: g.y, look: readLook(JSON.stringify(g.look)) };
  if (g.line === undefined) return whole(g.flower, FLOWERS.length - 1) ? { ...base, flower: g.flower } : null;
  return g.flower === undefined && typeof g.line === 'string' && g.line && clean(g.line) === g.line ? { ...base, line: g.line } : null;
}
/** The gift of a guest as a code. It fits only the city it was made in. */
export const wrap = (city, gift) => write('gift', { t: tagOf(city), n: gift.n, p: gift.y * SIZE + gift.x, m: numbers(gift.look), ...(gift.line === undefined ? { f: gift.flower } : { l: gift.line }) });
function giftIn(v) {
  if (!only(v, ['t', 'n', 'p', 'm', 'f', 'l']) || !whole(v.t, 2 ** 32 - 1) || !whole(v.p, PLOTS - 1) || !lookIn(v.m)) return null;
  const gift = sound({ n: v.n, x: v.p % SIZE, y: Math.floor(v.p / SIZE), look: lookOf(v.m), flower: v.f, line: v.l });
  return gift && { ...gift, tag: v.t };
}
/** What friends have left in a city. A saved city is read as strictly as a code. */
export function giftsOf(city) {
  if (!Array.isArray(city.gifts)) city.gifts = [];
  if (!city.gifts.every((g) => sound(g))) city.gifts = city.gifts.map(sound).filter(Boolean);
  if (city.gifts.length > LIMITS.gifts) city.gifts.length = LIMITS.gifts;
  return city.gifts;
}
/** Puts a gift into the own city. Returns why not, as a sentence, or null. A guest who thought again sends the same gift once more, and the newer one counts. */
export function accept(city, { tag, ...gift }) {
  const all = giftsOf(city), old = all.findIndex((g) => g.n === gift.n);
  if (tag !== tagOf(city)) return 'This gift is for another city.';
  if (ground(gift.x, gift.y).ground === 'sea') return 'Nothing can stand in the sea.';
  if (old < 0 && all.length >= LIMITS.gifts) return `Your city holds ${LIMITS.gifts} gifts. Take one away first.`;
  if (old < 0) all.push(gift); else all[old] = gift;
  return null;
}
/** The gifts that can be seen, because nothing was built over them. */
export const seen = (city) => giftsOf(city).filter((g) => free(city, g.x, g.y));

/** A flower or a line on its post, in cubes. */
export function keepsake(gift) {
  if (gift.flower === undefined) { const m = new Blocks(5, 5, 11); m.box(2, 2, 0, 1, 1, 9, '#6B4A2A'); m.box(3, 0, 5, 1, 5, 4, '#FFF8E4'); m.box(4, 1, 7, 1, 3, 1, '#2C62B4'); m.box(1, 0, 9, 3, 5, 1, '#C8352F'); return m; }
  const m = new Blocks(9, 9, 12), [, petal, heart] = FLOWERS[gift.flower];
  for (const [x, y, z] of [[2, 2, 8], [6, 3, 6], [3, 6, 5]]) { // three of them, one taller than the next
    m.box(x, y, 0, 1, 1, z, '#3F8F4B'); m.set(x - 1, y, 1, '#5DAA4F'); m.set(x, y + 1, 2, '#5DAA4F'); m.set(x + 1, y, 3, '#5DAA4F');
    m.box(x - 1, y - 1, z, 3, 3, 1, petal); m.box(x, y - 2, z + 1, 1, 5, 1, petal); m.box(x - 2, y, z + 1, 5, 1, 1, petal); m.box(x - 1, y - 1, z + 1, 3, 3, 1, petal); m.set(x, y, z + 2, heart);
  }
  return m;
}

// ---------- what a guest hears ----------

/** Where the mayor of the city waits for a guest. */
export function host(city) {
  const door = doorstep(city);
  for (const [a, b] of [[2, 0], [-2, 0], [0, 2], [1, 0], [-1, 0], [0, 1]]) if (free(city, Math.floor(door.x) + a, Math.floor(door.y) + b)) return { x: door.x + a, y: door.y + b, way: [-Math.sign(a), -Math.sign(b)] };
  return { ...door, way: [0, 1] };
}
export const WELCOME = 'Welcome! Look around as long as you like. If you want to, leave a flower or a line.';
const HOMES = {
  thrives: ['A guest! Come in, there is still a dumpling left.', 'From another city? Tell us, do they sing there too?', 'Mind the step. Everybody minds it only once.'],
  lone: ['A visitor, out here? Stay a little.', 'You came all this way to my fence? It is a good fence.'],
  crowded: ['Come in, if you find room. We take turns with the chairs.'],
  angry: ['Come another day. Today we are cross with everybody.'],
};
const SAY = {
  camp: 'Stand over there. No, farther. The tree does not know you.', quarry: 'Take a small stone home. Everybody does, and still there are enough.', farm: 'Is your grain as tall as ours? You need not answer.', fishery: 'You smell of a long road. We smell of fish. We are even.',
  brewery: 'Guests taste first. That is an old rule. We made it this morning.', flax: 'If you had come in June, it would be blue here as far as you can see.', bloomery: 'Hot, isn’t it? You get used to it in ten years.', amber: 'Look, the sun is inside. We only wash off the sand.',
  granary: 'We have shown the mouse the way out. It has shown us the way back.', quay: 'Did you come by boat? Then you have seen our best side.', moot: 'Sit down under the linden. Guests may speak too.', masks: 'Don’t be afraid of the bear. In there is only my cousin.',
  lodge: 'We saw a stag this morning. He saw us first.', mill: 'Listen to the stone. When it is quiet, the miller is asleep.', bakehouse: 'You followed your nose. Everybody does. Here, the end piece.', smokehouse: 'It smells good outside. Inside you only cry.',
  sawmill: 'That was a crooked tree. Now it is ten straight boards.', smithy: 'Our axes are famous. Two villages have asked for them back.', academy: 'You may listen. If you know better, you have to stand in front.', sports: 'Our best wrestler is ninety. Nobody dares to throw him.',
  armoury: 'We make many spears and hope that nobody needs them.', provisions: 'Try one. It is hard, but honest.', drill: 'They march very well. Now they learn to stop.',
  temple: 'Quiet, please. Or sing. Both are fitting.', tower: 'Friend? Then in you go.', toll: 'Guests of the mayor pay nothing. The ox pays nothing either.', market: 'A new face! What is the news from your city?',
};
const THINGS = { well: 'The water is cold. Somebody has left a cup for strangers.', orchard: 'One apple has fallen before your feet. It must be yours.', shrine: 'It is quiet here. The candle has just been lit.' };
/** What a guest hears or sees beside a building, in the words of the game: `{ text, said }`. */
export function hello(city, i) {
  if (i.left) return { text: 'Something new is being built here.' };
  if (i.kind === 'home') {
    if (!i.people) return { text: 'You knock. Nobody lives here yet.' };
    const lines = HOMES[angry(i) ? 'angry' : doing(city, i).word];
    return { text: lines[Math.floor(luck(i.x, i.y, 9) * lines.length)], said: true };
  }
  if (THINGS[i.kind]) return { text: THINGS[i.kind] };
  if (i.rest || i.hurt) return { text: 'Nobody works here today.' };
  if (i.shut) return { text: 'The gate is closed. Somebody waves from the top.' };
  return SAY[i.kind] ? { text: SAY[i.kind], said: true } : { text: '' };
}
