// Pip's twelve stations: the sticker book follows the roadmap stage by stage, every challenge can be met by a real
// world, stickers come only from a world's facts (never from the player), and the book plays fair: nothing to lose,
// no clock, nothing of value. The season line in the game is the season file's, word for word.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createWorld, N, CAP } from '../public/life.js';
import { worldFacts } from '../public/traits.js';
import { STATIONS, phaseOf, stationWords, stationsMet, addToBook, seasonWords } from '../public/stations.js';
import { seasonLine, stationOn } from '../public/season.js';
import { STAGES, labelsFor } from '../crossroads/roadmap.js';
import { setLanguage } from '../public/i18n.js';

const board = (rows, at = [10, 10]) => { const b = new Uint8Array(N * N); rows.forEach((r, y) => [...r].forEach((c, x) => { if (c === '#') b[(y + at[1]) * N + x + at[0]] = 1; })); return b; };
const merge = (...boards) => { const b = new Uint8Array(N * N); for (const x of boards) x.forEach((v, i) => { if (v) b[i] = 1; }); return b; };
const facts = (b) => worldFacts(createWorld(b, N, CAP).finish(), b);

test('one station for each stage of the roadmap: the same animal, phase and versions', () => {
  const labels = labelsFor();
  assert.deepEqual(STATIONS.map((s) => s.id), STAGES.map((s) => s.id));
  for (const [i, s] of STATIONS.entries()) {
    assert.equal(s.animal, labels[s.id].name, s.id);
    assert.equal(s.emoji, labels[s.id].emoji, s.id);
    assert.equal(s.phase, STAGES[i].phase, s.id);
    assert.deepEqual([...s.versions], STAGES[i].versions, s.id);
  }
  assert.deepEqual(STATIONS.map(phaseOf), ['A0', 'A0', 'A0', 'A0', 'A0', 'A0', 'Alpha 0.1, 0.2', 'Alpha 0.3', 'Beta 0.4, 0.5, 0.6', 'Gamma 0.7, 0.8', 'Gamma 0.9', 'Omega 1.0']);
  for (const day of ['2026-12-24', '2026-12-25']) assert.equal(STATIONS[stationOn(day).at - 1].animal, stationOn(day).animal, 'Pip’s station is in the book');
  for (const s of STATIONS) {
    const w = stationWords(s.id);
    assert.equal(w.animal, s.animal);
    assert.ok(w.challenge.length > 10 && w.pip.length > 10, s.id);
  }
});

test('every challenge can be met by a real world, measured like any other', () => {
  const worlds = {
    '01': board(['#']), // one cell goes out at once
    '02': board(['##', '##']), // a block never changes
    '03': board(['.#.', '..#', '###']), // a glider flies round the board
    '04': board(['#.#', '#.#']), // a mirror image of itself
    '05': board(['.##', '##.', '.#.'], [14, 14]), // the R-pentomino: five cells, a crowd, and a long life
    '06': board(['.##', '##.', '.#.'], [14, 14]),
    '07': board(['###']), // a blinker
    '08': merge(board(['##', '##'], [2, 2]), board(['.##.', '#..#', '.##.'], [12, 2]), board(['###'], [22, 20])), // block, beehive, blinker
    '09': board(['.##', '##.', '.#.'], [14, 14]),
    // a big, busy drawing touches a quarter of the board within the 24 generations
    '10': board(['#.##.#..##.#.###', '##..#.##..#.#..#', '.#.##..#.##..##.', '#..#.##.#..##.#.', '.##..#.#.##..#.#', '#.#.##..#..#.##.', '..##.#.##.#..#.#', '#.#..##..#.##..#',
      '.#.##.#.#..#.##.', '##..#..##.#.#..#', '.#.#.##..#.##.#.', '#..##.#.##..#.##', '.##.#..#..##.#..', '#.#..##.#.#..##.', '.#.##..#.##.#..#', '#..#.##.#..#.##.'], [8, 8]),
  };
  for (const [id, b] of Object.entries(worlds)) assert.ok(stationsMet(facts(b), { right: false }).includes(id), id);
  // the Dog is the prophecy, and only the prophecy
  assert.ok(stationsMet(facts(board(['#'])), { right: true }).includes('11'));
  assert.ok(!stationsMet(facts(board(['#'])), { right: false }).includes('11'));
  // and an ordinary world does not meet everything
  assert.deepEqual(stationsMet(facts(board(['#'])), {}), ['01']);
  for (const s of STATIONS) assert.ok(!stationsMet(facts(board(['.##', '##.', '.#.'], [14, 14])), { right: true }).includes('12'), 'the twelfth is never met by one world');
});

