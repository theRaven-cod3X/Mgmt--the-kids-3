import assert from 'node:assert/strict';
import test from 'node:test';

const page = '../tools/dukat-chain/cmd/dukat-wallet/page/';
const { FESTIVAL, GOALS, GOODS, HOMES, FINE, KINDS, LAND, PLOTS, REACH, SIZE, TAXES, advice, angry, build, clear, doing, feast, fit, flows, fresh, ground, hinder, lacks, offers, pass, people, pile, restore, ruined, stock, swap, tax, wants, way, what, wide } = await import(page + 'city-rules.js');
const { Picture, TILTS, ZOOMS } = await import(page + 'city-draw.js');

const rich = () => { const c = fresh(); c.best = 3; for (const g of GOODS) c.goods[g] = 9999; return c; };
const home = (c, x, y) => c.items.find((i) => i.kind === 'home' && i.x === x && i.y === y);
const DAY = 1440;

test('every building has a place on the land, and every good can be won and is needed', () => {
  for (const kind of Object.keys(KINDS)) assert.ok(LAND.some((_, i) => !hinder(rich(), kind, i % SIZE, Math.floor(i / SIZE))), kind);
  const list = Object.values(KINDS), used = new Set(list.flatMap((k) => [...Object.keys(k.cost), ...Object.keys(k.takes || {})])).add('grain').add('wine').add('bread').add('fish').add('cloth').add('vases').add('oil').add('tools');
  for (const g of GOODS) { assert.ok(list.some((k) => k.gives?.[g]), `${g} is won somewhere`); assert.ok(used.has(g), `${g} is good for something`); }
});

test('two or three neighbours thrive, one is lonely and four are crowded; wells and gardens help', () => {
  const c = rich();
  const at = [[57, 57], [60, 57], [63, 57], [57, 60], [63, 60], [60, 63]];
  c.items = c.items.filter((i) => i.kind !== 'home');
  const put = (kind, x, y) => { assert.equal(build(c, kind, x, y), null); c.items.at(-1).left = 0; };
  put('home', 60, 60);
  const word = () => doing(c, home(c, 60, 60)).word;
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
  for (const c of [once, often]) assert.equal(build(c, 'home', 54, 44), null);
  pass(once, 600); for (let i = 0; i < 120; i++) pass(often, 5);
  assert.deepEqual(once, often);
  assert.equal(home(once, 54, 44).left, 0);
});

test('only a few works go on at once', () => {
  const c = fresh();
  for (const x of [54, 57, 60]) assert.equal(build(c, 'home', x, 50), null);
  pass(c, 35);
  assert.deepEqual([54, 57, 60].map((x) => home(c, x, 50).left), [0, 0, 35]);
});

test('building is refused with a reason, and then costs nothing', () => {
  const c = fresh(), before = structuredClone(c), sea = LAND.findIndex((l) => l.ground === 'sea'), wood = LAND.findIndex((l) => l.ground === 'forest');
  for (const [kind, x, y, why] of [['temple', 55, 55, /opens when/], ['home', 50, 42, /already/], ['home', sea % SIZE, Math.floor(sea / SIZE), /sea/], ['home', wood % SIZE, Math.floor(wood / SIZE), /forest/], ['quarry', 55, 55, /needs/], ['home', 40, 34, /level ground/], ['camp', 60, 56, /beside a forest/], ['home', -1, 3, /outside/]]) assert.match(build(c, kind, x, y), why);
  assert.deepEqual(c, before);
  c.goods.lumber = 3;
  assert.match(build(c, 'home', 54, 50), /7 more lumber/);
  assert.match(clear(c, c.items[0]), /market/);
});

test('goods are carried: a cart on a road is much faster than a worker across the land', () => {
  const c = rich(); for (const g of GOODS) c.goods[g] = 100;
  const put = (kind, x, y) => { assert.equal(build(c, kind, x, y), null, `${kind} ${x},${y}`); c.items.at(-1).left = 0; return c.items.at(-1); };
  const farm = put('farm', 48, 75), slow = way(c, farm);
  assert.equal(slow.cart, false);
  for (let y = 55; y < 75; y++) put('road', 50, y);
  const fast = way(c, farm);
  assert.ok(fast.cart && slow.minutes > 2 * fast.minutes, `${slow.minutes} and ${fast.minutes}`);
  const won = (road) => { const d = structuredClone(c); if (!road) d.items = d.items.filter((i) => i.kind !== 'road' || i.y < 55); d.goods.grain = 0; for (let h = 0; h < 48; h++) pass(d, 60); return d.goods.grain; };
  assert.ok(won(true) > 1.5 * won(false));
});

