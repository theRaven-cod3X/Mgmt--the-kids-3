import test from 'node:test';
import assert from 'node:assert/strict';
import { isAdult } from '../public/gate.js';

const key = 'gol.profiles';
let tab = 0;
const open = async () => (await import(`../public/store.js?storage-test=${++tab}`)).store;
const adult = (store, name) => store.create(name, 'ok', 'human', '25-44');

// Scoped browser substitute. No filesystem, identity, network or browser settings required.
function device(t) {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const data = new Map(), writes = [], full = new Set();
  const storage = {
    getItem: (k) => data.get(k) ?? null,
    setItem(k, value) {
      writes.push(k);
      if (full.has(k)) throw new DOMException('Full', 'QuotaExceededError');
      data.set(k, value);
    },
  };
  const state = { blocked: false, data, writes, full, saved: () => JSON.parse(data.get(key) || '[]') };
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    get() {
      if (state.blocked) throw new DOMException('Blocked', 'SecurityError');
      return storage;
    },
  });
  t.after(() => descriptor ? Object.defineProperty(globalThis, 'localStorage', descriptor) : delete globalThis.localStorage);
  return state;
}

test('opening a current device or checking a youth answer never probes capacity with a write', async (t) => {
  const d = device(t);
  const a = await open();
  assert.equal(a.persistence(), 'saved');
  assert.throws(() => a.create('', 'young', 'human', null), /adult/);
  assert.deepEqual(d.writes, []);
  adult(a, 'Fern');
  d.writes.length = 0;
  const b = await open();
  assert.equal(b.current(), null);
  assert.equal(b.list().length, 1);
  assert.equal(b.save(), true);
  assert.deepEqual(d.writes, []);
});

test('a player saved as a senior carries on as an adult with everything they had', async (t) => {
  const d = device(t), a = await open(), old = adult(a, 'Fern');
  const records = d.saved();
  records[0] = { ...records[0], ageGroup: '65+', wins: 7 };
  records.push({ ...records[0], id: 'older', tag: 'older-tag', name: 'Moss', ageGroup: '45-64' });
  d.data.set(key, JSON.stringify(records));
  const b = await open();
  assert.deepEqual(d.saved(), records, 'nothing is rewritten, so an older release can still open them');
  assert.deepEqual(b.list().map(({ name, tag, wins }) => [name, tag, wins]), records.map(({ name, tag, wins }) => [name, tag, wins]));
  assert.ok(b.list().every(isAdult));
  assert.equal(d.saved()[0].id, old.id);
});

test('a blocked visit keeps the same player and preferences on recovery alongside other saved players', async (t) => {
  const d = device(t), a = await open(), first = adult(a, 'Fern');
  d.blocked = true;
  const b = await open(), changes = [];
  b.onPersistence(status => changes.push(status));
  assert.equal(b.persistence(), 'temporary');
  const second = adult(b, 'Cloud');
  b.setLanguage('sk'); b.setSlow(true); b.markCreditsSeen();
  assert.equal(b.language(), 'sk');
  assert.equal(b.slow(), true);
  assert.equal(b.creditsSeen(), true);
  assert.equal(b.save(), false);
  assert.equal(b.retrySave(), false);
  assert.deepEqual(changes, []);
  assert.equal(b.current(), second);
  assert.deepEqual(d.saved(), [first]);

  d.blocked = false;
  assert.equal(b.retrySave(), true);
  assert.deepEqual(changes, ['saved']);
  assert.equal(b.current(), second);
  const reload = await open();
  assert.equal(reload.current(), null);
  assert.deepEqual(reload.list(), [first, second]);
  assert.equal(reload.language(), 'sk');
  assert.equal(reload.slow(), true);
  assert.equal(reload.creditsSeen(), true);
});

test('a partial retry cannot claim success or undo a move to a new tab', async (t) => {
  const d = device(t), a = await open(), player = adult(a, 'Fern'), b = await open();
  const states = [];
  a.onPersistence(status => states.push(status));
  d.full.add(key); d.full.add('gol.theme');
  player.team = 'blue';
  assert.equal(a.save(), false);
  a.setTheme('night');
  assert.equal(a.theme(), 'night');
  assert.equal(a.retrySave(), false);
  assert.deepEqual(states, ['failed']);
  d.full.delete(key);
  const other = adult(b, 'Rain');
  assert.equal(a.retrySave(), false);
  assert.equal(a.persistence(), 'failed');
  assert.deepEqual(d.saved(), [player, other]);
  assert.equal(a.current(), player);
  d.full.clear();
  assert.equal(a.retrySave(), true);
  assert.deepEqual(states, ['failed', 'saved']);
  assert.equal((await open()).theme(), 'night');
});

test('corrupt profile storage remains untouched and in-memory progress survives recovery', async (t) => {
  const d = device(t);
  d.data.set(key, '{');
  const a = await open();
  assert.equal(a.persistence(), 'failed');
  const player = adult(a, 'Fern');
  for (const raw of ['{', '{}', 'null', '[null]', '[0]', '[[]]']) {
    d.data.set(key, raw);
    assert.equal(a.retrySave(), false);
    assert.equal(a.current(), player);
    assert.equal(d.data.get(key), raw);
  }
  assert.deepEqual(d.writes, []);
  d.data.delete(key);
  assert.equal(a.retrySave(), true);
  assert.equal(a.persistence(), 'saved');
  assert.deepEqual(d.saved(), [player]);
});

test('recovering from quota preserves pending additions and removals, never resurrecting a deleted profile', async (t) => {
  const d = device(t), a = await open(), first = adult(a, 'Fern'), second = adult(a, 'Stone');
  const b = await open();
  d.full.add(key);
  a.remove(first.id);
  const third = adult(a, 'Rain');
  assert.equal(a.persistence(), 'failed');
  assert.deepEqual(d.saved(), [first, second]);
  d.full.clear();
  b.remove(second.id);
  const fourth = adult(b, 'Wind');
  assert.equal(a.retrySave(), true);
  assert.equal(a.current(), third);
  assert.deepEqual(d.saved(), [fourth, third]);
});

test('retrying a stale save after another tab deletes the active player locks the tab', async (t) => {
  const d = device(t), a = await open(), player = adult(a, 'Fern'), b = await open();
  let locked = 0;
  a.onLock(() => locked++);
  d.full.add(key);
  player.team = 'blue';
  assert.equal(a.save(), false);
  d.full.clear();
  b.remove(player.id);
  assert.equal(a.retrySave(), false);
  assert.equal(locked, 1);
  assert.equal(a.current(), null);
  assert.deepEqual(d.saved(), []);
  assert.equal(a.retrySave(), true);
  assert.deepEqual(d.saved(), []);
});
