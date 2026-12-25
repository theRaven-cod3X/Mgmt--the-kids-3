import assert from 'node:assert/strict';
import test from 'node:test';

const page = '../tools/dukat-chain/cmd/dukat-wallet/page/';
const T = await import(page + 'towns.js');
const O = await import(page + 'outside.js');
const { WILD } = await import(page + 'wild.js');
const { CASES, ROLES } = await import(page + 'roles.js');

const meadow = () => [3, 120], gate = { x: 2944, y: 3456 };
const at = (a) => [Math.floor(a.x), Math.floor(a.y)];
const towns = Array.from({ length: 24 }, (_, n) => T.town({ x: gate.x + n * 640, y: gate.y }, n, 74, meadow));

test('the sea of the page stands as high as the chain says', () => {
  assert.deepEqual([0, 14, 28, 42, 56, 70, 99].map(T.seaAt), [74, 102, 122, 142, 164, 186, 186]);
  assert.equal(T.seaAt(7), 88); assert.equal(T.seaAt(-3), 74);
  for (let t = 1; t < 71; t++) assert.ok(T.seaAt(t) >= T.seaAt(t - 1));
  assert.equal(T.stepOf(1, 60, 74), 0); assert.equal(T.stepOf(2, 78, 74), 1);
  assert.ok(T.stepOf(3, 82, 74) > 1); assert.ok(T.stepOf(7, 220, 74) > T.stepOf(4, 120, 74));
});

test('a town has a temple, a market, homes and a gate, and nothing stands on a street or on another house', () => {
  for (const t of towns) {
    const kinds = t.items.map((i) => i.kind), used = new Set();
    for (const k of ['temple', 'market', 'well', 'gate']) assert.equal(kinds.filter((o) => o === k).length, 1, `${t.n} ${k}`);
    assert.ok(t.homes >= 6 && t.homes <= 14); assert.equal(kinds.filter((k) => k === 'home').length, t.homes);
    assert.ok(t.pairs >= 1 && t.pairs <= 4);
    for (const i of t.items) for (let y = i.y; y < i.y + i.wide; y++) for (let x = i.x; x < i.x + i.wide; x++) {
      const k = `${x},${y}`; assert.ok(!used.has(k), `${t.n}: two houses on ${k}`); used.add(k);
      assert.ok(T.inTown(t, x, y), `${i.kind} outside`); assert.equal(T.houseAt([t], x, y), i);
      if (i.kind !== 'gate') assert.ok(!t.paved.has(k), `${t.n}: ${i.kind} on the street at ${x - t.x},${y - t.y}`);
    }
    assert.ok(!T.houseAt([t], t.x, t.y), 'a trip begins in the open');
  }
  assert.deepEqual(towns[3], T.town({ x: gate.x + 3 * 640, y: gate.y }, 3, 74, meadow), 'the same town every time');
});

test('no town stands in the water or on land that is not known yet', () => {
  const shore = (x) => (x > gate.x + 6 ? [1, 60] : [3, 120]), t = T.town(gate, 0, 74, shore);
  for (const i of t.items) assert.ok(i.x + i.wide <= gate.x + 7, i.kind);
  assert.ok(!t.items.some((i) => i.kind === 'gate'));
  assert.equal(T.town(gate, 0, 74, () => null), null);
  assert.equal(T.town(gate, 0, 74, (x) => (x > gate.x + 12 ? null : [3, 120])), null);
});

test('the ground is flat in a town and rises by one step a square around it', () => {
  const [t] = towns, far = (x) => T.levelled([t], x, t.y, 30);
  assert.equal(far(t.x), t.step); assert.equal(far(t.x + 19), t.step);
  for (let x = t.x + 19; x < t.x + 42; x++) assert.ok(Math.abs(far(x + 1) - far(x)) <= 1);
  assert.equal(far(t.x + 80), 30); assert.equal(T.levelled([t], t.x, t.y, 0), 0, 'water stays water');
});

test('a figure walks around houses, never through them, and never stays inside one', () => {
  for (const t of towns.slice(0, 6)) for (let y = t.y - 20; y < t.y + 16; y++) for (let x = t.x - 19; x < t.x + 21; x++) for (const w of [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]]) {
    const [dx, dy] = T.past([t], x, y, w), from = T.houseAt([t], x, y), to = T.houseAt([t], x + dx, y + dy);
    if (!from) assert.equal(to, null); else assert.ok(to === null || to === from);
    assert.ok((dx === 0 || dx === w[0]) && (dy === 0 || dy === w[1]));
    if (!T.houseAt([t], x + w[0], y + w[1])) assert.deepEqual([dx, dy], w);
  }
});

