// The rules of a city state: its borders, its law, the trouble that is announced once a week, and what the Game of Life
// proposes each morning. city-rules.js calls `hour` while time goes by. Time stands still while the page is closed, so
// nothing happens to a city while its player is away. Nothing here is on the chain, and all numbers are first proposals.
import { REPAIRS, WEIGHS } from './balance.js';
import { arrive, gift, welcome } from './guests.js';
import { counselled, gather, look } from './council.js';
import { fair, play } from './mischief.js';
import { meant } from './deeds.js';
import { ready } from './journey.js';
import { trade, traded } from './fair.js';
import { fits, hear } from './roles.js';
import { GOODS, KINDS, SIZE, STAGES, build, doing, fed, ground, hinder, network, people, repairs, room, stands, supply, tide, what, wide } from './city-rules.js';

const DAY = 1440, DAWN = 360; // minutes
export const today = (city) => Math.floor(city.minutes / DAY) + 1;
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const hash = (...of) => { let h = 0x811C9DC5; for (const c of of.join('|')) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193); h ^= h >>> 15; h = Math.imul(h, 0x85EBCA77); return (h ^ (h >>> 13)) >>> 0; };
const homesOf = (city) => city.items.filter((i) => i.kind === 'home' && !i.left && i.people);
const works = (city, kinds) => city.items.filter((i) => kinds.includes(i.kind) && !i.left);
const add = (city, good, n) => { city.goods[good] = Math.max(city.goods[good], Math.min(room(city), city.goods[good] + n)); };
/** A bad day for some homes. It weighs on them for a while, less from hour to hour, and `why` says what it was. */
const grieve = (city, homes, much, why) => { for (const h of homes) { const sad = Math.round(much * lawOf(city).endure); h.mood = Math.max(0, h.mood - Math.max(0, sad - (h.sad || 0)) * WEIGHS.atOnce); h.sad = Math.max(h.sad || 0, sad); h.why = why; } };
const plural = (n, one, many) => (n === 1 ? `one ${one}` : `${n} ${many || `${one}s`}`);

/** If what a saved city says about its state can be used. A city that has none yet is fine too. */
export function sound(p) {
  const number = Number.isFinite, text = (t) => typeof t === 'string';
  return p === undefined || Boolean(p && [p.seed, p.shut, p.changed, p.dry, p.flood, p.tides].every(number) && fair(p) && fits(p) && traded(p) && meant(p) && (p.did === undefined || (p.did && typeof p.did === 'object' && Object.keys(p.did).length < 40 && Object.entries(p.did).every(([k, n]) => k.length < 20 && number(n)))) && welcome(p) && number(p.rest ?? 0) && (p.tried === undefined || (Array.isArray(p.tried) && p.tried.length < 20 && p.tried.every((t) => typeof t === 'string' && t.length < 9))) && counselled(p) && (p.law === null || Object.hasOwn(LAWS, p.law)) && Object.hasOwn(TOLLS, p.toll) && typeof p.worn === 'boolean' && ['boolean', 'undefined'].includes(typeof p.shabby) && number(p.proud ?? 0) && number(p.hauled ?? 0)
    && Array.isArray(p.asks) && p.asks.every((a) => ['born', 'move'].includes(a.kind) && [a.x, a.y].every(Number.isInteger)) && (p.trouble === null || (Object.hasOwn(TROUBLES, p.trouble.kind) && number(p.trouble.day) && typeof p.trouble.yield === 'boolean'))
    && Array.isArray(p.judged) && p.judged.every(number) && Array.isArray(p.heard) && p.heard.every(text) && Array.isArray(p.log) && p.log.every((l) => number(l?.day) && text(l.text)) && (p.last === '' || Object.hasOwn(TROUBLES, p.last))
    && (p.verdict === undefined || (STAGES[p.verdict?.stage] && number(p.verdict.day) && typeof p.verdict.read === 'boolean' && [p.verdict.good, p.verdict.bad].every((l) => Array.isArray(l) && l.every((v) => Object.hasOwn(VOICES, v))))));
}
/** What a city keeps about its state. */
export const polisOf = (city) => (city.polis ||= { seed: hash(city.folk?.seed ?? 1, 'polis'), law: null, changed: 0, toll: 1, shut: 0, worn: false, dry: 0, flood: 0, tides: 0, trouble: null, last: '', asks: [], judged: [], heard: [], log: [] });
export const note = (city, text) => { const { log } = polisOf(city); log.push({ day: today(city), text }); if (log.length > 40) log.shift(); return text; };

