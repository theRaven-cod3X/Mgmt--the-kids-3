import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ageDestination, ageRoute, asksYear, isAdult, setupRoute, reusableSession } from '../public/gate.js';
import { store } from '../public/store.js';
import { SEATS } from '../public/governance.js';

test('the 13th and 18th birthdays change destinations only after the day itself', () => {
  const today = new Date(2026, 6, 1);
  const check = (turning, birthday = null) => ageDestination(2026 - turning, birthday, today);
  assert.equal(check(12), 'kids');
  assert.equal(check(13), 'ask-birthday');
  assert.equal(check(13, 'no'), 'kids');
  assert.equal(check(13, 'yes'), 'teens');
  for (const turning of [14, 15, 16, 17]) assert.equal(check(turning), 'teens');
  assert.equal(check(18), 'ask-birthday');
  assert.equal(check(18, 'no'), 'teens');
  assert.equal(check(18, 'yes'), 'ok');
  assert.equal(check(19), 'ok');
});

test('a fragment cannot open chat, donations or an account before the age step or from Pip’s youth page', () => {
  const adult = { gate: 'ok', ageGroup: '18-24' };
  const old = { gate: 'ok', ageGroup: '16-17' };
  const routes = ['play', 'wallet', 'matters', 'players', 'hero', 'you', 'human', 'pin', 'inbox', 'donate'];
  for (const route of routes) {
    assert.equal(ageRoute(route, null, false), 'home', route);
    assert.equal(ageRoute(route, adult, false), route);
  }
  for (const route of [...routes, 'home', 'who', 'new', 'gallery', 'leaderboard', 'about', 'language']) {
    assert.equal(ageRoute(route, null, true), 'pip');
    assert.equal(ageRoute(route, adult, true), 'pip');
    assert.equal(ageRoute(route, old, false), 'pip');
  }
  assert.equal(ageRoute('pip', null, false), 'pip', 'refresh of the landing page');
});

test('a guest says the birth year before the leaderboard and the gallery, once in a visit', () => {
  for (const route of ['leaderboard', 'gallery']) {
    assert.equal(asksYear(route, null, false), true, route);
    assert.equal(asksYear(route, null, true), false, route);
    assert.equal(asksYear(route, { gate: 'ok', ageGroup: '25-44' }, false), false, route);
    assert.equal(asksYear(route, { gate: 'ok', ageGroup: '16-17' }, false), true, route);
  }
  for (const route of ['home', 'games', 'who', 'learn', 'about', 'pip']) assert.equal(asksYear(route, null, false), false, route);
});

