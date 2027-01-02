import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { AGE_GROUPS, NAME_FIRST, NAME_SECOND, addStamp, ageGroupFor, ageToTrust, fromAge, isYoung, lockFor, nameStyle, nameWords, newPassport,
  opens, packPass, passFor, readPass, safePassport, suggestNames, validPin } from '../crossroads/passport-core.js';

const today = { year: 2026, month: 12, day: 27 };

// A random salt or its lock can hold the digits of a PIN by chance, so a search for a PIN leaves out these two long hex numbers.
const plain = (/** @type {string} */ text) => text.replace(/"(salt|lock)":"[0-9a-f]{32,64}"/g, '"$1":""');

/** Every possible birthday of somebody of this age, counted by animal: the slow way, day by day. */
function byDay(/** @type {number} */ years, /** @type {typeof today} */ at) {
  /** @type {[number | null, number][]} */
  const out = [];
  for (let time = Date.UTC(at.year - years - 1, at.month - 1, at.day - 3); time < Date.UTC(at.year - years, at.month - 1, at.day + 3); time += 86_400_000) {
    const day = new Date(time), y = day.getUTCFullYear(), m = day.getUTCMonth() + 1, d = day.getUTCDate();
    if (at.year - y - (at.month > m || (at.month === m && at.day >= d) ? 0 : 1) !== years) continue;
    const animal = animalIndex(y, m, d), last = out[out.length - 1];
    if (last?.[0] === animal) last[1]++; else out.push([animal, 1]);
  }
  return out;
}

test('an age gives every sign somebody of that age can have, with the Chinese New Year between them', () => {
  assert.deepEqual(fromAge(30, today), { age: 'adults', signs: [
    { animal: 11, element: 'wood', from: null, days: 53 }, // Wood Pig, up to the day before
    { animal: 0, element: 'fire', from: { year: 1996, month: 2, day: 19 }, days: 313 }] }); // Fire Rat
  assert.deepEqual(fromAge(14, today)?.signs[1], { animal: 4, element: 'water', from: { year: 2012, month: 1, day: 23 }, days: 340 }); // Water Dragon
  let three = 0;
  for (const at of [today, { year: 2027, month: 1, day: 1 }, { year: 2027, month: 2, day: 6 }, { year: 2027, month: 2, day: 10 }, { year: 2028, month: 1, day: 26 }, { year: 2028, month: 2, day: 29 }]) for (let years = 0; years <= 100; years += 1) {
    const found = fromAge(years, at)?.signs ?? [];
    assert.deepEqual(found.map((one) => [one.animal, one.days]), byDay(years, at), `${years} on ${at.year}-${at.month}-${at.day}`);
    for (const one of found) if (one.from) assert.equal(animalIndex(one.from.year, one.from.month, one.from.day), one.animal);
    if (found.length === 3) three++;
  }
  assert.ok(three > 0, 'two New Years within one year of birthdays are covered');
});

test('the age group comes from the age, and an age that cannot be is refused', () => {
  assert.deepEqual([0, 12, 13, 17, 18, 24, 25, 120].map(ageGroupFor), ['kids', 'kids', 'teens', 'teens', 'youngadults', 'youngadults', 'adults', 'adults']);
  assert.deepEqual([12, 13, 17, 18, 24, 25].map((years) => fromAge(years, today)?.age), ['kids', 'teens', 'teens', 'youngadults', 'youngadults', 'adults']);
  for (const years of [-1, 121, 9.5, NaN]) assert.equal(fromAge(years, today), null, String(years));
  assert.equal(ageGroupFor(-1), null);
  assert.equal(ageGroupFor(121), null);
});

test('a name is one of Pip’s made-up names, never typed text', () => {
  assert.equal(NAME_FIRST.length, 16 + 5 * 8); // the older words, then eight for each element
  assert.equal(NAME_SECOND.length, 16 + 12 * 3); // and three for each animal
  for (const words of [NAME_FIRST, NAME_SECOND]) assert.equal(new Set(words).size, words.length);
  assert.equal(nameWords([15, 15]), 'Quiet Stork', 'a word never moves: kept names are places in the lists');
  assert.equal(nameWords([0, 0]), 'Comet Otter');
  let n = 0;
  const names = suggestNames(() => (n++ * 0.19) % 1);
  assert.equal(names.length, 3);
  assert.equal(new Set(names.map((one) => one[0])).size, 3);
  assert.equal(new Set(names.map((one) => one[1])).size, 3);
  assert.throws(() => newPassport({ lang: 'en', age: 'kids', name: 'Anna' }), RangeError);
});

test('the three names are of three elements and three animals of the wheel, and the pilot’s own sign has no part in them', () => {
  assert.deepEqual(nameStyle([16, 16]), { element: 'wood', animal: 0 });
  assert.deepEqual(nameStyle([55, 51]), { element: 'water', animal: 11 });
  assert.deepEqual(nameStyle([0, 0]), { element: null, animal: null });
  assert.equal(suggestNames.length, 0, 'nothing about the pilot is handed over');
  /** @type {Set<string>} */
  const seen = new Set();
  for (let i = 0; i < 400; i++) {
    const styles = suggestNames().map(nameStyle);
    for (const key of /** @type {const} */ (['element', 'animal'])) { assert.equal(new Set(styles.map((one) => one[key])).size, 3); for (const one of styles) seen.add(String(one[key])); }
  }
  assert.equal(seen.size, 5 + 12, 'every element and every animal comes up');
  assert.match(readFileSync(new URL('../crossroads/passport-steps.js', import.meta.url), 'utf8'), /suggestNames\(\)\.map/);
});

test('a kept passport never holds a date or anything unknown, and a broken one is refused', () => {
  const passport = newPassport({ lang: 'sk', age: 'kids', name: [1, 2], animal: 4, element: 'water' });
  assert.deepEqual(passport, { v: 1, lang: 'sk', age: 'kids', animal: 4, element: 'water', name: [1, 2], look: 'night', cover: 'blue', wear: 'none', job: 'none', sound: false, found: [], tune: '0000000000000000', mark: '0000000000000000', met: [], gifts: [], knock: 0, rocket: [0, 0], share: 'device', stamps: [], away: [], worlds: [] });
  const dirty = safePassport({ ...passport, born: '2012-05-14', email: 'a@b.c', stamps: ['pilot', 'spy', 'builder'] });
  assert.deepEqual(Object.keys(/** @type {object} */ (dirty)).sort(), ['age', 'animal', 'away', 'cover', 'element', 'found', 'gifts', 'job', 'knock', 'lang', 'look', 'mark', 'met', 'name', 'rocket', 'share', 'sound', 'stamps', 'tune', 'v', 'wear', 'worlds']);
  assert.deepEqual(dirty?.stamps, ['builder', 'pilot']);
  for (const bad of [null, 'x', {}, { ...passport, age: 'seniors' }, { ...passport, lang: 'english' }, { ...passport, name: [NAME_FIRST.length, 0] }, { ...passport, v: 2 }]) {
    assert.equal(safePassport(bad), null);
  }
  assert.equal(safePassport({ ...passport, element: 'gold' })?.animal, null); // an animal without its element is no card
});

test('a stamp is given once and the passport before it is left alone', () => {
  const start = newPassport({ lang: 'en', age: 'adults', name: [0, 0] });
  const once = addStamp(addStamp(start, 'pilot'), 'builder');
  assert.deepEqual(once.stamps, ['builder', 'pilot']);
  assert.equal(addStamp(once, 'pilot'), once);
  assert.deepEqual(start.stamps, []);
  assert.throws(() => addStamp(start, 'winner'), RangeError);
});

test('a site that holds an age group goes by the younger one, until a passport is opened with its PIN', () => {
  assert.equal(ageToTrust('kids', 'adults'), 'kids');
  assert.equal(ageToTrust('adults', 'kids'), 'kids');
  assert.equal(ageToTrust('teens', 'youngadults'), 'teens');
  assert.equal(ageToTrust(null, 'adults'), 'adults');
  assert.equal(ageToTrust('teens', 'nonsense'), 'teens');
  assert.equal(ageToTrust(undefined, undefined), null);
  assert.equal(ageToTrust('kids', 'adults', true), 'adults');
  assert.deepEqual(AGE_GROUPS.map(isYoung), [true, true, false, false]);
});

