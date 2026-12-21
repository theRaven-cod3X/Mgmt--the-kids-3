import { test } from 'node:test';
import assert from 'node:assert/strict';
import { animalIndex, lunarNewYear, signIndex, validDate } from '../public/zodiac-calendar.js';
import { YEARS } from '../public/season.js';

test('Chinese New Year follows the published civil dates, including years that vary by calendar library', () => {
  for (const [year, month, day] of [
    [1900, 1, 31], [1901, 2, 19], [1954, 2, 3], [1966, 1, 21], [1985, 2, 20],
    [2000, 2, 5], [2024, 2, 10], [2027, 2, 6], [2030, 2, 3], [2100, 2, 9],
  ]) assert.deepEqual(lunarNewYear(year), { month, day });
  assert.equal(animalIndex(1900, 1, 1), 11);
  assert.equal(animalIndex(1900, 1, 31), 0);
  assert.equal(animalIndex(2100, 12, 31), 8);
  const animals = ['Rat', 'Ox', 'Tiger', 'Rabbit', 'Dragon', 'Snake', 'Horse', 'Goat', 'Monkey', 'Rooster', 'Dog', 'Pig'];
  for (const { from, animal } of YEARS) {
    const [year, month, day] = from.split('-').map(Number);
    assert.deepEqual(lunarNewYear(year), { month, day });
    assert.equal(animalIndex(year, month, day), animals.indexOf(animal));
  }
});

test('the animal changes on every new year boundary from 1900 to 2100, including 1 February', () => {
  let previous;
  for (let year = 1900; year <= 2100; year++) {
    const { month, day } = lunarNewYear(year);
    const start = Date.UTC(year, month - 1, day);
    const eve = new Date(start - 86400000);
    assert.ok(month === 1 ? day >= 21 && day <= 31 : month === 2 && day >= 1 && day <= 20);
    if (previous) assert.ok([353, 354, 355, 383, 384, 385].includes((start - previous) / 86400000));
    previous = start;
    const animal = (year - 4) % 12;
    assert.equal(animalIndex(year, eve.getUTCMonth() + 1, eve.getUTCDate()), (animal + 11) % 12);
    assert.equal(animalIndex(year, month, day), animal);
    assert.equal(animalIndex(year, 12, 31), animal);
  }
});

test('fixed tropical signs include both endpoints and wrap at the end of the year', () => {
  const ranges = [
    [3, 21, 4, 19], [4, 20, 5, 20], [5, 21, 6, 20], [6, 21, 7, 22],
    [7, 23, 8, 22], [8, 23, 9, 22], [9, 23, 10, 22], [10, 23, 11, 21],
    [11, 22, 12, 21], [12, 22, 1, 19], [1, 20, 2, 18], [2, 19, 3, 20],
  ];
  ranges.forEach(([start, first, end, last], sign) => {
    assert.equal(signIndex(start, first), sign);
    assert.equal(signIndex(end, last), sign);
  });
  assert.equal(signIndex(2, 29), 11);
  assert.equal(signIndex(12, 31), 9);
  assert.equal(signIndex(1, 1), 9);
});

test('incomplete dates and invalid numbers never turn into an animal or a sign', () => {
  for (const year of [1899, 2101, 2025.5, '2026', undefined, null, NaN, Infinity]) {
    assert.equal(lunarNewYear(year), null);
    assert.equal(animalIndex(year, 1, 1), null);
  }
  for (const [month, day] of [[0, 1], [1, 0], [1, -1], [13, 1], [2, 30], [4, 31], [1, 32],
    [1.5, 1], [1, 1.5], [NaN, 1], [1, Infinity], ['2', 1], [1, '1'], [1], []]) {
    assert.equal(validDate(2000, month, day), false);
    assert.equal(signIndex(month, day), null);
    assert.equal(animalIndex(2000, month, day), null);
  }
  for (const year of [0, -1, 10000, 2024.1, '2024', undefined, null, NaN]) assert.equal(validDate(year, 1, 1), false);
  for (const year of [1900, 2023, 2100]) {
    assert.equal(validDate(year, 2, 29), false);
    assert.equal(animalIndex(year, 2, 29), null);
  }
  for (const year of [2000, 2024]) {
    assert.equal(validDate(year, 2, 29), true);
    assert.equal(animalIndex(year, 2, 29), 4);
  }
});
