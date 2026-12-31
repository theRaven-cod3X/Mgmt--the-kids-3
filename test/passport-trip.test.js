// Pip's passport on two sites: the trip between malign.io and malign.me/makers/ (crossroads/passport-trip.js) and the one
// book that both keep afterwards (oneBook in passport-store.js). Two boxes stand in for the two sites' own storage.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addStamp, newPassport, withCover } from '../crossroads/passport-core.js';
import { coverKept, flyAs, forget, keepAge, keepPassport, keptAge, keptBook, keptPassport, keptPilots, keptTrip, lockToYoungest, oneBook, safeBook, stampKept } from '../crossroads/passport-store.js';
import { bookPrint, nextStop, safeStop } from '../crossroads/passport-trip.js';
import { isPassportHome, looksToMars, tripStart } from '../crossroads/navigation.js';

const MARS = 'https://malign.io', EARTH = 'https://malign.me', HOME = EARTH + '/makers/passport.html';
const box = () => { const kept = new Map(); return { kept, getItem: (k) => kept.get(k) ?? null, setItem(k, v) { kept.set(k, String(v)); }, removeItem(k) { kept.delete(k); } }; };
const lock = (n) => ({ salt: n.toString(16).padStart(32, '0'), lock: 'b'.repeat(64) });
const passport = (over = {}) => newPassport({ lang: 'en', age: 'kids', name: [4, 7], animal: 4, element: 'water', ...over });

/** Follows the trip from page to page, as the browser does. */
async function travel(sites, from = tripStart(HOME), seen = []) {
  let at = new URL(from);
  for (let hops = 0; hops < 9; hops++) {
    seen.push(at.href);
    if (!at.pathname.endsWith('/passport-trip.html')) return at.href;
    at = new URL(await nextStop(at.origin, at.hash, sites[at.origin]));
  }
  return assert.fail('The trip never ends.');
}
const world = () => ({ [MARS]: box(), [EARTH]: box() });
const both = (sites) => assert.deepEqual(keptBook(sites[EARTH]).pilots, keptBook(sites[MARS]).pilots);

test('a passport made on Mars arrives at its new home whole, and Mars keeps its own', async () => {
  const sites = world(), mars = sites[MARS];
  keepAge('kids', { box: mars });
  keepPassport(withCover(addStamp(passport(), 'builder'), 'red'), lock(1), mars);
  const before = mars.kept.get('pip.passport');
  assert.equal(await travel(sites), HOME);
  assert.equal(mars.kept.get('pip.passport'), before);
  assert.equal(sites[EARTH].kept.get('pip.passport'), before);
  assert.equal(keptAge(sites[EARTH]), 'kids');
});

test('stamps earned on either site are kept on both, and the later choice of a cover stays', async () => {
  const sites = world(), { [MARS]: mars, [EARTH]: earth } = sites;
  keepAge('kids', { box: mars });
  keepPassport(passport(), lock(1), mars);
  await travel(sites);
  stampKept('family', mars);
  stampKept('music', earth);
  coverKept('green', earth);
  await travel(sites);
  both(sites);
  assert.deepEqual([...keptPassport(mars).passport.stamps].sort(), ['family', 'music']);
  assert.equal(keptPassport(mars).passport.cover, 'green');
  coverKept('blue', mars);
  await travel(sites);
  both(sites);
  assert.equal(keptPassport(earth).passport.cover, 'blue');
});

test('a link back to Mars takes the changes along and ends on the page that was asked for', async () => {
  const sites = world();
  keepPassport(passport(), lock(1), sites[MARS]);
  await travel(sites);
  assert.equal(keptTrip(sites[EARTH]).print, bookPrint(sites[EARTH]), 'nothing to tell');
  stampKept('music', sites[EARTH]);
  assert.notEqual(keptTrip(sites[EARTH]).print, bookPrint(sites[EARTH]));
  assert.equal(await travel(sites, tripStart(MARS + '/family.html#view-kids')), MARS + '/family.html#view-kids');
  assert.deepEqual(keptPassport(sites[MARS]).passport.stamps, ['music']);
  assert.equal(keptTrip(sites[EARTH]).print, bookPrint(sites[EARTH]), 'told once');
});