test('people and strays keep to the streets, move without a jump, and there are as many dogs as cats', () => {
  for (const t of towns.slice(0, 8)) {
    let before = null;
    for (let s = 0; s < 120; s += 0.25) {
      const pets = T.pets(t, s), all = [...T.people(t, s), ...pets];
      assert.deepEqual(pets.map((a) => a.kind), Array.from({ length: t.pairs }, () => ['dog', 'cat']).flat());
      for (const [i, a] of all.entries()) {
        assert.ok(!T.houseAt([t], ...at(a)) || T.houseAt([t], ...at(a)).kind === 'gate', `${t.n} ${at(a)}`);
        if (before && i < all.length - pets.length) assert.ok(Math.hypot(a.x - before[i].x, a.y - before[i].y) < 1.6, 'no jump');
      }
      before = all;
    }
  }
});

test('what is kept in the browser is read strictly', () => {
  const empty = O.readLife(null);
  assert.deepEqual(empty, { role: null, towns: [], caught: 0, judged: 0, hands: 0, thief: {}, court: {} });
  for (const text of ['', '{', '[]', '7', 'null', '{"role":"constructor","towns":"x","caught":-1,"thief":[1],"court":{"__proto__":3,"a":1}}']) assert.deepEqual(O.readLife(text), empty, text);
  const life = O.readLife('{"role":"judge","towns":["0,1","0,1","<b>"],"caught":2,"court":{"0,1":20000,"0,2":"x"}}');
  assert.deepEqual([life.role, life.towns, life.caught, life.court], ['judge', ['0,1'], 2, { '0,1': 20000 }]);
  assert.deepEqual(O.readLife(JSON.stringify(life)), life);
});

test('each role has tasks that can be done, and a title when all are done', () => {
  assert.deepEqual(Object.keys(O.TASKS).sort(), Object.keys(ROLES).sort());
  const none = { life: O.readLife(null), lands: 0, built: 0, won: 0, riddles: 0, sailed: 0 };
  const all = { life: { ...none.life, towns: ['0,1', '0,2', '0,3'], caught: 3, judged: 5, hands: 2 }, lands: 1, built: 3, won: 3, riddles: 1, sailed: 1 };
  for (const role of Object.keys(ROLES)) { assert.equal(O.titled(role, none), null); assert.equal(O.titled(role, all), ROLES[role].title); }
});

test('a catcher finds a thief in every town once a day, and others only in some', () => {
  const life = O.readLife('{"role":"catcher"}'), some = O.readLife(null);
  assert.ok(towns.every((t) => O.steals(life, 0, t, 20812)));
  O.gotFish(life, 0, towns[1], 20812);
  assert.equal(O.steals(life, 0, towns[1], 20812), false); assert.equal(O.steals(life, 0, towns[1], 20813), true); assert.equal(life.caught, 1);
  const n = towns.filter((t) => O.steals(some, 0, t, 20812)).length; assert.ok(n > 3 && n < 21, String(n));
});

test('a quarrel waits for a judge only, once a day in a town, and every answer ends well', () => {
  const life = O.readLife('{"role":"judge"}'), seen = new Set();
  assert.equal(O.quarrelIn(O.readLife(null), 0, towns[0], 20812), null);
  for (let day = 20800; day < 20830; day++) for (const t of towns) {
    const q = O.quarrelIn(life, 0, t, day); seen.add(q.n);
    assert.notEqual(q.a, q.b); assert.deepEqual(q.say.map((s) => s.at).sort(), [0, 1, 2]);
    for (const s of [q.about, ...q.says, ...q.say.flatMap((w) => [w.text, w.end])]) assert.doesNotMatch(s, /[{}]|undefined/);
  }
  assert.equal(seen.size, CASES.length);
  const way = O.quarrelIn(life, 0, towns[0], 20812).say[1];
  assert.ok(O.decide(life, 0, towns[0], 20812, way.at).startsWith(way.end));
  assert.equal(O.decide(life, 0, towns[0], 20812, way.at), null, 'a second press decides nothing');
  assert.equal(life.judged, 1); assert.equal(life.hands, way.hands ? 1 : 0);
});

test('a town is counted once', () => {
  const life = O.readLife(null);
  assert.equal(O.visited(life, 0, towns[2]), true); assert.equal(O.visited(life, 0, towns[2]), false); assert.equal(O.visited(life, 4, towns[2]), true);
  assert.deepEqual(life.towns, ['0,2', '4,2']);
});

test('every creature of the world has a model that is neither empty nor too large', () => {
  for (const [name, make] of Object.entries(WILD)) { const m = make(); assert.ok(m.cubes.some(Boolean), name); assert.ok(m.wide <= 40 && m.deep <= 40 && m.high <= 48, `${name} ${m.wide} ${m.deep} ${m.high}`); }
});
