// Separate module instances share only the storage a browser would share between tabs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomInt } from 'node:crypto';
import { makePin } from '../public/security.js';

let tab = 0;
const open = async () => (await import(`../public/store.js?tab=${++tab}`)).store;
const adult = (store, name) => store.create(name, 'ok', 'human', '25-44');
const digits = () => String(randomInt(1000, 10000));

function device(t) {
  const data = new Map(), events = new EventTarget();
  const localStorage = { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) };
  for (const [key, value] of Object.entries({ localStorage, addEventListener: events.addEventListener.bind(events) })) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() => original ? Object.defineProperty(globalThis, key, original) : delete globalThis[key]);
  }
  return {
    notify: (key = 'gol.profiles') => events.dispatchEvent(Object.assign(new Event('storage'), { key })),
    list: () => JSON.parse(data.get('gol.profiles') ?? '[]'),
    data,
  };
}

test('stale saves, additions and removals preserve other players before a storage event arrives', async (t) => {
  const { list, data } = device(t);
  const a = await open(), first = adult(a, 'Fern');
  const b = await open();
  assert.equal(b.current(), null);
  const copy = b.list()[0];
  const second = adult(b, 'Cloud');
  copy.team = 'red';
  b.save();
  first.walletSkipped = true;
  a.save();
  assert.equal(a.current(), first);
  assert.equal(first.team, 'red');
  assert.equal(list()[0].walletSkipped, true);
  const third = adult(a, 'Stone');
  second.team = 'green';
  b.save();
  assert.deepEqual(list().map((p) => p.id), [first.id, second.id, third.id]);
  assert.equal(b.current(), second);
  assert.equal(b.list()[0], copy);
  assert.equal(copy.walletSkipped, true);

  a.remove(second.id);
  second.team = 'blue';
  b.save();
  assert.equal(b.current(), null);
  assert.equal(b.signIn(second.id), null);
  assert.deepEqual(list().map((p) => p.id), [first.id, third.id]);
  assert.deepEqual([...data.keys()], ['gol.profiles']);
});

test('remote deletion, PIN replacement and clearing storage lock only the affected tabs', async (t) => {
  const { notify, data } = device(t);
  const a = await open(), first = adult(a, 'Fern'), second = adult(a, 'Cloud');
  const b = await open(), copy = b.signIn(first.id);
  let locked = 0;
  b.onLock(() => locked++);
  second.team = 'blue';
  a.save(); notify();
  assert.equal(b.current(), copy);
  assert.equal(locked, 0);
  first.pin = await makePin(digits());
  a.save(); notify();
  assert.equal(b.current(), null);
  assert.equal(locked, 1);
  assert.ok(!b.list().includes(copy));
  assert.equal(b.signIn(first.id, copy), null);
  assert.equal(b.current(), null);
  b.signIn(first.id);
  a.remove(first.id); notify();
  assert.equal(b.current(), null);
  assert.equal(locked, 2);
  assert.equal(a.current(), second);
  b.signIn(second.id);
  data.clear(); notify(null);
  assert.equal(locked, 3);
  b.save();
  assert.equal(data.size, 0);
});

test('failed PIN attempts accumulate across tabs and stale saves cannot erase a lockout', async (t) => {
  const { list } = device(t);
  const a = await open(), first = adult(a, 'Fern');
  const correct = digits(), wrong = String(Number(correct) + 1).slice(-4);
  first.pin = await makePin(correct);
  a.save();
  const b = await open(), copy = b.list()[0];
  for (let n = 0; n < 5; n++) {
    const result = await (n % 2 ? b.checkPin(copy, wrong) : a.checkPin(first, wrong));
    assert.equal(result.ok, false);
    assert.equal(list()[0].pinLock.fails, n + 1);
  }
  copy.team = 'blue';
  b.save();
  assert.equal(list()[0].pinLock.fails, 5);
  assert.ok((await b.checkPin(copy, correct)).lockedFor > 0);
  assert.equal(b.current(), null);
});

test('a pending PIN check fails closed if another tab locks or removes that player', async (t) => {
  const { list } = device(t);
  const a = await open(), first = adult(a, 'Fern'), correct = digits();
  first.pin = await makePin(correct);
  a.save();
  const b = await open(), copy = b.list()[0];
  const pending = b.checkPin(copy, correct);
  first.pinLock = { fails: 5, until: Date.now() + 60_000 };
  a.save();
  assert.equal((await pending).ok, false);
  assert.deepEqual(list()[0].pinLock, first.pinLock);
  first.pinLock = { fails: 0, until: 0 };
  a.save();
  const next = b.checkPin(copy, correct);
  a.remove(first.id);
  assert.equal((await next).ok, false);
  assert.deepEqual(list(), []);
});

test('a late update from the preceding tab does not swallow the fifth wrong PIN', async (t) => {
  const { list } = device(t);
  const a = await open(), first = adult(a, 'Fern'), correct = digits();
  first.pin = await makePin(correct);
  a.save();
  const b = await open(), copy = b.list()[0];
  const pending = b.checkPin(copy, String(Number(correct) + 1).slice(-4));
  first.pinLock = { fails: 4, until: 0 };
  a.save();
  assert.ok((await pending).lockedFor > 0);
  assert.equal(list()[0].pinLock.fails, 5);
});

test('a visit can still use its own in-memory player when browser storage and locks are blocked', async (t) => {
  const { data } = device(t);
  const blocked = () => { throw new DOMException('blocked', 'SecurityError'); };
  localStorage.getItem = blocked;
  Object.defineProperty(globalThis, 'window', { configurable: true, value: { navigator: { locks: { request: blocked } } } });
  t.after(() => { delete globalThis.window; });
  const store = await open(), player = adult(store, 'Fern'), correct = digits();
  player.pin = await makePin(correct);
  store.save();
  assert.equal((await store.checkPin(player, correct)).ok, true);
  assert.equal(store.current(), player);
  assert.equal(data.size, 0);
});

test('a provider, session or player number change locks an open profile in another tab', async (t) => {
  const { notify } = device(t);
  const a = await open(), first = adult(a, 'Fern');
  const b = await open();
  let locked = 0;
  b.onLock(() => locked++);
  for (const patch of [{ session: 'sample' }, { userId: '1_123456' }, { tag: 'b'.repeat(16) }, { session: null }]) {
    const old = b.signIn(first.id);
    Object.assign(first, patch);
    a.save(); notify();
    assert.equal(b.current(), null);
    assert.equal(b.signIn(first.id, old), null);
  }
  assert.equal(locked, 4);
});