test('grapes become wine only step by step, and nothing appears from nowhere', () => {
  const c = rich(); for (const g of GOODS) c.goods[g] = g === 'grain' ? 100 : 0;
  c.items.push({ id: 900, kind: 'winepress', x: 51, y: 50, left: 0 });
  c.goods.tools = 0; pass(c, DAY); assert.equal(c.goods.wine, 0);
  c.goods.grapes = 40; let news = 0;
  for (let h = 0; h < 72; h++) { pass(c, 60); if (c.walkers.some((w) => w.kind === 'carrier')) news++; }
  const press = c.items.find((i) => i.id === 900), carried = c.walkers.filter((w) => w.from === 900).reduce((n, w) => n + (w.load.wine || 0) + (w.load.grapes || 0) / 2, 0);
  assert.ok(news && c.goods.wine > 5);
  assert.ok(Math.abs(c.goods.wine + pile(press) + carried + (stock(press, 'grapes') + c.goods.grapes) / 2 - 20) < 1e-6);
  press.rest = true; const had = pile(press); pass(c, 30); assert.equal(pile(press), had);
});

test('taking away gives all back before the work begins and half after', () => {
  const c = fresh(), had = c.goods.lumber;
  build(c, 'home', 54, 50); clear(c, c.items.at(-1)); assert.equal(c.goods.lumber, had);
  build(c, 'home', 54, 50); pass(c, 60); clear(c, c.items.at(-1)); assert.equal(c.goods.lumber, had - KINDS.home.cost.lumber / 2);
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
  for (let x = 51; x < 70; x++) put('road', x, 48);
  const homes = [55, 58, 61].map((x) => put('home', x, 45));
  put('well', 53, 46); put('well', 64, 46); put('shrine', 60, 49); put('theatre', 51, 49);
  return { c, homes, put };
}

test('with everything a home grows from shack to mansion, one step after the other', () => {
  const { c, homes } = street(), steps = new Set();
  for (let h = 0; h < 24 * 6; h++) { for (const g of GOODS) c.goods[g] = 9999; pass(c, 60); steps.add(homes[1].level); }
  assert.deepEqual([...steps], [0, 1, 2, 3, 4, 5]);
  assert.equal(homes[1].people, HOMES[5].people);
  assert.ok(wants(c).oil > 0 && wants(c).wine > 0);
});

test('without food a fine home decays step by step, its people leave, and food brings them back', () => {
  const { c, homes } = street(), [, home] = homes;
  for (let h = 0; h < 24 * 6; h++) { for (const g of GOODS) c.goods[g] = 9999; pass(c, 60); }
  const farms = c.items.filter((i) => i.kind === 'farm'); assert.equal(farms.length, 0);
  let last = home.level, seen = [last], anger = false, was = tax(c);
  for (let h = 0; h < 24 * 12; h++) { c.goods.grain = 0; pass(c, 60); anger ||= angry(home); if (home.level !== last) { assert.equal(home.level, last - 1); last = home.level; seen.push(last); } }
  assert.deepEqual(seen, [5, 4, 3, 2, 1, 0]);
  assert.ok(anger && ruined(home) && was > 0 && tax(c) === 0);
  for (let h = 0; h < 48; h++) { c.goods.grain = 9999; pass(c, 60); }
  assert.ok(!ruined(home) && home.people > 0);
});

test('a seller walks a set number of plots on the road, and nobody farther off gets food', () => {
  const c = rich();
  const lay = (x, y) => { if (!hinder(c, 'road', x, y)) { build(c, 'road', x, y); c.items.at(-1).left = 0; } };
  for (let y = 55; y < SIZE; y++) lay(50, y);
  for (let x = 51; x < 70; x++) lay(x, 84);
  let far = 0;
  for (let k = 0; k < 6 * 24 * 4; k++) { pass(c, 10); for (const w of c.walkers) far = Math.max(far, w.trail.length); }
  assert.ok(far <= REACH && far > REACH - PLOTS, String(far));
  build(c, 'home', 66, 40); const off = c.items.at(-1); off.left = 0;
  pass(c, DAY * 6);
  assert.equal(off.larder.grain, 0);
});

test('an angry home sends out a troublemaker, who damages work, and a guard brings them home', () => {
  const { c, homes, put } = street();
  const sour = () => { for (const h of homes) { h.mood = 0; h.people = 3; h.larder.grain = 0; } c.goods.grain = 0; };
  c.goods.grain = 0; put('sawmill', 65, 49);
  let news = [];
  for (let h = 0; h < 120; h++) { sour(); news.push(...pass(c, 60)); }
  assert.ok(news.some((n) => /spreads anger/.test(n)) && news.some((n) => /damaged/.test(n)));
  put('watch', 66, 45); news = [];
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
  assert.deepEqual(lacks(one, one.items[1], 2), ['bread', 'water']);
});

test('goods and goals of a city from before the finer land come along to a new camp', () => {
  const old = fresh(); for (const k of ['tax', 'paid', 'turn', 'walkers', 'done', 'swaps']) delete old[k]; old.v = 1;
  old.items = old.items.map(({ level, up, down, larder, ...i }) => i); old.items.push({ id: 77, kind: 'well', x: 15, y: 13, left: 0 });
  old.goods.grain = 5000; old.goods.stone = 1; old.best = 2;
  const c = restore(JSON.stringify(old));
  assert.ok(c.moved && c.items.length === fresh().items.length && c.goods.grain === 300 && c.goods.stone === fresh().goods.stone);
  const later = restore(JSON.stringify({ ...fresh(), v: 4, done: ['theatre', 'nonsense'] }));
  assert.deepEqual(later.done, ['theatre']);
  delete c.moved; pass(c, DAY);
});

test('merchants swap goods for goods, three times a day, and only at a quay with a road', () => {
  const c = rich(); for (const g of GOODS) c.goods[g] = 150;
  assert.match(swap(c, 0), /quay/);
  const [qx, qy] = fit(c, 'quay', 79, 48);
  for (let x = 51; x < qx; x++) { assert.equal(build(c, 'road', x, 48), null); c.items.at(-1).left = 0; }
  c.goods.lumber = c.goods.stone = c.goods.planks = 150; assert.equal(build(c, 'quay', qx, qy), null); c.items.at(-1).left = 0;
  for (const g of GOODS) c.goods[g] = 150;
  const list = offers(c); assert.deepEqual(list, offers(c));
  for (const o of list) assert.ok(o.give !== o.get && o.n > 0 && o.m > 0 && GOODS.includes(o.give) && GOODS.includes(o.get));
  const had = structuredClone(c.goods); assert.equal(swap(c, 0), null);
  assert.equal(c.goods[list[0].give], had[list[0].give] - list[0].n); assert.equal(c.goods[list[0].get], had[list[0].get] + list[0].m);
  assert.match(swap(c, 0), /today/);
  for (const g of GOODS) c.goods[g] = 150; assert.equal(swap(c, 1), null); for (const g of GOODS) c.goods[g] = 150; assert.equal(swap(c, 2), null);
  for (const g of GOODS) c.goods[g] = 150; assert.match(swap(c, 3), /times a day/);
  pass(c, DAY); for (const g of GOODS) c.goods[g] = 150; assert.equal(swap(c, 3), null);
});

test('sellers turn back at a signpost, and carts go on', () => {
  const c = fresh(); for (let y = 55; y < 75; y++) c.items.push({ id: c.next++, kind: 'road', x: 50, y, left: 0 });
  what(c, 50, 55).post = true; let south = 0, cart = 0;
  c.items.push({ id: c.next++, kind: 'farm', x: 51, y: 70, left: 0 });
  for (let k = 0; k < 6 * 48; k++) { pass(c, 10); for (const w of c.walkers) { const [, y] = w.trail.at(-1); if (w.kind === 'seller' && y > 54) south++; if (w.cart && y > 55) cart++; } }
  assert.equal(south, 0); assert.ok(cart > 0);
});

test('a square of the world is nine by nine fine squares, and buildings take whole plots of them', () => {
  assert.equal(FINE, 9); assert.equal(FINE % PLOTS, 0); assert.equal(SIZE % PLOTS, 0);
  assert.equal(wide('road'), 1); assert.equal(wide('home'), PLOTS); assert.ok(wide('temple') > wide('farm') && wide('farm') > wide('home'));
  const c = rich(); assert.equal(build(c, 'temple', 55, 52), null);
  for (const [x, y] of [[55, 52], [64, 61]]) assert.equal(what(c, x, y).kind, 'temple');
  assert.equal(what(c, 65, 61), undefined);
});

test('a building moves up to its neighbour, and only where it may stand', () => {
  const c = rich(); // homes stand at 51 to 56 and 41 to 43, and one below the first
  assert.deepEqual(fit(c, 'home', 56, 46), [54, 44]);
  for (let y = 30; y < 90; y += 3) for (let x = 30; x < 90; x += 3) { const at = fit(c, 'farm', x, y); if (!hinder(c, 'farm', ...at)) assert.ok(Math.max(Math.abs(at[0] + 2 - x), Math.abs(at[1] + 2 - y)) <= 3); }
});

test('a saved city comes back, and a broken one becomes a new camp', () => {
  const c = fresh(); build(c, 'home', 54, 50); pass(c, 45);
  assert.deepEqual(restore(JSON.stringify(c)), c);
  for (const bad of ['', 'null', '{}', '{"v":1}', JSON.stringify({ ...c, best: 9 }), JSON.stringify({ ...c, items: [] }), JSON.stringify({ ...c, tax: 7 }), JSON.stringify({ ...c, walkers: [{ kind: 'seller', trail: [] }] }), JSON.stringify({ ...c, items: [...c.items, { id: 99, kind: 'toString', x: 1, y: 1, left: 0 }] })]) assert.deepEqual(restore(bad), fresh());
});

test('from every side, distance and slant a press meets the square that is drawn there', () => {
  const p = Object.assign(Object.create(Picture.prototype), { canvas: { width: 900, height: 700 }, dpr: 1 });
  for (let turn = 0; turn < 4; turn++) for (let zoom = 0; zoom < ZOOMS.length; zoom++) for (let tilt = 0; tilt < TILTS.length; tilt++) {
    p.view = { x: 52, y: 48, turn, zoom, tilt }; p.set();
    for (const [x, y] of [[52, 48], [60, 56], [68, 52]]) { // open grass, with nothing higher in front
      const [u, v] = p.spin(x + 0.5, y + 0.5);
      assert.deepEqual(p.pick(...p.at(u, v, ground(x, y).height * p.lift)), [x, y], `${x},${y} turn ${turn} zoom ${zoom} tilt ${tilt}`);
      assert.deepEqual(p.back(u, v), [x + 0.5, y + 0.5]);
    }
    assert.deepEqual(p.corner(4, 5, wide('temple')).map((n, i) => n >= 0 && n + wide('temple') <= SIZE && i < 2), [true, true]);
  }
  p.view = { x: 52, y: 48, turn: 0, zoom: 2, tilt: 1 }; p.set();
  for (let y = 400; y < 500; y += 5) for (let x = 400; x < 500; x += 5) assert.ok(p.pick(x, y), `${x},${y} is no gap between two plots`);
  assert.ok(p.at(0, 0)[1] < p.at(SIZE, SIZE)[1] && Math.abs(p.at(0, 0)[0] - p.at(SIZE, SIZE)[0]) < 1e-9, 'north is up at first');
});

test('every goal can be reached, counts once and brings its gift', () => {
  assert.equal(new Set(GOALS.map((g) => g.id)).size, GOALS.length);
  for (const g of GOALS) { assert.ok(Object.keys(g.gift).every((k) => GOODS.includes(k)), g.id); assert.ok(g.far(fresh()) < g.need, `${g.id} is not reached at the start`); }
  const c = fresh(); c.goods.gold = 60;
  const first = pass(c, 5).filter((n) => /A full chest/.test(n)); assert.equal(first.length, 1);
  assert.equal(c.goods.marble, 20); pass(c, 60); assert.equal(c.goods.marble, 20);
});
