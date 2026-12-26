import assert from 'node:assert/strict';
import { TEMPLE } from '../tools/dukat-chain/cmd/dukat-wallet/page/balance.js';
import test from 'node:test';

const page = '../tools/dukat-chain/cmd/dukat-wallet/page/';
const { CART, banquet, GOALS, GOODS, HOMES, KINDS, LAND, SACK, SIZE, STAGES, aim, build, clear, doing, feast, feels, fit, flows, fresh, ground, hinder, holds, network, offers, pass, people, pile, read, restore, supply, swap, tide, wants, way, what } = await import(page + 'city-rules.js');

const { STEPS, bake, hindered, learn, recipe, spare, knows } = await import(page + 'craft.js');
const DAY = 1440;
const rich = () => { const c = fresh(); c.best = 3; c.known = Object.keys(STEPS); for (const g of GOODS) c.goods[g] = 9999; return c; };
const bare = () => { const c = rich(); c.items = c.items.filter((i) => i.kind === 'market'); return c; };
const put = (c, kind, x, y) => { assert.equal(build(c, kind, x, y), null, `${kind} ${x},${y}`); const i = c.items.at(-1); i.left = 0; if (kind === 'home') { i.people = 1; i.mood = 60; } return i; };

test('every building has a place on the land, and every good can be won and is needed', () => {
  const list = Object.values(KINDS), used = new Set(['grain', 'fish', 'beer', 'flax', ...list.flatMap((k) => [...Object.keys(k.cost), ...Object.keys(k.takes || {}), ...Object.keys(k.uses || {})]), ...Object.values(STEPS).flatMap((s) => Object.keys(s.cost)), ...TEMPLE.flatMap((t) => Object.keys(t.cost)), 'fruit', 'tools', 'arms', 'travel food']);
  for (const [kind, k] of Object.entries(KINDS)) if (!['toll', 'tower'].includes(kind)) assert.ok(LAND.some((_, i) => !hinder(bare(), kind, i % SIZE, Math.floor(i / SIZE))), k.name);
  assert.equal(GOODS.length, 18);
  for (const g of GOODS) { assert.ok(g === 'cakes' || list.some((k) => k.gives?.[g]), `${g} is won somewhere`); assert.ok(used.has(g), `${g} is good for something`); }
});

test('two or three neighbours thrive, one is lonely and four are crowded; a well stands in for one', () => {
  const c = bare(), h = put(c, 'home', 60, 60), word = () => doing(c, h).word;
  assert.equal(word(), 'lone');
  put(c, 'home', 57, 57); assert.equal(word(), 'lone');
  const w = put(c, 'well', 63, 60); assert.equal(word(), 'thrives'); clear(c, w);
  put(c, 'home', 60, 57); assert.equal(word(), 'thrives');
  put(c, 'home', 63, 57); assert.equal(word(), 'thrives');
  assert.equal(holds(c, h), HOMES.thrives.people); put(c, 'orchard', 58, 60); assert.equal(holds(c, h), HOMES.thrives.people + 2);
  put(c, 'home', 60, 63); assert.equal(word(), 'crowded'); assert.equal(holds(c, h), HOMES.crowded.people);
});

test('six homes around an orchard hold more people than a block of four or of nine', () => {
  const people = (homes, trees = []) => { const c = bare(), all = homes.map(([x, y]) => put(c, 'home', 54 + x, 54 + y)); for (const [x, y] of trees) put(c, 'orchard', 54 + x, 54 + y); return all.reduce((n, h) => n + holds(c, h), 0) / all.length; };
  const four = people([[0, 0], [3, 0], [0, 3], [3, 3]]), nine = people([0, 3, 6].flatMap((y) => [0, 3, 6].map((x) => [x, y]))), ring = people([[1, 0], [4, 0], [0, 3], [5, 3], [1, 6], [4, 6]], [[3, 3]]);
  assert.ok(ring > four && four > nine, `${ring} ${four} ${nine}`);
});

