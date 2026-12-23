// The season shown on every site: one file, the roadmap's station, and the Lunar New Year dates.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { YEARS, stationOn, yearOf, seasonLine } from '../crossroads/season.js';
import { STAGES, progress, labelsFor } from '../crossroads/roadmap.js';

test('one season file, copied as it is to every site', () => {
  const original = readFileSync(new URL('../crossroads/season.js', import.meta.url), 'utf8');
  for (const site of ['playground', 'public']) assert.equal(readFileSync(new URL(`../${site}/season.js`, import.meta.url), 'utf8'), original, site);
});

test('Pip’s station is the roadmap’s, before Christmas Day, on it and after it', () => {
  for (const [day, expected] of /** @type {const} */ ([['2026-12-24', 6], ['2026-12-25', 7], ['2027-01-01', 7]])) {
    const { at, total } = progress(day), station = stationOn(day);
    assert.equal(at, expected, day);
    assert.equal(station.at, at);
    assert.equal(station.of, total);
    assert.equal(station.animal, labelsFor()[STAGES[at - 1].id].name);
    assert.equal(station.emoji, labelsFor()[STAGES[at - 1].id].emoji);
  }
});

test('the zodiac year changes at the Lunar New Year, not on 1 January', () => {
  assert.equal(yearOf('2026-12-25')?.sign, 'Fire Horse');
  assert.equal(yearOf('2027-02-05')?.sign, 'Fire Horse');
  assert.equal(yearOf('2027-02-06')?.sign, 'Fire Goat');
  assert.equal(yearOf('2030-04-25')?.sign, 'Metal Dog');
  assert.equal(yearOf('2031-01-23')?.sign, 'Metal Pig');
  assert.equal(yearOf('2020-01-01'), null);
  assert.deepEqual(YEARS.map((y) => y.from), [...YEARS.map((y) => y.from)].sort());
  assert.equal(seasonLine('2026-12-24'), '🐎 The Year of the Fire Horse. Pip is at station 6 of 12, the Snake 🐍.');
  assert.equal(seasonLine('2026-12-25'), '🐎 The Year of the Fire Horse. Pip is at station 7 of 12, the Horse 🐎.');
});