test('a boarding pass carries only known values, and never the PIN, the stamps or any text', () => {
  const passport = addStamp(newPassport({ lang: 'cs', age: 'teens', name: [3, 7], animal: 4, element: 'water', look: 'cream' }), 'pilot');
  const hash = packPass(passFor(passport, 'teens'));
  assert.match(hash, /^#pass-[A-Za-z0-9_-]+$/);
  assert.deepEqual(readPass(hash), { age: 'teens', animal: 4, name: [3, 7] });
  assert.deepEqual(JSON.parse(Buffer.from(hash.slice(6), 'base64url').toString()), { age: 'teens', animal: 4, name: [3, 7] }, 'the element, which with the animal tells the birth year, is not even in the address');
  const sly = '#pass-' + Buffer.from(JSON.stringify({ age: 'kids', lang: 'en', element: 'water', name: 'Anna Example', note: '<script>', pin: '1234', stamps: ['pilot'], tune: 99, born: '2012-05-14' })).toString('base64url');
  assert.deepEqual(readPass(sly), { age: 'kids' });
  for (const bad of ['', '#pass-', '#pass-###', '#view-kids', '#pass-' + Buffer.from('{"age":"seniors"}').toString('base64url'), '#pass-' + Buffer.from('[1]').toString('base64url'), '#pass-' + 'A'.repeat(401)]) {
    assert.equal(readPass(bad), null, bad.slice(0, 20));
  }
  assert.throws(() => packPass({ lang: 'en' }), RangeError);
});

test('the PIN is four digits and only a salted lock of it is kept', async () => {
  assert.deepEqual(['1234', '0000', '123', '12345', '12a4', 1234, null].map(validPin), [true, true, false, false, false, false, false]);
  const kept = await lockFor('4821'), again = await lockFor('4821');
  assert.match(kept.salt, /^[0-9a-f]{32}$/);
  assert.match(kept.lock, /^[0-9a-f]{64}$/);
  assert.notEqual(kept.lock, again.lock);
  assert.doesNotMatch(plain(JSON.stringify(kept)), /4821/);
  assert.equal(await opens('4821', kept), true);
  assert.equal(await opens('4822', kept), false);
  assert.equal(await opens('4821', { salt: kept.salt }), false);
  assert.equal(await opens('4821', null), false);
  await assert.rejects(lockFor('12'), RangeError);
});

test('the passport’s rules use no storage, no network and no page: the page that uses them decides', () => {
  const source = readFileSync(new URL('../crossroads/passport-core.js', import.meta.url), 'utf8').replace(/^\s*\/\/.*$/gm, '');
  assert.doesNotMatch(source, /localStorage|sessionStorage|indexedDB|document\.|fetch\(|XMLHttpRequest|navigator\./);
});

// ---------- where it is kept (passport-store.js) ----------
import { forget, keepAge, keepPassport, keptAge, keptPassport } from '../crossroads/passport-store.js';

/** A stand-in for a browser's localStorage. */
function box() {
  const data = new Map();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => { data.set(k, String(v)); }, removeItem: (k) => { data.delete(k); } };
}

test('the device keeps the age group, and a younger one always wins until a PIN opens a passport', () => {
  const b = box();
  assert.equal(keptAge(b), null);
  assert.equal(keepAge('adults', { box: b }), 'adults');
  assert.equal(keepAge('kids', { box: b }), 'kids');
  assert.equal(keepAge('adults', { box: b }), 'kids');
  assert.equal(keepAge('nonsense', { box: b }), 'kids');
  assert.equal(keepAge('adults', { box: b, unlocked: true }), 'adults');
  assert.deepEqual([...b.data], [['pip.age', 'adults']]);
  b.data.set('pip.age', '<script>');
  assert.equal(keptAge(b), null);
});

test('a passport is kept with the PIN’s lock and without the PIN or a date, and Forget me removes everything', async () => {
  const b = box(), passport = newPassport({ lang: 'en', age: 'teens', name: [3, 14], animal: 4, element: 'water' });
  assert.equal(keptPassport(b), null);
  assert.equal(keepPassport({ ...passport, born: '2012-05-14' }, await lockFor('4821'), b), true);
  const raw = b.data.get('pip.passport');
  assert.doesNotMatch(plain(raw), /4821|2012|born/);
  const kept = keptPassport(b);
  assert.deepEqual(kept?.passport, passport);
  assert.equal(await opens('4821', kept), true);
  keepAge('teens', { box: b });
  forget(b);
  assert.equal(b.data.size, 0);
  b.data.set('pip.passport', '{broken');
  assert.equal(keptPassport(b), null);
});

test('a browser that refuses storage keeps nothing and breaks nothing', () => {
  const closed = { getItem() { throw new Error('no'); }, setItem() { throw new Error('no'); }, removeItem() { throw new Error('no'); } };
  assert.equal(keptAge(closed), null);
  assert.equal(keepAge('kids', { box: closed }), 'kids');
  assert.equal(keptPassport(closed), null);
  assert.equal(keepPassport(newPassport({ lang: 'en', age: 'kids', name: [0, 0] }), { salt: 'a', lock: 'b' }, closed), false);
  assert.doesNotThrow(() => forget(closed));
  assert.equal(keepPassport(newPassport({ lang: 'en', age: 'kids', name: [0, 0] }), { salt: 'a', lock: 'b' }, null), false);
});

test('nobody is asked for a birth date, and the passport page keeps and sends nothing itself', () => {
  const page = readFileSync(new URL('../crossroads/passport.js', import.meta.url), 'utf8');
  assert.doesNotMatch(page, /localStorage|sessionStorage|document\.cookie|fetch\(|sendBeacon|XMLHttpRequest/);
  for (const file of ['passport.js', 'passport-steps.js']) assert.doesNotMatch(readFileSync(new URL('../crossroads/' + file, import.meta.url), 'utf8'), /When were you born|type: 'date'|'Month'/, file);
  const store = readFileSync(new URL('../crossroads/passport-store.js', import.meta.url), 'utf8');
  assert.deepEqual([...new Set(store.match(/'pip\.[a-z]+'/g))], ["'pip.age'", "'pip.passport'", "'pip.trip'", "'pip.journey'"], 'the age group, the passport, a grown-up’s sealed journey, and what the passport’s two sites need to stay alike');
});

test('a device that keeps a young age group is offered no grown-up path, door or part', () => {
  const home = readFileSync(new URL('../crossroads/crossroads.js', import.meta.url), 'utf8');
  assert.match(home, /const youngDevice = \['kids', 'teens'\]\.includes\(keptAge\(\) \|\| ''\);\nexport const PATHS = youngDevice \? EVERY_PATH\.filter\(\(p\) => p\.key === 'kids' \|\| p\.key === 'teens'\) : EVERY_PATH;/);
  for (const site of ['crossroads', 'playground']) {
    const shell = readFileSync(new URL(`../${site}/shell.js`, import.meta.url), 'utf8');
    assert.match(shell, /const kept = saved\('pip\.age'\), youngDevice = kept === 'kids' \|\| kept === 'teens';/, site);
    assert.match(shell, /if \(youngDevice\) hideGrown = true;/, site);
    for (const door of ['Forum', 'DAO', 'Senate', 'Treasury', 'Tokenomics', 'Wallet']) assert.match(shell.match(/const GROWN_DOORS = \[.*\];/)?.[0] || '', new RegExp(`'${door}'`), door);
    const css = readFileSync(new URL(`../${site}/shell.css`, import.meta.url), 'utf8');
    assert.match(css, /body\.vn-young-device :is\(\[data-age="youngadults"\], \[data-age="adults"\], \[data-grown-door\], #vn-view-why\) \{ display: none !important; \}/, site);
  }
});

// ---------- the age hop (navigation.js) ----------
import { AGE_ANSWER, ageHop } from '../crossroads/navigation.js';
import { PIP_HOSTS, ageAnswer } from '../crossroads/passport-core.js';

test('malign.io tells the kept age group to Pip’s own sites only, and nothing but the age group', () => {
  const ask = (/** @type {string} */ to) => '?to=' + encodeURIComponent(to);
  assert.equal(ageAnswer(ask('https://shop.gameoflife.digital/catalogue.html?slow=1#x'), 'kids'), 'https://shop.gameoflife.digital/catalogue.html?slow=1#pip-age-kids~x');
  assert.equal(ageAnswer(ask('https://gameoflife.digital/'), null), 'https://gameoflife.digital/#pip-age-none');
  assert.equal(ageAnswer(ask('https://malign.shop/'), '<b>'), 'https://malign.shop/#pip-age-none');
  for (const to of ['https://example.com/', 'http://malign.shop/', 'https://malign.shop.example.com/', 'https://user@malign.shop/', 'https://malign.shop:8443/', 'javascript:alert(1)', '//example.com', ''])
    assert.equal(ageAnswer(ask(to), 'adults'), null, to);
  assert.equal(ageAnswer('', 'adults'), null);
  for (const host of PIP_HOSTS) assert.match(host, /^(?:[a-z]+\.)?(?:malign\.(?:io|me|tech|shop)|gameoflife\.digital)$/);
  const page = readFileSync(new URL('../crossroads/age-answer.js', import.meta.url), 'utf8');
  assert.doesNotMatch(page, /fetch\(|sendBeacon|XMLHttpRequest|document\.cookie|setItem/, 'the answer page keeps nothing and sends nothing');
});

test('a page for adults asks once a day, keeps a young answer and sends a young device back to Mars', () => {
  const here = 'https://shop.gameoflife.digital/catalogue.html', ask = AGE_ANSWER + '?to=' + encodeURIComponent(here), mars = 'https://malign.io/';
  assert.deepEqual(ageHop({ hash: '', kept: null, asked: false, here }), { keep: null, clean: false, back: '', go: ask });
  assert.deepEqual(ageHop({ hash: '', kept: null, asked: true, here }), { keep: null, clean: false, back: '', go: '' }, 'asked already: stay');
  for (const answer of ['none', 'adults', 'youngadults']) for (const asked of [true, false])
    assert.deepEqual(ageHop({ hash: '#pip-age-' + answer, kept: null, asked, here }), { keep: null, clean: true, back: '', go: '' }, 'an answer is never asked again, so there is no loop');
  for (const age of ['kids', 'teens']) for (const kept of [null, 'kids', 'teens'])
    assert.deepEqual(ageHop({ hash: '#pip-age-' + age, kept, asked: true, here }), { keep: age, clean: true, back: '', go: mars });
  assert.equal(ageHop({ hash: '#pip-age-kids<script>', kept: null, asked: true, here }).keep, null);
  for (const site of ['crossroads', 'playground']) {
    const shell = readFileSync(new URL(`../${site}/shell.js`, import.meta.url), 'utf8');
    assert.match(shell, /if \(!reader && \(bookshop \|\| \(location\.protocol === 'https:' && PROFILE_HOSTS\.includes\(location\.hostname\)\)\)\) \{\n  const today = /, site);
    assert.match(shell, /if \(hop\.go && navigator\.onLine !== false && saved\('pip\.asked'\) === today\) \{/, site);
  }
});

test('malign.io decides alone: a young age kept by a page for adults goes when it is forgotten or raised there', () => {
  const here = 'https://shop.gameoflife.digital/catalogue.html';
  for (const kept of ['kids', 'teens']) {
    assert.equal(ageHop({ hash: '', kept, asked: true, here }).go, AGE_ANSWER + '?to=' + encodeURIComponent(here), 'asked again on every visit');
    for (const answer of ['none', 'adults']) assert.deepEqual(ageHop({ hash: '#pip-age-' + answer, kept, asked: true, here }), { keep: '', clean: true, back: '', go: '' });
  }
});

test('the hop keeps the place on the page, and the game’s front page follows the same rule as the shell', async () => {
  const { ageHop: gameHop } = await import('../public/boot.js');
  assert.equal(ageAnswer('?to=' + encodeURIComponent('https://gameoflife.digital/#games'), 'adults'), 'https://gameoflife.digital/#pip-age-adults~games');
  assert.equal(ageAnswer('?to=' + encodeURIComponent('https://gameoflife.digital/#pip-age-kids'), null), 'https://gameoflife.digital/#pip-age-none', 'an old answer is not carried along');
  assert.equal(ageAnswer('?to=' + encodeURIComponent('https://gameoflife.digital/#a b<c>'), null), 'https://gameoflife.digital/#pip-age-none');
  assert.deepEqual(ageHop({ hash: '#pip-age-adults~games', kept: null, asked: true, here: 'x' }), { keep: null, clean: true, back: '#games', go: '' });
  const here = 'https://gameoflife.digital/?slow=1#games';
  for (const hash of ['', '#games', '#pip-age-none', '#pip-age-kids', '#pip-age-teens~play', '#pip-age-adults~games', '#pip-age-youngadults', '#pip-age-kids<script>', '#pip-age-adults~<b>'])
    for (const kept of [null, 'kids', 'teens', 'adults'])
      for (const asked of [false, true]) assert.deepEqual(gameHop({ hash, kept, asked, here }), ageHop({ hash, kept, asked, here }), `${hash} ${kept} ${asked}`);
  const boot = readFileSync(new URL('../public/boot.js', import.meta.url), 'utf8');
  assert.match(boot, /if \(location\.hostname !== 'gameoflife\.digital' \|\| location\.protocol !== 'https:' \|\| !navigator\.onLine \|\| location\.hash === '#pip'\) return false;/, 'the desktop app, a local copy and the offline game never hop');
  assert.match(boot, /hop\(\)\.then\(\(leaving\) => \{ if \(!leaving\) start\(\); \}\)/);
  assert.match(boot, /here: location\.origin \+ location\.pathname \}/, 'an invitation in the address is never sent to malign.io');
});

// ---------- the profile is made on malign.io (owner, 27 Dec 2026) ----------
import { profileHop } from '../crossroads/navigation.js';

test('Pip’s other sites send a device without a profile to malign.io, once a day, and never in a loop', () => {
  const here = 'https://malign.tech/#landed-0', ask = AGE_ANSWER + '?to=' + encodeURIComponent(here), mars = 'https://malign.io/';
  const at = (/** @type {string} */ hash, /** @type {string | null} */ kept, asked = true, adults = false) => profileHop({ hash, kept, asked, here, adults });
  assert.deepEqual(at('', null, false), { keep: null, clean: false, back: '', go: ask }, 'nothing known here: ask malign.io');
  assert.deepEqual(at('', null, true), { keep: null, clean: false, back: '', go: ask }, 'still nothing known: ask again');
  assert.deepEqual(at('', 'teens', true), { keep: null, clean: false, back: '', go: '' }, 'known and asked today: stay');
  assert.deepEqual(at('', 'teens', false), { keep: null, clean: false, back: '', go: ask }, 'a new day: malign.io decides again');
  assert.deepEqual(at('#pip-age-none', 'teens'), { keep: '', clean: true, back: '', go: mars }, 'no profile on malign.io: finish it there');
  for (const age of ['kids', 'teens', 'youngadults', 'adults']) {
    assert.deepEqual(at('#pip-age-' + age + '~landed-0', null), { keep: age, clean: true, back: '#landed-0', go: '' }, 'an answer always stays: no loop');
    assert.equal(at('#pip-age-' + age, null, true, true).go, age === 'kids' || age === 'teens' ? mars : '', 'a page for adults sends the young back to Mars');
  }
  assert.deepEqual(at('#pip-age-kids<script>', null), { keep: null, clean: false, back: '', go: ask });
  for (const age of ['kids', 'teens']) assert.equal(at('', age, true, true).go, ask, 'a young age kept on a page for adults never opens it');
  assert.equal(at('', 'adults', true, true).go, '');
  for (const site of ['crossroads', 'playground']) {
    const shell = readFileSync(new URL(`../${site}/shell.js`, import.meta.url), 'utf8');
    assert.match(shell, /here: location\.origin \+ location\.pathname, adults/, 'what follows the page in an address is never sent to malign.io');
    assert.ok(shell.indexOf('profileHop({') < shell.indexOf('let age = viewFor('), 'the place is back in the address before the page reads it');
    assert.match(shell, /const PROFILE_HOSTS = \['malign\.me', 'malign\.tech', 'malign\.shop', 'shop\.malign\.me', 'shop\.malign\.tech'\];/, 'malign.io itself never hops');
    assert.match(shell, /if \(hop\.go && navigator\.onLine !== false && saved\('pip\.asked'\) === today\) \{/, 'offline, or in a browser that keeps nothing, nobody is sent anywhere');
  }
});

test('the passport is offered inside the introduction: on Mars after the age, before Pip’s questions, once per device', () => {
  const home = readFileSync(new URL('../crossroads/crossroads.js', import.meta.url), 'utf8');
  assert.match(home, /if \(!offered && !keptPassport\(\) && !keptAge\(\)\) \{[\s\S]{0,260}passportSteps\(panel,p\.key,\{ wanted, done:\(\)=>\{ offered=true; panel\.hidden=true; fly\(index\); \}/, 'a device Pip knows is not asked again');
  assert.match(home, /done:\(\)=>\{ asking=undefined; keepAge\(p\.key\); launch\(index\); \}/, 'the device learns its age group at lift-off, with or without a passport');
  const page = readFileSync(new URL('../crossroads/index.html', import.meta.url), 'utf8');
  assert.match(page, /<section class="workshop passport[^"]*" id="passport-panel" aria-label="Passport" hidden><\/section>/, 'the games sit in the page, under the same sky as the rocket');
  const steps = readFileSync(new URL('../crossroads/passport-steps.js', import.meta.url), 'utf8');
  assert.match(home, /const born=n===2 && !dated && !offered && !keptPassport\(\) && !keptAge\(\)/, 'a pilot Pip does not know meets the wheel in place of the four ages');
  assert.match(home, /passportSteps\(panel,null,\{\s+done:\(age\)=>\{ dated=offered=true; panel\.hidden=true; fly\(Math\.max\(0,PATHS\.findIndex\(\(p\)=>p\.key===age\)\)\); \}/, 'the age picks the flight path');
  assert.match(steps, /box\.value = ''; \/\/ the age is gone from the page as well/);
  assert.match(steps, /if \(isYoung\(found\.age\)\) keepAge\(found\.age\);/, 'a young age group is kept at once');
  assert.match(home, /back:\(how\)=>\{ dated=true; wanted=how==='pick'; offered=how==='visit'; if \(learnedYoung\(\)\) return; stage\(2\);/, 'and going back never offers that device the grown-ups’ paths');
  assert.doesNotMatch(home, /back:cancel|'click',cancel\)/);
  assert.match(steps, /press\('Skip\. I will pick my age group', \(\) => back\('pick'\), 'text-action'\)/, 'nobody has to give an age: the four groups can be picked by hand');
  assert.match(steps, /card\('👋', 'Just visiting', known \? done : \(\) => back\('visit'\)\)/, 'nobody has to make a passport');
  assert.match(steps, /press\('Draw it for me'/, 'the star game can be finished without playing');
  assert.match(steps, /press\('No passport after all', done, 'text-action'\)/, 'and the lock can be left');
  assert.doesNotMatch(steps, /localStorage|sessionStorage|document\.cookie|fetch\(|sendBeacon|XMLHttpRequest|setInterval|score/, 'nothing kept or sent here, no clock and no score');
});

test('the seven stars of an animal are always the same seven, and all inside the sky', () => {
  const source = readFileSync(new URL('../crossroads/passport-steps.js', import.meta.url), 'utf8');
  const body = /export function starsOf\(animal\) \{([\s\S]*?)\n\}\n/.exec(source);
  assert.ok(body);
  const starsOf = new Function('animal', 'const STARS = 7;' + body[1]);
  for (let animal = 0; animal < 12; animal++) {
    const stars = starsOf(animal);
    assert.equal(stars.length, 7);
    assert.deepEqual(stars, starsOf(animal));
    for (const [x, y] of stars) assert.ok(x >= 24 && x <= 276 && y >= 24 && y <= 176, `animal ${animal}: ${x}, ${y}`);
  }
});

test('Mars tells a young device which age group it keeps and where to change it, and a search engine’s reader never hops', () => {
  const home = readFileSync(new URL('../crossroads/crossroads.js', import.meta.url), 'utf8');
  assert.match(home, /if \(youngDevice\) \{\n  const note = document\.createElement\('a'\)[\s\S]{0,400}note\.href = 'passport\.html';[\s\S]{0,300}'This device flies as'/);
  for (const site of ['crossroads', 'playground']) {
    const shell = readFileSync(new URL(`../${site}/shell.js`, import.meta.url), 'utf8');
    const found = /const reader = \/(.+)\/i\.test\(navigator\.userAgent\);[\s\S]*?\n} else if \(!reader && \(bookshop \|\| /.exec(shell);
    assert.ok(found, site);
    const reader = new RegExp(found[1], 'i');
    for (const agent of ['Mozilla/5.0 (compatible; Googlebot/2.1)', 'Mozilla/5.0 (compatible; bingbot/2.0)', 'Baiduspider/2.0', 'bot']) assert.match(agent, reader);
    for (const agent of ['Mozilla/5.0 (Linux; Android 13; CUBOT NOTE 30) Chrome/140.0 Mobile Safari/537.36', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Version/18.0 Mobile Safari/604.1']) assert.doesNotMatch(agent, reader, 'a phone always hops');
  }
});

import { stampKept } from '../crossroads/passport-store.js';
import { INTRO_STAMPS, STAMPS, YOUNG_STAMPS } from '../crossroads/passport-core.js';

test('a stamp earned on malign.io goes into the kept passport once, under the same lock, and never without a passport', async () => {
  const b = box();
  assert.equal(stampKept('landed', b), false);
  assert.equal(b.data.size, 0);
  keepPassport(newPassport({ lang: 'en', age: 'kids', name: [1, 2], animal: 0, element: 'wood' }), await lockFor('1357'), b);
  assert.equal(stampKept('landed', b), true);
  assert.equal(stampKept('landed', b), false);
  const kept = keptPassport(b);
  assert.deepEqual(kept?.passport.stamps, ['landed']);
  assert.equal(await opens('1357', kept), true);
});

test('badges are stamps on the device only: one for each small game, the Senate’s never for the young, and nothing is sent or timed', () => {
  const code = readFileSync(new URL('../crossroads/passport-badges.js', import.meta.url), 'utf8');
  const stamps = /** @type {string[]} */ ([...STAMPS]);
  const art = code.match(/STAMP_ART = Object\.freeze\(\{(.+?)\}\);/)?.[1] ?? '';
  assert.deepEqual([...art.matchAll(/(\w+): \[/g)].map((m) => m[1]), stamps);
  const tour = readFileSync(new URL('../crossroads/tour.js', import.meta.url), 'utf8');
  const screens = [...tour.matchAll(/\{ id: '(\w+)', name:/g)].map((m) => m[1]);
  assert.equal(screens.length, 11);
  for (const id of screens) assert.ok(stamps.includes(id), id);
  assert.ok(!YOUNG_STAMPS.some((stamp) => stamp === 'dao') && stamps.includes('dao'));
  assert.deepEqual([...INTRO_STAMPS], ['builder', 'animal', 'pilot', 'thinker', 'flyer', 'landed']);
  assert.doesNotMatch(readFileSync(new URL('../crossroads/passport-menu.js', import.meta.url), 'utf8'), /\.element\b/, 'the menu opens without the PIN, so it never shows the element, which with the animal tells the birth year');
  for (const file of ['passport-badges.js', 'passport-menu.js'])
    assert.doesNotMatch(readFileSync(new URL(`../crossroads/${file}`, import.meta.url), 'utf8'), /fetch\(|XMLHttpRequest|sendBeacon|WebSocket|Date\.now|new Date|localStorage|sessionStorage|cookie|streak|score/i, file);
});

import { LEDGER_OPEN, ledgerRecord } from '../crossroads/passport-core.js';

test('the public ledger is for grown-ups only, holds nothing that names a device or a person, and is not open', () => {
  const young = newPassport({ lang: 'sk', age: 'teens', name: [3, 14], animal: 4, element: 'water' });
  assert.equal(ledgerRecord(young), null);
  assert.equal(ledgerRecord({ ...young, age: 'kids' }), null);
  const grown = addStamp(newPassport({ lang: 'sk', age: 'adults', name: [3, 14], animal: 4, element: 'water' }), 'landed');
  assert.deepEqual(ledgerRecord(grown), { name: nameWords([3, 14]), animal: 4, age: 'adults', stamps: ['landed'] });
  assert.equal(LEDGER_OPEN, false);
  for (const file of ['passport.js', 'passport-badges.js', 'passport-steps.js', 'passport-desk.js', 'zodiac-wheel.js', 'passport-store.js', 'passport-core.js'])
    assert.doesNotMatch(readFileSync(new URL(`../crossroads/${file}`, import.meta.url), 'utf8'), /fetch\(|XMLHttpRequest|sendBeacon|WebSocket/, file);
});

test('the full game pages say that they were played, and only the passport menu turns that into a stamp', () => {
  const said = { 'family.js': 'family', 'beat.js': 'beat', 'journey.js': 'journey' };
  for (const [file, stamp] of Object.entries(said)) {
    const code = readFileSync(new URL(`../crossroads/${file}`, import.meta.url), 'utf8');
    assert.ok(code.includes(`new CustomEvent('pip-played', { detail: '${stamp}' })`), file);
    assert.doesNotMatch(code, /from '\.\/passport-/, `${file} loads nothing of the passport`);
  }
  assert.match(readFileSync(new URL('../crossroads/family.js', import.meta.url), 'utf8'), /function turn\([\s\S]{0,300}pip-played/, 'the last wish balances the family as well as a heart does');
  const menu = readFileSync(new URL('../crossroads/passport-menu.js', import.meta.url), 'utf8');
  assert.match(menu, /addEventListener\('pip-played'[\s\S]{0,200}isStamp\(stamp\)\) earn\(stamp\)/);
  const book = readFileSync(new URL('../crossroads/passport-badges.js', import.meta.url), 'utf8');
  for (const way of book.match(/STAMP_WAY = [^;]+;/)?.[0].matchAll(/'([\w-]+\.html)[#'][\w-]*/g) ?? []) assert.ok(readFileSync(new URL(`../crossroads/${way[1]}`, import.meta.url)), way[1]);
});

import { MOST_PILOTS, flyAs, keptPilots, lockToYoungest } from '../crossroads/passport-store.js';

test('a family keeps several passports on one device: one pilot flies, each has their own stamps, and the device follows the youngest', async () => {
  const b = box();
  const child = newPassport({ lang: 'sk', age: 'kids', name: [1, 2], animal: 3, element: 'fire' }), parent = newPassport({ lang: 'sk', age: 'adults', name: [5, 6], animal: 7, element: 'earth' });
  // a device from before, with one passport in the old shape, is a crew of one
  b.data.set('pip.passport', JSON.stringify({ passport: child, ...(await lockFor('1111')) }));
  assert.deepEqual(keptPilots(b).pilots.map((one) => one.passport), [child]);
  keepAge('kids', { box: b });
  assert.equal(keepPassport(parent, await lockFor('2222'), b, { add: true }), true);
  assert.equal(keptPilots(b).flying, 1, 'the new pilot flies');
  assert.equal(keptAge(b), 'kids', 'making a grown-up passport does not raise the device');
  assert.equal(stampKept('landed', b), true);
  assert.deepEqual(keptPilots(b).pilots.map((one) => one.passport.stamps), [[], ['landed']], 'a stamp goes to the pilot who flies');
  assert.equal(await opens('2222', keptPassport(b)), true);
  assert.equal(await opens('1111', keptPassport(b)), false, 'each pilot has their own PIN');
  keepAge('adults', { box: b, unlocked: true });
  assert.equal(lockToYoungest(b), 'kids', 'locked, the device flies as its youngest pilot');
  assert.equal(keptPilots(b).flying, 0, 'and that pilot takes the seat, so a child earns no stamps for a parent');
  assert.equal(flyAs(0, b), true);
  assert.deepEqual(keptPassport(b)?.passport, child);
  assert.equal(flyAs(5, b), false);
  keepAge('adults', { box: b, unlocked: true });
  forget(b);
  assert.deepEqual(keptPilots(b).pilots.map((one) => one.passport.age), ['adults'], 'forgetting removes the flying pilot only');
  assert.equal(keptAge(b), 'adults', 'and the age group stays as it was');
  keepPassport(child, await lockFor('1111'), b, { add: true });
  flyAs(0, b);
  forget(b);
  assert.deepEqual([keptPassport(b)?.passport.age, keptAge(b)], ['kids', 'kids'], 'a parent who leaves does not leave the door open for the child');
  forget(b);
  assert.equal(b.data.size, 0, 'with the last passport everything goes');
  for (let i = 0; i < MOST_PILOTS + 2; i++) keepPassport(child, await lockFor('1111'), b, { add: true });
  assert.equal(keptPilots(b).pilots.length, MOST_PILOTS);
  assert.doesNotMatch(plain(b.data.get('pip.passport')), /1111|born|\d{4}-\d{2}-\d{2}/);
});

import { STAR_ANIMALS } from '../crossroads/star-animal.js';
import { ANIMALS as GARDEN_ANIMALS } from '../playground/animals.js';

test('the star animal beside Pip is the garden’s own drawing of that animal, read from the passport and sent nowhere', () => {
  const order = ['rat', 'ox', 'tiger', 'rabbit', 'dragon', 'snake', 'horse', 'goat', 'monkey', 'rooster', 'dog', 'pig'];
  assert.deepEqual(STAR_ANIMALS.map((rows) => [...rows]), order.map((key) => [...(GARDEN_ANIMALS.find((animal) => animal.key === key)?.rows ?? [])]));
  const code = readFileSync(new URL('../crossroads/star-animal.js', import.meta.url), 'utf8');
  assert.doesNotMatch(code, /localStorage|sessionStorage|fetch\(|sendBeacon|XMLHttpRequest|WebSocket|import /);
  assert.doesNotMatch(code, /id: '(crew|build|kids|teens|youngadults|adults|books)'/, 'no part of the drawing has the name of an address, or the page scrolls to it');
  assert.match(readFileSync(new URL('../crossroads/crossroads.js', import.meta.url), 'utf8'), /showStarAnimal\(animal, animal===null \? \[\] : starsOf\(animal\), passport\?\.wear, pilots\.filter\(\(_, i\) => i!==flying\)\.map\(\(one\) => \(\{ animal: one\.passport\.animal, wear: one\.passport\.wear \}\)\)\);/);
});

test('an earned stamp can be tapped to thump, a full book turns gold, and the element colours only the card behind the PIN', () => {
  const badges = readFileSync(new URL('../crossroads/passport-badges.js', import.meta.url), 'utf8');
  assert.match(badges, /earned \? make\('button'\) : make\('a'\)/);
  assert.match(badges, /got\.length === list\.length \? 'vn-pp-tally full'/);
  const shell = readFileSync(new URL('../crossroads/shell.css', import.meta.url), 'utf8');
  assert.match(shell, /prefers-reduced-motion: no-preference\) \{\s+body:not\(\.vn-larger\) \.vn-pp-stamps li\.got > button\.thump/);
  // The menu opens without the PIN, and animal with element tells the birth year.
  assert.doesNotMatch(readFileSync(new URL('../crossroads/passport-menu.js', import.meta.url), 'utf8'), /dataset\.element|\.element\b/);
  assert.match(readFileSync(new URL('../crossroads/passport.js', import.meta.url), 'utf8'), /box\.dataset\.element = passport\.element/);
});

import { COVERS, withCover, ledgerRecord as recordFor } from '../crossroads/passport-core.js';
import { coverKept, keepPassport as keepOne, keptPassport as keptOne } from '../crossroads/passport-store.js';

test('a passport has one of five covers, kept on the device under the same lock, and the cover goes nowhere else', () => {
  const passport = newPassport({ lang: 'en', age: 'adults', name: [0, 0] });
  assert.equal(passport.cover, 'blue');
  assert.equal(safePassport({ ...passport, cover: 'tartan' })?.cover, 'blue'); // an older or a broken record gets the first cover
  assert.throws(() => withCover(passport, /** @type {any} */ ('tartan')), RangeError);
  /** @type {Map<string, string>} */
  const held = new Map(), box = { getItem: (/** @type {string} */ key) => held.get(key) ?? null, setItem: (/** @type {string} */ key, /** @type {string} */ value) => void held.set(key, value), removeItem: (/** @type {string} */ key) => void held.delete(key) };
  assert.equal(coverKept('red', box), false); // no passport, no cover
  keepOne(passport, { salt: 'aa', lock: 'bb' }, box);
  for (const cover of COVERS) { assert.equal(coverKept(cover, box), true); assert.equal(keptOne(box)?.passport.cover, cover); }
  assert.equal(keptOne(box)?.lock, 'bb');
  assert.ok(!('cover' in /** @type {object} */ (recordFor(withCover(passport, 'red')))));
  const page = readFileSync(new URL('../crossroads/passport.css', import.meta.url), 'utf8');
  assert.match(page, /@media print \{\s+body \* \{ visibility: hidden; \}\s+:is\(\.pp-card, \.pp-leaf\), :is\(\.pp-card, \.pp-leaf\) \* \{ visibility: visible; \}/);
});

import { JOBS, boardCard as cardFor, withJob } from '../crossroads/passport-core.js';
import { jobKept, oneBook as bookOf } from '../crossroads/passport-store.js';
import { patternOf as ringsOf } from '../crossroads/passport-pattern.js';

test('a pilot picks a job in the crew; it stays behind the PIN and goes nowhere else', () => {
  const passport = newPassport({ lang: 'en', age: 'adults', name: [0, 0], animal: 4, element: 'water' });
  assert.equal(passport.job, 'none');
  assert.equal(safePassport({ ...passport, job: 'captain' })?.job, 'none');
  assert.throws(() => withJob(passport, /** @type {any} */ ('captain')), RangeError);
  /** @type {Map<string, string>} */
  const held = new Map(), box = { getItem: (/** @type {string} */ key) => held.get(key) ?? null, setItem: (/** @type {string} */ key, /** @type {string} */ value) => void held.set(key, value), removeItem: (/** @type {string} */ key) => void held.delete(key) };
  assert.equal(jobKept('gardener', box), false); // no passport, no job
  keepOne(passport, { salt: 'aa', lock: 'bb' }, box);
  for (const job of JOBS) { assert.equal(jobKept(job, box), true); assert.equal(keptOne(box)?.passport.job, job); }
  const grown = withJob(passport, 'gardener'), all = JSON.stringify([recordFor(grown), cardFor(grown, 'Raven', { animal: true, stamps: true, stars: true })]);
  assert.doesNotMatch(all, /gardener|job/);
  assert.deepEqual(ringsOf(grown), ringsOf(passport), 'a pattern that is there already stays as it is');
  // Two copies of one passport: the job of the copy that was changed later.
  const salt = 'a'.repeat(32), lock = 'b'.repeat(64), book = (/** @type {import('../crossroads/passport-core.js').Passport} */ one, /** @type {number} */ turn) => ({ age: one.age, seat: 0, pilots: [{ passport: one, salt, lock, turn }], flying: salt, gone: [] });
  assert.equal(bookOf(book(passport, 1), book(grown, 2)).pilots[0].passport.job, 'gardener');
  assert.equal(bookOf(book(passport, 3), book(grown, 2)).pilots[0].passport.job, 'none');
  // The menu and the closed passport are seen without the PIN.
  const page = readFileSync(new URL('../crossroads/passport.js', import.meta.url), 'utf8'), closed = page.split('function shut(')[1].split('\n}')[0];
  assert.doesNotMatch(closed, /element|\.job|\.mark|\.age|stamps/);
  assert.doesNotMatch(readFileSync(new URL('../crossroads/passport-menu.js', import.meta.url), 'utf8'), /\.job\b/);
});

import { WEARS, withWear } from '../crossroads/passport-core.js';
import { WEAR_ART } from '../crossroads/star-animal.js';
import { wearKept } from '../crossroads/passport-store.js';

test('the star animal can wear one of four things, a choice kept with the passport and left out of the ledger', () => {
  const passport = newPassport({ lang: 'en', age: 'adults', name: [0, 0], animal: 4, element: 'water' });
  assert.equal(passport.wear, 'none');
  assert.equal(safePassport({ ...passport, wear: 'sword' })?.wear, 'none');
  assert.throws(() => withWear(passport, /** @type {any} */ ('sword')), RangeError);
  assert.deepEqual(Object.keys(WEAR_ART), WEARS.filter((wear) => wear !== 'none'));
  for (const [colour, rows] of Object.values(WEAR_ART)) { assert.match(colour, /^#[0-9A-F]{6}$/); assert.ok(rows.every((row) => row.length === rows[0].length && /^[#.]+$/.test(row))); }
  /** @type {Map<string, string>} */
  const held = new Map(), box = { getItem: (/** @type {string} */ key) => held.get(key) ?? null, setItem: (/** @type {string} */ key, /** @type {string} */ value) => void held.set(key, value), removeItem: (/** @type {string} */ key) => void held.delete(key) };
  assert.equal(wearKept('hat', box), false);
  keepOne(passport, { salt: 'aa', lock: 'bb' }, box);
  assert.equal(wearKept('crown', box), true);
  assert.equal(keptOne(box)?.passport.wear, 'crown');
  assert.ok(!('wear' in /** @type {object} */ (recordFor(withWear(passport, 'hat')))));
});

import { medalFor } from '../crossroads/passport-core.js';

test('a medal comes at a third, two thirds and all of the stamps, and the treasure map leads only to the games', () => {
  assert.deepEqual([0, 5, 6, 10, 11, 15, 16].map((got) => medalFor(got, 16)), [null, null, 'bronze', 'bronze', 'silver', 'silver', 'gold']);
  assert.deepEqual([5, 6, 11, 12, 17].map((got) => medalFor(got, 17)), [null, 'bronze', 'bronze', 'silver', 'gold']);
  const badges = readFileSync(new URL('../crossroads/passport-badges.js', import.meta.url), 'utf8');
  assert.match(badges, /href: wayTo\(stamp\)/);
  assert.match(badges, /const way = STAMP_WAY\[stamp\] \|\| 'index\.html#build';/);
  assert.match(readFileSync(new URL('../crossroads/passport.css', import.meta.url), 'utf8'), /body:not\(\.vn-larger\) \.pp-stop\.next circle \{ animation/);
});

import { HIDDEN, withFound } from '../crossroads/passport-core.js';
import { foundKept } from '../crossroads/passport-store.js';

test('a hidden star is found once per page, kept as the page’s name with the passport, and never leaves the device', () => {
  const passport = newPassport({ lang: 'en', age: 'adults', name: [0, 0] });
  assert.deepEqual(passport.found, []);
  assert.deepEqual(safePassport({ ...passport, found: ['music', 'bank', 'index', 'music'] })?.found, ['index', 'music']);
  assert.throws(() => withFound(passport, 'bank'), RangeError);
  assert.equal(withFound(withFound(passport, 'map'), 'map').found.length, 1);
  /** @type {Map<string, string>} */
  const held = new Map(), box = { getItem: (/** @type {string} */ key) => held.get(key) ?? null, setItem: (/** @type {string} */ key, /** @type {string} */ value) => void held.set(key, value), removeItem: (/** @type {string} */ key) => void held.delete(key) };
  assert.equal(foundKept('map', box), false); // no passport, no star
  keepOne(passport, { salt: 'aa', lock: 'bb' }, box);
  assert.equal(foundKept('map', box), true);
  assert.equal(foundKept('map', box), false);
  for (const page of HIDDEN) foundKept(page, box);
  assert.deepEqual(keptOne(box)?.passport.found, [...HIDDEN]);
  assert.ok(!('found' in /** @type {object} */ (recordFor(withFound(passport, 'map')))));
  const shell = readFileSync(new URL('../crossroads/shell.css', import.meta.url), 'utf8');
  assert.match(shell, /body:not\(\.vn-larger\) \.vn-hidden-star span \{[^}]*animation/);
  const badges = readFileSync(new URL('../crossroads/passport-badges.js', import.meta.url), 'utf8');
  assert.match(badges, /const star = make\('button', 'vn-hidden-star'\)/);
  assert.match(badges, /new ResizeObserver\(\(\) => clearOfLinks\(star, home\)\)/, 'the star never lies on a link or a button');
});

import { NO_MARK, markCells, markOf, withMark } from '../crossroads/passport-core.js';
import { markKept } from '../crossroads/passport-store.js';

test('a pilot’s own badge is 64 cells kept with the passport, and it never leaves the device', () => {
  const passport = newPassport({ lang: 'en', age: 'kids', name: [0, 0] });
  assert.equal(passport.mark, NO_MARK);
  assert.equal(safePassport({ ...passport, mark: 'hello' })?.mark, NO_MARK);
  assert.throws(() => withMark(passport, 'zz'), RangeError);
  const cells = markCells('8000000000000001');
  assert.equal(cells.length, 64);
  assert.deepEqual([cells[0], cells[1], cells[63]], [true, false, true]);
  assert.equal(markOf(cells), '8000000000000001');
  assert.match(readFileSync(new URL('../crossroads/passport.css', import.meta.url), 'utf8'), /\.pp-mark\[hidden\] \{ display: none; \}/, 'an empty badge leaves no empty frame on the card');
  /** @type {Map<string, string>} */
  const held = new Map(), box = { getItem: (/** @type {string} */ key) => held.get(key) ?? null, setItem: (/** @type {string} */ key, /** @type {string} */ value) => void held.set(key, value), removeItem: (/** @type {string} */ key) => void held.delete(key) };
  keepOne(passport, { salt: 'aa', lock: 'bb' }, box);
  assert.equal(markKept('ff000000000000ff', box), true);
  assert.equal(keptOne(box)?.passport.mark, 'ff000000000000ff');
  assert.equal(recordFor(withMark(newPassport({ lang: 'en', age: 'adults', name: [0, 0] }), 'ff000000000000ff'))?.name, 'Comet Otter');
  assert.ok(!('mark' in /** @type {object} */ (recordFor(withMark(newPassport({ lang: 'en', age: 'adults', name: [0, 0] }), 'ff000000000000ff')))));
  assert.deepEqual(readPass(packPass(passFor(withMark(passport, 'ff000000000000ff'), 'kids'))), { age: 'kids', name: [0, 0] }, 'nor in the boarding pass');
});

import { withMet } from '../crossroads/passport-core.js';
import { metKept } from '../crossroads/passport-store.js';

test('the sticker album keeps the number of an animal met in the zodiac game, never the made-up date, on the device only', () => {
  const passport = newPassport({ lang: 'en', age: 'adults', name: [0, 0] });
  assert.deepEqual(passport.met, []);
  assert.deepEqual(safePassport({ ...passport, met: [7, 99, 2, 'x', 7] })?.met, [2, 7]);
  assert.throws(() => withMet(passport, 12), RangeError);
  assert.deepEqual(withMet(withMet(withMet(passport, 9), 3), 9).met, [3, 9]);
  /** @type {Map<string, string>} */
  const held = new Map(), box = { getItem: (/** @type {string} */ key) => held.get(key) ?? null, setItem: (/** @type {string} */ key, /** @type {string} */ value) => void held.set(key, value), removeItem: (/** @type {string} */ key) => void held.delete(key) };
  assert.equal(metKept(4, box), false);
  keepOne(passport, { salt: 'aa', lock: 'bb' }, box);
  assert.equal(metKept(4, box), true);
  assert.equal(metKept(4, box), false);
  assert.ok(!('met' in /** @type {object} */ (recordFor(withMet(passport, 4)))));
  assert.match(readFileSync(new URL('../crossroads/zodiac-game.js', import.meta.url), 'utf8'), /new CustomEvent\('pip-met', \{ detail: animal \}\)/);
  assert.match(readFileSync(new URL('../crossroads/passport.js', import.meta.url), 'utf8'), /way\.href = marsPage\('roadmap\.html#zodiac'\)/, 'the album leads to the game itself: the page shows one screen at a time');
});

test('the grown-ups’ corner says what the device keeps, and every field of a passport is covered by its words', () => {
  const page = readFileSync(new URL('../crossroads/passport.js', import.meta.url), 'utf8');
  assert.match(page, /This device keeps a made-up name, an animal and its element, an age group, the badges, the presents you caught, your knock, what you chose and drew here, and a PIN lock\. Nothing else\./);
  assert.match(page, /The stamps of the garden and the workshop and the pictures in the cabin are kept with it\./);
  assert.match(page, /Nothing is sent\. There is no account, no tracking and no advertising\./);
  // A new field in the passport must be one the corner's first sentence covers: change both together.
  assert.deepEqual(Object.keys(newPassport({ lang: 'en', age: 'kids', name: [0, 0] })).sort(), ['age', 'animal', 'away', 'cover', 'element', 'found', 'gifts', 'job', 'knock', 'lang', 'look', 'mark', 'met', 'name', 'rocket', 'share', 'sound', 'stamps', 'tune', 'v', 'wear', 'worlds']);
});

test('Pip tells one approved story for each of the twelve animals, and says first that it is not about the child', () => {
  const page = readFileSync(new URL('../crossroads/passport.js', import.meta.url), 'utf8'), list = page.split('const STORY = [')[1].split('];')[0];
  assert.equal(list.trim().split('\n').length, 12);
  for (const animal of ['Rat', 'Ox', 'Tiger', 'Rabbit', 'Dragon', 'Snake', 'Horse', 'Goat', 'Monkey', 'Rooster', 'Dog', 'Pig']) assert.match(list, new RegExp(`The ${animal} `));
  assert.match(page, /This is an old story about a race across a river\. It is about the animals, not about you\./);
  assert.doesNotMatch(list, /\byou are\b|\byou will\b|lucky|unlucky|destiny|fortune/i);
});

test('a word traveller flies in another language than the passport was made in, and the badge sound is off until turned on', async () => {
  const core = await import('../crossroads/passport-core.js');
  const passport = core.newPassport({ lang: 'sk', age: 'kids', name: [0, 0] });
  assert.equal(core.spokeAnother(passport, 'sk'), false);
  assert.equal(core.spokeAnother(passport, 'sk-SK'), false);
  assert.equal(core.spokeAnother(passport, 'en'), true);
  assert.ok(core.YOUNG_STAMPS.includes('words') && !core.INTRO_STAMPS.includes('words'));
  assert.deepEqual([core.YOUNG_STAMPS.length, core.STAMPS.length], [17, 18]);
  assert.equal(passport.sound, false);
  assert.equal(core.withSound(passport, true).sound, true);
  assert.equal(core.safePassport({ ...passport, sound: 'yes' })?.sound, false);
  assert.equal('sound' in core.ledgerRecord(core.withSound({ ...passport, age: 'adults' }, true)), false);
  const badges = readFileSync(new URL('../crossroads/passport-badges.js', import.meta.url), 'utf8');
  assert.doesNotMatch(badges, /new Audio\(|fetch\(|\.mp3|\.ogg|\.wav/);
  assert.match(badges, /!navigator\.userActivation\.hasBeenActive\) return;/, 'no note waits for a later tap');
});

test('the visitors’ board is for grown-ups only, shows only what was ticked, and is not open', async () => {
  const core = await import('../crossroads/passport-core.js');
  const grown = { ...core.newPassport({ lang: 'en', age: 'adults', name: [3, 14], animal: 4, element: 'water' }), stamps: /** @type {import('../crossroads/passport-core.js').Stamp[]} */ (['landed']) };
  assert.equal(core.BOARD_OPEN, false);
  for (const age of /** @type {const} */ (['kids', 'teens'])) assert.equal(core.boardCard({ ...grown, age }, 'Raven', { animal: true, stamps: true, stars: true }), null);
  assert.deepEqual(core.boardCard(grown, ' Raven7 '), { name: 'Raven7' });
  assert.deepEqual(core.boardCard({ ...grown, age: 'youngadults' }, 'Havran', { animal: true, stamps: true, stars: true }), { name: 'Havran', animal: 4, stamps: ['landed'], stars: 0 });
  for (const bad of ['ab', 'a'.repeat(17), 'two words', 'me@home.io', 'first.last', '', null, 12345]) assert.equal(core.boardName(bad), null);
  assert.equal(core.boardName('Ľubica'), 'Ľubica');
  for (const name of ['हिमानी', 'আকাশী', 'น้ำใจ', 'مُحَمَّد', 'こんにちは', 'Đặng']) assert.equal(core.boardName(name), name.normalize('NFC'), 'letters with their marks are letters');
  assert.equal(core.boardName('a\u0301\u0301\u0301\u0301\u0301bc'), null, 'but no towers of marks');
  const all = JSON.stringify(core.boardCard(grown, 'Raven', { animal: true, stamps: true, stars: true }));
  for (const never of ['water', 'adults', core.nameWords([3, 14]), 'lang', 'mark', 'cover']) assert.equal(all.includes(never), false);
  const page = readFileSync(new URL('../crossroads/passport.js', import.meta.url), 'utf8'), part = page.split('function board(')[1].split('\nfunction ')[0];
  assert.doesNotMatch(part, /fetch\(|sendBeacon|XMLHttpRequest|localStorage|Kept\(|keepPassport/);
  assert.match(part, /go\.disabled = !BOARD_OPEN/);
});

// ---------- the boarding pass to the garden and the workshop ----------
import { landPass } from '../crossroads/navigation.js';

test('only the garden and the workshop get the animal and the made-up name, and only when they ask', () => {
  const passport = newPassport({ lang: 'cs', age: 'adults', name: [3, 7], animal: 4, element: 'water' });
  const ask = (/** @type {string} */ to, pass = '&pass=1') => '?to=' + encodeURIComponent(to) + pass;
  for (const host of ['malign.me', 'malign.tech']) {
    const back = new URL(ageAnswer(ask(`https://${host}/#games`), 'kids', passport) || '');
    assert.equal(back.host, host);
    assert.deepEqual(landPass(back.hash), { hash: '#pip-age-kids~games', pass: packPass({ age: 'kids', animal: 4, name: [3, 7] }) }, 'the age group is the one the device keeps, not the passport’s');
    assert.equal(ageAnswer(ask(`https://${host}/`, ''), 'kids', passport), `https://${host}/#pip-age-kids`, 'an older copy of the site gets the answer it knows');
    assert.equal(ageAnswer(ask(`https://${host}/`), 'kids', null), `https://${host}/#pip-age-kids`, 'just visiting');
    assert.equal(ageAnswer(ask(`https://${host}/`), null, passport), `https://${host}/#pip-age-none`);
    assert.equal(ageAnswer(ask(`https://${host}/#pass-abc`), 'kids', null), `https://${host}/#pip-age-kids`, 'an old pass is not carried along');
  }
  for (const host of PIP_HOSTS.filter((one) => !['malign.me', 'malign.tech'].includes(one)))
    assert.equal(ageAnswer(ask(`https://${host}/`), 'adults', passport), `https://${host}/#pip-age-adults`, host);
  assert.equal(ageAnswer(ask('https://example.com/'), 'adults', passport), null);
});

test('an arriving pass is read as the plain age answer, a pass without an animal still names its pilot, and anything else is left alone', () => {
  assert.deepEqual(landPass(packPass({ age: 'teens', name: [0, 0] }) + '~landed-0'), { hash: '#pip-age-teens~landed-0', pass: packPass({ age: 'teens', name: [0, 0] }) });
  assert.deepEqual(passFor({ animal: null, name: [0, 0] }, 'teens'), { age: 'teens', name: [0, 0] });
  for (const hash of ['', '#games', '#pip-age-kids~games', '#pass-zzz', '#pass-']) assert.deepEqual(landPass(hash), { hash, pass: '' });
  const wide = '#pass-' + Buffer.from(JSON.stringify({ age: 'kids', animal: 12, name: [NAME_FIRST.length, 0] })).toString('base64url');
  assert.deepEqual(readPass(wide), { age: 'kids' }, 'places outside the lists are dropped');
  const here = 'https://malign.me/';
  assert.equal(profileHop({ hash: '', kept: null, asked: false, here, adults: false, pass: true }).go, AGE_ANSWER + '?to=' + encodeURIComponent(here) + '&pass=1');
});

// ---------- how a passport is kept (owner, 30 Dec 2026) ----------
import { SHARES, withShare } from '../crossroads/passport-core.js';
import { shareKept } from '../crossroads/passport-store.js';
import { animalIndex } from '../crossroads/zodiac-calendar.js';

test('a grown-up may wish to share a passport, the young never, and the wish travels nowhere', () => {
  const grown = newPassport({ lang: 'en', age: 'adults', name: [20, 20], animal: 4, element: 'water' }), child = newPassport({ lang: 'en', age: 'kids', name: [20, 20] });
  assert.equal(grown.share, 'device', 'the private answer is the one picked to begin with');
  assert.equal(withShare(grown, 'public').share, 'public');
  assert.throws(() => withShare(grown, /** @type {any} */ ('everyone')), RangeError);
  for (const age of /** @type {const} */ (['kids', 'teens'])) for (const share of SHARES) assert.equal(safePassport({ ...child, age, share })?.share, 'device');
  assert.throws(() => withShare(child, 'partly'), RangeError);
  const b = box();
  assert.equal(shareKept('public', b), false, 'no passport, no wish');
  keepPassport(grown, { salt: 'aa', lock: 'bb' }, b);
  assert.equal(shareKept('partly', b), true);
  assert.equal(keptPassport(b)?.passport.share, 'partly');
  keepPassport(child, { salt: 'aa', lock: 'bb' }, b);
  assert.equal(shareKept('public', b), false);
  assert.equal(keptPassport(b)?.passport.share, 'device');
  assert.deepEqual(Object.keys(readPass(packPass(passFor(withShare(grown, 'public'), 'adults'))) ?? {}).sort(), ['age', 'animal', 'name']);
  assert.ok(!('share' in /** @type {object} */ (ledgerRecord(withShare(grown, 'public')))));
});

test('passport control shows the young no way to share, never the element, and Pip’s own sign is true', () => {
  const desk = readFileSync(new URL('../crossroads/passport-desk.js', import.meta.url), 'utf8');
  assert.match(desk, /export function shareCards\(passport\) \{\n  if \(isYoung\(passport\.age\)\) return \[\];/);
  assert.doesNotMatch(desk, /\.element\b|localStorage/);
  assert.match(desk, /Nothing is shared yet: the board is not open/);
  // Pip was born on 1 January 2027, before Chinese New Year: still the year of the Fire Horse.
  assert.equal(animalIndex(2027, 1, 1), 6);
  assert.deepEqual(fromAge(0, { year: 2027, month: 1, day: 1 })?.signs.at(-1)?.element, 'fire');
  const home = readFileSync(new URL('../crossroads/crossroads.js', import.meta.url), 'utf8');
  assert.match(home, /if \(!fresh \|\| !passport\) return;\n  fresh=false;/, 'once for a new passport');
});

// ---------- the makers' pages on malign.me (malign.me/makers/) ----------
import { isMakers, siteView, stopPath, destination, largerLink, viewLink as makersLink } from '../crossroads/navigation.js';

test('the makers’ pages are for every age: they learn the kept age group, and send nobody away', () => {
  const classes = /** @type {DOMTokenList} */ (/** @type {unknown} */ ({ contains: () => false })), here = 'https://malign.me/makers/muses.html';
  const at = (/** @type {string} */ hash, /** @type {string | null} */ kept, asked = true) => profileHop({ hash, kept, asked, here, adults: false, open: true });
  assert.equal(at('', null, false).go, AGE_ANSWER + '?to=' + encodeURIComponent(here), 'asked once a day');
  assert.equal(at('#pip-age-none', null).go, '', 'a visitor without a profile stays and reads');
  assert.equal(at('', '').go, '', 'and is not asked again on every page');
  assert.equal(at('#pip-age-kids', null).keep, 'kids', 'a young device stays young here');
  for (const path of ['/makers/muses.html', '/de/makers/muse-gaia.html']) {
    assert.ok(isMakers('malign.me', path));
    assert.equal(siteView('malign.me', classes, path), '');
    assert.doesNotMatch(stopPath(path), /makers|de\//);
    assert.equal(destination(new URL('https://malign.me' + path)), 'The muses');
  }
  for (const path of ['/', '/kids-talk.html', '/makers', '/pip-books.html']) assert.equal(siteView('malign.me', classes, path), 'kids', path);
  for (const host of ['malign.tech', 'malign.io', 'malign.me.example']) assert.equal(isMakers(host, '/makers/muses.html'), false, host);
  assert.equal(makersLink(here, 'teens'), here + '#view-teens');
  assert.equal(largerLink(here), here + '?slow=1');
  assert.equal(largerLink('https://malign.me/pip-books.html'), 'https://malign.me/pip-books.html', 'the garden’s own pages never get it');
});

import { openChoices, patternOf } from '../crossroads/passport-pattern.js';
import { GIFTS, withGifts } from '../crossroads/passport-core.js';
import { giftsKept, oneBook } from '../crossroads/passport-store.js';

test('the pilot’s pattern comes from the pilot’s choices alone: the same ones draw it again, and any other one changes it', () => {
  const plain = newPassport({ lang: 'en', age: 'kids', name: [0, 0] }), said = (/** @type {object} */ one) => JSON.stringify(patternOf(one));
  assert.equal(said(plain), said({ ...plain }));
  assert.equal(said({}), said(plain), 'an older or an unfinished passport still has a pattern');
  const seen = new Set([said(plain)]);
  let all = 1;
  const other = (/** @type {object} */ change) => { seen.add(said({ ...plain, ...change })); all++; };
  for (const cover of COVERS.slice(1)) other({ cover });
  for (const wear of WEARS.slice(1)) other({ wear });
  for (const stamp of STAMPS) other({ stamps: [stamp] });
  for (const page of HIDDEN) other({ found: [page] });
  for (let animal = 0; animal < 12; animal++) other({ met: [animal] });
  for (let cell = 0; cell < 64; cell++) other({ mark: markOf(Array.from({ length: 64 }, (_, i) => i === cell)) });
  for (let gift = 0; gift < GIFTS; gift++) other({ gifts: [gift] });
  assert.equal(seen.size, all, 'every single choice shows');
  const mark = '8000f00000000f01';
  assert.equal(markOf(patternOf({ mark }).rings.flat().map((piece) => piece.bold)), mark, 'two different badges never draw the same rings');
});

test('the pilot’s pattern stays inside its frame', () => {
  for (const wear of WEARS) {
    const { rings, dots } = patternOf({ wear, stamps: [...STAMPS], found: [...HIDDEN], met: Array.from({ length: 12 }, (_, i) => i), gifts: Array.from({ length: GIFTS }, (_, i) => i) });
    assert.equal(dots.length, STAMPS.length + HIDDEN.length + 12 + GIFTS);
    for (const n of [...rings.flat().flatMap(({ d }) => (d.match(/-?[\d.]+/g) || []).map(Number)), ...dots.flatMap(({ x, y }) => [x, y])]) assert.ok(Math.abs(n) <= 104, `${wear} ${n}`);
  }
});

test('the pilot’s pattern tells no age, birth year, language or name, reads nothing of the device, and is neither kept nor sent', () => {
  const one = newPassport({ lang: 'en', age: 'kids', name: [0, 0], animal: 4, element: 'water' });
  const two = newPassport({ lang: 'sk', age: 'adults', name: [3, 14], animal: 9, element: 'fire' });
  assert.deepEqual(patternOf(one), patternOf(two));
  const read = (/** @type {string} */ file) => readFileSync(new URL(`../crossroads/${file}`, import.meta.url), 'utf8');
  const code = read('passport-pattern.js').replace(/^\s*\/\/.*$/gm, '');
  assert.doesNotMatch(code, /navigator|screen|userAgent|canvas|getContext|matchMedia|Intl|Date|random|crypto|performance|window|globalThis|localStorage|sessionStorage|indexedDB|cookie|fetch\(|XMLHttpRequest|sendBeacon|WebSocket|https?:\/\/(?!www\.w3\.org)/);
  for (const file of ['passport-menu.js', 'passport-badges.js', 'passport-core.js', 'passport-store.js', 'navigation.js', 'shell.js'])
    assert.doesNotMatch(read(file), /passport-pattern|pilotPattern/, `${file}: the pattern shows the drawn badge, so it is behind the PIN only`);
});

test('the goodbye’s print shows only what is seen without the PIN: never the drawn badge, the animals or anything about the pilot', () => {
  const one = newPassport({ lang: 'en', age: 'kids', name: [0, 0], animal: 4, element: 'water' }), drawn = { ...one, mark: 'ffff000000000000', met: [1, 2, 4], stamps: STAMPS.slice(0, 3) };
  assert.deepEqual(patternOf(openChoices(drawn)), patternOf(openChoices({ ...one, stamps: STAMPS.slice(0, 3) })));
  assert.deepEqual(Object.keys(openChoices(drawn)).sort(), ['cover', 'found', 'gifts', 'mark', 'stamps', 'wear']);
  const drawings = STAMPS.map((stamp) => JSON.stringify(patternOf(openChoices({ stamps: [stamp] })).rings));
  assert.equal(new Set(drawings).size, STAMPS.length, 'every stamp makes other pieces bold');
  assert.ok(drawings.every((said) => said.includes('"bold":true')));
});

test('a present caught on the flight is kept once as its number, and never lost on a worse flight or between the two sites', async () => {
  const here = box();
  assert.equal(giftsKept([1], here), false, 'without a passport nothing is kept');
  const passport = newPassport({ lang: 'en', age: 'kids', name: [0, 0] });
  assert.throws(() => withGifts(passport, [GIFTS]), RangeError);
  keepPassport(passport, await lockFor('1234'), here);
  assert.equal(giftsKept([5, 1], here), true);
  assert.equal(giftsKept([1], here), false);
  assert.deepEqual(keptPassport(here)?.passport.gifts, [1, 5]);
  assert.deepEqual(safePassport({ ...passport, gifts: ['x', 9, 2, 2] })?.gifts, [2]);
  const kept = /** @type {any} */ (keptPassport(here)), book = (/** @type {number[]} */ gifts) => ({ age: null, seat: 0, flying: '', gone: [], pilots: [{ ...kept, passport: { ...kept.passport, gifts } }] });
  assert.deepEqual(oneBook(book([1, 5]), book([0, 5])).pilots[0].passport.gifts, [0, 1, 5]);
});
