import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { arcadeChoices } from '../public/arcade.js';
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

test('the game shelf continues the seven film numbers in arcade order', () => {
  const games = [...sceneGames(), ...arcadeChoices(key => key)];
  assert.deepEqual(games.map(game => game.n), Array.from({ length: 12 }, (_, i) => i + 1));
  assert.deepEqual(games.slice(7).map(game => game.id), ['falling', 'beat', 'mail', 'comet', 'seed']);
});

test('each menu title and scene action has a translation in every human language', () => {
  const labels = ['Play game {n}', 'Game {n}', 'Next scene', 'Back to scene', ...sceneGames().map(g => g.title),
    ...arcadeChoices(key => key).map(g => g.title), 'Pip’s games', 'Invite a friend', 'The Game of Life',
    'Play alone', 'Opponent', 'Play together', 'Passport'];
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