test('the grown-up pages ask for the birth year in the same words, keep nothing, and can be read without scripts', () => {
  const read = (/** @type {string} */ name) => readFileSync(new URL('../public/' + name, import.meta.url), 'utf8');
  const question = (/** @type {string} */ page) => page.match(/<section class="age-door"[\s\S]*?<\/section>/)?.[0];
  for (const name of ['tokenomics.html', 'dao.html', 'books.html', 'codes.html', 'forum.html', 'project-guides.html',
    'wiki.html', 'patrons.html', 'senate.html', 'chamber.html', 'office.html', 'community.html', 'support.html',
    ...SEATS.flatMap((seat) => [`senator-${seat.key}.html`, ...(seat.patron ? [`patron-${seat.key}.html`] : [])])]) {
    const page = read(name);
    assert.equal(question(page), question(read('forum.html')), name);
    assert.match(page, /<body [^>]*>\s*<section class="age-door"/, name + ': the question comes first');
    assert.match(page, /<script type="module" src="age-door\.js"><\/script>/);
    assert.match(page, /<noscript><link rel="stylesheet" href="age-door-open\.css"><\/noscript>/);
  }
  // The chamber, the office and Pip's pool open with this one answer and never ask a second time.
  for (const name of ['chamber', 'office', 'support-page']) {
    assert.match(read(name + '.js'), /adultVisit\(adultAnswer,/, name);
    assert.doesNotMatch(read(name + '.js'), /I am 18 or older/, name);
  }
  assert.match(read('age-door.js'), /if \(!event\.isTrusted\) return;/, 'a script cannot answer');
  assert.doesNotMatch(read('age-door.js'), /localStorage|sessionStorage|document\.cookie|fetch\(|\.\/store\.js|\.\/api\.js/);
  for (const file of ['age-door.js', 'age-door.css', 'age-door-open.css']) assert.ok(read('sw.js').includes(`'${file}'`), file);
});

test('a jury link requires the current adult, PIN and completed local wallet questions', () => {
  const ready = { gate: 'ok', ageGroup: '65+', pin: {}, cryptoReady: true };
  assert.equal(ageRoute('jury', null, false), 'home');
  assert.equal(ageRoute('jury', ready, false), 'jury');
  assert.equal(ageRoute('jury', ready, true), 'pip');
  assert.equal(ageRoute('jury', { ...ready, ageGroup: '16-17' }, false), 'pip');
  assert.equal(ageRoute('jury', { ...ready, ageGroup: null }, false), 'pip');
  for (const partial of [{ pin: null }, { cryptoReady: false }, { cryptoReady: 1 }, { cryptoReady: undefined }]) {
    assert.equal(ageRoute('jury', { ...ready, ...partial }, false), 'games');
  }
});

test('no player, account or device tag is created from a youth answer or an unknown age', () => {
  const before = store.list().length;
  for (const [gate, band] of [['young', null], ['young', '18-24'], ['ok', null], ['ok', '16-17'], ['ok', 'adult']]) {
    assert.equal(isAdult({ gate, ageGroup: band }), false);
    assert.throws(() => store.create('', gate, 'human', band), /adult/);
  }
  assert.equal(store.list().length, before);
  assert.equal(store.current(), null);
  for (const ageGroup of ['18-24', '25-44', '45+', '45-64', '65+']) assert.equal(isAdult({ gate: 'ok', ageGroup }), true);
});

test('older local profiles receive a leaderboard tag only for an adult', async () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const records = [{ gate: 'young' }, { gate: 'ok', ageGroup: '16-17' }, { gate: 'ok', answers: { ageGroup: '25-44' } }];
  let saved;
  try {
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
      getItem: () => JSON.stringify(records), setItem: (key, value) => { if (key === 'gol.profiles') saved = JSON.parse(value); },
    } });
    await import('../public/store.js?legacy');
    assert.deepEqual(saved.slice(0, 2), records.slice(0, 2));
    assert.equal(saved[2].ageGroup, '25-44');
    assert.ok(saved[2].tag);
  } finally {
    if (original) Object.defineProperty(globalThis, 'localStorage', original);
    else delete globalThis.localStorage;
  }
});

test('restricted legacy players can remove their own local record without changing other players', async () => {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const adult = { id: 'keep', tag: 'tag', gate: 'ok', ageGroup: '25-44' };
  let saved = [
    { id: 'young', gate: 'young', ageGroup: null },
    { id: 'teen', gate: 'ok', ageGroup: '16-17' },
    { id: 'unknown', gate: 'ok' },
    adult,
  ];
  try {
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
      getItem: (key) => key === 'gol.profiles' ? JSON.stringify(saved) : null,
      setItem: (key, value) => { assert.equal(key, 'gol.profiles'); saved = JSON.parse(value); },
    } });
    const { store: local } = await import('../public/store.js?legacy-removal');
    for (const id of ['young', 'teen', 'unknown']) {
      const current = local.signIn(id);
      assert.equal(ageRoute('play', current, false), 'pip');
      assert.ok(current && !isAdult(current));
      local.remove(current.id);
      assert.equal(local.current(), null);
      assert.ok(!saved.some((player) => player.id === id));
    }
    assert.deepEqual(saved, [adult]);
  } finally {
    if (descriptor) Object.defineProperty(globalThis, 'localStorage', descriptor);
    else delete globalThis.localStorage;
  }
});

test('incomplete setup cannot leave the PIN step for private pages', () => {
  const draft = { gate: 'ok', ageGroup: '18-24' };
  const checked = { ...draft, humanCheck: { verdict: 'unchecked' } };
  const complete = { ...checked, pin: {} };
  for (const route of ['inbox', 'players', 'donate', 'play', 'wallet', 'gallery', 'hero', 'leaderboard', 'stations']) {
    assert.equal(setupRoute(route, draft), 'human');
    assert.equal(setupRoute(route, checked), 'pin');
    assert.equal(setupRoute(route, complete), route);
  }
  for (const route of ['home', 'new', 'who', 'practice', 'pip', 'human']) {
    assert.equal(setupRoute(route, checked), route);
  }
});

test('app and community handoffs require a PIN and a current adult session', () => {
  const p = { gate: 'ok', ageGroup: '18-24', pin: {}, session: true };
  assert.equal(reusableSession(p), true);
  for (const change of [{ gate: 'young' }, { ageGroup: '16-17' }, { session: null }, { pin: null }, { sessionUntil: new Date(0).toISOString() }]) {
    assert.equal(reusableSession({ ...p, ...change }), false);
  }
});
