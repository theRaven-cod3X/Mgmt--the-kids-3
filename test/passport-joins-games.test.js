// The passport joins all games: marks from the garden and the workshop, twelve lanterns, Pip's cabin, the locked file for a
// new phone and the buzz (crossroads/navigation.js, passport-core.js, passport-store.js, cabin.js, passport-move.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { AGE_ANSWER, MARKS, marksTrip, packMarks, readMarks } from '../crossroads/navigation.js';
import { AGE_GROUPS, AWAY, LANTERNS, MOST_WORLDS, STAMPS, awayFor, lanternsLit, newPassport, passFor, ledgerRecord as recordFor, safePassport, withMarks, withWorld, withoutWorld } from '../crossroads/passport-core.js';
import { bringPassport, keepAge, keepPassport, keptAge, keptPassport, keptPilots, marksKept, worldGone, worldKept } from '../crossroads/passport-store.js';
import { worldPicture } from '../playground/world.js';
import { safeStop } from '../crossroads/passport-trip.js';

Object.assign(globalThis, { matchMedia: () => ({ matches: false, addEventListener() {} }) }); // a page has it, Node has not
const { room, worldPath } = await import('../crossroads/cabin.js'), { fromFile, lockedFile } = await import('../crossroads/passport-move.js'), { stampsFor } = await import('../crossroads/passport-badges.js');

const read = (file) => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const box = () => { const kept = new Map(); return { kept, getItem: (k) => kept.get(k) ?? null, setItem(k, v) { kept.set(k, String(v)); }, removeItem(k) { kept.delete(k); } }; };
const lock = (n) => ({ salt: n.toString(16).padStart(32, '0'), lock: 'b'.repeat(64) });
const passport = (over = {}) => newPassport({ lang: 'en', age: 'kids', name: [4, 7], animal: 4, element: 'water', ...over });
const WORLD = '0'.repeat(60) + '1f3c', other = (n) => n.toString(16).padStart(64, '0');

test('marks are one yes or no for each game and the made-up name, and anything else is refused', () => {
  const hash = packMarks([4, 7], ['seed', 'garden', 'spy']);
  assert.equal(hash, '#marks-100000010-4-7');
  assert.deepEqual(readMarks('#marks-10000001-4-7')?.got, ['garden', 'seed'], 'marks kept before Balanced Family had one still count');
  assert.deepEqual(readMarks(hash), { name: [4, 7], got: ['garden', 'seed'], to: '' });
  assert.deepEqual(readMarks(packMarks([4, 7], MARKS, 'https://malign.io/passport.html')), { name: [4, 7], got: [...MARKS], to: 'https://malign.io/passport.html' });
  for (const bad of ['', '#marks-1111111-4-7', '#marks-1111111111-4-7', '#marks-111111112-4-7', '#marks-10000001-4-99', '#marks-10000001-4-7-Anna', '#marks-10000001-4-7~<b>', '#pass-abc']) assert.equal(readMarks(bad), null, bad);
});

test('only a link to one of the two homes of the passport takes the marks along', () => {
  const kept = packMarks([4, 7], ['garden']);
  for (const to of ['https://malign.io/', 'https://malign.io/cs/passport.html', 'https://malign.me/makers/passport.html']) {
    const trip = marksTrip(kept, to);
    assert.ok(trip.startsWith(AGE_ANSWER + '#marks-'), to);
    assert.equal(readMarks(trip.slice(AGE_ANSWER.length))?.to, to);
  }
  for (const to of ['https://malign.me/', 'https://malign.tech/', 'https://malign.io.example.com/', 'http://malign.io/', 'https://malign.io/api/x', 'javascript:1', '']) assert.equal(marksTrip(kept, to), '', to);
  assert.equal(marksTrip('', 'https://malign.io/'), '');
  assert.equal(marksTrip(packMarks([4, 7], []), 'https://malign.io/'), '');
  assert.match(read('crossroads/age-answer.js'), /const brought = readMarks\(location\.hash\), to = brought \? safeStop\(brought\.to\) : '';/, 'it goes on to Pip’s own pages only');
});

