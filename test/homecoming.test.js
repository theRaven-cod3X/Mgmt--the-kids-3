import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { homeArt } from '../crossroads/homecoming-art.js';
import { createRun } from '../crossroads/meteor-run.js';
import { openChoices } from '../crossroads/passport-pattern.js';
import { ENGLISH } from '../scripts/page-words.mjs';

Object.assign(globalThis, { matchMedia: () => ({ matches: false }) }); // tour-kit.js asks for less motion when it loads
const { goodbyePicture, street } = await import('../crossroads/goodbye.js');

const read = (/** @type {string} */ file) => readFileSync(new URL('../' + file, import.meta.url), 'utf8');

test('the three scenes are drawn, and the tree gets the presents the pilot caught', () => {
  const count = (/** @type {string} */ art) => art.split('hc-gift').length;
  for (const shot of ['crash', 'window', 'christmas']) assert.match(homeArt(shot, 3), /^\s*<svg[\s\S]*<\/svg>\s*$/);
  assert.ok(count(homeArt('christmas', 7)) > count(homeArt('christmas', 0)));
  assert.equal(count(homeArt('christmas', 0)) - 1, 3, 'one each for Bonnie, Mom and Dad, whatever the flight brought');
});

test('a child’s or teenager’s landing never opens a door to the adults’ game', () => {
  const doors = read('crossroads/crossroads.js').split('export const DOORS')[1].split('};')[0];
  for (const age of ['kids', 'teens']) {
    const line = doors.split('\n').find((row) => row.trim().startsWith(age + ':')) || '';
    assert.match(line, /malign\.(me|tech)/);
    assert.doesNotMatch(line, /gameoflife|eaderboard|shop/);
  }
});

