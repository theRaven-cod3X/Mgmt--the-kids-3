// More ways to play: two friends on one phone, the tune of a world, Beep's lines, a puzzle for a friend, the treasure hunt
// and the workshop that remembers.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BEEP_SPEAKS, PAIR_LAST, freshWorld, friendOf, placeAsText, placeFrom, tuneOf } from '../public/shared-world.js';
import { BEEP_CELL, STEPS, dice, field } from '../public/world-rules.js';
import { PIP_CELL } from '../public/duel.js';
import { wayWords } from '../public/way-words.js';
import { GOALS, MOST, WIDE, answerTo, codeFor, ends, puzzleFrom } from '../playground/friend-puzzle.js';
import { CARDS, HUNTS, PICTURES, cardAddress, cardIn, picturesOf, taskOf } from '../playground/hunt.js';
import { step } from '../playground/life-toy.js';

const read = (/** @type {string} */ file) => readFileSync(new URL('../' + file, import.meta.url), 'utf8');

test('following every colour never changes who lives', () => {
  for (const n of [16, 32, 64]) {
    const roll = dice(n), start = Uint8Array.from({ length: n * n }, () => { const r = roll(); return r < 0.1 ? 1 : r < 0.2 ? 2 : r < 0.28 ? PIP_CELL : r < 0.36 ? BEEP_CELL : 0; });
    const quick = field(start, 1), careful = field(start, 1, [], true);
    quick.run(12); careful.run(12);
    assert.deepEqual([...careful.board()].map(Boolean), [...quick.board()].map(Boolean), `${n} wide`);
    if (n < 64) continue;
    const sides = new Set(careful.board());
    assert.ok(sides.has(1) && sides.has(2), 'both friends keep squares of their own');
  }
});

test('two friends have two colours, and their game can be put away', () => {
  for (const color of [1, 2, 3]) assert.ok(friendOf(color) !== color && [1, 2, 3].includes(friendOf(color)));
  assert.equal(STEPS[PAIR_LAST].name, 'Forest');
  const game = { ...freshWorld(7), pair: /** @type {0 | 1} */ (1) };
  assert.equal(placeFrom(placeAsText(game))?.pair, 1);
  assert.equal(placeFrom(placeAsText(/** @type {any} */ ({ ...game, pair: 2 }))), null);
  assert.equal(placeFrom(placeAsText(freshWorld(7)))?.pair, undefined);
});

test('every living square is in the tune, in its column and with its side', () => {
  const board = new Uint8Array(64);
  assert.ok(tuneOf(board).every((beat) => beat.length === 0));
  board[0] = 1; board[7] = PIP_CELL; board[63] = BEEP_CELL;
  const tune = tuneOf(board);
  assert.equal(tune.length, 8);
  assert.deepEqual(tune.map((beat) => beat.map((note) => note.side)), [['you'], [], [], [], [], [], [], ['pip', 'beep']]);
  assert.notEqual(tune[7][0].note, tune[7][1].note);
  assert.equal(tuneOf(new Uint8Array(256 * 256).fill(1)).length, 32, 'a big world is no longer tune than a small one');
});

