// Exercise the real controls with local stand-ins for the page, the clock and Web Audio.
import test from 'node:test';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

test('only Play starts a tune, and a stopped or hidden page stays quiet', async (t) => {
  const node = () => ({
    children: [], dataset: {}, classList: { toggle() {} },
    append(...children) { this.children.push(...children); },
    querySelectorAll() { return this.children.map((li) => li.children[0]); },
    setAttribute(name, value) { this[name] = value; },
    addEventListener(name, fn) { this[name] = fn; },
  });
  const el = Object.fromEntries(['play', 'prev', 'next', 'now', 'said', 'number', 'grid', 'playlist', 'season', 'shrine', 'player'].map((id) => [id, node()]));
  const contexts = [], timers = new Map(), events = {};
  let sequence = 0, notes = 0, suspended = false;
  class Context {
    state = suspended ? 'suspended' : 'running';
    currentTime = 0;
    constructor() { contexts.push(this); }
    createGain() { return { connect() {}, gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} } }; }
    createBiquadFilter() { return { connect() {}, frequency: {} }; }
    createOscillator() { return { connect() {}, frequency: {}, detune: {}, start() { notes++; }, stop() {} }; }
    resume() { return new Promise((resolve) => { this.ready = resolve; }); }
    close() { this.state = 'closed'; }
  }
  const standins = {
    document: { ...node(), createElement: node, getElementById: (id) => el[id] },
    window: { setTimeout(fn) { timers.set(++sequence, fn); return sequence; } },
    addEventListener(name, fn) { events[name] = fn; },
    matchMedia: () => ({ matches: true }),
    AudioContext: Context,
  };
  Object.assign(globalThis, standins);
  t.after(() => { for (const key of Object.keys(standins)) delete globalThis[key]; });
  t.mock.method(globalThis, 'clearTimeout', (id) => timers.delete(id));
  const { TRACKS } = await import('../crossroads/music.js?controls');
  assert.equal(contexts.length, 0);
  el.prev.click();
  assert.equal(el.now.textContent, TRACKS.at(-1).name);
  el.next.click();
  assert.equal(el.now.textContent, TRACKS[0].name);
  for (const button of el.playlist.querySelectorAll('button')) button.click();
  assert.equal(contexts.length, 0, 'selection alone never starts sound');
  el.play.click();
  assert.ok(notes > 0);
  assert.equal(timers.size, 1);
  el.next.click();
  assert.equal(contexts[0].state, 'closed');
  assert.equal(timers.size, 0);
  el.play.click();
  for (let beat = 0; beat < 128; beat++) {
    const [id, tick] = timers.entries().next().value;
    timers.delete(id);
    tick();
  }
  assert.equal(timers.size, 0, 'a completed tune does not start the next one');
  assert.equal(el.now.textContent, TRACKS[0].name);
  assert.equal(contexts[1].state, 'closed');
  for (const stop of [el.play.click, events.pagehide, () => { document.hidden = true; document.visibilitychange(); }]) {
    el.play.click();
    assert.equal(timers.size, 1);
    stop();
    assert.equal(contexts.at(-1).state, 'closed');
    assert.equal(timers.size, 0);
  }
  document.hidden = false;
  document.visibilitychange();
  assert.equal(timers.size, 0);
  suspended = true;
  el.play.click();
  const pending = contexts.at(-1);
  el.play.click();
  pending.ready();
  await Promise.resolve();
  assert.equal(timers.size, 0, 'a delayed audio start cannot undo Stop');
  assert.equal(el.play['aria-label'], 'Play the music');
});

test('the game remembers volume but only an explicit music control can start playback', () => {
  const app = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
  const store = readFileSync(new URL('../public/store.js', import.meta.url), 'utf8');
  assert.doesNotMatch(store, /gol\.sound|wantsSound/);
  assert.match(app, /sound\.setVolume\(store\.musicVolume\(\)\)/);
  assert.match(app, /async function toggleMusic\(\) \{[^}]*await sound\.turnOn\(\)/);
  assert.equal(app.match(/sound\.turnOn\(/g)?.length, 1);
  assert.equal(app.match(/onclick: toggleMusic/g)?.length, 2);
});
