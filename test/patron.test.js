import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { PATRONS } from '../tools/dukat-chain/cmd/dukat-wallet/page/names.js';
import { afterTrip, answers, chapter, GODS, firstMeeting, movesOf, newTalk, pick, question, reply, speak, WISHES } from '../tools/dukat-chain/cmd/dukat-wallet/page/patron.js';
import { chance, nothingYet } from '../tools/dukat-chain/cmd/dukat-wallet/page/today.js';

const trip = (more = {}, did = {}) => ({ fell: false, conquered: false, beasts: [], animals: [], did: { ...nothingYet(), ...did }, ...more });
const aims = [{ id: 'lair0', words: 'the lair of the Vlkolak' }, { id: 'hind', words: 'where the deer with golden antlers grazes now' }];
const fulfils = { foes: ['harpy'], beaten: 3, wood: 6, stone: 4, animals: 1, camps: 1, temples: [5], far: 2, stars: 1, hurt: 0, hind: true, riddle: true };

test('the gods are those of the chain, in its order', () => {
  const chain = readFileSync(new URL('../tools/dukat-chain/realm/labour.go', import.meta.url), 'utf8');
  assert.deepEqual(GODS.map((g) => g.art), [...chain.matchAll(/^\t\w+ - 1: +\{"(\w+)"/gm)].map((m) => m[1]));
  assert.deepEqual(GODS.map((g) => g.name), PATRONS);
  const wallet = readFileSync(new URL('../tools/dukat-chain/cmd/dukat-wallet/names.go', import.meta.url), 'utf8');
  assert.deepEqual(JSON.parse('[' + wallet.match(/patronNames = .*?\{(.*)\}/)[1] + ']'), PATRONS, 'the words to sign name the same gods');
  for (const god of GODS) {
    assert.equal(god.tales.length, 4);
    assert.deepEqual(Object.keys(god.lines), Object.keys(GODS[0].lines), god.name);
    for (const id of god.wishes) assert.ok(WISHES[id], id);
  }
  for (const [id, [, done]] of Object.entries(WISHES)) {
    assert.ok(!done(nothingYet()), id);
    assert.ok(done(fulfils), id);
  }
});

test('a promise is kept on a trip that ends at home, and a fall or a quiet walk leaves it open', () => {
  const god = GODS[7];
  let s = firstMeeting(newTalk());
  s = speak(s, movesOf(s, god, [], 'a').find((m) => m.wish), '');
  assert.deepEqual(answers(s).map((a) => a.id), ['yes', 'no']);
  s = reply(s, 'yes', god);
  assert.ok(s.wish);
  assert.deepEqual(reply(s, 'no', god), s); // one answer each time
  const quiet = afterTrip(s, trip()), fell = afterTrip(s, trip({ fell: true }, fulfils)), home = afterTrip(s, trip({}, fulfils));
  assert.equal(quiet.trust, s.trust); // nobody is punished for taking their time
  assert.ok(quiet.wish && fell.wish && !home.wish);
  assert.equal(home.trust, s.trust + 2);
  assert.ok(movesOf(home, god, [], 'a').some((m) => m.id === 'thank'));
  assert.match(chapter(home, god), /^You kept your word to Leší: to /);
});

test('two hundred trips with each god: always a fair choice, small enough for the model, and stories that differ', () => {
  for (const god of GODS) {
    const told = new Set();
    for (const player of ['a', 'b', 'c', 'd']) {
      let s = firstMeeting(newTalk()), story = '';
      for (let n = 1; n <= 50; n++) {
        const moves = movesOf(s, god, aims, player), ask = question(s, god, moves);
        assert.deepEqual(movesOf(s, god, aims, player), moves); // the same after a reload
        assert.ok(moves.length >= 2 && moves.length <= 6, god.name + ' ' + moves.length);
        assert.equal(new Set(moves.map((m) => m.id)).size, moves.length);
        assert.ok(ask.who.length <= 400, god.name + ' ' + ask.who.length);
        assert.ok(ask.remembers.length <= 10 && ask.remembers.every((f) => f && f.length <= 160));
        assert.ok(ask.moves.length <= 3 && ask.says.length > 0 && ask.says.every((t) => t.length <= 200 && !t.includes('{')));
        for (const m of ask.moves) assert.ok(/^[a-z0-9-]+$/.test(m.id) && m.does.length <= 160 && !/undefined|\{/.test(m.does), m.does);
        for (const m of moves) assert.ok(m.line && !/undefined|\{/.test(m.line), m.line);
        s = speak(s, pick(s, moves, player), n % 2 ? 'Words of the model.' : '');
        assert.equal(s.now.own, n % 2 === 1);
        story += s.now.id + ' ';
        const can = answers(s);
        s = reply(s, can[chance(player, n) % can.length].id, god);
        assert.ok(s.now.end && !answers(s).length);
        assert.ok(s.trust >= -2 && s.trust <= 6);
        const luck = chance(player, n, 'trip');
        s = afterTrip(s, trip({ fell: luck % 4 === 0, beasts: luck % 7 ? [] : ['Vlkolak', 'Drak with nine heads'], animals: luck % 3 ? [] : ['Owl', 'Hare'] }, luck % 5 ? { beaten: luck % 4 } : fulfils));
      }
      assert.equal(s.tales, 4, god.name);
      told.add(story);
    }
    assert.equal(told.size, 4);
  }
});

test('a trip that ends while the god still thinks counts as a new scene', () => {
  let s = firstMeeting(newTalk());
  s = speak(s, pick(s, movesOf(s, GODS[0], [], 'a'), 'a'));
  const one = afterTrip(s, trip()), two = afterTrip(one, trip());
  assert.notEqual(one.waits.id, two.waits.id);
});
