import assert from 'node:assert/strict';
import test from 'node:test';

const page = '../tools/dukat-chain/cmd/dukat-wallet/page/';
const { GOODS, build, fresh, pass, people, restore } = await import(page + 'city-rules.js');
const { FOLK, WISHES, answers, clash, decide, due, folkOf, here, live, menu, question, reply, settle, stir, tie, waiting } = await import(page + 'folk.js');

const DAY = 1440;
/** A city with room for many, where nobody goes hungry. */
function town(seed = 7, homes = 30) {
  const c = fresh(); c.best = 3; folkOf(c, seed);
  for (let i = 0; i < homes; i++) c.items.push({ id: c.next++, kind: 'home', x: 51 + (i % 10) * 3, y: 47 + Math.floor(i / 10) * 4, left: 0, mood: 70, people: 8, level: 2, up: 0, down: 0, larder: { grain: 50, bread: 50, fish: 50, cloth: 50, oil: 50, wine: 50, vases: 50 } });
  return c;
}
/** Only the people go on, hour by hour, and not what they eat. */
const hours = (c, n, each = () => {}) => { for (let i = 0; i < n; i++) { c.minutes += 60; stir(c); decide(c); each(c); } };
const first = (c) => { hours(c, 1); return here(c)[0]; };

test('ten people with every line they need, and none of them left unfilled', () => {
  assert.equal(FOLK.length, 10);
  for (const p of FOLK) {
    assert.ok(p.who.length <= 340, p.name);
    assert.deepEqual(Object.keys(p.lines).sort(), Object.keys(FOLK[0].lines).sort(), p.name);
    for (const [id, line] of Object.entries(p.lines)) {
      assert.ok(line.length <= 200, `${p.name} ${id}`);
      assert.equal(line.includes('{wish}'), ['ask', 'remind', 'speak'].includes(id), `${p.name} ${id}`);
      assert.equal(line.includes('{other}'), ['friend', 'quarrel', 'peace', 'speak'].includes(id), `${p.name} ${id}`);
    }
    assert.ok(p.wishes.every((w) => WISHES[w])); assert.ok(GOODS.includes(p.gift[0]) && p.gift[1] <= 20);
  }
});

test('they move in as the city grows, the same city has the same life, and another seed another one', () => {
  const life = (seed) => { const c = fresh(); folkOf(c, seed); for (const [x, y] of [[54, 44], [54, 47], [51, 47]]) build(c, 'home', x, y); live(c, 3 * DAY); return c; };
  assert.deepEqual(life(3), life(3));
  assert.ok(here(life(3)).length >= 1);
  const cut = fresh(), once = fresh(); for (const c of [cut, once]) folkOf(c, 3);
  live(once, 2 * DAY); for (let i = 0; i < 2 * DAY / 5; i++) live(cut, 5);
  assert.deepEqual(cut, once);
  const names = (seed) => { const c = town(seed); hours(c, 200); return c.folk.log.map((l) => l.text).join(); };
  assert.notEqual(names(1), names(2));
  const c = town(); hours(c, 200); assert.equal(here(c).length, 10); assert.equal(new Set(here(c).map((p) => p.home)).size, 10);
});

test('every menu is fair, fits the door of the model, and every sentence is whole', () => {
  const did = new Set();
  for (let seed = 1; seed < 9; seed++) {
    const c = town(seed);
    for (let i = 0; i < 24 * 60; i++) {
      c.minutes += 60; stir(c);
      if (i % 700 === 600) for (const h of c.items) if (h.kind === 'home') h.mood = 30;
      if (i % 700 === 0) for (const h of c.items) if (h.kind === 'home') h.mood = 80;
      const p = due(c); if (!p) continue;
      const moves = menu(c, p), q = question(c, p, moves);
      assert.ok(moves.length >= 1 && moves.length <= 3); assert.equal(new Set(moves.map((m) => m.id)).size, moves.length);
      assert.ok(q.who.length <= 400, q.who); assert.ok(q.says.length <= 3 && q.says.every((t) => t.length <= 200 && !t.includes('{'))); assert.ok(q.remembers.length <= 10 && q.remembers.every((t) => t.length <= 160));
      for (const m of moves) { assert.match(m.id, /^[a-z0-9-]+$/); assert.ok(m.does.length <= 160); assert.doesNotMatch(m.line + m.does, /undefined|\{|\}/); assert.doesNotMatch(m.line, /[.!?] [a-z]/); did.add(m.id); }
      decide(c);
      for (const o of waiting(c)) { const a = answers(o); reply(c, o, a[(seed + i) % a.length].id); assert.equal(answers(o).length, 0); assert.ok(o.now.end); }
    }
  }
  for (const id of ['ask', 'remind', 'party', 'friend', 'quarrel', 'peace', 'speak', 'cross', 'leave', 'back', 'stroll']) assert.ok(did.has(id), id);
});

