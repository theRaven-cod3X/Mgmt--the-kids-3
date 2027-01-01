import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { newPassport, safePassport, withRocket } from '../crossroads/passport-core.js';
import { FLAGS, PAINTS, flagCloth, inPaint, rocketFlag, rocketNow } from '../crossroads/rocket-paint.js';
import { homeArt } from '../crossroads/homecoming-art.js';

const read = (/** @type {string} */ file) => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const pilot = () => newPassport({ lang: 'en', age: 'kids', name: [0, 0] });

test('the passport takes every paint and flag on offer, and nothing else', () => {
  PAINTS.forEach((_, paint) => FLAGS.forEach((__, flag) => assert.deepEqual(safePassport(withRocket(pilot(), [paint, flag]))?.rocket, [paint, flag])));
  for (const bad of [[PAINTS.length, 0], [0, FLAGS.length], [-1, 0], [1.5, 0], [0], ['1', 0]]) {
    assert.throws(() => withRocket(pilot(), /** @type {any} */ (bad)), RangeError);
    assert.deepEqual(safePassport({ ...pilot(), rocket: bad })?.rocket, [0, 0]);
  }
});

test('without a choice the rocket is the red Nikola Tesla without a flag', () => {
  assert.deepEqual(rocketNow(), [0, 0]);
  assert.equal(rocketFlag(), '');
  assert.equal(inPaint('<path fill="#ff6b6b"/>'), '<path fill="#ff6b6b"/>');
  for (let flag = 1; flag < FLAGS.length; flag++) {
    assert.ok(FLAGS[flag].rows.length === 5 && FLAGS[flag].rows.every((row) => /^[.o]{7}$/.test(row)));
    assert.match(flagCloth(flag), /^<path/);
  }
});

test('the paint reaches the rocket on the pad, in the air and on every copy of the drawing', () => {
  for (const file of ['crossroads/flight.svg', 'playground/flight.svg', 'public/flight.svg']) {
    assert.match(read(file), /var\(--rocket,/);
    for (const colour of PAINTS[0].colours) assert.match(read(file), new RegExp(`var\\(--rocket(-shade|-light)?, ?${colour}\\)`, 'i'));
  }
});

test('the flight has a reason: a light on Earth, and Bonnie who lit it', () => {
  assert.match(read('crossroads/index.html'), /<g id="globe">[\s\S]*class="far-light"[\s\S]*<g id="crater">/);
  assert.match(read('crossroads/crossroads.css'), /body:not\(\.vn-larger\) \.far-light \{ animation/, 'the light keeps still in calm mode');
  assert.match(read('crossroads/homecoming.js'), /shot: 'window', title: 'Who lit the light\?', line: 'It was Bonnie the dog!/);
  assert.match(homeArt('window'), /#fffbe6/i);
});