test('marks become stamps in the passport of that name, and never in a brother’s or a sister’s', () => {
  const mine = box();
  keepPassport(passport(), lock(1), mine);
  keepPassport(passport({ name: [5, 8] }), lock(2), mine, { add: true });
  const pilots = () => keptPilots(mine).pilots, find = (first) => pilots().find((one) => one.passport.name[0] === first).passport;
  assert.equal(pilots().length, 2);
  const seat = keptPilots(mine).flying;
  assert.equal(marksKept([4, 7], ['garden', 'world', 'beat', 'family', 'spy'], mine), true);
  assert.deepEqual([find(4).away, find(4).stamps, find(5).away, find(5).stamps], [['garden'], ['life', 'beat', 'family'], [], []]);
  assert.equal(keptPilots(mine).flying, seat, 'the pilot who flies keeps the seat');
  assert.equal(marksKept([9, 9], ['garden'], mine), false, 'a forgotten pilot gets nothing');
  assert.equal(marksKept([4, 7], ['garden'], null), false);
  keepPassport(passport(), lock(3), mine, { add: true });
  assert.equal(marksKept([4, 7], ['seed'], mine), false, 'two pilots of one name: neither gets the other’s stamp');
  assert.ok(!pilots().some((one) => one.passport.away.includes('seed')));
});

test('the new stamps stay out of the boarding pass and of what a grown-up shares', () => {
  const one = withMarks(passport({ age: 'adults' }), MARKS);
  assert.deepEqual(one.away, [...AWAY]);
  assert.deepEqual(Object.keys(passFor(one, 'adults')).sort(), ['age', 'animal', 'name']);
  const shared = JSON.stringify(recordFor({ ...one, worlds: [WORLD], share: 'public' }));
  assert.doesNotMatch(shared, /away|worlds|1f3c/);
  assert.ok(!STAMPS.some((stamp) => AWAY.includes(/** @type {any} */ (stamp))));
});

test('twelve lanterns: every one can be lit at every age, in any order, and none goes out', () => {
  assert.equal(LANTERNS.length, 12);
  for (const age of AGE_GROUPS) {
    const reach = [...stampsFor(age), ...awayFor(age)];
    for (const ways of LANTERNS) assert.ok(ways.some((way) => reach.includes(way)), `${age}: ${ways}`);
  }
  assert.ok(!awayFor('kids').includes('workshop'));
  assert.deepEqual(lanternsLit(passport()), Array(12).fill(false));
  let one = passport(), lit = 0;
  for (const mark of [...MARKS].reverse()) { one = withMarks(one, [mark]); const now = lanternsLit(one).filter(Boolean).length; assert.ok(now >= lit); lit = now; }
  assert.equal(lanternsLit({ stamps: [...STAMPS], away: [...AWAY] }).every(Boolean), true);
});

test('six worlds hang in the cabin, none is taken down for another, and only cells are kept', () => {
  const mine = box();
  assert.equal(worldKept(WORLD, mine), 'no');
  keepPassport(passport(), lock(1), mine);
  for (let i = 1; i <= MOST_WORLDS; i++) assert.equal(worldKept(other(i), mine), 'kept');
  assert.equal(worldKept(WORLD, mine), 'full');
  assert.equal(worldKept(other(1), mine), 'kept', 'one that hangs there already is no trouble');
  assert.equal(worldGone(other(1), mine), true);
  assert.equal(worldKept(WORLD, mine), 'kept');
  assert.equal(keptPassport(mine).passport.worlds.at(-1), WORLD);
  for (const bad of ['', '0'.repeat(64), 'f'.repeat(63), '<svg>']) assert.throws(() => withWorld(passport(), bad), RangeError);
  assert.deepEqual(safePassport({ ...passport(), worlds: ['<b>', WORLD, WORLD, 7], away: ['garden', 'spy'] }).worlds, [WORLD]);
  assert.deepEqual(withoutWorld(withWorld(passport(), WORLD), WORLD).worlds, []);
});