test('what the new home has already is told to Mars on the very first trip', async () => {
  const sites = world();
  keepPassport(passport(), lock(1), sites[MARS]);
  keepPassport(passport({ name: [1, 1] }), lock(2), sites[EARTH]);
  await travel(sites);
  assert.deepEqual(keptPilots(sites[MARS]).pilots.map((one) => one.salt).sort(), [lock(1).salt, lock(2).salt]);
  assert.equal(keptPilots(sites[EARTH]).pilots.length, 2);
});

test('Forget me on one site forgets on both, and the passport never comes back', async () => {
  for (const [first, other] of [[EARTH, MARS], [MARS, EARTH]]) {
    const sites = world();
    keepAge('kids', { box: sites[MARS] });
    keepPassport(passport(), lock(1), sites[MARS]);
    await travel(sites);
    forget(sites[first]);
    for (let i = 0; i < 3; i++) await travel(sites);
    for (const site of [first, other]) {
      assert.equal(keptPassport(sites[site]), null);
      assert.equal(keptAge(sites[site]), null);
      assert.ok(!JSON.stringify([...sites[site].kept]).includes(lock(1).salt), 'nothing of it stays');
    }
  }
});

test('one pilot of a family is forgotten, and the others stay on both sites', async () => {
  const sites = world(), earth = sites[EARTH];
  keepPassport(passport(), lock(1), sites[MARS]);
  keepPassport(passport({ name: [2, 2] }), lock(2), sites[MARS], { add: true });
  await travel(sites);
  flyAs(0, earth);
  forget(earth);
  await travel(sites);
  both(sites);
  assert.deepEqual(keptPilots(earth).pilots.map((one) => one.salt), [lock(2).salt]);
});

test('the younger age group stays, unless a passport was opened with its PIN on one of the two sites', async () => {
  const sites = world(), { [MARS]: mars, [EARTH]: earth } = sites;
  keepAge('adults', { box: mars });
  keepAge('kids', { box: earth });
  await travel(sites);
  assert.deepEqual([keptAge(mars), keptAge(earth)], ['kids', 'kids']);
  keepAge('adults', { box: earth, unlocked: true });
  await travel(sites);
  assert.deepEqual([keptAge(mars), keptAge(earth)], ['adults', 'adults']);
  // Opened here while a child was chosen there: the child wins.
  keepAge('youngadults', { box: earth, unlocked: true });
  keepAge('kids', { box: mars });
  await travel(sites);
  assert.deepEqual([keptAge(mars), keptAge(earth)], ['kids', 'kids']);
});

test('Lock on the passport’s page locks Mars too', async () => {
  const sites = world(), { [MARS]: mars, [EARTH]: earth } = sites;
  keepPassport(passport(), lock(1), mars);
  keepPassport(passport({ age: 'adults', name: [2, 2] }), lock(2), mars, { add: true });
  keepAge('adults', { box: mars, unlocked: true });
  await travel(sites);
  assert.equal(keptPassport(earth).passport.age, 'adults');
  lockToYoungest(earth);
  await travel(sites);
  assert.deepEqual([keptAge(mars), keptPassport(mars).passport.age], ['kids', 'kids']);
});