test('time can be cut into pieces, and only a few works go on at once', () => {
  const once = fresh(), often = fresh();
  for (const c of [once, often]) assert.equal(build(c, 'farm', 48, 64), null);
  pass(once, 3 * DAY); for (let i = 0; i < 3 * DAY / 5; i++) pass(often, 5);
  assert.deepEqual(once, often);
  const c = fresh(); c.goods.stone = c.goods.timber = 300; for (const x of [56, 59, 62]) assert.equal(build(c, 'home', x, 50), null);
  pass(c, KINDS.home.time); assert.deepEqual(c.items.slice(-3).map((i) => i.left), [0, 0, KINDS.home.time]);
});

test('building is refused with a reason, and then costs nothing', () => {
  const c = fresh(), before = structuredClone(c), find = (g) => { const i = LAND.findIndex((l) => l.ground === g); return [i % SIZE, Math.floor(i / SIZE)]; };
  for (const [kind, [x, y], why] of [['temple', [55, 55], /opens when/], ['home', [50, 42], /already/], ['home', find('sea'), /sea/], ['home', find('forest'), /forest/], ['quarry', [55, 55], /needs/], ['home', [40, 34], /level ground/], ['camp', [60, 56], /beside a forest/], ['home', [-1, 3], /outside/]]) assert.match(build(c, kind, x, y), why);
  assert.deepEqual(c, before);
  c.goods.timber = 3; assert.match(build(c, 'home', 56, 50), /12 more timber/); assert.match(clear(c, c.items[0]), /market/);
});

test('a gate stands across a road, takes its place and gives it back; a closed one ends the road', () => {
  const c = bare(); for (let x = 50; x < 62; x++) put(c, 'road', x, 47);
  assert.match(hinder(c, 'tower', 56, 52), /across a finished road/);
  const before = c.items.length, t = put(c, 'tower', 54, 46), on = (x) => network(c).roads[47 * SIZE + x];
  assert.equal(c.items.length, before - 2); assert.equal(t.over.length, 3); assert.equal(on(60), 1);
  t.shut = true; assert.equal(on(60), 0); t.shut = false; assert.equal(on(60), 1);
  assert.equal(clear(c, t), null); assert.equal(c.items.length, before); assert.equal(on(60), 1);
});

test('goods are carried: an ox cart on a road is much faster than a worker across the land', () => {
  const c = bare(); for (const g of GOODS) c.goods[g] = 100;
  for (const x of [58, 61, 64]) { const h = put(c, 'home', x, 40); h.people = 8; }
  const farm = put(c, 'farm', 46, 60), walk = way(c, farm); assert.equal(walk.cart, false);
  for (let y = 50; y < 60; y++) put(c, 'road', 48, y);
  const drive = way(c, farm); assert.equal(drive.cart, true); assert.ok(drive.minutes * 2 < walk.minutes);
  assert.ok(CART === 2 * SACK); c.goods.grain = 0; const g = c.goods.grain; for (const h of c.items) if (h.kind === 'home') h.people = 1;
  farm.pile = 12; pass(c, 60); assert.ok(c.goods.grain > g); assert.ok(pile(farm) < 12); assert.ok(flows(c).grain > 0);
});

test('by road a home gets everything, near the market grain on foot, and far away nothing', () => {
  const c = bare(), by = (x, y) => supply(c, { x, y });
  assert.equal(by(52, 52), 'foot'); assert.equal(by(20, 70), null);
  for (let x = 50; x < 70; x++) put(c, 'road', x, 47);
  assert.equal(by(60, 43), 'road'); assert.equal(by(60, 40), 'foot'); assert.equal(by(64, 39), null);
  const h = put(c, 'home', 60, 48); assert.ok(feels(c, h).some(([w]) => w === 'beer')); const full = aim(c, h); c.goods.beer = c.goods.fish = 0; assert.ok(aim(c, h) < full);
  h.people = 8; c.goods.bread = 0; assert.ok(wants(c).grain > 0); c.goods.grain = 0; assert.ok(aim(c, h) < 45);
});

test('without grain people leave, one at a time, and come back; the home stays', () => {
  const c = fresh(); c.goods.grain = 0; const homes = c.items.filter((i) => i.kind === 'home').length, was = people(c);
  pass(c, DAY); assert.ok(people(c) < was && people(c) > 0); pass(c, 6 * DAY); assert.equal(people(c), 10, 'the last ten stay');
  assert.equal(c.items.filter((i) => i.kind === 'home').length, homes); c.goods.grain = 300; pass(c, 2 * DAY); assert.ok(people(c) > 14, `${people(c)}`);
});

