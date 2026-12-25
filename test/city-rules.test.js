import assert from 'node:assert/strict';
import test from 'node:test';

const page = '../tools/dukat-chain/cmd/dukat-wallet/page/';
const { FESTIVAL, GOALS, GOODS, HOMES, KINDS, LAND, REACH, SIZE, TAXES, advice, angry, build, clear, doing, feast, flows, fresh, ground, hinder, joined, lacks, pass, people, restore, ruined, tax, wants, what, wide } = await import(page + 'city-rules.js');
const { Picture, TILTS, ZOOMS } = await import(page + 'city-draw.js');

const rich = () => { const c = fresh(); c.best = 3; for (const g of GOODS) c.goods[g] = 9999; return c; };
const home = (c, x, y) => c.items.find((i) => i.kind === 'home' && i.x === x && i.y === y);
const DAY = 1440;

test('every building has a place on the land, and every good can be won and is needed', () => {
  for (const kind of Object.keys(KINDS)) assert.ok(LAND.some((_, i) => !hinder(rich(), kind, i % SIZE, Math.floor(i / SIZE))), kind);
  const list = Object.values(KINDS), used = new Set(list.flatMap((k) => [...Object.keys(k.cost), ...Object.keys(k.takes || {})])).add('grain').add('wine');
  for (const g of GOODS) { assert.ok(list.some((k) => k.gives?.[g]), `${g} is won somewhere`); assert.ok(used.has(g), `${g} is good for something`); }
});

test('two or three neighbours thrive, one is lonely and four are crowded; wells and gardens help', () => {
  const c = rich();
  const at = [[14, 14], [15, 14], [16, 14], [14, 15], [16, 15], [15, 16]];
  c.items = c.items.filter((i) => i.kind !== 'home');
  const put = (kind, x, y) => { assert.equal(build(c, kind, x, y), null); c.items.at(-1).left = 0; };
  put('home', 15, 15);
  const word = () => doing(c, home(c, 15, 15)).word;
  assert.equal(word(), 'fades');
  put('home', ...at[0]); assert.equal(word(), 'fades');
  put('well', ...at[5]); assert.equal(word(), 'thrives');
  put('home', ...at[1]); put('home', ...at[2]); assert.equal(word(), 'thrives');
  put('home', ...at[3]); assert.equal(word(), 'crowded');
  put('garden', ...at[4]); assert.equal(word(), 'thrives');
});

test('a home takes 35 minutes and the great temple two days, however time is cut', () => {
  assert.equal(KINDS.home.time, 35); assert.equal(KINDS.temple.time, 2 * DAY);
  const once = fresh(), often = fresh();
  for (const c of [once, often]) assert.equal(build(c, 'home', 15, 11), null);
  pass(once, 600); for (let i = 0; i < 120; i++) pass(often, 5);
  assert.deepEqual(once, often);
  assert.equal(home(once, 15, 11).left, 0);
});

test('only a few works go on at once', () => {
  const c = fresh();
  for (const x of [15, 16, 17]) assert.equal(build(c, 'home', x, 13), null);
  pass(c, 35);
  assert.deepEqual([15, 16, 17].map((x) => home(c, x, 13).left), [0, 0, 35]);
});

test('building is refused with a reason, and then costs nothing', () => {
  const c = fresh(), before = structuredClone(c), sea = LAND.findIndex((l) => l.ground === 'sea'), wood = LAND.findIndex((l) => l.ground === 'forest');
  for (const [kind, x, y, why] of [['temple', 14, 14, /opens when/], ['home', 13, 10, /already/], ['home', sea % SIZE, Math.floor(sea / SIZE), /sea/], ['home', wood % SIZE, Math.floor(wood / SIZE), /forest/], ['quarry', 14, 14, /needs/], ['camp', 16, 14, /beside a forest/], ['home', -1, 3, /outside/]]) assert.match(build(c, kind, x, y), why);
  assert.deepEqual(c, before);
  c.goods.lumber = 3;
  assert.match(build(c, 'home', 15, 13), /7 more lumber/);
  assert.match(clear(c, c.items[0]), /market/);
});

test('a work without a road brings half', () => {
  const c = rich(), spot = LAND.findIndex((l, i) => l.ground === 'soil' && !hinder(c, 'farm', i % SIZE, Math.floor(i / SIZE)));
  const bare = flows(c).grain;
  build(c, 'farm', spot % SIZE, Math.floor(spot / SIZE)); const farm = c.items.at(-1); farm.left = 0;
  const half = flows(c).grain - bare;
  assert.ok(!joined(c).has(farm.id));
  for (let y = 14; y < SIZE; y++) for (let x = 0; x < SIZE; x++) if (!hinder(c, 'road', x, y)) { build(c, 'road', x, y); c.items.at(-1).left = 0; }
  assert.ok(joined(c).has(farm.id));
  assert.ok(Math.abs(flows(c).grain - bare - 2 * half) < 1e-9);
});