test('the addresses on the way show nothing of a passport to somebody who reads the browser’s history', async () => {
  const sites = world(), seen = [];
  keepAge('kids', { box: sites[MARS] });
  keepPassport(passport(), lock(1), sites[MARS]);
  await travel(sites, undefined, seen);
  await travel(sites, undefined, seen);
  assert.ok(seen.length > 5);
  for (const address of seen) {
    assert.equal(new URL(address).search, '', 'nothing before the #, where a server would read it');
    const open = [address, ...address.split(/[#-]/).map((part) => Buffer.from(part, 'base64url').toString('latin1'))].join('\n');
    for (const secret of ['water', 'kids', 'animal', lock(1).salt, 'bbbbbbbb', 'pilots', '"d"']) assert.ok(!open.includes(secret), secret);
  }
});

test('somebody without a passport or an age group leaves nothing behind on either site', async () => {
  const sites = world();
  assert.equal(await travel(sites, tripStart(EARTH + '/makers/music.html#listen')), EARTH + '/makers/music.html#listen');
  assert.deepEqual([sites[MARS].kept.size, sites[EARTH].kept.size], [0, 0]);
});

test('a browser that keeps nothing goes straight on, and a made-up address changes nothing and leads nowhere else', async () => {
  const refuses = { getItem: () => null, setItem() { throw new Error('full'); }, removeItem() {} };
  assert.equal(await nextStop(EARTH, new URL(tripStart(HOME)).hash, refuses), HOME);
  const sites = world(), word = (kind, what) => `#${kind}-` + Buffer.from(JSON.stringify(what)).toString('base64url');
  keepPassport(passport(), lock(1), sites[MARS]);
  await travel(sites);
  const kept = [...sites[MARS].kept], here = [...sites[EARTH].kept];
  const stranger = box(), strange = world();
  await travel(strange);
  for (const hash of ['', '#x', '#ask-!!', word('ask', null), word('ask', { key: 'x', word: 'y' }), word('box', { word: 'guess', key: 'x', box: 'a.b' }), word('box', { word: '', none: true })]) {
    for (const site of [MARS, EARTH]) assert.equal(await nextStop(site, hash, sites[site]), MARS + '/', hash);
  }
  assert.deepEqual([...sites[MARS].kept], kept);
  assert.deepEqual([...sites[EARTH].kept], here);
  // A key nobody knows gets a sealed answer that goes to malign.me alone, and its own book is not believed.
  keepPassport(passport({ name: [9, 9] }), lock(9), stranger);
  const ask = new URL(await nextStop(EARTH, new URL(tripStart(HOME)).hash, stranger));
  const answer = new URL(await nextStop(MARS, ask.hash, sites[MARS]));
  assert.equal(answer.origin + answer.pathname, EARTH + '/makers/passport-trip.html');
  assert.equal(keptPilots(sites[MARS]).pilots.length, 1);
  assert.equal(await nextStop('https://example.com', ask.hash, sites[MARS]), MARS + '/');
});

test('cleared data on one of the sites comes back from the other', async () => {
  for (const cleared of [MARS, EARTH]) {
    const sites = world();
    keepAge('teens', { box: sites[MARS] });
    keepPassport(passport({ age: 'teens' }), lock(1), sites[MARS]);
    await travel(sites);
    stampKept('music', sites[EARTH]);
    await travel(sites);
    sites[cleared].kept.clear();
    await travel(sites);
    both(sites);
    assert.deepEqual(keptPassport(sites[cleared]).passport.stamps, ['music']);
    assert.equal(keptAge(sites[cleared]), 'teens');
  }
});

test('a trip that breaks off anywhere loses nothing, and the next one finishes it', async () => {
  for (let stop = 1; stop < 6; stop++) {
    const sites = world();
    keepPassport(passport(), lock(1), sites[MARS]);
    keepPassport(passport({ name: [1, 1] }), lock(2), sites[EARTH]);
    let at = new URL(tripStart(HOME));
    for (let i = 0; i < stop && at.pathname.endsWith('/passport-trip.html'); i++) at = new URL(await nextStop(at.origin, at.hash, sites[at.origin]));
    assert.ok(keptPilots(sites[MARS]).pilots.some((one) => one.salt === lock(1).salt));
    assert.ok(keptPilots(sites[EARTH]).pilots.some((one) => one.salt === lock(2).salt));
    await travel(sites);
    assert.equal(keptPilots(sites[MARS]).pilots.length, 2);
    assert.equal(keptPilots(sites[EARTH]).pilots.length, 2);
  }
});

test('a grown-up’s sealed journey moves once and unread, and never to a child’s device', async () => {
  const sites = world(), { [MARS]: mars, [EARTH]: earth } = sites, sealed = '{"v":1,"sealed":"abc"}';
  keepAge('adults', { box: mars });
  mars.setItem('pip.journey', sealed);
  await travel(sites);
  assert.equal(earth.getItem('pip.journey'), sealed);
  assert.equal(mars.getItem('pip.journey'), null, 'Mars lets go once it has arrived');
  earth.removeItem('pip.journey');
  await travel(sites);
  assert.equal(earth.getItem('pip.journey'), null, 'a removed journey stays removed');
  const young = world();
  keepAge('kids', { box: young[EARTH] });
  keepAge('adults', { box: young[MARS] });
  young[MARS].setItem('pip.journey', sealed);
  await travel(young);
  assert.equal(young[EARTH].getItem('pip.journey'), null);
  assert.equal(young[MARS].getItem('pip.journey'), sealed, 'it stays where it was');
});

test('forgetting the last pilot, or an age group alone, on Mars also takes the journey kept on Earth', async () => {
  for (const made of [true, false]) {
    const sites = world(), { [MARS]: mars, [EARTH]: earth } = sites;
    keepAge('adults', { box: mars });
    if (made) keepPassport(passport({ age: 'adults' }), lock(1), mars);
    await travel(sites);
    earth.setItem('pip.journey', '{"v":1,"sealed":"abc"}');
    await travel(sites);
    assert.ok(earth.getItem('pip.journey'), 'a trip alone takes nothing');
    forget(mars);
    await travel(sites);
    for (const site of [mars, earth]) for (const key of ['pip.age', 'pip.passport', 'pip.journey']) assert.equal(site.getItem(key), null, key);
  }
});

test('two full crews lose nobody', () => {
  const crew = (from) => ({ age: null, seat: 0, flying: '', gone: [], pilots: Array.from({ length: 6 }, (_, i) => ({ passport: passport(), ...lock(from + i) })) });
  assert.deepEqual(oneBook(crew(1), crew(20)).pilots.map((one) => one.salt), crew(1).pilots.map((one) => one.salt));
  assert.equal(safeBook({ ...crew(1), extra: 'x' }).extra, undefined);
  for (const broken of [null, 1, {}, { pilots: [], gone: [], seat: -1 }, { pilots: 1, gone: [], seat: 0 }]) assert.equal(safeBook(broken), null);
});

test('a trip ends only on one of the two sites, and only the passport’s own pages look to Mars', () => {
  for (const good of [HOME, MARS + '/', MARS + '/family.html', MARS + '/de/map.html?slow=1#kids', EARTH + '/de/makers/hero-cz.html']) assert.equal(safeStop(good), good);
  assert.equal(safeStop(HOME + '?from=mars#new'), HOME + '#new');
  for (const bad of ['', null, 'javascript:alert(1)', 'https://example.com/', 'http://malign.io/', 'https://malign.io.example/', EARTH + '/', EARTH + '/community.html', EARTH + '/makers/passport-trip.html', 'https://a@malign.io/', MARS + '/a/b/c.html']) assert.equal(safeStop(bad), '', String(bad));
  for (const path of ['/makers/passport.html', '/de/makers/music.html', '/makers/hero-cz.html', '/makers/bazi.html']) assert.ok(isPassportHome('malign.me', path), path);
  for (const [host, path] of [['malign.io', '/passport.html'], ['malign.me', '/makers/muses.html'], ['malign.me', '/passport.html'], ['malign.me', '/makers/passport-trip.html']]) assert.ok(!isPassportHome(host, path), host + path);
  const now = { host: 'malign.me', path: '/makers/passport.html', search: '', day: '2026-12-31', today: '2026-12-31' };
  assert.equal(looksToMars(now), false);
  assert.equal(looksToMars({ ...now, search: '?slow=1&from=mars' }), true);
  assert.equal(looksToMars({ ...now, day: null }), true);
});