// ---------- the law ----------

/** `room` is what the stores hold, `builds` how fast things are built, `works` how much is done, `eats` what people use up,
 * and `endure` how fast a bad day weighs on them. */
export const LAWS = {
  stoic: { name: 'Law of the full store', about: 'Stores hold half as much again, and people bear bad days calmly. Building takes a fifth longer. Whoever prepared for a trouble is proud for a day.', room: 1.5, builds: 0.8, works: 1, eats: 1, endure: 0.6 },
  cynic: { name: 'Law of the light bag', about: 'People use up a quarter less, and building goes a quarter faster. Stores hold a third less, and people work a twentieth less. A home that is taken away gives everything back.', room: 0.67, builds: 1.25, works: 0.95, eats: 0.75, endure: 1 },
  mixed: { name: 'Law of the middle way', about: 'A little of both: stores hold a fifth more, people use up a tenth less, and the law can change after a week already.', room: 1.2, builds: 1, works: 1, eats: 0.9, endure: 0.85 },
};
const NONE = { room: 1, builds: 1, works: 1, eats: 1, endure: 1 };
export const lawOf = (city) => LAWS[city.polis?.law] || NONE;
export const LAW_STAGE = 1, LAW_DAYS = 14;
/** For how many days a law stays at least. */
export const lasts = (city) => (city.polis?.law === 'mixed' ? 7 : LAW_DAYS);
/** Chooses the law. Returns why not, as a sentence, or null. */
export function decree(city, law) {
  const p = polisOf(city), left = p.changed + lasts(city) - today(city);
  if (!Object.hasOwn(LAWS, law)) return 'There is no such law.';
  if (city.best < LAW_STAGE) return `A camp needs no law yet. A ${STAGES[LAW_STAGE].name.toLowerCase()} chooses one.`;
  if (p.law === law) return 'This is the law already.';
  if (p.law && left > 0) return `People need time with a law. It can change again in ${plural(left, 'day')}.`;
  p.law = law; p.changed = today(city);
  note(city, `The city chose the ${LAWS[law].name.toLowerCase()}.`);
  return null;
}

// ---------- the borders ----------

