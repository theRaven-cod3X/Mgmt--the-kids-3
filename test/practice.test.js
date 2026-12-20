import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PracticeRound } from '../public/practice.js';
import { CAP, population, step } from '../public/life.js';

test('practice starts with an editable drawing and waits for both a prediction and Play', () => {
  const round = new PracticeRound();
  assert.equal(round.drawing.length, 64);
  assert.ok(population(round.drawing) > 0);
  assert.equal(round.play(), null);
  round.predict(true);
  assert.equal(round.run, null);
  round.predict(false);
  assert.equal(round.guess, false);
  round.predict(false);
  assert.equal(round.play(), null, 'the same choice again clears the prediction');
  for (const change of [0, 'random', 'erase']) {
    round.predict(true);
    round.edit(change);
    assert.equal(round.guess, null);
    assert.equal(round.play(), null);
  }
  assert.equal(population(round.drawing), 0);
});

test('practice uses the game rules on the small wrapping board, including early stops', () => {
  for (const [pattern, alive] of [
    [null, true], // Pip
    [[0], false],
    [[], false],
    [[0, 7, 56, 63], true], // a block across both edges
    [[9, 10, 11], true], // an oscillator
  ]) {
    const round = new PracticeRound();
    if (pattern) {
      round.edit('erase');
      for (const i of pattern) round.edit(i);
    }
    round.predict(!alive);
    const original = round.drawing.slice();
    const run = round.play();
    assert.equal(run.alive, null, 'no early answer');
    let expected = original;
    for (let i = 0; i < CAP; i++) expected = step(expected, 8);
    for (let i = 0; i <= CAP && !run.done; i++) run.tick();
    assert.equal(run.alive, alive);
    assert.equal(run.alive, population(expected) > 0);
    assert.equal(run.population, population(run.board));
    assert.deepEqual(round.drawing, original);
  }
});

test('stopping and retrying restores the drawing without carrying over the answer', () => {
  const round = new PracticeRound();
  const initial = round.drawing.slice();
  round.predict(false);
  const run = round.play();
  run.tick();
  assert.notDeepEqual(run.board, initial);
  round.predict(true);
  round.edit('erase');
  assert.equal(round.guess, false);
  assert.equal(round.play(), run);
  round.retry();
  assert.deepEqual(round.drawing, initial);
  assert.equal(round.guess, null);
  assert.equal(round.run, null);
  round.edit(0);
  assert.notDeepEqual(round.drawing, initial);
  assert.deepEqual(new PracticeRound().drawing, initial);
});

test('starter patterns stay editable and fast-forward uses the same generation rules', () => {
  const round = new PracticeRound();
  const pip = round.drawing.slice();
  round.edit('glider');
  assert.equal(population(round.drawing), 5);
  round.predict(true);
  round.edit('glider');
  assert.equal(round.guess, true, 'selecting the same pattern keeps the prediction');
  round.edit('still');
  assert.equal(round.guess, null, 'switching patterns clears the prediction');
  assert.equal(round.predictAgain, true);
  assert.equal(population(round.drawing), 4);
  round.predict(false);
  const run = round.play();
  round.edit('pip');
  assert.equal(round.pattern, 'still', 'a running board cannot be replaced');
  assert.equal(run.alive, null);
  round.finish();
  assert.equal(run.alive, true);
  assert.ok(run.done);
  assert.deepEqual(run.board, round.drawing, 'the block holds its shape');
  round.retry();
  round.edit(27);
  assert.equal(round.pattern, null);
  round.edit('pip');
  assert.deepEqual(round.drawing, pip);
});

test('practice has no profile, persistence or network dependencies', () => {
  const source = readFileSync(new URL('../public/practice.js', import.meta.url), 'utf8');
  assert.deepEqual([...source.matchAll(/from '([^']+)'/g)].map((m) => m[1]), ['./life.js', './i18n.js', './handbook.js']);
  assert.doesNotMatch(source, /localStorage|sessionStorage|indexedDB|document\.cookie|fetch\(|sendBeacon|XMLHttpRequest|WebSocket/);
});

test('finished practice compares the same round even when the final shape is unchanged', () => {
  for (const pattern of ['still', 'erase']) {
    const round = new PracticeRound();
    round.edit(pattern);
    if (pattern === 'erase') round.edit(27);
    const initial = round.drawing.slice();
    round.predict(true);
    const run = round.play();
    run.tick();
    round.compare(true);
    assert.equal(round.showOriginal, false, 'a running board cannot be switched');
    round.finish();
    const final = run.board.slice(), generation = run.gen, alive = run.alive;
    round.compare(true);
    assert.equal(round.showOriginal, true);
    assert.deepEqual(round.frame, { board: initial, gen: 0 });
    assert.deepEqual(run.board, final);
    assert.equal(run.alive, alive);
    assert.equal(round.guess, true);
    round.compare(false);
    assert.deepEqual(round.frame, { board: final, gen: generation });
    round.compare(true);
    round.retry();
    round.compare(true);
    assert.equal(round.showOriginal, false);
    assert.equal(round.run, null);
    assert.deepEqual(round.drawing, initial);
  }
});
