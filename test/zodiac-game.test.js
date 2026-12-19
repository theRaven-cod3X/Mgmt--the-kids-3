import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { safeBadge } from '../public/zodiac-game.js';
import { STATIONS } from '../public/stations.js';
import { review } from '../public/share.js';

test('a local zodiac badge accepts only two bounded choices', () => {
  for (const animal of [0, 4, 11]) for (const sign of [null, 0, 11]) {
    assert.deepEqual(safeBadge({ animal, sign, year: 2000, extra: true }), { animal, sign });
  }
  for (const value of [-1, 0.1, 12, Infinity, NaN, '3', {}, true, undefined]) {
    assert.equal(safeBadge({ animal: value, sign: 1 }), null);
    assert.equal(safeBadge({ animal: 1, sign: value }), null);
  }
  for (const value of [null, undefined, [], { animal: null, sign: null }, { animal: 3 }]) {
    assert.equal(safeBadge(value), null);
  }
});

test('wearing a badge never changes the gallery disclosure or request body', () => {
  const player = { tag: 'zodiac', name: 'Moon', profileTypes: ['public'] };
  const game = { small: '1001', big: '1001', guess: 1 };
  assert.deepEqual(review({ ...player, zodiac: { animal: 4, sign: 10 } }, game, 'en'), review(player, game, 'en'));
});

test('the game and journey use identical local assets, with lunar indices in station order', () => {
  assert.deepEqual(STATIONS.map(st => st.animal),
    ['Rat', 'Ox', 'Tiger', 'Rabbit', 'Dragon', 'Snake', 'Horse', 'Goat', 'Monkey', 'Rooster', 'Dog', 'Pig']);
  for (const file of ['zodiac-calendar.js', 'zodiac-game.js', 'zodiac.css']) {
    const source = dir => readFileSync(new URL('../' + dir + '/' + file, import.meta.url), 'utf8');
    assert.equal(source('crossroads'), source('public'));
  }
});
