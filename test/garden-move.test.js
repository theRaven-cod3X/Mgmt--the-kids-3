// The garden's move from malign.me to malign.tech/garden/: kept worlds and named planets cross once, and nothing is lost.
import test from 'node:test';
import assert from 'node:assert/strict';
import { PARCEL, keptWorlds, keepWorld, packParcel, parcelArrived, unpackParcel, planetShelf } from '../playground/garden-saves.js';
import { onArrival } from '../playground/garden-move.js';
import { onward } from '../playground/garden-moved.js';
import { isGarden, siteView, stopPath, destination, sameBook } from '../playground/navigation.js';
import { fromPaper, newWorld, toPaper } from '../playground/world.js';
import { ANIMALS } from '../playground/animals.js';

const KEYS = ANIMALS.map((a) => a.key);
const isWorld = (/** @type {unknown} */ paper) => !!fromPaper(paper, KEYS);
const paper = (/** @type {number} */ i) => toPaper(newWorld([KEYS[i % KEYS.length]]));

/** Two browsers' shelves, one for each site. @param {(at: (site: 'me' | 'tech') => Map<string, string>) => void} run */
function sites(run) {
  const before = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const shelves = { me: new Map(), tech: new Map() };
  let now = shelves.me;
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: (/** @type {string} */ k) => now.get(k) ?? null, setItem: (/** @type {string} */ k, /** @type {string} */ v) => { now.set(k, String(v)); }, removeItem: (/** @type {string} */ k) => { now.delete(k); } } });
  try { run((site) => (now = shelves[site])); }
  finally { if (before) Object.defineProperty(globalThis, 'localStorage', before); else Reflect.deleteProperty(globalThis, 'localStorage'); }
}
/** Follows the pages' own redirects until the garden opens. @param {(site: 'me' | 'tech') => Map<string, string>} at @param {string} start */
function travel(at, start) {
  let url = new URL(start), looked = false;
  for (let hops = 0; hops < 30; hops++) {
    if (url.hostname === 'malign.me') { at('me'); url = new URL(onward(url.hash, { arrived: parcelArrived, pack: packParcel })); continue; }
    at('tech');
    assert.equal(url.origin + url.pathname, 'https://malign.tech/garden/');
    const next = onArrival({ hash: url.hash, looked, take: (hash) => unpackParcel(hash, isWorld) });
    looked = true;
    if (!next.go) return { hash: next.hash, hops };
    url = new URL(next.go);
  }
  assert.fail('the trip never ends');
}

test('kept worlds and named planets cross once, keep their order, and leave the old site empty', () => sites((at) => {
  at('me');
  for (let i = 0; i < 6; i++) assert.ok(keepWorld(null, paper(i)));
  const ids = keptWorlds().map((w) => w.id);
  assert.equal(travel(at, 'https://malign.me/#games-title').hash, '#games-title', 'and the visitor still gets where they were going');
  assert.deepEqual(at('tech') && keptWorlds().map((w) => w.id), ids);
  assert.deepEqual(at('me') && keptWorlds(), []);
  assert.deepEqual([...at('me').keys()], [], 'nothing of the trip is left behind');
  assert.deepEqual(travel(at, 'https://malign.me/#garden'), { hash: '', hops: 1 }, 'the next visit goes straight on');
}));