/** What a day of each plot, or of a whole gate, costs to keep. */
export const KEEP = { spikes: { timber: 0.04 }, wall: { stone: 0.02 }, dike: { stone: 0.01 }, toll: { timber: 0.5 }, tower: { stone: 1 } };
export const TOLLS = [
  { name: 'No toll', gives: null, come: 1, about: 'Every traveller is welcome and leaves a small gift for the store.' },
  { name: 'Fair toll', gives: ['iron', 1], come: 1, about: 'One iron from each group of travellers.' },
  { name: 'High toll', gives: ['amber', 1], come: 0.5, about: 'One amber from each group. Half of them stay away.' },
];
const AROUND = [[1, 0], [0, 1], [-1, 0], [0, -1]];
/** Opens or closes a gate tower. Returns why not, or null. */
export function chain(city, tower) {
  if (tower?.kind !== 'tower') return 'Only a gate tower can close.';
  if (tower.left) return 'The tower is not finished yet.';
  tower.shut = !tower.shut;
  return null;
}
/** Where somebody gets to on foot from the edges of the land. Wolves stop at spikes too, people only at walls and closed towers. */
function open(city, wolves) {
  const seen = new Uint8Array(SIZE * SIZE), todo = [], { worn } = polisOf(city);
  const step = (x, y) => {
    if (x < 0 || y < 0 || x >= SIZE || y >= SIZE || seen[y * SIZE + x] || ground(x, y).ground === 'sea') return;
    const i = what(city, x, y);
    if (i && !i.left && !worn && (i.kind === 'wall' || (i.kind === 'spikes' && wolves) || (i.kind === 'tower' && i.shut))) return;
    seen[y * SIZE + x] = 1; todo.push([x, y]);
  };
  for (let k = 0; k < SIZE; k++) { step(k, 0); step(0, k); step(k, SIZE - 1); step(SIZE - 1, k); }
  while (todo.length) { const [x, y] = todo.pop(); for (const [u, v] of AROUND) step(x + u, y + v); }
  return seen;
}
const reached = (seen, i) => { const w = wide(i.kind); for (let v = 0; v < w; v++) for (let u = 0; u < w; u++) if (seen[(i.y + v) * SIZE + i.x + u]) return true; return false; };
/** If a road leads from the market square to the edge of the land or to a landing place, and if every such way passes a toll. */
function ways(city) {
  const { roads } = network(city), start = [], quays = new Set(works(city, ['quay']).map((i) => i.id)), market = city.items.find((i) => i.kind === 'market');
  for (let k = 0; k < 6; k++) start.push([market.x + k, market.y - 1], [market.x + k, market.y + 6], [market.x - 1, market.y + k], [market.x + 6, market.y + k]);
  const leads = (free) => {
    const seen = new Set(), todo = [...start];
    while (todo.length) {
      const [x, y] = todo.pop(), at = y * SIZE + x, i = what(city, x, y);
      if (quays.has(i?.id)) return true;
      if (x < 0 || y < 0 || x >= SIZE || y >= SIZE || !roads[at] || seen.has(at) || (free && i.kind === 'toll')) continue;
      if (!x || !y || x === SIZE - 1 || y === SIZE - 1) return true;
      seen.add(at); for (const [u, v] of AROUND) todo.push([x + u, y + v]);
    }
    return false;
  };
  const way = leads(false);
  return { way, toll: way && !leads(true) };
}
/** How the borders stand: who can come in, and what a day of all this costs. */
export function borders(city) {
  const keep = { timber: 0, stone: 0 }, homes = homesOf(city), wolves = open(city, true), folk = open(city, false);
  for (const i of city.items) if (!i.left) for (const [g, n] of Object.entries(KEEP[i.kind] || {})) keep[g] += n;
  return { homes: homes.length, wolves: homes.filter((h) => reached(wolves, h)).length, people: homes.filter((h) => reached(folk, h)).length, ...ways(city), shut: city.items.some((i) => i.shut && !i.left), worn: polisOf(city).worn, keep };
}
export const groups = (city) => 1 + city.best;
function morning(city, news) {
  const p = polisOf(city), b = borders(city), owed = Object.entries(b.keep).filter(([, n]) => n > 0);
  if (owed.length) {
    const can = owed.every(([g, n]) => city.goods[g] >= n);
    if (can) for (const [g, n] of owed) city.goods[g] -= n;
    if (can === p.worn) news.push(note(city, can ? 'The borders are mended and guard the city again.' : `The borders wear down, because ${owed.filter(([g, n]) => city.goods[g] < n).map(([g]) => g).join(' and ')} for repairs is missing. They hold nobody back until it is there.`));
    p.worn = !can;
  } else p.worn = false;
  const mend = Object.entries(repairs(city)).filter(([, n]) => n > 0), lack = mend.filter(([g, n]) => city.goods[g] < n + REPAIRS.spare).map(([g]) => g);
  if (!lack.length) for (const [g, n] of mend) city.goods[g] -= n;
  if (Boolean(p.shabby) !== lack.length > 0) news.push(note(city, lack.length ? `Homes and works look worn, because ${lack.join(' and ')} for repairs is missing. Works do a tenth less until it is there.` : 'Everything is mended, and the works go as before.'));
  p.shabby = lack.length > 0;
  if (b.way && city.best) {
    p.shut = 0;
    const t = TOLLS[b.toll ? p.toll : 0], n = Math.ceil(groups(city) * t.come), [good, much] = t.gives || [GOODS[hash(p.seed, 'gift', today(city)) % 6], 3];
    add(city, good, n * much);
  } else if (b.shut && !b.way) {
    p.shut++;
    if (p.shut === 3) news.push(note(city, 'The gate has been closed for three days. People miss travellers and news.'));
    if (p.shut >= 3) grieve(city, homesOf(city), WEIGHS.gate, 'a closed gate');
  } else p.shut = 0;
}