test('the landing keeps nothing and asks nothing of a server', () => {
  for (const file of ['homecoming.js', 'homecoming-art.js']) {
    assert.doesNotMatch(read('crossroads/' + file), /localStorage|sessionStorage|fetch\(|XMLHttp|await import\(/);
  }
});

test('a flight tells which presents were caught, each once', () => {
  const run = createRun(0);
  for (let i = 0; i < 4000 && run.state.status === 'playing'; i++) {
    const next = run.state.gifts.find(({ x }) => x > run.state.x - 30);
    if (run.state.y > (next?.y ?? 200) + 6 && run.state.vy > -40 || i === 0) run.flap();
    run.step(1 / 60);
  }
  assert.ok(run.state.got.length > 0);
  assert.equal(run.state.got.length, run.state.caught);
  assert.deepEqual([...new Set(run.state.got)], run.state.got);
  assert.ok(run.state.got.every((gift) => gift >= 0 && gift < 7));
});

test('the goodbye lights one window for each screen played with, and its picture has no words', () => {
  const none = Array.from({ length: 11 }, () => false), lit = (/** @type {boolean[]} */ played) => street(played).split('fill="#ffd166"').length;
  assert.ok(lit(none.map((_, i) => i < 3)) > lit(none));
  const picture = goodbyePicture(none, openChoices({ stamps: ['pilot'], gifts: [0, 6] }));
  assert.match(picture, /^<svg xmlns=/);
  assert.doesNotMatch(picture, /<text|href="(?!#)/);
});

test('the goodbye comes only when asked, leaving is as easy as staying, and nothing calls anybody back', () => {
  const code = read('crossroads/goodbye.js').replace(/^\s*(\/\/|\*|\/\*\*).*$/gm, '');
  assert.doesNotMatch(code, /localStorage|sessionStorage|fetch\(|XMLHttp|sendBeacon|beforeunload|pagehide|visibilitychange|Notification|navigator\.share/);
  assert.doesNotMatch(code, /pressure|clientX|clientY|offsetX|pageX|radiusX|touches|timeStamp|performance\.now/, 'the glass knows that it is pressed and nothing else');
  assert.equal([...read('crossroads/tour.js').matchAll(/openGoodbye\(/g)].length, 1);
  const words = Object.entries(ENGLISH).filter(([, where]) => where.includes('crossroads/goodbye.js')).map(([text]) => text);
  assert.ok(words.length > 12);
  for (const text of words) assert.ok(code.includes(text), text);
  assert.doesNotMatch(words.join(' '), /come back|tomorrow|miss you|sad/i);
});

test('a knock keeps eight beats and never the moment of a tap, and it opens nothing', async () => {
  const { BEAT, BEATS, beatOf } = await import('../crossroads/knock.js');
  assert.deepEqual([0, BEAT * .4, BEAT * .6, BEAT * 7.9, -5].map(beatOf), [0, 0, 1, BEATS - 1, 0]);
  const door = read('crossroads/pip-door.js'), all = door + read('crossroads/knock.js') + read('crossroads/door-words.js');
  assert.doesNotMatch(all, /localStorage|sessionStorage|fetch\(|XMLHttp|sendBeacon|pressure|clientX|clientY|radiusX|touches/);
  assert.equal([...door.matchAll(/performance\.now/g)].length, 1);
  assert.match(door, /knockKept\(knock\)/);
  assert.doesNotMatch(read('crossroads/passport-store.js') + read('crossroads/passport-core.js'), /weather/i, 'a feeling is never kept');
  for (const file of ['passport-pattern.js', 'navigation.js', 'passport-desk.js']) assert.doesNotMatch(read('crossroads/' + file), /\.knock\b/, file);
});

test('Pip answers at his door in every language of the doorstep, and never asks for a feeling', async () => {
  const { DOOR_LANGUAGES, WEATHERS, answerTo, nameOf } = await import('../crossroads/door-words.js'), { GREETINGS } = await import('../crossroads/doorstep.js');
  assert.deepEqual([...DOOR_LANGUAGES].sort(), Object.keys(GREETINGS).sort());
  const kinds = /** @type {const} */ ([...WEATHERS, 'knock']);
  for (const code of DOOR_LANGUAGES) {
    const words = kinds.flatMap((what) => [nameOf(code, what), answerTo(code, what)]);
    assert.ok(words.every((word) => word && word.length < 34), code);
    assert.equal(new Set(words).size, 10, code);
    if (code !== 'en') assert.ok(kinds.every((what) => answerTo(code, what) !== answerTo('en', what)), code);
  }
});

test('the knock lives in the passport and nowhere else', async () => {
  const { forget, keepPassport, keptKnock, knockKept } = await import('../crossroads/passport-store.js'), { newPassport, safePassport } = await import('../crossroads/passport-core.js');
  const kept = new Map(), device = { getItem: (/** @type {string} */ k) => kept.get(k) ?? null, setItem(/** @type {string} */ k, /** @type {string} */ v) { kept.set(k, v); }, removeItem(/** @type {string} */ k) { kept.delete(k); } };
  assert.equal(knockKept(11, device), false);
  assert.equal(kept.size, 0, 'without a passport nothing is kept');
  const passport = newPassport({ lang: 'en', age: 'kids', name: [1, 2] });
  keepPassport(passport, { salt: 'a'.repeat(32), lock: 'b'.repeat(64) }, device);
  assert.equal(keptKnock(device), 0);
  assert.ok(knockKept(11, device));
  assert.equal(keptKnock(device), 11);
  for (const bad of [-1, 256, 1.5, '7', null]) assert.equal(safePassport({ ...passport, knock: bad })?.knock, 0);
  forget(device);
  assert.deepEqual([keptKnock(device), kept.size], [0, 0]);
});

test('the home print has a ring for everybody, and its picture names nobody', async () => {
  const { homePicture, homeRings } = await import('../crossroads/home-print.js');
  const all = /** @type {const} */ ([['purple', 'hat', 181], ['green', 'none', 0], ['red', 'crown', 73], ['blue', 'heart', 17], ['orange', 'star', 255], ['blue', 'none', 5]])
    .map(([cover, wear, knock], i) => ({ cover, wear, knock, animal: i, name: /** @type {[number, number]} */ ([i, i + 1]), age: 'kids', element: 'water', stamps: ['builder'], mark: 'f'.repeat(16) }));
  for (let many = 2; many <= all.length; many++) {
    const family = all.slice(0, many), rings = homeRings(family);
    assert.equal(rings.length, many);
    assert.equal(rings.reduce((sum, { pieces }) => sum + pieces.length, 0), 12 * 8, 'the print is whole for every family');
    assert.ok(rings.every(({ pieces }) => pieces.length >= 16));
    assert.doesNotMatch(homePicture(family), /<text|<image|href|hp-sign|NaN|undefined/);
    // Another animal, name, age, element, stamp or badge gives the same picture.
    assert.equal(homePicture(family), homePicture(family.map(({ cover, wear, knock }) => ({ cover, wear, knock }))));
  }
  assert.doesNotMatch(read('crossroads/home-print.js'), /localStorage|sessionStorage|fetch\(|\.(?:age|element|stamps|mark|found|met)\b/);
  assert.doesNotMatch(read('crossroads/passport.js'), /from '\.\/home-print\.js'/, 'an older server list must not break the passport');
});
