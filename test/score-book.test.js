import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRun } from '../public/meteor-run.js';
import { SCORE_GAMES, flightResult, scoreFromEntry, replayFlight, replayDaily, dailyRound, challengeDay, validScore } from '../public/game-scores.js';
import * as falling from '../public/arcade-falling.js';
import { createScoreBook, cleanResults } from '../public/score-book.js';
import { sceneGames } from '../public/scene-games.js';

test('one set of flight rules, and a board for every scene', () => {
  assert.deepEqual(SCORE_GAMES, ['flappy', ...sceneGames().map(g => g.id), 'zodiac', 'falling', 'beat', 'mail', 'comet', 'seed']);
  for (const game of SCORE_GAMES.slice(1, -5)) {
    assert.equal(scoreFromEntry(game, { score: 100 }), 100);
    assert.equal(scoreFromEntry(game, { score: 100, answers: [] }), null);
  }
  for (const i of [1,2,3,4,5,6]) {
    const at = i / 7;
    assert.equal(flightResult({ progress: at - 0.00001, lives: 1 }).level, i);
    assert.equal(flightResult({ progress: at, lives: 1 }).level, i + 1);
  }
});

test('same distance, level and hearts in the live flight and the server replay', () => {
  const run = createRun(0, 720), s = run.state, moves = [0];
  run.flap();
  for (let tick = 0; tick < 1920 && s.status === 'playing'; tick++) {
    const next = s.rocks.find(r => r.x > s.x - 55);
    const gap = s.rocks.filter(r => r.x === next?.x && r.r === 40);
    const target = gap.length ? (gap[0].y + gap[1].y) / 2 : 200;
    if (s.vy > 0 && s.y > target + 18) { moves.push(tick); run.flap(); }
    run.step(1 / 120);
  }
  assert.equal(s.status, 'won');
  assert.deepEqual(flightResult(s), { distance: 700, level: 7, score: 7003 });
  assert.deepEqual(replayFlight(moves), flightResult(s));
  assert.equal(scoreFromEntry('flappy', { flaps: moves }), 7003);
  assert.deepEqual(replayFlight([0]), { distance: 262, level: 3, score: 2620 });
  for (const flaps of [[], [0,0], [1], [0,-1], [0,1.3], [0,2,1], [0,1700], [0,1920], [0,'1'], [0, NaN]]) {
    assert.equal(replayFlight(flaps), null);
  }
});

test('per-seat top ten, no move history on disk and no handoff to a different player', () => {
  let player = null, saves = 0;
  const book = createScoreBook(() => player, () => { saves++; });
  const guest = book.bind();
  guest.onScore('stars', 80);
  guest.finishFlight([0]);
  assert.equal(saves, 0);
  assert.equal(guest.read('flappy').last, 2620);
  book.reset();
  assert.equal(guest.read('flappy').entry, null);
  const a = {}, b = {};
  player = a;
  const seat = book.bind();
  guest.finishFlight([0]);
  seat.onScore('flappy', 7003);
  seat.onScore('family', 80);
  seat.onScore('zodiac', 101);
  assert.equal(saves, 0);
  for (let n = 1; n <= 10; n++) seat.onScore('stars', n * 10);
  seat.onScore('stars', 70);
  const original = [0];
  seat.finishFlight(original);
  original.push(5);
  assert.deepEqual(a.arcade, { stars:[100,90,80,70,70,60,50,40,30,20], flappy:[2620] });
  assert.deepEqual(seat.read('flappy').entry, {flaps:[0]});
  player = b;
  seat.onScore('stars', 100);
  assert.deepEqual(book.bind().read('stars').scores, []);
  assert.equal(seat.read('flappy').entry, null);
  assert.deepEqual(b, {});
  player = a;
  assert.equal(book.bind().read('flappy').entry, null);
  assert.deepEqual(book.bind().read('flappy').scores, [2620]);
  assert.deepEqual(cleanResults({stars:[10,90,900,'100'],other:[100],family:[90,80]}),{stars:[90,10]});
});

test('games 8 to 12 share only a replay of the day’s board, never a typed score', () => {
  const day = Date.UTC(2026, 11, 21, 15), seed = dailyRound(challengeDay(day));
  const actions = [];
  let state = falling.simulate(seed, actions, false);
  while (state && !state.done) {
    let next = null;
    for (let a = 0; a < 256 && !next; a++) if ((next = falling.simulate(seed, [...actions, a], false))) actions.push(a);
    state = next;
  }
  assert.ok(state?.done && state.score > 0);
  assert.equal(replayDaily('falling', actions, day), state.score);
  assert.equal(replayDaily('falling', actions.slice(0, -1), day), null, 'an unfinished board');
  assert.equal(replayDaily('falling', [...actions, 999999], day), null);
  assert.equal(replayDaily('stars', actions, day), null);
  assert.equal(scoreFromEntry('falling', { score: state.score }), null);
  assert.equal(scoreFromEntry('falling', { actions, score: 1 }), null);
  assert.equal(validScore('falling', 0), false);
  assert.equal(validScore('falling', state.score), true);
  // The next day deals another board, so yesterday's moves no longer replay to the same result.
  assert.notEqual(replayDaily('falling', actions, day + 86400000), state.score);
});
