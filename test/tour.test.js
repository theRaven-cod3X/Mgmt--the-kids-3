// The landing tour and the 42 questions: what each age may meet, and that every sentence can be said in every language.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CHAPTERS, chapterQuestions, moodOf, sixFor, STANDS } from '../crossroads/questions.js';
import { ENGLISH } from '../scripts/page-words.mjs';

// The tour asks the browser once, when it loads, whether to keep still.
Object.assign(globalThis, { matchMedia: () => ({ matches: false }) });
const { screensFor, starsFor, waysFor } = await import('../crossroads/tour.js');
const { GAMES } = await import('../crossroads/tour-games.js');
const { SKIES, TOYS } = await import('../crossroads/tour-toys.js');

const read = (/** @type {string} */ file) => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const AGES = ['kids', 'teens', 'youngadults', 'adults'];
const young = (/** @type {string} */ age) => age === 'kids' || age === 'teens';
const visit = (/** @type {string} */ age) => ({ age, stops: { community: 'a', talk: 'b', shop: 'c', books: 'd' },
  doors: { game: young(age) ? 'https://malign.me/#landed-0' : 'https://gameoflife.digital/#play', second: /** @type {[string, string]} */ (['Second', young(age) ? 'family.html' : 'https://gameoflife.digital/#leaderboard']), games: young(age) ? 'https://malign.me/#games-title' : 'https://gameoflife.digital/#games', ...(young(age) ? {} : { scores: 'https://gameoflife.digital/#leaderboard' }) } });

test('the quiz has 42 different questions in six chapters, and Pip answers every choice', () => {
  const all = CHAPTERS.flatMap((_, i) => chapterQuestions(i));
  assert.equal(CHAPTERS.length, 6);
  assert.equal(new Set(all.map(({ ask }) => ask)).size, 42);
  for (const { ask, answers, say } of all) {
    assert.equal(new Set(answers).size, 3, ask);
    if (Array.isArray(say)) assert.equal(say.length, answers.length, ask);
    assert.doesNotMatch([ask, answers, say].flat(2).join(' '), /\b(wrong answer|score|coin|crypto|money|wallet)\b/i, ask);
  }
});

test('twelve questions move the smiley: six before a flight and the other six before the next', () => {
  assert.equal(STANDS.length, 12);
  assert.deepEqual([...sixFor(0), ...sixFor(1)], [...STANDS]);
  assert.deepEqual(sixFor(2), sixFor(0));
  const chapters = CHAPTERS.flatMap((_, i) => chapterQuestions(i).map(({ ask }) => ask));
  for (const { ask, answers, say } of STANDS) {
    assert.equal(new Set(answers).size, 3, ask);
    assert.equal(typeof say, 'string', ask);
    assert.ok(!chapters.includes(ask), ask);
    assert.doesNotMatch([ask, answers, say].flat().join(' '), /\b(wrong answer|score|coin|crypto|money|wallet)\b/i, ask);
  }
});

test('the smiley starts aligned, goes left without fear and right with fear, and reaches an end only step by step', () => {
  for (const count of [6, 12]) {
    const moods = Array.from({ length: count * 2 + 1 }, (_, i) => moodOf(i - count, count));
    assert.equal(moods[count], 0);
    assert.equal(moods[0], -2);
    assert.equal(moods.at(-1), 2);
    assert.equal(moodOf(1, count), 0, 'one answer decides nothing');
    moods.slice(1).forEach((mood, i) => assert.ok(mood - moods[i] === 0 || mood - moods[i] === 1));
    assert.deepEqual(moods.map((mood) => 0 - mood).reverse(), moods.map((mood) => mood + 0), 'both sides are alike');
  }
});

test('children and teenagers meet no grown-ups’ door, no Senate and no leaderboard on the tour', () => {
  for (const age of AGES) {
    const screens = screensFor(visit(age)), said = JSON.stringify([screens, waysFor(visit(age))]);
    assert.equal(/gameoflife|Senate|Leaderboard|DAO/.test(said), !young(age), age);
    assert.equal(screens.length, young(age) ? 10 : 11, age);
    for (const { id } of screens) assert.ok(TOYS[id], id);
    for (const [, ways] of waysFor(visit(age))) for (const { to } of ways) if (to[0] === '#') assert.ok(screens.some(({ id }) => '#' + id === to), to);
  }
});

test('seven stars make each picture, it starts at its lowest one, and Pip can say who is inside', () => {
  assert.equal(SKIES.length, 3);
  for (const { stars, art, say } of SKIES) {
    assert.equal(stars.length, 7, say);
    assert.ok(stars.slice(1).every(([, y]) => y < stars[0][1]), say);
    assert.match(art, /^<svg x=/);
    assert.ok(ENGLISH[say], say);
  }
});

test('three stars for each game, one after another', () => {
  for (const [key, { goals }] of Object.entries(GAMES)) {
    assert.deepEqual(goals.map((goal) => starsFor(key, goal)), [1, 2, 3], key);
    assert.equal(starsFor(key, goals[0] - 1), 0, key);
  }
});

test('the questions, the screens and the games can be said in every language', () => {
  const menu = read('crossroads/site-words.js');
  const known = (/** @type {string} */ text) => ENGLISH[text]?.some((page) => page.startsWith('crossroads/')) || menu.includes(JSON.stringify(text) + ':')
    || Object.keys(ENGLISH).some((key) => /\{\d\}/.test(key) && new RegExp('^' + key.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{\d\}/g, '\\d+') + '$').test(text));
  const said = [STANDS.map(({ ask, answers, say }) => [ask, answers, say]), CHAPTERS.map(({ name }, i) => [name, chapterQuestions(i).map(({ ask, answers, say }) => [ask, answers, say])]),
    AGES.map((age) => [screensFor(visit(age)).map(({ name, title, text, say, ways }) => [name, title, text, say, ways.map(([label]) => label)]),
      waysFor(visit(age)).map(([heading, ways]) => [heading, ways.map(({ name }) => name)])]),
    Object.values(GAMES).map(({ name, hint }) => [name, hint])].flat(6);
  // Names that stay as they are.
  assert.deepEqual([...new Set(said.filter((text) => !known(text)))].filter((text) => !['DAO', 'Flappy Rocket Bird'].includes(text)), []);
});

test('the tour keeps nothing and asks nothing of a server', () => {
  for (const file of ['alignment', 'questions', 'tour', 'tour-kit', 'tour-toys', 'tour-games']) {
    assert.doesNotMatch(read(`crossroads/${file}.js`), /localStorage|sessionStorage|fetch\(|XMLHttp|await import\(|getUserMedia/, file);
  }
});