test('taking away gives all back before the work begins and half after', () => {
  const c = fresh(), had = c.goods.lumber;
  build(c, 'home', 15, 13); clear(c, c.items.at(-1)); assert.equal(c.goods.lumber, had);
  build(c, 'home', 15, 13); pass(c, 60); clear(c, c.items.at(-1)); assert.equal(c.goods.lumber, had - KINDS.home.cost.lumber / 2);
});

test('a festival costs wine and lasts a day', () => {
  const c = fresh();
  assert.match(feast(c), /wine/);
  c.goods.wine = FESTIVAL; assert.equal(feast(c), null); assert.match(feast(c), /still/);
  assert.ok(pass(c, DAY).includes('The festival is over.'));
});

test('a city left alone loses people and never goes below nothing', () => {
  const c = fresh();
  pass(c, 60 * DAY);
  for (const g of GOODS) assert.ok(c.goods[g] >= 0, g);
  assert.ok(people(c) >= 0 && c.items.length === fresh().items.length);
  assert.ok(advice(c).endsWith('.'));
});

/** A row of three homes along a road from the great market, with all that a mansion wants. */
function street() {
  const c = rich(); c.items = c.items.filter((i) => i.kind !== 'home');
  const put = (kind, x, y) => { assert.equal(build(c, kind, x, y), null, `${kind} ${x},${y}`); c.items.at(-1).left = 0; return c.items.at(-1); };
  for (let x = 14; x < 19; x++) put('road', x, 12);
  const homes = [15, 16, 17].map((x) => put('home', x, 11));
  put('well', 14, 11); put('well', 18, 11); put('shrine', 16, 13);
  return { c, homes, put };
}

test('with everything a home grows from shack to mansion, a step in half a day at most', () => {
  const { c, homes } = street(), steps = new Set();
  for (let h = 0; h < 24 * 6; h++) { for (const g of GOODS) c.goods[g] = 9999; pass(c, 60); steps.add(homes[1].level); }
  assert.deepEqual([...steps], [0, 1, 2, 3, 4]);
  assert.equal(homes[1].people, HOMES[4].people);
  assert.ok(wants(c).oil > 0 && wants(c).wine > 0);
});

test('without food a fine home decays step by step, its people leave, and food brings them back', () => {
  const { c, homes } = street(), [, home] = homes;
  for (let h = 0; h < 24 * 6; h++) { for (const g of GOODS) c.goods[g] = 9999; pass(c, 60); }
  const farms = c.items.filter((i) => i.kind === 'farm'); assert.equal(farms.length, 0);
  let last = home.level, seen = [last], anger = false, was = tax(c);
  for (let h = 0; h < 24 * 12; h++) { c.goods.grain = 0; pass(c, 60); anger ||= angry(home); if (home.level !== last) { assert.equal(home.level, last - 1); last = home.level; seen.push(last); } }
  assert.deepEqual(seen, [4, 3, 2, 1, 0]);
  assert.ok(anger && ruined(home) && was > 0 && tax(c) === 0);
  for (let h = 0; h < 48; h++) { c.goods.grain = 9999; pass(c, 60); }
  assert.ok(!ruined(home) && home.people > 0);
});

test('a seller walks a set number of squares on the road, and nobody farther off gets food', () => {
  const c = rich();
  const lay = (x, y) => { if (!hinder(c, 'road', x, y)) { build(c, 'road', x, y); c.items.at(-1).left = 0; } };
  for (let y = 14; y < SIZE; y++) lay(13, y);
  for (let x = 14; x < 19; x++) lay(x, 21);
  let far = 0;
  for (let k = 0; k < 6 * 24 * 4; k++) { pass(c, 10); for (const w of c.walkers) far = Math.max(far, w.trail.length); }
  assert.equal(far, REACH);
  build(c, 'home', 18, 10); const off = c.items.at(-1); off.left = 0;
  pass(c, DAY * 4);
  assert.equal(off.larder.grain, 0);
});

