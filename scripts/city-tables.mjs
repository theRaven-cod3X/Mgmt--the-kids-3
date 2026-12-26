// Writes the numbers of the city game for the chain: node scripts/city-tables.mjs. The page's modules are the one source of
// them, and the chain reads this file (tools/dukat-chain/realm/city). test/city-chain.test.js says if it was forgotten.
import { writeFileSync } from 'node:fs';
const page = new URL('../tools/dukat-chain/cmd/dukat-wallet/page/', import.meta.url).href;
const [rules, balance, polis, craft, journey, council, folk, roles, deeds, guests, moves] = await Promise.all(['city-rules', 'balance', 'polis', 'craft', 'journey', 'council', 'folk', 'roles', 'deeds', 'guests', 'moves'].map((n) => import(`${page}${n}.js`)));
export const FILE = new URL('../tools/dukat-chain/realm/city/tables.json', import.meta.url);
const list = (o) => Object.entries(o || {}).map(([good, n]) => ({ good, n }));
/** A practice land as the chain sends one: a letter for each plot, and its height. */
export const written = (n) => { const l = rules.landOf(n); return [l.map((p) => 'wbgslfri'[['sea', 'beach', 'grass', 'soil', 'slope', 'forest', 'rock', 'iron'].indexOf(p.ground)]).join(''), l.map((p) => p.height.toString(36)).join('')]; };
export const tables = () => ({
  goods: rules.GOODS, worth: rules.GOODS.map((g) => rules.WORTH[g]), enough: list(balance.ENOUGH), ship: list(rules.SHIP), left: list(craft.LEFT), eats: list(rules.EATS), from: list(craft.FROM).map(({ good, n }) => ({ good, step: n })),
  patterns: [0, 2, 3].map(written), lands: rules.LANDS.map(({ name }) => list(balance.LANDS[name])),
  kinds: [{ id: 'market', wide: 6 }, ...Object.entries(rules.KINDS).map(([id, k]) => ({ id, wide: k.wide, line: k.line, cost: list(k.cost), time: k.time, on: k.on, hands: k.hands, takes: list(k.takes), gives: list(k.gives), uses: list(k.uses), beast: k.beast, stage: k.stage, step: k.step, keep: list(polis.KEEP[id]) }))],
  stages: balance.STAGES.map(({ from, crafts, builders }) => ({ from, crafts, builders })), folk: balance.FOLK, repairs: { home: list(balance.REPAIRS.home), work: list(balance.REPAIRS.work), spare: balance.REPAIRS.spare, worn: balance.REPAIRS.worn },
  idle: balance.IDLE, weighs: balance.WEIGHS, feastfor: balance.FEAST.people, feast: list(balance.FEAST).filter((p) => p.good !== 'people'), temple: balance.TEMPLE.map((t) => list(t.cost)), sparegrain: balance.SPARE_GRAIN, wear: balance.WEAR, fair: balance.FAIR,
  loads: balance.LOADS, wishes: balance.WISHES, deed: balance.DEED, own: balance.OWN, bread: balance.BREAD,
  laws: Object.entries(polis.LAWS).map(([id, l]) => ({ id, room: l.room, builds: l.builds, works: l.works, eats: l.eats, endure: l.endure })), tolls: polis.TOLLS.map((t) => ({ good: t.gives?.[0], n: t.gives?.[1], come: t.come })),
  steps: Object.entries(craft.STEPS).map(([id, s]) => ({ id, needs: s.needs, cost: list(s.cost), time: s.time })),
  units: Object.entries(journey.UNITS).map(([id, u]) => ({ id, arms: u.arms, time: u.time, way: u.way, hold: u.hold })),
  places: Object.entries(journey.PLACES).map(([id, p]) => ({ id, days: p.days, way: p.way, hold: p.hold, step: p.step, asks: list(p.asks), holds: list(p.holds) })), orders: Object.keys(journey.ORDERS),
  wanted: Object.entries(council.WANTED).map(([id, w]) => ({ id, side: w.side, gives: list(w.gives), days: w.days, all: w.all, party: w.party })),
  people: folk.FOLK.map((f) => ({ id: f.id, gift: list({ [f.gift[0]]: f.gift[1] })[0], wishes: f.wishes })), longings: Object.entries(folk.WISHES).map(([id, w]) => ({ id, kind: w.kind, far: w.far })), says: folk.SAYS,
  roles: Object.keys(roles.ROLES), hands: roles.CASES.map((c) => c.say.findIndex((s) => s[2])), animals: Object.entries(guests.ANIMALS).map(([id, a]) => ({ id, at: a.at })),
  deeds: Object.entries(deeds.DEEDS).map(([id, d]) => ({ id, felt: d.felt?.[1], works: d.works, lasts: d.lasts })), goals: rules.GOALS.map((g) => ({ id: g.id, need: g.need, gift: list(g.gift) })), moves: moves.CODES,
});
export const text = () => JSON.stringify(tables(), null, 1) + '\n';
if (process.argv[1]?.endsWith('city-tables.mjs')) writeFileSync(FILE, text());