test('the book: a sticker stays with the first world that earned it, and the Pig comes with all eleven', () => {
  const book = {};
  assert.deepEqual(addToBook(book, 'L-AAAAAA', ['01', '04']), ['01', '04']);
  assert.deepEqual(addToBook(book, 'L-BBBBBB', ['01', '02']), ['02'], 'nothing is taken away or given twice');
  assert.equal(book['01'], 'L-AAAAAA');
  assert.deepEqual(addToBook(book, 'L-CCCCCC', ['12', '99']), [], 'the Pig cannot be met directly, and unknown stations are ignored');
  const fresh = addToBook(book, 'L-DDDDDD', ['03', '05', '06', '07', '08', '09', '10', '11']);
  assert.deepEqual(fresh, ['03', '05', '06', '07', '08', '09', '10', '11', '12']);
  assert.equal(book['12'], 'L-DDDDDD');
  assert.equal(Object.keys(book).length, 12);
});

test('games, not traps: stickers read only a world’s facts, and the book keeps no time', () => {
  const source = readFileSync(new URL('../public/stations.js', import.meta.url), 'utf8').replace(/\/\/.*$|\/\*[\s\S]*?\*\//gm, ''); // the code, without its comments
  assert.doesNotMatch(source, /Date\.now|new Date|setTimeout|setInterval|localStorage|fetch\(|streak/);
  // a station's test reads the facts and the prophecy, nothing else
  for (const s of STATIONS.filter((x) => x.meets)) assert.match(String(s.meets), /^\(_?f(?:, w)?\) => (?:f\.|w\.right)/, s.id);
});

test('the season in the game is season.js’s line, word for word in English, and translated elsewhere', () => {
  setLanguage('en');
  for (const day of ['2025-01-01', '2026-12-25', '2027-02-06', '2031-02-01', '2024-06-01']) assert.equal(seasonWords(day), seasonLine(day), day);
  setLanguage('cat');
  assert.ok(seasonWords('2026-12-25').length > 10);
  setLanguage('en');
});

test('Pip the Bot may mention the season: in his own words, and told about it when ChatGPT answers', async () => {
  const { pipAnswer } = await import('../public/pip-chat.js');
  const { pipChatPrompt } = await import('../server/pip.js');
  const { t } = await import('../public/i18n.js');
  setLanguage('en');
  for (const asked of ['Which station is Pip at?', 'what zodiac year is it', 'tell me about your journey']) {
    assert.match(t(pipAnswer(asked), { season: seasonWords('2026-12-25') }), /^🐎 The Year of the Fire Horse\. Pip is at station 7 of 12, the Horse 🐎\. Every world you make can earn/, asked);
  }
  assert.doesNotMatch(t(pipAnswer('how do I grow a world?'), { season: 'x' }), /\{season\}|^x/);
  const prompt = pipChatPrompt({ language: 'en' });
  assert.ok(prompt.includes(seasonLine()), 'the chat is told the season');
  assert.match(prompt, /never a prediction/);
});

test('the workshop says what a board does: gone, still, looping, flying, or nothing while it still changes', async () => {
  const { worldFact } = await import('../playground/stations.js');
  const { SHAPES, stamp } = await import('../playground/life-toy.js');
  const fact = (/** @type {string} */ key) => worldFact(stamp(Array(256).fill(0), 16, SHAPES[key].cells), 16);
  assert.equal(worldFact(Array(256).fill(0), 16), 'Everything died out.');
  assert.equal(fact('block'), 'A still life: it will not change again.');
  assert.equal(fact('blinker'), 'A loop: it repeats. Generations in one round: 2.');
  assert.equal(fact('pulsar'), 'A loop: it repeats. Generations in one round: 3.');
  assert.equal(fact('glider'), 'It flies: the same shape again after 4 generations, somewhere else.');
  assert.equal(fact('rpent'), '');
});
