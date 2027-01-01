// The quiet games of the muses, the heroes and the music (malign.me/makers/), and the pilot's own melody. What they look like and
// how they play is checked in a browser by scripts/check-makers-games.cjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { NO_TUNE, ledgerRecord as recordFor, newPassport, safePassport, withTune } from '../crossroads/passport-core.js';

Object.assign(globalThis, { matchMedia: () => ({ matches: false }) }); // tour-kit.js asks for less motion when it loads
const { mixed, shining } = await import('../crossroads/muse-light.js');
const { BEATS, evenings, hush, pace } = await import('../crossroads/bedtime.js');
const { keepPassport, keptPassport, keptTune, oneBook, tuneKept } = await import('../crossroads/passport-store.js');

const read = (/** @type {string} */ file) => readFileSync(new URL('../crossroads/' + file, import.meta.url), 'utf8');
const pilot = () => newPassport({ lang: 'en', age: 'kids', name: [1, 2] });
function box() {
  /** @type {Map<string, string>} */
  const all = new Map();
  return { getItem: (/** @type {string} */ key) => all.get(key) ?? null, setItem: (/** @type {string} */ key, /** @type {string} */ value) => { all.set(key, value); }, removeItem: (/** @type {string} */ key) => { all.delete(key); } };
}

test('a light starts with a few squares, grows with every request and is whole in the end', () => {
  const steps = Array.from({ length: 8 }, (_, asked) => shining(100, asked));
  assert.deepEqual(steps, [15, 30, 45, 60, 75, 90, 100, 100]);
  const list = [1, 2, 3, 4, 5], copy = mixed(list);
  assert.deepEqual([...copy].sort(), list);
  assert.notEqual(copy, list);
});

test('bedtime ends by itself: the world rests, the lullaby slows down and falls silent', () => {
  const all = evenings(), alive = all[all.length - 1].filter(Boolean).length;
  assert.equal(all.length, 31);
  assert.equal(alive, 18, 'some lights stay on');
  assert.ok(pace(1) > pace(0));
  assert.ok(hush(0) < .15);
  assert.equal(hush(1), 0);
  let seconds = 0;
  for (let beat = 0, last = (all.length - 1) * BEATS; beat < last; beat++) seconds += pace(beat / last);
  assert.ok(seconds > 100 && seconds < 200, `${seconds} s`);
});

test('a melody is sixteen beats of five notes, stays in the passport and out of what is shared', () => {
  const tune = '1023045000000005', passport = withTune(pilot(), tune);
  assert.equal(passport.tune, tune);
  assert.equal(safePassport({ ...passport, tune: '9'.repeat(16) })?.tune, NO_TUNE);
  assert.equal(safePassport({ ...pilot(), tune: undefined })?.tune, NO_TUNE, 'a passport from before the melody still opens');
  for (const bad of ['', '6' + tune.slice(1), tune + '0']) assert.throws(() => withTune(pilot(), bad), RangeError);
  assert.ok(!('tune' in /** @type {object} */ (recordFor({ ...passport, age: 'adults' }))));
  const mine = box();
  assert.equal(tuneKept(tune, mine), false, 'nothing is kept without a passport');
  keepPassport(pilot(), { salt: 'a'.repeat(32), lock: 'b'.repeat(64) }, mine);
  assert.equal(keptTune(mine), '');
  assert.equal(tuneKept(tune, mine), true);
  assert.equal(keptTune(mine), tune);
  assert.equal(keptPassport(mine)?.passport.tune, tune);
});

test('the games keep and send nothing, stay hidden without their script, and leave the real hearts alone', () => {
  for (const file of ['muse-light.js', 'heart-post.js', 'bedtime.js']) {
    assert.doesNotMatch(read(file), /localStorage|sessionStorage|indexedDB|fetch\(|sendBeacon|XMLHttpRequest|document\.cookie|innerHTML = [^`P]*textContent/, file);
  }
  assert.match(read('muses.html'), /<section[^>]*id="light"[^>]* hidden/);
  assert.match(read('heroes.html'), /<section[^>]*id="post"[^>]* hidden/);
  assert.match(read('music.html'), /<button[^>]*id="bedtime"[^>]* hidden/);
  assert.doesNotMatch(read('heart-post.js'), /reached\s*=|heroes\.js'/);
});

test('two sites agree on the melody: the later choice counts, also when it cleared it', () => {
  const tune = '1020304050000000', lock = { salt: 'a'.repeat(32), lock: 'b'.repeat(64) };
  const book = (/** @type {string} */ melody, /** @type {number} */ turn) => ({ pilots: [{ passport: withTune(pilot(), melody), ...lock, ...(turn ? { turn } : {}) }], flying: 0, gone: [] });
  const met = (/** @type {any} */ mine, /** @type {any} */ theirs) => oneBook(mine, theirs).pilots[0].passport.tune;
  assert.equal(met(book(NO_TUNE, 2), book(tune, 1)), NO_TUNE);
  assert.equal(met(book(tune, 1), book(NO_TUNE, 2)), NO_TUNE);
  assert.equal(met(book(NO_TUNE, 1), book(tune, 2)), tune);
  assert.equal(met(book(NO_TUNE, 0), book(tune, 0)), tune, 'without a later choice no melody is lost');
});
