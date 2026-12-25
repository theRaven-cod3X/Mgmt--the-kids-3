// Expeditions in the practice city: page/journey.js.
import test from 'node:test';
import assert from 'node:assert/strict';
const page = new URL('../tools/dukat-chain/cmd/dukat-wallet/page/', import.meta.url).href;
test('expeditions', async (t) => {
  const { GOODS, KINDS, SIZE, build, flows, fresh, pass, people, read, needed, room } = await import(page + 'city-rules.js');
  const { STEPS } = await import(page + 'craft.js'), { TROUBLES, polisOf } = await import(page + 'polis.js');
  const J = await import(page + 'journey.js'), { ORDERS, PLACES, UNITS } = J, DAY = 1440;
  const put = (c, kind, x, y) => { const keep = { ...c.goods }; for (const g of GOODS) c.goods[g] = 9999; assert.equal(build(c, kind, x, y), null, `${kind} ${x},${y}`); Object.assign(c.goods, keep); const i = c.items.at(-1); i.left = 0; return i; };
  /** A town with a yard, 160 people and enough of everything. */
  const town = (seed = 5) => {
    const c = fresh(); c.best = 2; c.known = Object.keys(STEPS); for (const g of GOODS) c.goods[g] = 200;
    for (let y = 55; y < 65; y++) put(c, 'road', 50, y); for (let x = 51; x < 76; x++) put(c, 'road', x, 64); put(c, 'drill', 44, 56);
    for (let k = 0; k < 8; k++) for (const y of [61, 65]) put(c, 'home', 51 + k * 3, y); for (const i of c.items) if (i.kind === 'home') Object.assign(i, { people: 9, mood: 70 });
    c.folk = undefined; polisOf(c).seed = seed; return c;
  };
  const band = (c, ...kinds) => { c.band = kinds.map((kind) => ({ kind })); return c; };
  const plan = (goal, units, order = 'on', spare = 2) => ({ goal, units, order, spare });
  const back = (c, days = 60) => { for (let d = 0; d < days && c.trip; d++) { for (const g of ['grain', 'bread', 'smoked food']) c.goods[g] = 200; pass(c, DAY); assert.ok(read(JSON.stringify(c)), 'can be saved on every day'); } assert.equal(c.trip, undefined, 'everybody comes home'); return c.tale; };

  /** The same, but only the company's days, which is much quicker. */
  const quick = (c) => { for (let d = 0; d < 99 && c.trip; d++) { c.minutes += DAY; J.march(c, DAY, []); } assert.equal(c.trip, undefined, 'everybody comes home'); return c.tale; };

  await t.test('a unit needs arms, a yard with a road, bread, smoked food, people, and riders a horse', () => {
    const c = town(); assert.match(J.untrained(c, 'toString'), /Nobody/); assert.match(J.untrained(c, 'riders'), /horse/); c.goods.arms = 1; assert.match(J.untrained(c, 'scouts'), /1 more arms/); c.goods.arms = 20;
    assert.equal(J.train(c, 'scouts'), null); assert.equal(c.goods.arms, 18); assert.match(J.train(c, 'scouts'), /training now/); assert.match(J.train(c, 'guards'), /one unit at a time/);
    c.goods['smoked food'] = 0; pass(c, 300); assert.equal(c.drill.left, UNITS.scouts.time, 'they wait without food'); c.goods['smoked food'] = 50;
    const news = pass(c, DAY); assert.ok(news.some((n) => /Scouts are ready/.test(n))); assert.deepEqual(c.band, [{ kind: 'scouts' }]); assert.equal(c.drill, undefined);
    const food = c.goods['smoked food']; pass(c, 60); assert.equal(c.goods['smoked food'], food, 'nobody trains, so nobody eats');
    assert.match(J.untrained(band(town(), ...Array(6).fill('guards')), 'scouts'), /Six units/); const d = fresh(); assert.match(J.untrained(d, 'scouts'), /yard/);
    const e = town(); put(e, 'camp', 26, 39); put(e, 'sawmill', 46, 52).beast = true; assert.equal(J.untrained(e, 'riders'), null);
  });

  await t.test('a company leaves only with units, food and one order, and nobody can steer it afterwards', () => {
    const c = band(town(), 'scouts', 'guards'); assert.match(J.depart(c, plan('forest', {})), /Choose who goes/); assert.match(J.depart(c, plan('forest', { scouts: 2 })), /not ready/); assert.match(J.depart(c, plan('nowhere', { scouts: 1 })), /Nobody knows/);
    assert.match(J.depart(c, { ...plan('forest', { scouts: 1 }), order: 'fly' }), /one clear order/); assert.match(J.depart(c, plan('forest', { scouts: 1 }, 'on', 9)), /one clear order/);
    c.goods.grain = 100; c.goods['travel food'] = 23; assert.match(J.depart(c, plan('forest', { scouts: 1, guards: 1 })), /1 more travel food/); c.goods['travel food'] = 50;
    assert.equal(J.depart(c, plan('forest', { scouts: 1, guards: 1 })), null); assert.equal(c.goods['travel food'], 26); assert.deepEqual(c.band, []); assert.match(J.depart(c, plan('village', { scouts: 1 })), /on the way/);
    assert.equal(J.missing(c), 10); c.known = ['watch']; assert.match(J.shutGoal(c, 'pass'), /Maps/); assert.ok(!('recall' in J));
    const poor = band(town(), 'scouts'); poor.goods.grain = 10; assert.match(J.depart(poor, plan('village', { scouts: 1 })), /30 more grain/);
  });
  await t.test('spare grain feeds a company, and the city keeps half of its store', () => {
    const c = band(town(), 'scouts', 'guards'), half = room(c) / 2, food = J.outfit(c, plan('forest', { scouts: 1, guards: 1 })).food; c.goods['travel food'] = 10;
    c.goods.grain = half + (food - 10) * 3 - 1; assert.match(J.depart(c, plan('forest', { scouts: 1, guards: 1 })), /1 more travel food/); c.goods.grain++;
    assert.equal(J.depart(c, plan('forest', { scouts: 1, guards: 1 })), null); assert.equal(c.goods.grain, half); assert.equal(c.goods['travel food'], 0); assert.equal(c.trip.food, food);
    const v = band(town(), 'scouts'); v.goods['travel food'] = 0; v.goods.grain = room(v); assert.equal(J.spareGrain(v, 'village'), room(v) / 2 - 40, 'the gift for the village is not eaten'); assert.ok(J.brimful(v)); v.goods.grain = room(v) * 0.8; assert.ok(!J.brimful(v));
  });

  await t.test('people on the way do not work', () => {
    const c = town(); put(c, 'farm', 45, 63); put(c, 'farm', 45, 68); for (const i of c.items) if (i.kind === 'home') i.people = 1; c.items.find((i) => i.kind === 'home').people = 6;
    const all = flows(c).grain; band(c, 'guards', 'guards', 'guards'); assert.equal(flows(c).grain, all, 'at home they work'); assert.equal(J.depart(c, plan('forest', { guards: 3 })), null); assert.ok(flows(c).grain < all, `${needed(c)} of ${people(c)}`);
  });

  await t.test('what a place holds is what they bring, up to what they can carry, and the place is quiet for a week', () => {
    const c = band(town(), 'scouts', 'guards', 'guards'); c.goods.amber = 0; J.depart(c, plan('forest', { scouts: 1, guards: 2 }, 'safe')); const tale = back(c, 4);
    assert.ok(tale.there); assert.deepEqual(tale.load, PLACES.forest.holds); assert.ok(c.goods.amber >= 4, 'the city has it (a cat may leave one more)'); assert.equal(tale.hurt, 0); assert.equal(c.band.length, 3); assert.match(J.shutGoal(c, 'forest'), /days/);
    pass(c, 7 * DAY); assert.equal(J.shutGoal(c, 'forest'), null);
    const one = band(town(), 'guards'); J.depart(one, plan('forest', { guards: 1 }, 'safe', 4)); const few = back(one); assert.equal(Object.values(few.load).reduce((a, b) => a + b, 0), 20); assert.equal(few.load.amber, 4, 'the most precious first');
  });

  await t.test('every order ends at home, whatever happens, and each keeps its word', () => {
    const count = {};
    for (const order of Object.keys(ORDERS)) for (const goal of Object.keys(PLACES)) for (let seed = 1; seed < 26; seed++) {
      const c = band(town(seed), 'scouts'); assert.equal(J.depart(c, plan(goal, { scouts: 1 }, order)), null); const tale = quick(c), n = count[order] ||= { there: 0, hurt: 0, all: 0 };
      n.all++; n.there += tale.there; n.hurt += tale.hurt; assert.equal(c.band.length, 1 - (tale.gone || 0)); assert.ok(order === 'on' || !tale.gone, 'only those who go on can lose a unit'); n.gone = (n.gone || 0) + (tale.gone || 0); assert.ok(tale.story.at(-1).text.includes('home again'));
      if (!tale.there) { assert.deepEqual(tale.load, order === 'back' ? { fruit: 10 } : {}); continue; } for (const [g, m] of Object.entries(tale.load)) assert.ok(m <= Math.round(PLACES[goal].holds[g] * (order === 'on' ? 4 / 3 : 1)));
    }
    assert.equal(count.back.hurt + count.safe.hurt, 0, 'only those who go on can be hurt'); assert.ok(count.on.hurt > count.on.gone && count.on.gone > 0); assert.ok(count.on.there > count.back.there); assert.ok(count.back.there > 0 && count.back.there < count.back.all);
    const strong = { back: 0 }; for (let seed = 1; seed < 26; seed++) { const c = band(town(seed), 'scouts', 'scouts', 'guards', 'guards', 'guards'); c.goods['travel food'] = 400; assert.equal(J.depart(c, plan('pass', { scouts: 2, guards: 3 }, 'back')), null); strong.back += quick(c).there; }
    assert.equal(strong.back, 25, 'a company that is strong enough always arrives');
  });

  await t.test('boldness brings a third more when all goes well, and food and gifts that were not needed come home', () => {
    const load = (order) => { const c = band(town(), 'scouts', 'guards', 'guards'); c.goods['travel food'] = 100; c.goods.grain = 100; J.depart(c, plan('forest', { scouts: 1, guards: 2 }, order)); return [quick(c), c]; };
    const [safe, a] = load('safe'), [bold] = load('on'); for (const g of Object.keys(safe.load)) assert.equal(bold.load[g], Math.round(safe.load[g] * 4 / 3)); assert.equal(a.goods['travel food'], 100 - 3 * J.FOOD * 2, 'two spare days were not needed');
    for (let seed = 1; seed < 40; seed++) { const c = band(town(seed), 'scouts'); J.depart(c, plan('village', { scouts: 1 }, 'back')); if (!quick(c).there) { assert.equal(c.goods.grain, 200, 'the gift was not given'); return; } } assert.fail('one of them turns back');
  });

  await t.test('a bold trip has a small risk for a strong company too, and who turns back picks fruit', () => {
    let gone = 0; const units = { scouts: 2, guards: 3 }; for (let seed = 1; seed <= 400; seed++) { const c = band(town(seed), 'scouts', 'scouts', 'guards', 'guards', 'guards'); c.goods['travel food'] = 400; c.trips = seed; assert.equal(J.depart(c, plan('pass', units)), null); if (quick(c).gone) gone++; }
    assert.ok(gone >= 16 && gone <= 48, `${gone} of 400 lost a unit`);
    for (let seed = 1; seed < 40; seed++) { const c = band(town(seed), 'scouts'); J.depart(c, plan('pass', { scouts: 1 }, 'back')); const tale = quick(c); if (!tale.there) { assert.deepEqual(tale.load, { fruit: 10 }); assert.equal(J.shutGoal(c, 'pass'), null, 'they can try again at once'); return; } } assert.fail('one of them turns back');
  });

  await t.test('the same trip goes the same way after loading, and hurt people rest two days', () => {
    let hurt = null; for (let seed = 1; seed < 40 && !hurt; seed++) {
      const c = band(town(seed), 'scouts'), d = band(town(seed), 'scouts'); J.depart(c, plan('ruins', { scouts: 1 })); J.depart(d, plan('ruins', { scouts: 1 }));
      let e = d; for (let k = 0; k < 12; k++) { pass(c, DAY / 2); pass(e, DAY / 2); e = read(JSON.stringify(e)); } assert.deepEqual(e.tale?.story, c.tale?.story);
      const x = band(town(seed), 'scouts'); J.depart(x, plan('ruins', { scouts: 1 })); for (let k = 0; k < 400 && x.trip; k++) pass(x, 60); if (x.tale.hurt && !x.tale.gone) hurt = x;
    }
    assert.ok(hurt.band[0].rest > DAY); assert.equal(J.ready(hurt).length, 0); assert.match(J.hold(hurt, plan('village', { scouts: 1 })), /not ready/); pass(hurt, 2 * DAY); assert.equal(J.ready(hurt).length, 1);
  });

  await t.test('riders alone need half the time and half the food', () => {
    const c = band(town(), 'riders', 'riders', 'guards'), a = J.outfit(c, plan('pass', { riders: 2 }, 'on', 0)), b = J.outfit(c, plan('pass', { riders: 1, guards: 1 }, 'on', 0));
    assert.equal(a.days, 4); assert.equal(b.days, 8); assert.equal(a.food * 2, b.food);
  });

  await t.test('spear guards at home keep raiders away', () => {
    const c = town(), was = c.goods.grain; assert.match(TROUBLES.raiders.come(band(c, 'guards'), false), /spear guards/); assert.equal(c.goods.grain, was); c.band[0].rest = 5; TROUBLES.raiders.come(c, false); assert.ok(GOODS.some((g) => c.goods[g] < 200));
  });

  await t.test('they walk to the edge of the picture and back in, and around houses', () => {
    const c = band(town(), 'scouts', 'guards');
    for (const goal of Object.keys(PLACES)) { const way = J.trail(c, goal), [x, y] = way.at(-1); assert.ok(way.length > 10, goal); assert.ok(x === 0 || y === 0 || y === SIZE - 1); for (const [a, b] of way) assert.ok(!c.items.some((i) => i.kind !== 'road' && a >= i.x && b >= i.y && a < i.x + (KINDS[i.kind]?.wide || 6) && b < i.y + (KINDS[i.kind]?.wide || 6)), 'not through a house'); }
    assert.deepEqual(J.marching(c), []); J.depart(c, plan('village', { scouts: 1, guards: 1 })); pass(c, 60); assert.equal(J.marching(c).length, 6); pass(c, DAY - 60); assert.equal(J.marching(c).length, 0); assert.ok(J.along(c) > 0 && J.along(c) <= 1);
    back(c); c.tale.since = c.minutes - 60; assert.equal(J.marching(c).length, 6);
  });

  await t.test('a strange company in a saved city is refused, and an older city is fine', () => {
    const c = band(town(), 'scouts', 'guards'); assert.ok(read(JSON.stringify(c))); J.depart(c, plan('village', { scouts: 1 })); c.drill = { kind: 'guards', left: 5 }; assert.ok(read(JSON.stringify(c)));
    const bad = (f) => { const d = JSON.parse(JSON.stringify(c)); f(d); return read(JSON.stringify(d)); };
    for (const f of [(d) => d.band = 'x', (d) => d.band = [{ kind: 'toString' }], (d) => d.band = [{ kind: 'scouts', rest: -1 }], (d) => d.band = Array(7).fill({ kind: 'scouts' }), (d) => d.drill = { kind: 'guards', left: 1e9 }, (d) => d.trip.goal = 'moon', (d) => d.trip.units = [], (d) => d.trip.order = 'constructor', (d) => d.trip.food = null, (d) => d.trip.at = 99, (d) => d.trip.gone = 2, (d) => d.trip.slow = 1, (d) => d.trip.load = { gold: 5 }, (d) => d.trip.load = { amber: 1e6 }, (d) => d.trip.story = [{ day: 1, text: {} }], (d) => d.tale = {}, (d) => d.went = { moon: 1 }, (d) => d.trips = -1]) assert.equal(bad(f), null, String(f));
    const old = town(); delete old.band; delete old.trip; delete old.goods.arms; delete old.goods['travel food']; assert.equal(read(JSON.stringify(old)).goods.arms, 0);
  });
});