// ---------- one announced trouble a week ----------

const pause = (items, minutes) => { for (const i of items) i.hurt = Math.max(i.hurt || 0, minutes); return items.length; };
const watered = (city, i) => works(city, ['well']).some((w) => Math.max(Math.abs(w.x - i.x), Math.abs(w.y - i.y)) <= 14);
/** Somebody prepared for this trouble. Under the law of the full store that makes everybody proud for a day. */
const met = (city, text) => { if (city.polis?.law === 'stoic') city.polis.proud = city.minutes + DAY; return text; };
const FIELDS = ['farm', 'flax'], SHORE = ['fishery', 'quay', 'amber'];
/** How far the water comes in. Each time it comes a little farther, up to a limit, so there is time to learn. */
export const surge = (city) => Math.min(20, 10 + 2 * polisOf(city).tides);
export function wet(city, dikes = true) { const far = tide(dikes ? city : null), most = surge(city); return city.items.filter((i) => { if (i.left || ['road', 'dike', 'wall', 'spikes'].includes(i.kind)) return false; const w = wide(i.kind); for (let v = 0; v < w; v++) for (let u = 0; u < w; u++) if (far[(i.y + v) * SIZE + i.x + u] <= most) return true; return false; }); }
/** Each is told a day ahead, and there are always two good answers. One is to prepare, as `keep` says. The other is to `let`
 * it come, with a button. Doing nothing costs a little more. Nothing is ever destroyed, and nobody dies. */
