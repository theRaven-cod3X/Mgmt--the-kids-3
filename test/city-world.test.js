// The world map of the practice city: page/world.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const page = new URL('../tools/dukat-chain/cmd/dukat-wallet/page/', import.meta.url).href;
test('the world map', async (t) => {
  const { GOODS, fresh, pass, people, read, reachOf } = await import(page + 'city-rules.js'), { STEPS } = await import(page + 'craft.js'), W = await import(page + 'world.js'), DAY = 1440;
  const city = (n = 0) => { const c = fresh(n); c.known = Object.keys(STEPS); for (const g of GOODS) c.goods[g] = 200; for (const [k, x] of [50, 53, 56].entries()) c.items.push({ id: 900 + k, kind: 'home', x, y: 56, left: 0, people: 8, mood: 70 }); return c; };
  /** The first field around a city for which something is true. */
  const find = (c, ok, from = 4, to = 12) => { const [x, y] = W.seat(c); for (let r = from; r <= to; r++) for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) if (Math.max(Math.abs(a), Math.abs(b)) === r && ok(x + a, y + b)) return [x + a, y + b]; return null; };
  /** Lets time go by outside until everybody is home. */
  const wait = (c) => { const news = []; for (let h = 0; c.world.away.length && h < 2000; h++) { c.minutes += 60; W.roam(c, 60, news); assert.ok(read(JSON.stringify(c)), 'can be saved on the way'); } assert.equal(c.world.away.length, 0, 'everybody comes home'); return news; };
  const free = (c) => find(c, (x, y) => W.known(x, y) && !W.noPost(c, x, y) && !W.placeAt(x, y));
  t.beforeEach(() => W.forget());

  await t.test('the planet is the first planet of the practice chain, and its rules are the shared copy', () => {
    assert.equal(fs.readFileSync(new URL(page + 'rules/planet-map.js'), 'utf8').replace(/^\/\/.*\n/, ''), fs.readFileSync(new URL('../public/planet-map.js', import.meta.url), 'utf8').replace(/^\/\/.*\n/, ''));
    const { tiles } = W.planet(); assert.equal(tiles.length, W.N ** 2); assert.equal(W.N * W.FIELD, 16384); const seats = W.seats(); assert.equal(seats.length, 4);
    for (const [x, y] of seats) { assert.ok(W.dry(x, y)); assert.equal(W.placeAt(x, y), null, 'nothing else stands there'); }
  });
  await t.test('fog lies over all that nobody has seen, and never comes back', () => {
    const c = city(), [x, y] = W.seat(c); assert.equal(W.known(x, y), false); assert.ok(W.wake(c)); assert.ok(W.known(x, y)); assert.ok(!W.known(x + 30, y)); assert.equal(W.wake(c), false, 'nothing new');
    const n = W.uncovered(), text = W.written(); W.forget(); assert.equal(W.uncovered(), 0); assert.ok(W.recall(text)); assert.equal(W.uncovered(), n);
    W.uncover(3, 3, 1); assert.ok(W.recall(text)); assert.ok(W.known(3, 3) && W.known(x, y), 'two maps become one');
    const now = W.uncovered(); for (const bad of ['', '{', 'null', '{"v":2}', JSON.stringify({ v: 1, seed: 'Pip', seen: 'AAAA' }), JSON.stringify({ v: 1, seed: 'Other', seen: JSON.parse(text).seen }), JSON.stringify({ v: 1, seed: 'Pip', seen: '<b>' })]) assert.equal(W.recall(bad), false); assert.equal(W.uncovered(), now);
    const other = W.chart('Other'); other.uncover(9, 9, 2); assert.equal(W.uncovered(), now, 'each planet has a chart of its own'); assert.equal(other.recall(text), false);
  });
  await t.test('volunteers go out, uncover the way, and come home; they decide by themselves', () => {
    const c = city(); W.wake(c); const [x, y] = W.seat(c), to = find(c, (a, b) => W.dry(a, b) && !W.known(a, b) && W.route([x, y], [a, b], false)?.length < 25, 7, 14), before = W.uncovered(), plan = { to, task: 'look', units: [] }, sum = W.planned(c, plan);
    assert.equal(sum.why, null); const grain = c.goods.grain + c.goods.bread + c.goods['travel food']; assert.equal(W.send(c, plan), null); assert.ok(c.goods.grain + c.goods.bread + c.goods['travel food'] < grain); assert.ok(W.wandering(c) > 0); assert.match(W.send(c, plan), /on the way already/);
    wait(c); assert.ok(W.uncovered() > before + 5); assert.ok(c.world.last.story.length);
    const small = city(); for (const i of small.items) if (i.people) i.people = 1; assert.match(W.send(small, plan), /from 10 people/); const poor = city(); for (const g of GOODS) poor.goods[g] = 0; assert.match(W.send(poor, plan), /They need/); assert.equal(poor.world.away.length, 0);
    assert.match(W.send(city(), { to: [x, y], task: 'look', units: [] }), /own city/); assert.match(W.send(city(), { to: [-1, 5], task: 'look', units: [] }), /ends there/);
  });
  await t.test('an outpost costs timber and stone, widens the area and brings goods, and there are only so many', () => {
    const c = city(); W.wake(c); const to = free(c), size = W.area(c).size, { timber } = c.goods; assert.ok(to); assert.equal(W.send(c, { to, task: 'post', units: [] }), null); assert.equal(c.goods.timber, timber - W.POST.cost.timber);
    wait(c); assert.equal(c.world.posts.length, 1); assert.equal(W.area(c).size, size, 'not before it stands'); W.roam(c, DAY, []); assert.equal(c.world.posts[0].left, 0); assert.ok(W.area(c).size > size); assert.equal(W.ownerAt(c, ...to), 1);
    assert.ok(Object.values(W.brings(c)).every((n) => n > 0)); assert.match(W.noPost(c, ...find(c, (x, y) => W.known(x, y) && W.dry(x, y) && Math.hypot(x - to[0], y - to[1]) > 5)), /outpost/i);
    const now = W.area(c).size; assert.equal(W.add(c, c.world.posts[0], 'tower'), null); assert.ok(W.noAdd(c, c.world.posts[0], 'tower')); W.roam(c, 3 * DAY, []); assert.ok(W.area(c).size > now, 'a tower pushes further'); assert.ok(read(JSON.stringify(c)));
  });
  await t.test('where two areas meet, the stronger side wins the ground', () => {
    const c = city(); let town = null; const near = W.seats().map((_, n) => n).find((n) => { const o = city(n); town = W.placesNear(...W.seat(o), 24).find((p) => p.kind === 'town'); return town; }); assert.ok(town);
    const o = city(near), [hx, hy] = W.seat(o), at = [town.x + Math.round((hx - town.x) / Math.hypot(hx - town.x, hy - town.y) * 5), town.y + Math.round((hy - town.y) / Math.hypot(hx - town.x, hy - town.y) * 5)];
    const count = () => { const { owner } = W.area(o); let n = 0; for (let y = town.y - 9; y <= town.y + 9; y++) for (let x = town.x - 9; x <= town.x + 9; x++) if (owner[y * W.N + x] === 1) n++; return n; };
    W.area(o); o.world.posts = [{ x: at[0], y: at[1], left: 0, has: {} }]; const weak = count(); o.world.posts = [{ x: at[0], y: at[1], left: 0, has: { tower: 0, shrine: 0, works: 0 } }]; const strong = count(); assert.ok(strong > weak, `${weak} to ${strong}`);
    const mark = W.townPower(o, town); o.world.been[town.n] = 1; assert.ok(W.townPower(o, town) < mark, 'a friend makes room'); assert.ok(count() > strong); assert.ok(W.ownerAt(o, town.x, town.y) > 1, 'a town keeps its own homes'); assert.equal(c.world, undefined);
  });
  await t.test('raiders go only before a strong company, and nobody is hurt', () => {
    const o = W.seats().map((_, n) => city(n)).find((c) => W.placesNear(...W.seat(c), 20).some((p) => p.kind === 'den' && W.route(W.seat(c), [p.x, p.y], false))), [x, y] = W.seat(o), den = W.placesNear(x, y, 20).find((p) => p.kind === 'den' && W.route([x, y], [p.x, p.y], false)); assert.ok(den);
    W.uncover(den.x, den.y, 2); assert.equal(W.send(o, { to: [den.x, den.y], task: 'site', units: [] }), null); wait(o); assert.ok(!(den.n in o.world.been)); assert.match(o.world.last.story.join(' '), /nobody was hurt/);
    const folk = people(o); o.band = Array.from({ length: 4 }, () => ({ kind: 'guards' })); for (const g of GOODS) o.goods[g] = 200; assert.equal(W.send(o, { to: [den.x, den.y], task: 'site', units: Array(4).fill('guards') }), null); assert.equal(o.band.length, 0); wait(o);
    assert.ok(den.n in o.world.been); assert.equal(o.band.length, 4, 'everybody is back in the yard'); assert.equal(people(o), folk);
  });
  await t.test('a saved world is checked, and an older city has none yet', () => {
    const c = city(); assert.ok(read(JSON.stringify(c))); W.wake(c); W.send(c, { to: free(c), task: 'post', units: [] }); assert.deepEqual(read(JSON.stringify(c)).world, c.world);
    for (const change of [(w) => { w.away[0].at = [999, 0]; }, (w) => { w.away[0].units = ['dragons']; }, (w) => { w.away[0].task = 'war'; }, (w) => { w.away[0].load = { gold: 5 }; }, (w) => { w.posts = [{ x: 1.5, y: 2, left: 0, has: {} }]; }, (w) => { w.posts = [{ x: 1, y: 2, left: 0, has: { castle: 0 } }]; }, (w) => { w.been = { x: 1 }; }, (w) => { w.away = 7; }]) { const o = structuredClone(c); change(o.world); assert.equal(read(JSON.stringify(o)), null, change.toString()); }
    pass(c, DAY); assert.ok(read(JSON.stringify(c)));
  });
  await t.test('a building says how far it reaches in the city', () => {
    const c = city(), near = reachOf(c, 'well', 54, 60); assert.equal(near.far, 12); assert.equal(near.homes, 3); assert.equal(reachOf(c, 'well', 5, 5).homes, 0); assert.equal(reachOf(c, 'smithy', 5, 5), null);
  });
});