test('a garden opened first at its new address looks back once, and a full shelf travels in several parcels', () => sites((at) => {
  at('me');
  const big = 'x'.repeat(PARCEL * 0.7);
  localStorage.setItem('pip.garden.worlds', JSON.stringify(['aaaaaaaa', 'bbbbbbbb', 'cccccccc'].map((id) => ({ id, paper: { ...paper(1), extra: big } }))));
  const trip = travel(at, 'https://malign.tech/garden/#game-mail');
  assert.equal(trip.hash, '#game-mail');
  assert.ok(trip.hops > 5, 'one world at a time');
  assert.deepEqual(at('tech') && keptWorlds().map((w) => w.id), ['aaaaaaaa', 'bbbbbbbb', 'cccccccc']);
  assert.equal(onArrival({ hash: '#games', looked: false, take: () => '', language: 'de' }).go, 'https://malign.me/de/#games');
  assert.equal(onward('#games', { arrived: () => null, pack: () => '' }, 'de'), 'https://malign.tech/de/garden/#worlds-none~games');
  // malign.me itself shows the author, the muses and the profiles; the garden's own question says that it is the garden's.
  const empty = { arrived: () => null, pack: () => '' };
  assert.equal(onward('', empty), 'https://malign.me/makers/people.html');
  assert.equal(onward('', empty, 'de'), 'https://malign.me/de/makers/people.html');
  assert.equal(onward('', { ...empty, pack: () => '#worlds-a~b' }), 'https://malign.tech/garden/#worlds-a~b', 'a kept world is never left behind');
  assert.equal(onward('#landed-0', empty), 'https://malign.tech/garden/#worlds-none~landed-0', 'a flight to the garden lands there');
  assert.equal(onArrival({ hash: '', looked: false, take: () => '' }).go, 'https://malign.me/#garden');
  assert.equal(onArrival({ hash: '#games', looked: true, take: () => '' }).go, '', 'asked once');
}));

test('a broken trip loses nothing, and a made-up address neither deletes a world nor brings in anything but one', () => sites((at) => {
  at('me');
  const id = /** @type {string} */ (keepWorld(null, paper(2)));
  const parcel = packParcel('games');
  assert.equal(keptWorlds().length, 1, 'the old copy waits for the answer');
  assert.equal(parcelArrived('zzzzzzzzzzzz'), null);
  assert.equal(onward('#kept-zzzzzzzzzzzz', { arrived: parcelArrived, pack: () => assert.fail('no new trip') }), 'https://malign.tech/garden/#worlds-none');
  assert.equal(keptWorlds().length, 1);
  at('tech');
  for (const bad of ['#worlds-abc~x', '#worlds-abcdefghijkm~%7B', '#worlds-abcdefghijkm~null%', '#games']) assert.equal(unpackParcel(bad, isWorld), '', bad);
  const forged = '#worlds-abcdefghijkm~' + encodeURIComponent(JSON.stringify({ worlds: [{ id: 'aaaaaaaa', paper: { pipWorld: 1, words: 'hello' } }, { id: '<b>', paper: paper(1) }], planets: [{ seed: 'x', name: 'rude' }] }));
  assert.equal(unpackParcel(forged, isWorld), 'abcdefghijkm');
  assert.deepEqual([keptWorlds(), planetShelf.list()], [[], []]);
  const mine = { id, paper: paper(5) };
  localStorage.setItem('pip.garden.worlds', JSON.stringify([mine]));
  assert.ok(unpackParcel(parcel, isWorld));
  assert.deepEqual(keptWorlds(), [mine], 'a world kept here is never replaced');
  localStorage.setItem = () => { throw new Error('full'); };
  localStorage.removeItem('pip.garden.worlds');
  assert.equal(unpackParcel(parcel, isWorld), '', 'no answer goes back when the garden could not keep it');
}));

test('the garden’s folder shows the kids’ view and keeps apart from the workshop', () => {
  const plain = /** @type {DOMTokenList} */ (/** @type {unknown} */ ({ contains: () => false }));
  for (const path of ['/garden/', '/garden', '/de/garden/', '/garden/kids.html']) assert.equal(siteView('malign.tech', plain, path), 'kids', path);
  for (const path of ['/', '/gardens/', '/teens-talk.html', '/x/garden/']) assert.equal(siteView('malign.tech', plain, path), 'teens', path);
  assert.equal(isGarden('malign.me', '/garden/'), false);
  assert.equal(stopPath('/de/garden/'), '/');
  assert.equal(destination(new URL('https://malign.tech/garden/')), 'Pip’s garden');
  assert.equal(destination(new URL('https://malign.tech/')), 'Pip’s workshop');
  assert.equal(sameBook(new URL('https://malign.tech/garden/'), new URL('https://malign.tech/')), false);
});