export const TROUBLES = {
  water: {
    name: 'High water', tell: 'The river rises. Tomorrow at dawn high water comes over the beach and the low ground.',
    keep: 'Close a dike from slope to slope before the works and homes that lie low.', let: 'Carry everything uphill', does: 'Low works rest for half a day, and nobody grumbles. When the water goes, amber lies on the beach.',
    stoic: 'Build the dike. Guard what is in your care.', cynic: 'Let it go. Carry the lamp uphill and travel light.',
    come(city, yields) {
      const low = wet(city), saved = wet(city, false).length, homes = low.filter((i) => i.kind === 'home'), rest = low.filter((i) => KINDS[i.kind]?.gives);
      if (!low.length) { if (saved) polisOf(city).dry = 1; return saved ? met(city, 'High water came. The dike held, and every foot stayed dry.') : 'High water came and found only the beach.'; }
      pause(rest, yields ? DAY / 2 : DAY);
      if (yields) { const n = 4 + Math.min(8, rest.length * 2); add(city, 'amber', n); return `High water came, and everybody sat uphill with bread and lamps. It left ${n} amber on the beach.`; }
      grieve(city, homes, WEIGHS.water, 'wet floors');
      return `High water came. ${cap(plural(rest.length, 'work'))} must dry for a day${homes.length ? `, and ${plural(homes.length, 'home')} got wet floors` : ''}.`;
    } },
  wolves: {
    name: 'Wolves', tell: 'Wolves come down from the mountains. They will be here tomorrow at dawn.',
    keep: 'Spikes or walls all around the homes keep them out.', let: 'Leave them meat at the forest', does: 'It takes 20 meat, fish or grain. The wolves eat and go.',
    stoic: 'The wolf is not your enemy. Fear is. Still, a sensible person closes the fence.', cynic: 'The wolf owns nothing and sleeps well. Give him supper.',
    come(city, yields) {
      const seen = open(city, true), homes = homesOf(city).filter((h) => reached(seen, h));
      if (!homes.length) return met(city, 'The wolves walked around the fence all night and went away.');
      if (yields) { const g = ['meat', 'fish'].find((f) => city.goods[f] >= 20) || 'grain'; city.goods[g] = Math.max(0, city.goods[g] - 20); return 'The wolves ate at the edge of the forest. In the morning they were gone.'; }
      grieve(city, homes, WEIGHS.wolves, 'wolves at the door');
      return `Wolves howled between ${plural(homes.length, 'home')} all night. Nobody was hurt, and nobody slept.`;
    } },
  raiders: {
    name: 'Raiders', tell: 'Raiders from the hills want your stores. They will be here tomorrow at dawn.',
    keep: 'A closed ring of stone wall and shut gate towers around the market square keeps them out. So do spear guards who are at home.', let: 'Set a table for them', does: 'It takes 15 of the good that you have most of. They eat, sing and go home.',
    stoic: 'What they can carry away was never quite yours. But what you built is worth a wall.', cynic: 'Own less, and nobody robs you. Until then, bread and salt.',
    come(city, yields) {
      const market = city.items.find((i) => i.kind === 'market');
      if (!reached(open(city, false), market)) return met(city, 'The raiders stood before the closed gate, shouted for a while and went home.');
      if (ready(city).some((u) => u.kind === 'guards')) return met(city, 'Your spear guards stood in the market square, shield beside shield. The raiders looked, remembered an errand and went home.');
      const most = [...GOODS].sort((a, b) => city.goods[b] - city.goods[a]);
      if (yields) { city.goods[most[0]] = Math.max(0, city.goods[most[0]] - 15); return `The raiders ate and sang, and took 15 ${most[0]} home. One of them wants to come back as a guest.`; }
      const took = most.slice(0, 3).map((g) => { const n = Math.min(WEIGHS.most, Math.floor(city.goods[g] * WEIGHS.part)); city.goods[g] -= n; return [g, n]; }).filter(([, n]) => n);
      grieve(city, homesOf(city), WEIGHS.raiders, 'raiders in the night');
      return took.length ? `Raiders came by night and took ${took.map(([g, n]) => `${n} ${g}`).join(', ')}.` : 'Raiders came by night and found nothing worth carrying.';
    } },
  drought: {
    name: 'Dry wind', tell: 'The old farmers expect a dry wind. It will be here tomorrow at dawn.',
    keep: 'Fields with a well at most fourteen plots away stay green.', let: 'Carry water by hand', does: 'All fields go on, and every home is a little tired for a day.',
    stoic: 'You cannot order the rain. You can dig a well today.', cynic: 'You have two hands and a bucket. The sky owes you nothing.',
    come(city, yields) {
      const all = works(city, FIELDS), dry = all.filter((i) => !watered(city, i));
      if (!dry.length) return met(city, 'The dry wind came, but the wells were full and the fields stayed green.');
      if (yields) { grieve(city, homesOf(city), WEIGHS.drought, 'tired arms'); return 'The dry wind came. Everybody carried water, and the fields stayed green.'; }
      pause(dry, DAY); return `The dry wind came. ${dry.length} of ${plural(all.length, 'field')} must rest for a day.`;
    } },
  quarrel: {
    name: 'A quarrel at the well', tell: 'People argue about whose turn it is at the well. Tomorrow at dawn they will shout.',
    keep: 'A well at most fourteen plots away from every home ends it, or a moot under the linden.', let: 'Sit down with them and some beer', does: 'It takes 10 beer. They talk all night and laugh in the end.',
    stoic: 'Give everybody a place at the well, and you need no speech.', cynic: 'Hands make a good cup. Beer makes a better talk.',
    come(city, yields) {
      const dry = homesOf(city).filter((h) => !watered(city, h));
      if (stands(city, 'moot')) return met(city, 'The people talked under the linden until all was said. The quarrel is over.');
      if (!dry.length) return met(city, 'Everybody has a well nearby, so the quarrel ended in laughter.');
      if (yields && city.goods.beer >= 10) { city.goods.beer -= 10; return 'They talked and drank all night. In the morning nobody knew what it had been about.'; }
      grieve(city, dry, WEIGHS.quarrel, 'a quarrel'); return `${cap(plural(dry.length, 'home'))} without a well nearby shouted at the rest.`;
    } },
};
export const WEEK = 7;
/** What could come next: only what this city can prepare for or feel. */
const possible = (city) => Object.keys(TROUBLES).filter((k) => ({ raiders: city.best > 0, water: works(city, SHORE).length > 0 || wet(city, false).length > 0, drought: works(city, FIELDS).length > 0 && !gift(city, 'dragon'), wolves: !gift(city, 'tiger') }[k] ?? true));
/** Chooses to let the trouble come, or to take that back. */
/** The player has prepared, so Pip needs not remind them again. */
export function prepared(city) { const { trouble } = polisOf(city); if (trouble) trouble.ready = !trouble.ready; }
export function letCome(city, yes) { const { trouble } = polisOf(city); if (trouble) trouble.yield = Boolean(yes); }
function choose(city, day) { const p = polisOf(city), all = possible(city), other = all.filter((k) => k !== p.last), can = other.length ? other : all; return can[hash(p.seed, 'week', day) % can.length]; }
/** The trouble after this: in how many days it comes, and what it is if nothing changes. */
export function foresee(city) { let n = 0; while ((today(city) + n) % WEEK !== 5) n++; return { days: (n || WEEK) + 1, kind: choose(city, today(city) + (n || WEEK)) }; }
function week(city, news) {
  const p = polisOf(city), now = today(city);
  if (p.trouble && now >= p.trouble.day) {
    const { kind, yield: yields } = p.trouble; p.trouble = null; p.last = kind;
    news.push(note(city, TROUBLES[kind].come(city, yields)));
    if (kind === 'water') { p.tides++; p.flood = city.minutes + DAY / 2; } // so long the water lies there
  } else if (!p.trouble && now % WEEK === 5 && homesOf(city).length) { // a day ahead, and never in the first days
    const kind = choose(city, now);
    p.trouble = { kind, day: now + 1, yield: false }; p.heard = p.heard.filter((m) => m !== 'trouble');
    news.push(note(city, TROUBLES[kind].tell));
  }
}