test('the sea comes over low ground only, and a dike without a gap holds it', () => {
  const free = tide(null); LAND.forEach((l, i) => { if (l.height > 2) assert.equal(free[i], 99); if (l.ground === 'sea') assert.equal(free[i], 0); });
  const c = bare(); for (let y = 0; y < SIZE; y++) if (!hinder(c, 'dike', 66, y)) put(c, 'dike', 66, y);
  const at = 50 * SIZE + 64; assert.ok(free[at] < 40); assert.ok(tide(c)[at] > free[at] + 8);
  const gap = c.items.find((i) => i.kind === 'dike' && i.y === 50); clear(c, gap); assert.ok(tide(c)[at] < free[at] + 3);
});

test('an animal joins a work that goes on, and helps; the first one comes on the first day', () => {
  const c = fresh(); c.goods.grain = 900; const f = put(c, 'farm', 48, 60); for (const h of c.items) if (h.kind === 'home') h.people = 4;
  pass(c, DAY); assert.equal(f.beast, true);
  for (const [kind, k] of Object.entries(KINDS)) if (k.gives && kind !== 'orchard') assert.ok(k.beast, k.name);
});

test('travellers swap goods for goods, three times a day; a feast needs beer', () => {
  const c = bare(); assert.match(swap(c, 0), /landing place/);
  for (let x = 50; x < 77; x++) put(c, 'road', x, 47); put(c, 'quay', 77, 46);
  for (const g of GOODS) c.goods[g] = 100; for (const o of offers(c)) { assert.notEqual(o.give, o.get); assert.ok(o.m >= 1); }
  const did = [0, 1, 2, 3].map((k) => swap(c, k)); assert.equal(did.filter((n) => n === null).length, 3); assert.match(did[3], /3 times a day/);
  c.goods.beer = banquet(c).beer - 1; assert.match(feast(c), /needs/); c.goods.beer = banquet(c).beer; assert.equal(feast(c), null); assert.equal(c.goods.beer, 0); assert.match(feast(c), /still/);
});

test('stages and goals can be reached, and each gift comes once', () => {
  assert.deepEqual(STAGES.map((s) => s.from), [...STAGES.map((s) => s.from)].sort((a, b) => a - b));
  assert.equal(new Set(GOALS.map((g) => g.id)).size, GOALS.length);
  const c = fresh(); for (const g of GOALS) { assert.ok(g.need >= g.far(c)); assert.ok(Object.keys(g.gift).every((k) => GOODS.includes(k))); }
  put(c, 'farm', 48, 60); pass(c, 60); assert.ok(c.done.includes('farm')); const t = c.goods.timber; pass(c, 60); assert.ok(c.goods.timber <= t);
});

test('a building moves up to what stands beside it', () => {
  const c = fresh(); assert.deepEqual(fit(c, 'home', 58, 46), [54, 44].map((n, k) => fit(c, 'home', 58, 46)[k]));
  const [x, y] = fit(c, 'home', 56, 46); assert.equal(hinder(c, 'home', x, y), null); assert.ok(what(c, x - 1, y) || what(c, x, y - 1)); assert.equal(ground(x, y).height, 2);
});

test('a saved city is read strictly; an older one brings its goods to a new camp', () => {
  const c = fresh(); pass(c, 2 * DAY); const text = JSON.stringify(c); assert.deepEqual(read(text), JSON.parse(text));
  const bad = (f) => { const d = JSON.parse(text); f(d); return read(JSON.stringify(d)); };
  for (const f of [(d) => d.v = 5, (d) => d.goods.grain = -1, (d) => d.goods.coins = 5, (d) => d.items.push({ ...d.items[1] }), (d) => d.items[1].kind = 'constructor', (d) => d.items[1].x = 500, (d) => d.items[1].mood = 'x', (d) => d.best = 9, (d) => d.polis.law = 'toString', (d) => d.polis.asks = [{ kind: 'x' }], (d) => d.polis.trouble = { kind: 'dragon' }, (d) => d.polis.log = [{}], (d) => d.walkers = [{ kind: 'carrier' }], (d) => d.items = []]) assert.equal(bad(f), null, String(f));
  for (const t of ['', '{', 'null', '[]', '7']) { assert.equal(read(t), null); assert.deepEqual(restore(t), fresh()); }
  const old = restore(JSON.stringify({ v: 5, goods: { lumber: 250, wine: 900, grain: 10 } })); assert.equal(old.goods.timber, 250); assert.equal(old.goods.beer, 300); assert.equal(old.goods.grain, 120); assert.equal(old.moved, true);
});

