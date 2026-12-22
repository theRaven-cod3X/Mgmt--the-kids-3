import test from 'node:test';
import assert from 'node:assert/strict';
import { createRun } from '../crossroads/meteor-run.js';

test('the flight waits for a pilot and a new flight starts with fresh hearts', () => {
  const game = createRun(), waiting = structuredClone(game.state);
  game.step(100);
  assert.deepEqual(game.state, waiting);
  assert.equal(waiting.lives, 3);
  assert.equal(waiting.y, 200);
  game.flap();
  for (const seconds of [0, -1, Infinity, NaN]) game.step(seconds);
  assert.equal(game.state.progress, 0);
  game.step(.2);
  assert.ok(game.state.y < waiting.y);
  assert.ok(game.state.rocks[0].x < waiting.rocks[0].x);
  assert.deepEqual(createRun().state, waiting);
});

test('one meteor costs one heart even across dropped frames, with time to recover', () => {
  const game = createRun(), s = game.state;
  for (let i = 0; i < 3; i++) {
    game.flap();
    game.step(.6);
  }
  assert.equal(s.lives, 3);
  game.flap();
  game.step(.23);
  assert.ok(s.y > 110 && s.y < 130, 'approaches the first upper meteor clear of the ceiling');
  game.step(.27);
  assert.equal(s.lives, 2);
  assert.equal(s.y, 200);
  assert.ok(s.shield > 1);
  game.flap();
  game.step(.2);
  assert.ok(s.y < 200, 'a tap still steers the protected rocket');
  game.step(.8);
  assert.equal(s.lives, 2);
});

test('three separate meteor impacts leave the rocket at the third impact for the rescue scene', () => {
  const game = createRun(), s = game.state, impacts = new Set();
  for (let frame = 0; frame < 60 * 18 && s.status === 'playing'; frame++) {
    if (frame % 33 === 0) game.flap();
    const { lives, y } = s;
    game.step(1 / 60);
    if (s.lives === lives) continue;
    const hit = s.rocks.find(r => Math.hypot(r.x - s.x, r.y - y) < r.r + 24);
    assert.ok(hit, 'heart lost next to a visible rock');
    impacts.add(hit.id);
  }
  assert.equal(impacts.size, 3);
  assert.equal(s.status, 'crashed');
  assert.equal(s.lives, 0);
  assert.ok(s.rocks.some(r => Math.hypot(r.x - s.x, r.y - s.y) <= r.r + 19));
});

test('exactly three bumps end a flight, at either edge of the sky', () => {
  for (const ceiling of [true, false]) {
    const game = createRun(), s = game.state, lives = [s.lives];
    game.flap();
    for (let i = 0; i < 100 && s.status === 'playing'; i++) {
      if (ceiling) game.flap();
      game.step(.1);
      if (s.lives !== lives.at(-1)) lives.push(s.lives);
    }
    assert.deepEqual(lives, [3, 2, 1, 0]);
    assert.equal(s.status, 'crashed');
    assert.equal(s.y, ceiling ? 19 : 381);
    const final = structuredClone(s);
    game.flap();
    game.step(60);
    assert.deepEqual(s, final);
  }
});

test('the same taps have identical results at different refresh rates', () => {
  const fly = hz => {
    const game = createRun(2, 390);
    for (let i = 0; i < 8; i++) {
      game.flap();
      for (let j = 0; j < hz * 2 / 3; j++) game.step(1 / hz);
    }
    return game.state;
  };
  assert.deepEqual(fly(30), fly(60));
  assert.deepEqual(fly(144), fly(60));
});

test('each of the four courses can be flown without losing a heart on phones and desktops', () => {
  for (const width of [300, 390, 540, 860]) {
    const paths = new Set();
    for (let course = 0; course < 4; course++) {
      const game = createRun(course, width), s = game.state;
      const track = [];
      game.flap();
      let frames = 0;
      while (s.status === 'playing' && frames < 19 * 60) {
        // Watch only the visible openings. Lift just below the next gap's midpoint.
        const first = s.rocks.find(r => r.x > s.x - 55);
        const pair = s.rocks.filter(r => r.x === first?.x && r.r === 40);
        const target = pair.length ? (pair[0].y + pair[1].y) / 2 : 200;
        if (s.vy > 0 && s.y > target + 18) game.flap();
        if (target !== track.at(-1)) track.push(target);
        game.step(1 / 60);
        frames++;
      }
      paths.add(track.join(','));
      assert.equal(s.status, 'won');
      assert.equal(s.passed, 7);
      assert.equal(s.total, 7);
      assert.equal(s.progress, 1);
      assert.equal(s.lives, 3);
      assert.ok(s.caught >= 4, 'following the openings catches most of the presents: ' + s.caught);
      assert.ok(s.caught <= s.total);
      assert.ok(frames >= 15 * 60 && frames <= 19 * 60);
      const final = structuredClone(s);
      game.flap();
      game.step(10);
      assert.deepEqual(s, final);
    }
    assert.equal(paths.size, 4);
  }
});

test('a present is caught once, and missing every present still wins or loses on hearts alone', () => {
  const game = createRun(0, 390), s = game.state;
  assert.equal(s.caught, 0);
  let before = 0, most = 0;
  for (let frame = 0; frame < 60 * 18 && s.status === 'playing'; frame++) {
    if (frame % 44 === 0) game.flap();
    game.step(1 / 60);
    assert.ok(s.caught === before || s.caught === before + 1);
    most = Math.max(most, s.gifts.length);
    before = s.caught;
  }
  assert.ok(s.caught > 0);
  assert.ok(most <= 2, 'one or two presents in sight, never a shower');
});
