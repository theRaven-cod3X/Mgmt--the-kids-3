// Exercise the real controls with local stand-ins for the page, the clock and Web Audio.
import test from 'node:test';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

import { TRACKS, lifeStep, signalFor } from '../crossroads/music.js';

test('Pip compares the first two patterns of each tune, including two that change without growing', () => {
  const counts = [[27, 9], [9, 9], [10, 10], [7, 8], [5, 6]];
  for (const [i, track] of TRACKS.entries()) {
    const { before, after, start, end, result } = signalFor(track);
    assert.deepEqual([start, end], counts[i], track.name);
    assert.deepEqual(after, lifeStep(before));
    assert.notDeepEqual(before, after);
    assert.ok(result.includes(`${start} at the start, ${end} after 16 beats`));
    assert.ok(result.includes(track.clue));
    assert.match(result, end === start ? /^The same number of/ : end > start ? /^More/ : /^Fewer/);
  }
});

test('the signal has a silent example, a spoken result and no storage or network calls', () => {
  const html = readFileSync(new URL('../crossroads/music.html', import.meta.url), 'utf8');
  assert.match(html, /id="experiment" hidden/);
  assert.match(html, /id="signal-example">In Pip’s lullaby/);
  assert.match(html, /id="result" role="status" aria-atomic="true"/);
  assert.doesNotMatch(html, /<form|<input(?! type="radio")/);
  const js = readFileSync(new URL('../crossroads/music.js', import.meta.url), 'utf8');
  assert.doesNotMatch(js, /localStorage|sessionStorage|indexedDB|document\.cookie|fetch\(|sendBeacon|XMLHttpRequest|WebSocket/);
});

test('only Play and Hear both start sound, and a stopped or hidden page stays quiet', async (t) => {
  const node = () => ({
    children: [], dataset: {}, classList: { toggle() {}, contains() { return false; } },
    add(option) { this.children.push(option); },
    append(...children) { this.children.push(...children); },
    querySelectorAll() { return this.children.map((li) => li.children[0]); },
    setAttribute(name, value) { this[name] = value; },
    addEventListener(name, fn) { this[name] = fn; },
  });
  const html = readFileSync(new URL('../crossroads/music.html', import.meta.url), 'utf8');
  const el = Object.fromEntries([...html.matchAll(/ id="([^"]+)"/g)].map(([, id]) => [id, node()]));
  const contexts = [], timers = new Map(), events = {}, sent = [];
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
    Option: class {},
    document: { ...node(), body: node(), createElement: node, getElementById: (id) => el[id], dispatchEvent(e) { sent.push(e.type); } },
    window: { setTimeout(fn) { timers.set(++sequence, fn); return sequence; } },
    addEventListener(name, fn) { events[name] = fn; },
    matchMedia: () => ({ matches: true }),
    AudioContext: Context,
  };
  Object.assign(globalThis, standins);
  t.after(() => { for (const key of Object.keys(standins)) delete globalThis[key]; });
  t.mock.method(globalThis, 'clearTimeout', (id) => timers.delete(id));
  await import('../crossroads/music.js?controls');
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
  assert.deepEqual(sent, ['pip-tune-start'], 'the heart round is told to be quiet');
  document['pip-round-start']();
  assert.equal(contexts[0].state, 'closed', 'and the round quiets the tune');
  assert.equal(timers.size, 0);
  el.play.click();
  el.next.click();
  assert.equal(contexts[1].state, 'closed');
  assert.equal(timers.size, 0);
  el.play.click();
  const advance = (beats) => {
    for (let beat = 0; beat < beats; beat++) {
      assert.equal(timers.size, 1);
      const [id, tick] = timers.entries().next().value;
      timers.delete(id);
      tick();
    }
  };
  advance(128);
  assert.equal(timers.size, 0, 'a completed tune does not start the next one');
  assert.equal(el.now.textContent, TRACKS[0].name);
  assert.equal(contexts[2].state, 'closed');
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
  const starts = contexts.length;
  el.signal.open = true;
  el['signal-tune'].selectedIndex = 1;
  el['signal-tune'].change();
  assert.equal(el.now.textContent, TRACKS[1].name);
  el.reveal.click();
  assert.match(el.result.textContent, /^The same number/);
  assert.equal(contexts.length, starts, 'predictions and reveals are silent');
  el.hear.click();
  advance(32);
  assert.equal(timers.size, 0, 'only two bars play');
  assert.equal(contexts.at(-1).state, 'closed');
  for (const stop of [el.hear.click, events.pagehide, () => { el.signal.open = false; el.signal.toggle(); }]) {
    el.hear.click();
    assert.equal(timers.size, 1);
    stop();
    assert.equal(contexts.at(-1).state, 'closed');
    assert.equal(timers.size, 0);
  }
  suspended = true;
  el.play.click();
  const pending = contexts.at(-1);
  el.play.click();
  pending.ready();
  await Promise.resolve();
  assert.equal(timers.size, 0, 'a delayed audio start cannot undo Stop');
  assert.equal(el.play['aria-label'], 'Play the music');
  el.signal.open = true;
  el.hear.click();
  const comparison = contexts.at(-1);
  el.prev.click();
  comparison.ready();
  await Promise.resolve();
  assert.equal(comparison.state, 'closed');
  assert.equal(timers.size, 0, 'a delayed comparison cannot undo a tune change');
  assert.equal(el.result.textContent, '');
  assert.equal(el.hear.hidden, true);
  assert.equal(el.prediction.disabled, false);
});

test('the game remembers volume but only an explicit music control can start playback', () => {
  const app = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
  const store = readFileSync(new URL('../public/store.js', import.meta.url), 'utf8');
  assert.doesNotMatch(store, /gol\.sound|wantsSound/);
  assert.match(app, /sound\.setVolume\(store\.musicVolume\(\)\)/);
  assert.match(app, /async function toggleMusic\(\) \{[^}]*await sound\.turnOn\(\)/);
  assert.equal(app.match(/sound\.turnOn\(/g)?.length, 1);
  assert.match(app, /class: 'theme listen', onclick: toggleMusic/);
  assert.equal(app.match(/onclick: toggleMusic/g)?.length, 3, 'header, drawer and settings');
});