test('an angry home sends out a troublemaker, who damages work, and a guard brings them home', () => {
  const { c, homes, put } = street();
  const sour = () => { for (const h of homes) { h.mood = 0; h.people = 3; h.larder.grain = 0; } c.goods.grain = 0; };
  c.goods.grain = 0; put('grove', 17, 13);
  let news = [];
  for (let h = 0; h < 24; h++) { sour(); news.push(...pass(c, 60)); }
  assert.ok(news.some((n) => /spreads anger/.test(n)) && news.some((n) => /damaged/.test(n)));
  put('watch', 18, 13); news = [];
  for (let h = 0; h < 48; h++) { sour(); news.push(...pass(c, 60)); }
  assert.ok(news.some((n) => /guard has calmed/.test(n)));
});

test('content people pay more, and heavy taxes make them grumble', () => {
  const c = fresh(), glad = tax(c);
  for (const h of c.items) if (h.kind === 'home') h.mood = 100;
  assert.ok(tax(c) > glad);
  const fair = tax(c); c.tax = 2; assert.equal(tax(c), 2 * fair); c.tax = 0; assert.equal(tax(c), 0);
  assert.ok(TAXES[2].mood < 0 && TAXES[0].mood > 0);
  const one = fresh(), two = fresh(); two.tax = 2; pass(one, 300); pass(two, 300);
  assert.ok(two.items[1].mood < one.items[1].mood);
  assert.deepEqual(lacks(one, one.items[1], 2), ['water']);
});

test('a city saved before there were sellers is carried over', () => {
  const old = fresh(); for (const k of ['tax', 'paid', 'turn', 'walkers']) delete old[k]; old.v = 1;
  old.items = old.items.map(({ level, up, down, larder, ...i }) => i); old.items.push({ id: 77, kind: 'well', x: 15, y: 13, left: 0 });
  const c = restore(JSON.stringify(old));
  assert.ok(what(c, 15, 13) && c.items.filter((i) => i.kind === 'home').every((h) => h.level === 1));
  pass(c, DAY);
});

test('a saved city comes back, and a broken one becomes a new camp', () => {
  const c = fresh(); build(c, 'home', 15, 13); pass(c, 45);
  assert.deepEqual(restore(JSON.stringify(c)), c);
  for (const bad of ['', 'null', '{}', '{"v":1}', JSON.stringify({ ...c, best: 9 }), JSON.stringify({ ...c, items: [] }), JSON.stringify({ ...c, tax: 7 }), JSON.stringify({ ...c, walkers: [{ kind: 'seller', trail: [] }] }), JSON.stringify({ ...c, items: [...c.items, { id: 99, kind: 'toString', x: 1, y: 1, left: 0 }] })]) assert.deepEqual(restore(bad), fresh());
});

test('from every side, distance and slant a press meets the square that is drawn there', () => {
  const p = Object.assign(Object.create(Picture.prototype), { canvas: { width: 900, height: 700 }, dpr: 1 });
  for (let turn = 0; turn < 4; turn++) for (let zoom = 0; zoom < ZOOMS.length; zoom++) for (let tilt = 0; tilt < TILTS.length; tilt++) {
    p.view = { x: 13, y: 12, turn, zoom, tilt }; p.set();
    for (const [x, y] of [[13, 12], [15, 14], [17, 13]]) { // open grass, with nothing higher in front
      const [u, v] = p.spin(x + 0.5, y + 0.5);
      assert.deepEqual(p.pick(...p.at(u, v, ground(x, y).height * p.lift)), [x, y], `${x},${y} turn ${turn} zoom ${zoom} tilt ${tilt}`);
      assert.deepEqual(p.back(u, v), [x + 0.5, y + 0.5]);
    }
    assert.deepEqual(p.corner(4, 5, wide('temple')).map((n, i) => n >= 0 && n + 3 <= SIZE && i < 2), [true, true]);
  }
  p.view = { x: 13, y: 12, turn: 0, zoom: 2, tilt: 1 }; p.set();
  assert.ok(p.at(0, 0)[1] < p.at(SIZE, SIZE)[1] && Math.abs(p.at(0, 0)[0] - p.at(SIZE, SIZE)[0]) < 1e-9, 'north is up at first');
});

test('every goal can be reached, counts once and brings its gift', () => {
  assert.equal(new Set(GOALS.map((g) => g.id)).size, GOALS.length);
  for (const g of GOALS) { assert.ok(Object.keys(g.gift).every((k) => GOODS.includes(k)), g.id); assert.ok(g.far(fresh()) < g.need, `${g.id} is not reached at the start`); }
  const c = fresh(); c.goods.gold = 60;
  const first = pass(c, 5).filter((n) => /A full chest/.test(n)); assert.equal(first.length, 1);
  assert.equal(c.goods.marble, 20); pass(c, 60); assert.equal(c.goods.marble, 20);
});
