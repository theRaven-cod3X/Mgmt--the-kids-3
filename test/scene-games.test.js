import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chapters } from '../public/film.js';
import { gameForShot, sceneGames } from '../public/scene-games.js';
import { LANGUAGES } from '../public/config.js';
import { inEveryLanguage } from '../public/i18n.js';

test('one stable game number per setting across the opening, credits, finale and menu', () => {
  const games = sceneGames();
  const ids = ['stars', 'rocket', 'flight', 'ai', 'music', 'family', 'pairs'];
  assert.deepEqual(games.map(game => game.id), ids);
  const numbers = kind => chapters(kind).map(({ shot }) => {
    const game = gameForShot(shot);
    assert.deepEqual(game, games[game.n - 1]);
    return game.n;
  });
  assert.deepEqual(numbers('opening'), [1, 2, 3, 4, 5]);
  assert.deepEqual(numbers('finale'), [4, 5, 6, 7]);
  assert.deepEqual([...new Set(numbers('credits'))].sort(), [1, 2, 3, 4, 5, 6, 7]);
  assert.throws(() => gameForShot('unknown'), RangeError);
});

test('each menu title and scene action has a translation in every human language', () => {
  const labels = ['Play game {n}', 'Game {n}', 'Next scene', 'Back to scene', 'The main game', 'The Game of Life',
    'Draw two patterns. Will life continue?', 'Play', 'Games', 'Nothing is saved.', ...sceneGames().map(g => g.title)];
  for (const label of labels) {
    const words = inEveryLanguage(label);
    for (const lang of Object.keys(LANGUAGES)) {
      if (['cat', 'dog', 'snake', 'mouse'].includes(lang)) continue;
      assert.ok(words[lang], lang + ' ' + label);
      if (label.includes('{n}')) assert.match(words[lang], /\{n\}/);
    }
  }
});

test('the offline games share the original family rules and include every scene module', () => {
  const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
  assert.equal(read('public/family-round.js'), read('crossroads/family-round.js'));
  const worker = read('public/sw.js');
  const styles = ['games', 'flight', 'lights', 'quiz'].map(name => 'scene-' + name);
  for (const file of ['family-round.js', ...styles.flatMap(name => [name + '.css', name + '.js'])]) {
    assert.ok(worker.includes("'" + file + "'"), file);
  }
});
