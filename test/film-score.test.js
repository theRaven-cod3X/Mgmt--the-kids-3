import test from 'node:test';
import assert from 'node:assert/strict';
import { createFilmScore } from '../public/film-score.js';
import { sound } from '../public/sound.js';
import { TRACKS, signalFor } from '../crossroads/music.js';

function setup(t) {
  const contexts = [], timers = new Set();
  class Context {
    static suspended = false;
    state = Context.suspended ? 'suspended' : 'running';
    currentTime = 0;
    notes = [];
    constructor() { contexts.push(this); }
    createGain() {
      const gain = { setValueAtTime() {}, exponentialRampToValueAtTime() {} };
      this.master ??= gain;
      return { gain, connect() {} };
    }
    createBiquadFilter() { return { frequency: {}, connect() {} }; }
    createDelay() { return { delayTime: {}, connect() {} }; }
    createOscillator() {
      const frequency = {};
      return { frequency, detune: {}, connect() {}, stop() {},
        start: (when) => this.notes.push({ when, pitch: frequency.value }) };
    }
    resume() { return new Promise((resolve, reject) => { this.ready = resolve; this.fail = reject; }); }
    async close() { this.state = 'closed'; }
  }
  globalThis.window = { AudioContext: Context };
  globalThis.document = { hidden: false };
  t.mock.method(globalThis, 'setInterval', (fn) => { timers.add(fn); return fn; });
  t.mock.method(globalThis, 'clearInterval', (fn) => timers.delete(fn));
  const previous = sound.volume(), score = createFilmScore();
  t.after(() => { score.stop(); sound.setVolume(previous); delete globalThis.window; delete globalThis.document; });
  return { contexts, score, timers, Context };
}

test('the film plays both board arrangements locally, with the player’s volume and an 18-second reprise', async (t) => {
  const { contexts, score, timers } = setup(t);
  assert.equal(contexts.length, 0);
  assert.equal(timers.size, 0);
  for (const [theme, tune] of [['lullaby', TRACKS[1]], ['heart', TRACKS[0]]]) {
    sound.setVolume(25);
    assert.ok(await score.start(theme));
    const ctx = contexts.at(-1), [tick] = timers;
    assert.equal(ctx.master.value, 0.2);
    sound.setVolume(0);
    tick();
    assert.equal(ctx.master.value, 0);
    sound.setVolume(50);
    for (let step = 1; step <= 64; step++) { ctx.currentTime = step * 0.375; tick(); }
    // The highest bright cell in each column gives the melody. The heart stretches over
    // two beats per column. A vertical blinker plays its three notes from low to high.
    const { before, after } = signalFor(tune);
    for (const [bar, board] of [before, after, before].entries()) {
      const offset = [0, 6, 18][bar] + 0.04;
      for (let x = 0; x < 16; x++) {
        const rows = Array.from({ length: 8 }, (_, y) => y).filter((y) => board[y * 16 + x]);
        if (!rows.length) continue;
        const pitch = tune.scale[7 - rows[0]] / 2;
        const when = offset + (theme === 'heart' ? x * 0.75 : x * 0.375 + (rows.length - 1) * 0.115);
        assert.ok(ctx.notes.some((n) => Math.abs(n.when - when) < 0.001 && n.pitch === pitch), `${theme} ${when}s ${pitch}Hz`);
      }
    }
    score.stop();
    assert.equal(timers.size, 0);
    assert.equal(ctx.state, 'closed');
  }
});

test('a late audio start cannot restart a skipped film or stop a newer theme', async (t) => {
  const { score, contexts, timers, Context } = setup(t);
  Context.suspended = true;
  const first = score.start('lullaby');
  score.stop();
  contexts[0].ready();
  assert.equal(await first, false);
  assert.equal(contexts[0].notes.length, 0);
  const interrupted = score.start('lullaby');
  Context.suspended = false;
  assert.ok(await score.start('heart'));
  contexts[1].fail();
  assert.equal(await interrupted, false);
  assert.equal(contexts[2].state, 'running');
  assert.equal(timers.size, 1);
  document.hidden = true;
  for (const tick of timers) tick();
  assert.equal(timers.size, 0);
  assert.equal(contexts[2].state, 'closed');
  assert.equal(await score.start('heart'), false);
  assert.equal(contexts.length, 3);
  document.hidden = false;
  delete window.AudioContext;
  assert.equal(await score.start('heart'), false);
});