// ---------- what the Game of Life proposes ----------

const touches = (h, x, y) => Math.abs(h.x - x) <= 3 && Math.abs(h.y - y) <= 3;
/** Free places for a home that touch exactly so many homes and have a road close by. */
function places(city, wanted, but) {
  const homes = city.items.filter((i) => i.kind === 'home' && i !== but), out = new Map();
  for (const h of homes) for (let v = -3; v <= 3; v++) for (let u = -3; u <= 3; u++) {
    if (Math.max(Math.abs(u), Math.abs(v)) !== 3) continue;
    const x = h.x + u, y = h.y + v, at = y * SIZE + x;
    if (out.has(at) || homes.filter((o) => touches(o, x, y)).length !== wanted) continue;
    if (!hinder(city, 'home', x, y, true) && supply(city, { x, y }) === 'road') out.set(at, [x, y]);
  }
  return [...out.values()].sort((a, b) => a[1] - b[1] || a[0] - b[0]);
}
/** At dawn: where three homes meet a free place, a new one wants to be born. A lonely or crowded family wants to move. */
function propose(city, news) {
  const p = polisOf(city), pick = (list, why) => list[hash(p.seed, why, today(city)) % list.length];
  p.asks = [];
  if (today(city) < 2) return; // the first evening is quiet
  const born = places(city, 3);
  if (born.length) { const [x, y] = pick(born, 'born'); p.asks.push({ kind: 'born', x, y }); }
  const sad = homesOf(city).filter((h) => doing(city, h).word !== 'thrives');
  if (sad.length) {
    const h = pick(sad, 'sad'), to = [...places(city, 2, h), ...places(city, 3, h)].filter(([x, y]) => !p.asks.some((a) => touches(a, x, y)));
    if (to.length) { const [x, y] = pick(to, 'move'); p.asks.push({ kind: 'move', x, y, home: h.id, word: doing(city, h).word }); }
  }
  if (p.asks.length) news.push(p.asks.length > 1 ? 'This morning two families ask you for something.' : 'This morning a family asks you for something.');
}
/** The words of a proposal. */
export const asks = (a) => (a.kind === 'born' ? 'Three homes meet at a free place. By the rule of Life a new one begins there. The family brings its own timber and stone.' : `A family has too ${a.word === 'crowded' ? 'many' : 'few'} neighbours. It wants to move with everything it has, to a place with two or three.`);
/** The player's answer to a proposal. No costs nothing and nobody minds. Returns why it can't be done, or null. */
export function answer(city, k, yes) {
  const p = polisOf(city), a = p.asks[k];
  if (!a) return 'Nobody asks for that any more.';
  if (yes) {
    const h = a.kind === 'move' && city.items.find((i) => i.id === a.home && i.kind === 'home');
    if (a.kind === 'move' && !h) { p.asks.splice(k, 1); return 'This family is gone.'; }
    const no = build(city, 'home', a.x, a.y, true);
    if (no) return no;
    if (h) { const now = city.items.pop(); city.items = city.items.map((i) => (i === h ? { ...h, x: now.x, y: now.y } : i)); } // the same family in another place
    note(city, a.kind === 'born' ? 'A new home begins where three others meet.' : 'A family moved to a better place.');
  }
  p.asks.splice(k, 1);
  return null;
}

