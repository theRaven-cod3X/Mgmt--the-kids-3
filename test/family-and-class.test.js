// Family game night and the classroom kit: fair turns, puzzles with one right answer, sheets that follow the rule of life.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CREW, NIGHT_GAMES, NIGHT_PICTURES, PAINT, WIDE, beatsToClap, friendsOf, oddOne, pickThree, shareOut, squareToWake, starsToCopy, starsToCount, turnsFor } from '../crossroads/night-games.js';
import { BOARDS, NUMBERS, PATTERNS, pieces, stepOf } from '../crossroads/classroom.js';
import { step } from '../playground/life-toy.js';

const read = (file) => readFileSync(new URL('../crossroads/' + file, import.meta.url), 'utf8');
let seed = 7;
const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const often = (run) => { for (let i = 0; i < 300; i++) run(); };

test('Pip picks three different games, and other ones the next time', () => {
  often(() => {
    const first = pickThree([], random), second = pickThree(first, random);
    assert.equal(new Set(first).size, 3);
    assert.deepEqual([...first, ...second].sort(), Object.keys(NIGHT_GAMES).sort());
  });
});

test('everybody plays every game once, and everybody lights a fair part of the picture', () => {
  for (const rows of NIGHT_PICTURES) {
    assert.ok(rows.every((row) => row.length === WIDE && [...row].every((letter) => letter === '.' || PAINT[letter])));
    for (let players = 2; players <= CREW.length; players++) {
      const turns = turnsFor(players, pickThree([], random)), share = shareOut(rows, turns.length, random);
      assert.equal(new Set(turns.map(({ player, game }) => player + game)).size, players * 3);
      turns.forEach(({ player }, i) => assert.equal(player, i % players, 'the phone goes around'));
      const each = turns.map((_, turn) => share.filter((one) => one === turn).length);
      assert.ok(Math.min(...each) >= 3 && Math.max(...each) - Math.min(...each) <= 1);
      assert.equal(each.reduce((sum, one) => sum + one), [...rows.join('')].filter((letter) => letter !== '.').length, 'the whole picture');
    }
  }
});

test('every puzzle has exactly one right answer among those offered', () => {
  often(() => {
    assert.equal(new Set(starsToCopy(random)).size, 4);
    const { place, pictures } = oddOne(random);
    assert.equal(pictures.filter((one) => one === pictures[place]).length, 1);
    assert.equal(new Set(pictures).size, 2);
    const { many, places, answers } = starsToCount(random);
    assert.equal(new Set(places).size, many);
    assert.equal(answers.filter((one) => one === many).length, 1);
    const { cells, right, marks } = squareToWake(random);
    assert.deepEqual(marks.filter((at) => friendsOf(cells, at) === 3), [right]);
    assert.ok(marks.length === 3 && marks.every((at) => !cells[at]));
    const beats = beatsToClap(random);
    assert.ok(beats.includes(true) && beats.includes(false));
  });
});

test('the sheets follow the same rule as the game, and the answers come from it', () => {
  // On a board with a wide empty edge the garden's own engine, whose edges meet, sees the same as paper.
  const same = (rows) => {
    const n = 9, wide = Array.from({ length: n * n }, (_, i) => rows[Math.floor(i / n) - 2]?.[i % n - 2] === '#' ? 1 : 0), after = step(wide, n);
    return rows.map((row, y) => [...row].map((_, x) => after[(y + 2) * n + x + 2] ? '#' : '.').join(''));
  };
  for (const rows of [...BOARDS, ...PATTERNS.map(([, one]) => one)]) assert.deepEqual(stepOf(rows), same(rows));
  assert.deepEqual(stepOf(PATTERNS[0][1]), PATTERNS[0][1], 'the block stays');
  assert.deepEqual(stepOf(stepOf(PATTERNS[1][1])), PATTERNS[1][1], 'the blinker comes back');
  const wakes = BOARDS.map((rows) => stepOf(rows).join('').split('').filter((one, i) => one === '#' && rows.join('')[i] === '.').length);
  assert.deepEqual(wakes, [2, 1, 1, 0], 'the last board is a trick: nobody wakes up');
});

test('six pieces make the whole house, with the numbers of the printed key', () => {
  const six = pieces(), house = NIGHT_PICTURES[0];
  assert.equal(six.length, 6);
  const together = [0, 2, 4].flatMap((left) => six[left].map((row, y) => [...row, ...six[left + 1][y]]));
  assert.deepEqual(together, house.map((row) => [...row].map((letter) => NUMBERS[letter])));
  assert.ok(together.flat().every((one) => one >= 1 && one <= 6));
  assert.deepEqual([...(read('classroom.html').match(/<ol class="cl-key">.*<\/ol>/)?.[0] || '').matchAll(/<li>([^<]+)/g)].map(([, name]) => name), ['Dark blue', 'Red', 'White', 'Yellow', 'Brown', 'Green']);
});

test('five lessons of twenty minutes, each with a sheet, and nobody is asked for a name', () => {
  const html = read('classroom.html'), lessons = html.split('<details class="cl-lesson" ').slice(1);
  assert.equal(lessons.length, 5);
  for (const lesson of lessons) {
    assert.equal([...lesson.split('</details>')[0].matchAll(/<b>(\d+) minutes<\/b>/g)].reduce((sum, [, many]) => sum + Number(many), 0), 20);
    assert.match(lesson, /class="cl-sheet"/);
  }
  for (const file of ['classroom.html', 'classroom.js', 'game-night.html', 'game-night.js', 'night-games.js']) {
    assert.doesNotMatch(read(file), /<input|<textarea|createElement\('input'|localStorage|sessionStorage|fetch\(|gameoflife\.digital/, file);
  }
  assert.doesNotMatch(read('game-night.js') + read('night-games.js'), /setInterval|countdown|deadline/, 'no clock runs');
});
