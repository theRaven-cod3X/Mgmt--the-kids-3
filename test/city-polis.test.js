import assert from 'node:assert/strict';
import test from 'node:test';

const page = '../tools/dukat-chain/cmd/dukat-wallet/page/';
const { GOALS, GOODS, HOMES, KINDS, SIZE, build, doing, fresh, hinder, pass, people, read, room, wide } = await import(page + 'city-rules.js');
const { ADVISERS, LAWS, LAW_DAYS, TOLLS, TROUBLES, answer, borders, chain, counsel, decree, judge, letCome, listened, polisOf, wet } = await import(page + 'polis.js');

const DAY = 1440;
const put = (c, kind, x, y) => { assert.equal(build(c, kind, x, y, true), null, `${kind} ${x},${y}`); const i = c.items.at(-1); i.left = 0; if (kind === 'home') Object.assign(i, { people: 6, mood: 70 }); return i; };
/** A village on the plain with a road to the edge of the land. */
function village() {
  const c = fresh(); c.best = 1; polisOf(c); for (const g of GOODS) c.goods[g] = 250;
  for (const [x, y] of [[54, 44], [57, 41], [57, 44]]) put(c, 'home', x, y);
  for (let y = 55; y < SIZE; y++) put(c, 'road', 50, y); put(c, 'farm', 51, 66); put(c, 'farm', 51, 72); { let y = 40; while (hinder(c, 'fishery', 77, y, true)) y++; put(c, 'fishery', 77, y); }
  return c;
}
const ring = (c, kind) => { for (let k = 38; k <= 62; k++) for (const [x, y] of [[k, 38], [k, 62], [38, k], [62, k]]) if (!hinder(c, kind, x, y, true)) put(c, kind, x, y); };
const bring = (c, kind, yields = false) => { c.polis.trouble = { kind, day: 1 + Math.floor((c.minutes + DAY) / DAY), yield: yields }; const before = c.minutes; while (c.polis.trouble?.kind === kind && c.minutes < before + 3 * DAY) pass(c, 60); return c.polis.log.at(-1).text; };

test('spikes keep wolves out and walls keep out everybody, as long as no gap is left and the repairs are paid', () => {
  const c = village(); assert.equal(borders(c).wolves, 6);
  ring(c, 'spikes'); assert.equal(borders(c).wolves, 6, 'the road is a gap');
  const t = put(c, 'tower', 49, 61); assert.equal(borders(c).wolves, 6); assert.equal(chain(c, t), null); assert.equal(borders(c).wolves, 0); assert.equal(borders(c).people, 6);
  const d = village(); ring(d, 'wall'); const u = put(d, 'tower', 49, 61); chain(d, u); assert.equal(borders(d).people, 0);
  d.goods.stone = 0; d.done = GOALS.map((g) => g.id); pass(d, DAY); assert.equal(d.polis.worn, true); assert.equal(borders(d).people, 6); d.goods.stone = 200; pass(d, DAY); assert.equal(borders(d).people, 0);
  assert.match(chain(c, c.items[0]), /Only a gate tower/);
});

test('a toll counts when every way in passes it, and travellers bring it each morning', () => {
  const c = village(); assert.equal(borders(c).way, true); assert.equal(borders(c).toll, false);
  put(c, 'toll', 49, 80); assert.equal(borders(c).toll, true);
  c.polis.toll = 1; c.goods.iron = 0; pass(c, DAY); assert.ok(c.goods.iron > 0);
  assert.ok(TOLLS[2].come < TOLLS[1].come);
});

test('each trouble is told a day before, has two good answers, and never destroys or kills', () => {
  for (const [kind, t] of Object.entries(TROUBLES)) {
    for (const k of ['tell', 'keep', 'let', 'does', 'stoic', 'cynic']) assert.ok(t[k].length > 10, `${kind} ${k}`);
    const cost = (yields) => { const c = village(), had = c.items.length; bring(c, kind, yields); assert.equal(c.items.length, had, kind); assert.ok(people(c) >= 34, `${kind} ${people(c)}`); const homes = c.items.filter((i) => i.kind === 'home'); return homes.reduce((n, h) => n + (h.sad || 0), 0) + c.items.reduce((n, i) => n + (i.hurt || 0), 0) / 60; };
    assert.ok(cost(true) < cost(false), `${kind}: to let it come is better than nothing`);
  }
});

