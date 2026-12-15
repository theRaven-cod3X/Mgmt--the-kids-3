// The season shown on every site: one file, the roadmap's station, and the Lunar New Year dates.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { YEARS, STATION, yearOf, seasonLine } from '../crossroads/season.js';
import { STAGES, progress, labelsFor } from '../crossroads/roadmap.js';

test('one season file, copied as it is to every site', () => {
  const original = readFileSync(new URL('../crossroads/season.js', import.meta.url), 'utf8');
  for (const site of ['playground', 'public']) assert.equal(readFileSync(new URL(`../${site}/season.js`, import.meta.url), 'utf8'), original, site);
});

test('Pip’s station is the roadmap’s', () => {
  const { at, total } = progress();
  assert.equal(STATION.at, at);
  assert.equal(STATION.of, total);
  assert.equal(STATION.animal, labelsFor()[STAGES[at - 1].id].name);
});

test('the zodiac year changes at the Lunar New Year, not on 1 January', () => {
  assert.equal(yearOf('2026-12-25')?.sign, 'Fire Horse');
  assert.equal(yearOf('2027-02-05')?.sign, 'Fire Horse');
  assert.equal(yearOf('2027-02-06')?.sign, 'Fire Goat');
  assert.equal(yearOf('2030-04-25')?.sign, 'Metal Dog');
  assert.equal(yearOf('2031-01-23')?.sign, 'Metal Pig');
  assert.equal(yearOf('2020-01-01'), null);
  assert.deepEqual(YEARS.map((y) => y.from), [...YEARS.map((y) => y.from)].sort());
  assert.match(seasonLine('2026-12-25'), /^🐎 The Year of the Fire Horse\. Pip is at station 6 of 12, the Snake 🐍\.$/);
});