test('Beep waits for the owner, and his lines are ready in every language', () => {
  assert.equal(BEEP_SPEAKS, false);
  const source = read('public/shared-world.js'), said = source.slice(source.indexOf('function beepSays'), source.indexOf("'sw-beep-says'"));
  const lines = [...said.matchAll(/t\('([^']+)'\)/g)].map((found) => found[1]);
  assert.equal(lines.length, 13);
  assert.equal(Object.keys(wayWords).length, 34);
  for (const words of Object.values(wayWords)) for (const line of lines) assert.ok(words[line]?.trim(), line);
});

test('a puzzle code holds the whole puzzle, and a wrong sign is noticed', () => {
  const cells = Array(WIDE * WIDE).fill(0);
  cells[14] = cells[15] = cells[20] = 1;
  const known = codeFor({ cells, goal: 'still', add: 1 });
  assert.equal(known, '001-GG0-05Z', 'a code that was given out keeps its puzzle');
  const roll = dice(5);
  for (let i = 0; i < 40; i++) for (const goal of GOALS) {
    const drawn = Array.from({ length: WIDE * WIDE }, () => (roll() < 0.2 ? 1 : 0)), answer = answerTo(drawn, goal);
    if (!answer || !answer.length) continue;
    assert.ok(answer.length <= MOST);
    const done = [...drawn];
    for (const cell of answer) { assert.equal(done[cell], 0); done[cell] = 1; }
    assert.ok(ends(done, goal));
    const code = codeFor({ cells: drawn, goal, add: answer.length });
    assert.match(code, /^[^-]{3}-[^-]{3}-[^-]{3}$/);
    assert.deepEqual(puzzleFrom(code.toLowerCase().replaceAll('-', ' ')), { cells: drawn, goal, add: answer.length });
    for (const [at, sign] of [...code].entries()) for (const other of '0123456789ABCDEFGHJKMNPQRSTVWXYZ') {
      if (sign !== '-' && other !== sign) assert.equal(puzzleFrom(code.slice(0, at) + other + code.slice(at + 1)), null, `${code} with ${other} as sign ${at}`);
    }
  }
  for (const wrong of ['', 'hello', '123-456', '!!!-!!!-!!!']) assert.equal(puzzleFrom(wrong), null);
});

test('every hunt has six tasks that can be done', () => {
  for (let hunt = 0; hunt < HUNTS; hunt++) {
    const found = picturesOf(hunt);
    assert.equal(new Set(found).size, CARDS - 1);
    for (let card = 1; card <= CARDS; card++) {
      const address = cardAddress(card, hunt), task = taskOf(card, hunt);
      assert.deepEqual(cardIn(new URL(address).hash), { card, hunt });
      assert.deepEqual(task, taskOf(card, hunt), 'the same card always asks the same');
      if (task.kind === 'count') { assert.equal(task.cells.filter(Boolean).length, task.answer); assert.ok(task.choices.includes(task.answer)); }
      if (task.kind === 'animal') { assert.ok(task.choices.includes(task.animal)); assert.equal(new Set(task.choices).size, 3); }
      if (task.kind === 'copy') assert.ok(task.cells.some(Boolean));
      if (task.kind === 'next') {
        assert.deepEqual(task.choices[task.answer], step(task.start, 5));
        assert.equal(new Set(task.choices.map(String)).size, 3, 'one right answer');
      }
      if (task.kind === 'treasure') { assert.deepEqual(task.pictures, found); for (const one of found) assert.ok(task.choices.includes(one)); assert.equal(task.choices.length, PICTURES.length); }
    }
  }
  for (const wrong of ['', '#hunt-7-1', '#hunt-0-1', '#hunt-1-100', '#hunt-1-1x', '#games']) assert.equal(cardIn(wrong), null);
});

test('the workshop keeps station numbers only, and forgets them', async () => {
  const kept = new Map(), before = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (/** @type {string} */ k) => kept.get(k) ?? null, setItem: (/** @type {string} */ k, /** @type {string} */ v) => kept.set(k, v), removeItem: (/** @type {string} */ k) => kept.delete(k) } });
  try {
    const { forgetSolved, keepSolved, solvedPuzzles } = await import('../playground/garden-saves.js');
    keepSolved(new Set(['05', '01']));
    assert.deepEqual([...kept], [['pip.workshop.solved', '["01","05"]']]);
    assert.deepEqual([...solvedPuzzles()], ['01', '05']);
    kept.set('pip.workshop.solved', '["13","02",7,"<b>"]');
    assert.deepEqual([...solvedPuzzles()], ['02']);
    kept.set('pip.workshop.solved', 'broken');
    assert.deepEqual([...solvedPuzzles()], []);
    forgetSolved();
    assert.equal(kept.size, 0);
  } finally { if (before) Object.defineProperty(globalThis, 'localStorage', before); else Reflect.deleteProperty(globalThis, 'localStorage'); }
});

test('without the new files the pages still work: their sections stay hidden', () => {
  assert.match(read('playground/kids.html'), /<section class="[^"]*\bhunt\b[^"]*"[^>]*\bhidden\b/);
  assert.match(read('playground/teens.html'), /<section class="[^"]*\bfriend-puzzle\b[^"]*"[^>]*\bhidden\b/);
  assert.doesNotMatch(read('playground/kids.js') + read('playground/teens.js'), /from '\.\/(hunt|friend-puzzle)\.js'/);
});