// ---------- two advisers, at a few moments, and the people's judgement ----------

export const ADVISERS = { stoic: { name: 'Dobrava', about: 'the elder' }, cynic: { name: 'Kubo', about: 'the fool by the stove' } };
const MOMENTS = {
  law: { text: 'Your village wants a law of its own.', stoic: 'Fill the stores and bear what comes. Then no bad harvest will frighten this city.', cynic: 'Teach them to need little. Whoever needs little is hard to rule, and harder to rob.' },
  border: { text: 'The first piece of a border stands.', stoic: 'A wall is a tool. Use it on the day it is needed, and open the gate the day after.', cynic: 'Every wall has two sides. Be sure that you know on which one you are locked in.' },
  full: { text: 'A store is full to the roof.', stoic: 'Build a granary. The next bad year is only waiting.', cynic: 'Hold a feast. Grain that nobody eats only feeds mice.' },
};
/** What the two have to say now, or null. The player reads it once, and nothing waits for it. There is no right or wrong. */
export function counsel(city) {
  const p = polisOf(city), say = (moment, m) => ({ moment, text: m.text || m.tell, stoic: m.stoic, cynic: m.cynic }), first = (moment, now) => now && !p.heard.includes(moment);
  if (first('trouble', p.trouble)) return say('trouble', TROUBLES[p.trouble.kind]);
  if (first('law', city.best >= LAW_STAGE && !p.law)) return say('law', MOMENTS.law);
  if (first('border', city.items.some((i) => !i.left && KEEP[i.kind] && i.kind !== 'dike'))) return say('border', MOMENTS.border);
  if (first('full', city.best && GOODS.some((g) => city.goods[g] >= room(city)))) return say('full', MOMENTS.full);
  return null;
}
export const listened = (city, moment) => { const { heard } = polisOf(city); if (!heard.includes(moment)) heard.push(moment); };

/** What the people can say about their mayor: praise, or what they miss. */
export const VOICES = {
  glad: 'We like to live here.', bread: 'Nobody goes to bed hungry.', open: 'Travellers find our door open.', dry: 'Our feet are dry.', word: 'You keep your word.',
  sad: 'Too many of us are unhappy.', hunger: 'There is nothing to eat.', shut: 'The gate is closed too long.',
};
/** Once when the city reaches a new size, its people say what they think of their mayor. It changes nothing but the story. */
export function judge(city) {
  const p = polisOf(city), stage = city.best;
  if (!stage || p.judged.includes(stage)) return null;
  const homes = homesOf(city), mood = homes.reduce((n, h) => n + h.mood * h.people, 0) / (people(city) || 1), good = [], bad = [];
  if (mood >= 60) good.push('glad'); else if (mood < 45) bad.push('sad');
  if (fed(city)) good.push('bread'); else bad.push('hunger');
  if (p.shut >= 3) bad.push('shut'); else if (borders(city).way) good.push('open');
  if (p.dry) good.push('dry');
  if ((city.folk?.all || []).some((c) => c.kept)) good.push('word');
  p.judged.push(stage); p.verdict = { stage, day: today(city), good, bad, read: false };
  return note(city, [`The people of the new ${STAGES[stage].name.toLowerCase()} speak about their mayor.`, ...good.map((v) => VOICES[v]), ...bad.map((v, k) => (good.length && !k ? 'But: ' : '') + VOICES[v])].join(' '));
}

/** city-rules.js calls this once an hour of the city. */
export function hour(city, news) {
  play(city, polisOf(city), news); hear(city, news, today(city)); look(city, news); trade(city, news);
  const said = judge(city); if (said) news.push(said);
  if (city.minutes % DAY !== DAWN) return;
  morning(city, news); week(city, news); gather(city, news); arrive(city, news); propose(city, news);
}
