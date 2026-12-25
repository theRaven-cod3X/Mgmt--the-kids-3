// The player's own figure in the city: free looks, honest saves, and a way through the streets.
import test from 'node:test';
import assert from 'node:assert/strict';
const load = (name) => import('../tools/dukat-chain/cmd/dukat-wallet/page/' + name);

test('Every look can be drawn, is free, and a spoiled save becomes the free figure', async () => {
  const { LOOKS, plain, readLook, anyLook, faceOf, mayor } = await load('mayor.js');
  assert.deepEqual(readLook(null), plain());
  for (const bad of ['', '{', '[]', '5', '{"skin":99,"hair":-1,"coat":"red","head":1.5}', '{"__proto__":{"skin":2}}']) assert.deepEqual(readLook(bad), plain(), bad);
  assert.deepEqual(readLook('{"skin":2,"strength":9}'), { ...plain(), skin: 2 }, 'and nothing else gets in');
  for (const [k, { all }] of Object.entries(LOOKS)) all.forEach((one, n) => {
    assert.equal(one.length, 2, 'a name and a look, no price and no strength');
    const look = { ...plain(), [k]: n }, m = mayor(look);
    assert.ok(Math.max(...m.tops()) >= 15);
    assert.match(faceOf(look).slice(0, 3).join(), /^#\w{6},#\w{6},#\w{6}$/);
  });
  const look = anyLook(() => 0.999);
  assert.deepEqual(readLook(JSON.stringify(look)), look);
});

test('The figure finds its way, faster on roads, and stops at walls and closed gates', async () => {
  const { fresh, build, what, wide } = await load('city-rules.js');
  const { free, route, doorstep, step, beside } = await load('mayor.js');
  const c = fresh(), door = doorstep(c);
  assert.ok(free(c, Math.floor(door.x), Math.floor(door.y)));
  const home = c.items.find((i) => i.kind === 'home');
  const path = route(c, door, home.x, home.y), end = path.at(-1) || [Math.floor(door.x), Math.floor(door.y)];
  assert.ok(path.every(([x, y]) => free(c, x, y)));
  assert.equal(beside(c, { x: end[0] + 0.5, y: end[1] + 0.5, way: [0, 1] }, home.id).id, home.id, 'it ends beside the home');
  const front = route(c, door, home.x, home.y, (x, y) => y >= home.y + 3).at(-1);
  assert.ok(front[1] >= home.y + 3, 'and before it, if there is room');
  assert.equal(route(c, door, 95, 95), null, 'nobody walks on the sea');
  const road = route(c, { x: 50.5, y: 41.5 }, 50, 54);
  assert.ok(road.every(([x]) => x === 50) && road.length === 13, 'along the road');
  // A gate tower across the road, with a wall on both sides, is the only way.
  const put = (kind, x, y) => { for (const g in c.goods) c.goods[g] = 300; assert.equal(build(c, kind, x, y), null, `${kind} ${x},${y}`); const i = c.items.at(-1); i.left = 0; return i; };
  c.best = 2;
  for (let y = 55; y < 70; y++) put('road', 50, y);
  const tower = put('tower', 49, 60);
  assert.ok(route(c, { x: 50.5, y: 58.5 }, 50, 66).some(([x, y]) => what(c, x, y) === tower), 'through the open gate');
  tower.shut = true;
  assert.ok(!route(c, { x: 50.5, y: 58.5 }, 50, 66).some(([x, y]) => what(c, x, y) === tower), 'and around the closed one');
  assert.equal(step(c, { x: 50.5, y: 59.5 }, 0, 1), null);
  assert.deepEqual(step(c, { x: 50.5, y: 59.5 }, 0.2, 0.9), { x: 50.7, y: 59.5 }, 'it slides along');
  assert.equal(wide('tower'), 3);
});

test('Everybody has something to say, and a walk changes nothing in the city', async () => {
  const { fresh, KINDS } = await load('city-rules.js');
  const { greeting } = await load('mayor.js');
  const c = fresh(), before = JSON.stringify(c), home = c.items.find((i) => i.kind === 'home');
  assert.ok(greeting(c, home).said);
  assert.deepEqual(greeting(c, home), greeting(c, home), 'the same all day');
  for (const [kind, k] of Object.entries(KINDS)) if (!k.line && kind !== 'home') assert.ok(greeting(c, { id: 9, kind, x: 5, y: 5, left: 0 }).text, kind);
  for (const more of [{ mood: 5 }, { people: 0 }, { left: 5 }]) assert.ok(greeting(c, { ...home, ...more }).text);
  assert.ok(greeting({ ...c, minutes: 23 * 60 }, home).text && greeting({ ...c, party: 100 }, home).text);
  assert.equal(JSON.stringify(c), before);
});