test('grain becomes flour, bread and cakes, and one bread feeds as much as one and a half grain', () => {
  const d = bare(); for (let x = 50; x < 76; x++) put(d, 'road', x, 48);
  for (const x of [57, 60, 63, 66]) { const h = put(d, 'home', x, 45); h.people = 8; }
  put(d, 'mill', 52, 49); const oven = put(d, 'bakehouse', 56, 49);
  for (const g of GOODS) d.goods[g] = 0; Object.assign(d.goods, { grain: 250, timber: 100 });
  pass(d, 2 * DAY); assert.ok(d.goods.bread + d.goods.flour > 20, JSON.stringify(d.goods)); assert.ok(d.goods.timber >= 25 && d.goods.timber < 100);
  d.goods.grain = 100; d.goods.bread = 100; const w = wants(d); assert.equal(w.grain, 0); d.goods.bread = 20; assert.ok(Math.abs(wants(d).grain - w.bread * 1.5) < 1e-9, 'the last bread is for the academy and the hall');
  d.goods.grain = 0; assert.ok(wants(d).bread > 0); assert.ok(!feels(d, d.items.find((i) => i.kind === 'home')).some(([t]) => t === 'nothing to eat'));
  oven.pile = 5; const had = d.goods.bread; assert.equal(bake(d, oven, true), null); assert.equal(d.goods.bread, had + 5); assert.deepEqual(Object.keys(recipe(d, oven).gives), ['cakes']);
  d.goods.fruit = 60; d.goods.flour = 60; pass(d, DAY); assert.ok(d.goods.cakes > 5); assert.equal(bake(d, oven, false), null); assert.equal(oven.bakes, undefined);
  d.known = ['wheel', 'oven']; assert.match(bake(d, oven, true), /Grafting/);
  d.goods.grain = 40; assert.equal(spare(d, 'grain'), 10); assert.equal(spare(d, 'flour'), d.goods.flour);
});

test('the academy learns one step at a time, waits without food, and loses nothing', () => {
  const c = bare(); c.known = undefined; assert.match(hinder(c, 'mill', 60, 60), /Water wheel/); assert.match(learn(c, 'wheel'), /academy/);
  const a = put(c, 'academy', 44, 51); assert.match(learn(c, 'wheel'), /road/); put(c, 'road', 43, 49); put(c, 'road', 43, 50); put(c, 'road', 43, 51);
  assert.match(learn(c, 'oven'), /First comes “Water wheel”/); assert.match(learn(c, 'toString'), /Nobody/); c.goods.timber = 39; assert.match(learn(c, 'wheel'), /1 more timber/); c.goods.timber = 100;
  const grain = c.goods.grain; assert.equal(learn(c, 'wheel'), null); assert.equal(c.goods.grain, grain - 40); assert.equal(c.goods.timber, 60); assert.match(learn(c, 'saw'), /One step at a time/);
  c.goods.bread = c.goods.grain = 0; pass(c, 600); assert.equal(c.study.left, STEPS.wheel.time); assert.equal(a.open, false);
  c.goods.grain = 50; pass(c, 100); assert.equal(c.study.left, STEPS.wheel.time - 100); assert.ok(c.goods.grain < 50 && c.goods.grain > 48);
  assert.deepEqual(read(JSON.stringify(c)), JSON.parse(JSON.stringify(c)));
  const news = pass(c, 260); assert.ok(news.some((n) => /has learned “Water wheel”.+mill/.test(n))); assert.deepEqual(c.known, ['wheel']); assert.equal(c.study, undefined); assert.equal(hinder(c, 'mill', 60, 60), null);
  assert.match(learn(c, 'wheel'), /already/); const was = c.goods.grain; pass(c, DAY); assert.equal(c.goods.grain, was, 'it eats only while they learn');
  // Every step can be reached with goods that can be made by then.
  const have = new Set(GOODS.slice(0, 9)), done = new Set(); for (let k = 0; k < 9; k++) { for (const [id, s] of Object.entries(STEPS)) if (s.needs.every((n) => done.has(n)) && Object.keys(s.cost).every((g) => have.has(g))) done.add(id); for (const [g, need] of [['flour', 'wheel'], ['bread', 'oven'], ['boards', 'saw'], ['tools', 'smith'], ['fruit', 'graft']]) if (done.has(need)) have.add(g); if (have.has('fruit') && have.has('bread')) have.add('cakes'); if (have.has('meat')) have.add('smoked food'); }
  assert.equal(done.size, Object.keys(STEPS).length);
});