test('a wish that comes true makes them glad, more so when it was promised, and they bring a gift or friends', () => {
  const gain = (promise) => {
    const c = town(), p = first(c);
    settle(c, p, { id: 'ask', line: 'A bakery!', wish: 'bakery' });
    if (promise) reply(c, p, 'yes');
    const was = p.heart;
    c.items.push({ id: c.next++, kind: 'bakery', x: 20, y: 60, left: 0 });
    c.folk.next = c.minutes + 60; hours(c, 1);
    assert.ok(['thank', 'invite'].includes(p.now.id), p.now.id); assert.equal(p.wish, null);
    return p.heart - was;
  };
  assert.equal(gain(false), 1); assert.equal(gain(true), 2);
});

test('nobody is punished for silence, and only unhappy people leave; asking may keep them', () => {
  const c = town(), p = first(c), heart = p.heart;
  settle(c, p, { id: 'ask', line: '', wish: 'temple' }); c.folk.next = 1e9;
  hours(c, 24 * 9); assert.ok(p.heart >= heart); assert.equal(p.wish, null, 'gives the wish up'); assert.equal(answers(p).length, 0);
  assert.ok(!menu(c, p).some((m) => m.id === 'leave'));
  p.heart = 1; assert.ok(menu(c, p).some((m) => m.id === 'leave'));
  p.kept = 1; settle(c, p, { id: 'leave', line: '' }); reply(c, p, 'stay'); hours(c, 24); assert.ok(here(c).includes(p));
  settle(c, p, { id: 'leave', line: '' }); reply(c, p, 'go'); hours(c, 24); assert.ok(!here(c).includes(p));
});

test('friends and rivals: some clash, and the player can take sides or ask for peace', () => {
  const c = town(); hours(c, 200);
  const all = here(c), pairs = all.flatMap((a, i) => all.slice(i + 1).map((b) => clash(c, a, b)));
  assert.ok(pairs.includes(true) && pairs.includes(false));
  const [a, b] = all; c.folk.ties = {}; a.heart = b.heart = 3;
  settle(c, a, { id: 'quarrel', line: '', other: b.id }); assert.equal(tie(c, b, a), -1);
  reply(c, a, 'right'); assert.equal(a.heart, 4); assert.equal(b.heart, 2);
});

test('a model may pick from the menu and find words, and nothing else', () => {
  const c = town(); hours(c, 30);
  const turn = () => { while (!due(c)) { c.minutes += 60; stir(c); } return due(c); };
  let p = turn(); const move = menu(c, p).at(-1);
  decide(c, move, 'My own words.'); assert.equal(p.now.id, move.id); assert.equal(p.now.words, 'My own words.'); assert.equal(p.now.own, true);
  p = turn(); decide(c, { id: 'crown', does: 'Become the ruler.' }, 'All mine!'); assert.notEqual(p.now.id, 'crown'); assert.equal(p.now.own, false);
  assert.ok(!p.facts.concat(c.folk.log.map((l) => l.text)).some((t) => /My own words|All mine/.test(t)), 'the words of a model are not remembered as facts');
});

test('a saved city keeps its people, an older save has none yet, and a broken one begins anew', () => {
  const c = town(); hours(c, 100);
  const again = restore(JSON.stringify(c)); folkOf(again); assert.deepEqual(again, JSON.parse(JSON.stringify(c)));
  const old = restore(JSON.stringify(fresh())); assert.equal(old.folk, undefined); live(old, DAY); assert.ok(here(old).length);
  for (const folk of [7, { all: [{ id: 'zeus' }] }, { ...c.folk, seed: 'x' }, { ...c.folk, all: [{ ...c.folk.all[0], wish: { id: 'coins' } }] }]) assert.equal(folkOf({ ...c, folk }).all.length, 0);
  assert.ok(people(c)); pass(c, 5);
});