test('protection holds: a ring, wells and a dike each answer their trouble', () => {
  const c = village(); ring(c, 'wall'); chain(c, put(c, 'tower', 49, 61));
  assert.match(bring(c, 'wolves'), /walked around/); assert.match(bring(c, 'raiders'), /closed gate/);
  put(c, 'well', 57, 66); put(c, 'well', 60, 47); assert.match(bring(c, 'drought'), /stayed green/); assert.match(bring(c, 'quarrel'), /laughter/);
  const d = village(); d.items = d.items.filter((i) => i.kind !== 'fishery'); put(d, 'home', 72, 50); assert.ok(wet(d).length); for (let y = 0; y < SIZE; y++) if (!hinder(d, 'dike', 70, y, true)) put(d, 'dike', 70, y);
  const low = wet(d); if (low.length) { const h = d.items.find((i) => i.x === 72); for (let k = -1; k < 4; k++) for (const [x, y] of [[h.x + k, h.y - 1], [h.x + k, h.y + 3], [h.x - 1, h.y + k], [h.x + 3, h.y + k]]) if (!hinder(d, 'dike', x, y, true)) put(d, 'dike', x, y); }
  assert.equal(wet(d).length, 0); assert.match(bring(d, 'water'), /The dike held/); assert.equal(d.polis.dry, 1); assert.ok(d.polis.flood > d.minutes); pass(d, 5); assert.ok(d.done.includes('dry'));
});

test('one trouble a week at most, none in the first days, and none while no time goes by', () => {
  const c = village(); let told = 0; pass(c, 3 * DAY); assert.equal(c.polis.trouble, null);
  for (let d = 0; d < 28; d++) { const had = Boolean(c.polis.trouble); pass(c, DAY); if (!had && c.polis.trouble) { told++; assert.ok(c.polis.trouble.day - c.minutes / DAY >= 0.5); } }
  assert.equal(told, 4);
});

test('the rule of Life proposes: a family where three homes meet, and a move for the lonely', () => {
  const c = village(); c.items = c.items.filter((i) => i.kind !== 'home'); for (const [x, y] of [[54, 50], [51, 53], [54, 53]]) put(c, 'home', x, y); const lone = put(c, 'home', 44, 53); lone.mood = 71;
  pass(c, DAY); const { asks } = c.polis, born = asks.findIndex((a) => a.kind === 'born'), move = asks.findIndex((a) => a.kind === 'move');
  assert.ok(born >= 0 && move >= 0); const goods = { ...c.goods }, n = c.items.length;
  assert.equal(answer(c, move, true), null); assert.equal(c.items.length, n); const now = c.items.find((i) => i.id === lone.id); assert.notEqual(now.x, 44); assert.equal(now.people, lone.people); assert.notEqual(doing(c, now).word, 'lone');
  if (c.polis.asks.length) { const no = answer(c, 0, true); if (!no) assert.equal(c.items.length, n + 1); } assert.deepEqual(c.goods, goods);
  assert.match(answer(c, 5, true), /any more/); pass(c, DAY); const left = c.items.length; while (c.polis.asks.length) answer(c, 0, false); assert.equal(c.items.length, left);
});

test('a law changes the numbers it names, rarely, and each has something good and something it costs', () => {
  const c = village(), before = room(c); assert.equal(decree(c, 'stoic'), null); assert.ok(room(c) > before); assert.match(decree(c, 'cynic'), /time with a law/); assert.match(decree(c, 'coins'), /no such/);
  pass(c, LAW_DAYS * DAY); assert.equal(decree(c, 'cynic'), null); assert.ok(room(c) < before);
  const camp = fresh(); assert.match(decree(camp, 'stoic'), /camp needs no law/);
  const better = (l) => Number(l.room > 1) + Number(l.builds > 1) + Number(l.works > 1) + Number(l.eats < 1) + Number(l.endure < 1); for (const l of Object.values(LAWS)) assert.ok(better(l) >= 1 && better(l) <= 3);
  assert.ok(!Object.values(LAWS).some((a) => Object.values(LAWS).every((b) => a === b || (a.room >= b.room && a.builds >= b.builds && a.works >= b.works && a.eats <= b.eats && a.endure <= b.endure))), 'no law is best in everything');
});

test('two advisers speak at a few moments, once each, and the people judge their mayor once per size', () => {
  const c = village(), said = counsel(c); assert.equal(said.moment, 'law'); assert.ok(said.stoic && said.cynic && ADVISERS.stoic.name); listened(c, 'law'); assert.notEqual(counsel(c)?.moment, 'law');
  const goods = { ...c.goods }; assert.match(judge(c), /mayor/); assert.equal(judge(c), null); assert.deepEqual(c.goods, goods);
  assert.deepEqual([c.polis.verdict.stage, c.polis.verdict.read, c.polis.verdict.bad], [1, false, []]); assert.ok(c.polis.verdict.good.includes('bread') && read(JSON.stringify(c)));
  c.goods.grain = c.goods.bread = 0; for (const i of c.items) if (i.kind === 'home') i.mood = 10; c.best = 2; assert.match(judge(c), /But: Too many of us are unhappy\. There is nothing to eat\./);
  for (const verdict of [null, {}, { ...c.polis.verdict, good: ['<b>'] }, { ...c.polis.verdict, stage: 9 }]) assert.equal(read(JSON.stringify({ ...c, polis: { ...c.polis, verdict } })), null);
  c.goods.grain = 9;
  c.polis.trouble = { kind: 'wolves', day: 9, yield: false }; assert.equal(counsel(c).moment, 'trouble'); letCome(c, true); assert.equal(c.polis.trouble.yield, true);
  assert.ok(Object.keys(HOMES).length === 3 && KINDS.toll && wide('toll') === 3);
});