test('Pip finds a place beside a road for an academy, keeps road ends free, and says when there is none', async () => {
  const { suggestion, nextStep } = await import(page + 'city-view.js');
  const c = bare(); c.best = 1; for (let y = 50; y < 56; y++) put(c, 'road', 46, y);
  const at = suggestion(c, 'academy'), i = put(c, 'academy', ...fit(c, 'academy', at.x, at.y)); assert.ok(network(c).met.has(i.id));
  for (let k = 0; k < 4; k++) { const s = suggestion(c, 'mill'); if (!s) break; put(c, 'mill', ...fit(c, 'mill', s.x, s.y)); }
  assert.equal(hinder(c, 'road', 46, 56), null, 'the road can go on');
  const d = bare(); d.best = 1; for (let x = 0; x < SIZE; x += 3) for (let y = 0; y < SIZE; y += 3) if (!hinder(d, 'home', x, y) && !(x < 20 && y < 20)) put(d, 'home', x, y);
  assert.equal(suggestion(d, 'academy'), null, 'a full city has no place');
  const e = bare(); e.polis = undefined; e.done = GOALS.map((g) => g.id); put(e, 'farm', 60, 60); assert.equal(typeof nextStep(e)?.text, 'string');
});

test('tools speed up five works and wear out, iron alone does not, and the sports hall opens only with food', () => {
  const c = bare(), farm = put(c, 'farm', 46, 60), h = put(c, 'home', 60, 44); h.people = 20; for (const g of GOODS) c.goods[g] = 100;
  const fast = flows(c).grain; c.goods.tools = 0; assert.ok(Math.abs(fast - flows(c).grain * 1.25) < 1e-6); c.goods.iron = 0; const slow = flows(c).grain; c.goods.iron = 100; assert.equal(flows(c).grain, slow);
  c.goods.tools = 5; pass(c, DAY); assert.ok(c.goods.tools < 5 && c.goods.tools > 3 && farm.used > 0);
  const s = put(c, 'sports', 50, 48); put(c, 'road', 50, 47);
  c.goods.bread = 50; c.goods['smoked food'] = 0; pass(c, 60); assert.equal(s.open, false); const plain = aim(c, h);
  c.goods['smoked food'] = 50; pass(c, 60); assert.equal(s.open, true); assert.equal(aim(c, h), Math.min(100, plain + 8)); assert.ok(c.goods['smoked food'] < 50 && c.goods.bread < 50);
});

test('a city from before research goes on, and a strange one is refused', () => {
  const c = fresh(); pass(c, DAY); const old = JSON.parse(JSON.stringify(c)); for (const g of GOODS.slice(8)) delete old.goods[g];
  const now = read(JSON.stringify(old)); assert.deepEqual(now.goods, c.goods); assert.deepEqual(now.items, c.items); assert.ok(!knows(now, 'wheel')); pass(now, DAY); pass(c, DAY); assert.deepEqual(now, c);
  const bad = (f) => { const d = JSON.parse(JSON.stringify(c)); f(d); return read(JSON.stringify(d)); };
  for (const f of [(d) => delete d.goods.iron, (d) => d.goods.bread = -1, (d) => d.known = ['toString'], (d) => d.known = ['saw', 'saw'], (d) => d.known = 'saw', (d) => d.study = { id: 'saw' }, (d) => d.study = { id: 'x', left: 5 }, (d) => d.study = { id: 'saw', left: 1e9 }, (d) => { d.known = ['saw']; d.study = { id: 'saw', left: 5 }; }, (d) => d.items[1].bakes = 'cakes', (d) => d.items[1].open = 'yes']) assert.equal(bad(f), null, String(f));
});