test('a world becomes a picture of 16 by 16 cells, whatever its size', () => {
  for (const size of [6, 8, 16, 24, 32, 64, 128]) {
    const cells = new Uint8Array(size * size);
    assert.equal(worldPicture({ size, cells }), '', 'an empty world has none');
    cells[0] = 3;
    const picture = worldPicture({ size, cells });
    assert.match(picture, /^[0-9a-f]{64}$/, String(size));
    assert.equal(picture[0] >= '8', true, 'the corner stays the corner');
    assert.doesNotThrow(() => withWorld(passport(), picture));
  }
  const cells = new Uint8Array(256); cells[17] = 1;
  assert.equal(worldPath(worldPicture({ size: 16, cells })), 'M1 1h1v1h-1z');
  assert.ok(safeStop('https://malign.io/passport.html#hang-' + WORLD), 'the address passes between the two sites');
});

test('the cabin shows the lit lanterns, and at twelve the door opens and a chair is free', () => {
  const dark = room(passport()), full = room({ ...passport(), stamps: [...STAMPS], away: [...AWAY], worlds: [WORLD] });
  assert.equal(dark.split('class="cb-lamp').length - 1, 12);
  assert.equal(dark.split('cb-lamp lit').length - 1, 0);
  assert.equal(full.split('cb-lamp lit').length - 1, 12);
  assert.ok(!dark.includes('cb-free') && full.includes('cb-free'));
});

test('a passport moves as a locked file: the password opens it, the PIN still guards it, and both copies’ stamps stay', async () => {
  const kept = { passport: { ...withMarks(passport(), ['garden']), worlds: [WORLD] }, ...lock(3) }, text = await lockedFile(kept, 'eight letters');
  assert.equal(JSON.parse(text).pip, 'passport');
  assert.doesNotMatch(text, /kids|garden|worlds|"lock"|1f3c/);
  assert.equal(await fromFile(text, 'eight lettres'), null);
  for (const bad of ['', '{}', 'null', '[]', text.slice(0, -9)]) assert.equal(await fromFile(bad, 'eight letters'), null);
  const opened = await fromFile(text, 'eight letters');
  assert.deepEqual([opened.passport, opened.salt, opened.lock], [kept.passport, kept.salt, kept.lock]);
  const phone = box();
  keepAge('adults', { box: phone });
  assert.equal(bringPassport(opened, phone), 'kept');
  assert.equal(keptAge(phone), 'kids', 'the younger one wins');
  marksKept([4, 7], ['seed'], phone);
  assert.equal(bringPassport(opened, phone), 'kept');
  assert.deepEqual(keptPassport(phone).passport.away, ['garden', 'seed']);
  worldKept(other(5), phone);
  worldGone(WORLD, phone);
  bringPassport(opened, phone);
  assert.deepEqual(keptPassport(phone).passport.worlds, [other(5), WORLD], 'the file’s picture joins the one that hangs here');
  assert.equal(keptPilots(phone).pilots.length, 1);
  for (let i = 10; i < 15; i++) keepPassport(passport({ name: [i, i] }), lock(i), phone, { add: true });
  assert.equal(bringPassport({ ...opened, ...lock(99) }, phone), 'full');
  assert.equal(bringPassport({ passport: null }, phone), 'no');
});

test('the new files keep and send nothing by themselves, and the buzz stays out of calm mode', () => {
  for (const file of ['crossroads/cabin.js', 'crossroads/passport-move.js']) assert.doesNotMatch(read(file), /localStorage|sessionStorage|fetch\(|sendBeacon|XMLHttpRequest|(?:await|=>) import\(/, file);
  assert.match(read('crossroads/tour-kit.js'), /if \(calm\.matches \|\| document\.body\.classList\.contains\('vn-larger'\) \|\| !navigator\.userActivation\?\.hasBeenActive\) return;/);
  assert.match(read('crossroads/shell.js'), /if \(!calm\(\) && navigator\.userActivation\?\.hasBeenActive\) try \{ navigator\.vibrate/);
  for (const [file, mark] of [['kids.js', 'garden'], ['teens.js', 'workshop'], ['our-world.js', 'world']]) assert.match(read('playground/' + file), new RegExp(`'pip-played', \\{ detail: '${mark}' \\}`));
  assert.match(read('deploy/vps-setup.sh'), /\/makers\/cabin\.js \/makers\/cabin\.css \/makers\/passport-move\.js/);
});
