import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chapters } from '../public/film.js';
import { gameForShot, sceneGames } from '../public/scene-games.js';
import { questions } from '../public/scene-quiz.js';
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
    'Draw two patterns. Will life continue?', 'Play', 'Games', 'Nothing is saved.', 'Scores stay on this device until you share one.', 'Your best', 'Daily challenge', ...sceneGames().map(g => g.title)];
  for (const label of labels) {
    const words = inEveryLanguage(label);
    for (const lang of Object.keys(LANGUAGES)) {
      if (['cat', 'dog', 'snake', 'mouse'].includes(lang)) continue;
      assert.ok(words[lang], lang + ' ' + label);
      if (label.includes('{n}')) assert.match(words[lang], /\{n\}/);
    }
  }
});

test('every question in Pip’s quiz has three answers with a reply, and the middle one stays last', () => {
  for (const audience of /** @type {const} */ (['grown', 'kids'])) {
    for (const variant of [0, 1]) {
      const steps = questions(variant, audience);
      assert.equal(steps.length, 3);
      for (const { question, replies } of steps) assert.equal(new Set(replies.map(([label]) => label)).size, 3, question);
      for (const { replies } of steps.slice(0, 2)) {
        assert.equal(replies[2][0], 'Some of both');
        assert.ok(replies.every(([, , answer]) => answer));
      }
    }
    const first = (/** @type {number} */ variant) => questions(variant, audience)[variant].replies[0][0];
    assert.notEqual(first(0), first(1), 'the two sides change places');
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

test('games 8 to 14 follow the seven on the shelf, translated and cached offline', async () => {
  const { allGames } = await import('../public/scene-games.js');
  const { arcadeRules } = await import('../public/scene-arcade.js');
  const { extraRules } = await import('../public/scene-extra.js');
  const games = allGames();
  assert.deepEqual(games.map(game => game.n), Array.from({ length: 14 }, (_, i) => i + 1));
  assert.deepEqual(games.slice(7).map(game => game.id), ['falling', 'beat', 'mail', 'comet', 'seed', 'flappy', 'zodiac']);
  const rules = arcadeRules();
  for (const label of [...games.slice(7).map(g => g.title), ...Object.values(rules), ...Object.values(extraRules()), 'Game sound', 'Score', 'Which zodiac animal are you?']) {
    const words = inEveryLanguage(label);
    for (const lang of Object.keys(LANGUAGES)) {
      if (['cat', 'dog', 'snake', 'mouse'].includes(lang)) continue;
      assert.ok(words[lang], lang + ' ' + label);
    }
  }
  const worker = readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8');
  const page = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
  for (const id of ['falling', 'beat', 'mail', 'comet', 'seed']) {
    for (const file of ['arcade-' + id + '.js', 'arcade-' + id + '.css']) assert.ok(worker.includes("'" + file + "'"), file);
    assert.ok(page.includes('href="arcade-' + id + '.css"'), id);
  }
  for (const file of ['scene-extra.js', 'flappy.js', 'flappy.css', 'meteor-run.js', 'flight-result.js', 'zodiac-game.js', 'zodiac-calendar.js', 'zodiac.css', 'speak.js']) {
    assert.ok(worker.includes("'" + file + "'"), file);
  }
  for (const sheet of ['flappy.css', 'zodiac.css']) assert.ok(page.includes('href="' + sheet + '"'), sheet);
});