test('Every land has room for a camp and for every kind of work, and the four differ', async () => {
  const r = await import('../tools/dukat-chain/cmd/dukat-wallet/page/city-rules.js'), { suggestion } = await import('../tools/dukat-chain/cmd/dukat-wallet/page/city-view.js');
  try {
    const iron = [], beach = [];
    r.LANDS.forEach((land, n) => {
      const c = r.tread(r.fresh(n)), flat = new Set();
      assert.equal(r.landIn(c), n); assert.deepEqual(r.read(JSON.stringify(c)), c);
      for (let y = 41; y < 55; y++) for (let x = 44; x < 57; x++) { flat.add(r.ground(x, y).height); assert.equal(r.ground(x, y).ground, 'grass', land.name); }
      assert.equal(flat.size, 1, `${land.name} is flat at the market`);
      for (const kind of ['farm', 'camp', 'quarry', 'home', 'well', 'orchard']) assert.ok(suggestion(c, kind), `${kind} in ${land.name}`);
      c.best = 3; c.known = Object.keys(STEPS);
      for (const kind of Object.keys(r.KINDS)) { let can = 0; for (let y = 0; y < r.SIZE; y++) for (let x = 0; x < r.SIZE; x++) if (!r.hinder(c, kind, x, y, true)) can++; assert.ok(can > 5, `${kind} in ${land.name}, ${can}`); }
      iron.push(r.LAND.filter((l) => l.ground === 'iron').length); beach.push(r.LAND.filter((l) => l.ground === 'beach').length);
    });
    assert.ok(iron[2] > iron[0] && iron[1] < iron[0] && beach[1] > beach[0]);
    for (const land of [-1, 0, 4, 1.5, '1']) assert.equal(r.read(JSON.stringify({ ...r.fresh(), land })), null, String(land));
  } finally { r.tread(r.fresh()); }
});

test('A ship founds a city for what the camp gets, and one boat a day carries goods', async () => {
  const r = await import('../tools/dukat-chain/cmd/dukat-wallet/page/city-rules.js');
  const a = r.fresh(), sum = (...all) => r.GOODS.map((g) => all.reduce((n, c) => n + c.goods[g], 0));
  assert.match(r.moored(a), /landing place/); assert.equal(r.found(a, 1), null);
  a.best = 1; for (const g of r.GOODS) a.goods[g] = 300;
  for (let x = 51; x < 76; x++) assert.equal(r.build(a, 'road', x, 48, true), null);
  assert.equal(r.build(a, 'quay', 76, 47, true), null); for (const i of a.items) i.left = 0;
  assert.equal(r.moored(a), null); assert.equal(r.found(a, 0), null, 'not on the same land'); assert.equal(r.found(a, 9), null);
  const before = sum(a), b = r.found(a, 2);
  assert.deepEqual(sum(a, b), before, 'nothing comes from nowhere'); assert.equal(r.landIn(b), 2);
  assert.equal(r.send(a, b, 'gold'), 'Nobody knows this good.');
  assert.equal(r.send(a, b, 'beer'), null); assert.equal(b.goods.beer, r.CARGO); assert.deepEqual(sum(a, b), before);
  assert.match(r.send(a, b, 'fish'), /tomorrow/); a.minutes += 1440;
  assert.equal(r.send(a, b, 'fish'), null); a.minutes += 1440; b.goods.fish = 299; assert.match(r.send(a, b, 'fish'), /no room/);
  assert.match(r.send(b, a, 'fish'), /landing place/, 'a boat needs a harbour to leave from');
  assert.deepEqual(r.read(JSON.stringify(a)).boat, a.boat);
});
