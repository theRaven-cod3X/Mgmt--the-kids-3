// Round two of Pip's signal from Mars (malign.io/music.html): tap the heart. Pip counts in four beats, then the
// heart glows on beats 1, 5, 9 and 13 of the tune's 16. A tap, a click or Space within 40% of a beat either side
// of a glowing beat counts, and Pip says so kindly. No microphone, no score kept, no timer to beat: when the 16
// beats are over the round simply ends. Sound is off until the visitor turns it on, and Stop silences it at once.

import { TRACKS } from './music.js';

/** The beats that glow, counted from 0. */
export const HEART_BEATS = Object.freeze([0, 4, 8, 12]);
/** How far from a beat a tap still counts, as a share of one beat. */
export const TOLERANCE = 0.4;

/** Which heart beat a tap matched, or -1. @param {number} seconds since beat 1 @param {number} beat seconds per beat
 * @param {readonly number[]} [targets] @param {number} [tolerance] */
export function judgeTap(seconds, beat, targets = HEART_BEATS, tolerance = TOLERANCE) {
  let best = -1, gap = Infinity;
  targets.forEach((target, i) => {
    const off = Math.abs(seconds / beat - target);
    if (off <= tolerance && off < gap) { best = i; gap = off; }
  });
  return best;
}

/** Pip's words for a matched beat: always kind, never a number. @param {number} seconds @param {number} beat @param {number} target */
export function tapWords(seconds, beat, target) {
  const off = seconds / beat - target;
  return Math.abs(off) <= 0.15 ? 'Right on the beat!' : off < 0 ? 'Just before the beat. Lovely!' : 'Just after the beat. Lovely!';
}

if (typeof document !== 'undefined' && document.getElementById('tap')) {
  const $ = (/** @type {string} */ id) => /** @type {HTMLElement} */ (document.getElementById(id));
  const heart = $('tap-heart'), said = $('tap-said'), count = $('tap-count'), start = $('tap-start');
  const slow = $('tap-slow'), soundButton = $('tap-sound'), next = $('tap-next'), beats = [...$('tap-beats').children];
  const tune = /** @type {HTMLSelectElement} */ ($('signal-tune'));
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const free = $('tap-free');
  let running = false, slower = false, withSound = false, ownPace = false, origin = 0, timers = /** @type {number[]} */ ([]);
  /** @type {Set<number>} */
  let matched = new Set();
  /** @type {AudioContext | null} */
  let ctx = null;
  const beatLength = () => (TRACKS[tune.selectedIndex] || TRACKS[0]).beat * (slower ? 2 : 1);

  function click(/** @type {boolean} */ strong) {
    if (!ctx || ctx.state !== 'running') return;
    const when = ctx.currentTime + 0.01, osc = ctx.createOscillator(), env = ctx.createGain();
    osc.frequency.value = strong ? 880 : 440;
    env.gain.setValueAtTime(0.0001, when); env.gain.exponentialRampToValueAtTime(strong ? 0.25 : 0.12, when + 0.005); env.gain.exponentialRampToValueAtTime(0.0001, when + 0.12);
    osc.connect(env); env.connect(ctx.destination); osc.start(when); osc.stop(when + 0.15);
  }
  function paintBeats() { beats.forEach((li, i) => li.classList.toggle('hit', matched.has(i))); }
  function clear() { timers.forEach((id) => clearTimeout(id)); timers = []; }
  function stop(/** @type {string} */ words) {
    clear();
    running = false;
    heart.classList.remove('glow', 'counting');
    count.textContent = '';
    start.textContent = 'Start'; start.dataset.tip = 'Count in four beats, then play the round';
    start.classList.remove('busy');
    if (words) said.textContent = words;
  }
  function finish() {
    const n = matched.size;
    if (n || ownPace) document.dispatchEvent(new CustomEvent('pip-played', { detail: 'beat' })); // a stamp for the passport, if there is one (passport-menu.js)
    if (ownPace) { stop('All four groups, at your own pace. You set the tempo!'); return; }
    stop(n === 4 ? 'All four beats with the heart. Pip is dancing! Replay, try slower, or choose another tune.'
      : n ? `You found ${n} of the 4 heart beats. Replay, or try the slower practice.` : 'The round is over. Try the slower practice, or just watch the heart once and tap the next time.');
  }
  function begin() {
    if (running) { stop('Stopped.'); return; }
    clear();
    // The tune above and this round never sound together: music.js stops the player.
    document.dispatchEvent(new Event('pip-round-start'));
    running = true; matched = new Set(); paintBeats();
    start.textContent = 'Stop'; start.dataset.tip = 'Stop the round at once'; start.classList.add('busy');
    if (ownPace) {
      heart.classList.add('glow');
      said.textContent = 'Tap once for each group of four beats. Take as long as you like.';
      return;
    }
    const beat = beatLength() * 1000;
    // Every tap is measured from here, so a late timer never moves a beat.
    origin = performance.now() + 4 * beat;
    const still = calm.matches || document.body.classList.contains('vn-larger');
    // Count in: 4, 3, 2, 1. Then 16 beats, with the heart glowing on 1, 5, 9 and 13.
    for (let i = 0; i < 4; i++) timers.push(window.setTimeout(() => {
      heart.classList.add('counting'); count.textContent = String(4 - i); said.textContent = `Get ready… ${4 - i}`; click(false);
    }, i * beat));
    timers.push(window.setTimeout(() => {
      heart.classList.remove('counting'); count.textContent = '';
      said.textContent = 'Tap when the heart glows.';
    }, 4 * beat));
    for (let b = 0; b < 16; b++) timers.push(window.setTimeout(() => {
      const glowing = HEART_BEATS.includes(b);
      if (glowing) heart.classList.add('glow');
      if (glowing) { click(true); if (still) said.textContent = `Beat ${b + 1}: tap now.`; }
      if (glowing) timers.push(window.setTimeout(() => heart.classList.remove('glow'), beat * TOLERANCE));
    }, (4 + b) * beat));
    timers.push(window.setTimeout(finish, (4 + 16) * beat));
  }
  function tap() {
    if (!running) return;
    if (ownPace) {
      matched.add(matched.size); paintBeats();
      said.textContent = `Beat ${HEART_BEATS[matched.size - 1] + 1}`;
      if (matched.size === HEART_BEATS.length) finish();
      return;
    }
    // A tap a little before beat 1 lands in the count-in, and counts like every other early tap.
    const seconds = (performance.now() - origin) / 1000, beat = beatLength();
    const hit = judgeTap(seconds, beat);
    if (hit < 0) {
      if (seconds > 0) said.textContent = 'Tap when the heart glows.';
      return;
    }
    if (matched.has(hit)) return;
    matched.add(hit); paintBeats();
    said.textContent = `Beat ${HEART_BEATS[hit] + 1}: ${tapWords(seconds, beat, HEART_BEATS[hit])}`;
  }
  heart.addEventListener('pointerdown', (e) => { e.preventDefault(); tap(); });
  heart.addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (!e.repeat) tap(); } });
  heart.addEventListener('keyup', (e) => { if (e.key === ' ') e.preventDefault(); });
  // A screen reader or a switch presses the heart with a click of its own: no pointer, no key.
  heart.addEventListener('click', (e) => { if (e.detail === 0) tap(); });
  start.addEventListener('click', () => { begin(); if (running) heart.focus(); });
  slow.addEventListener('click', () => {
    slower = !slower;
    slow.setAttribute('aria-pressed', String(slower));
    if (running) stop(slower ? 'Slower practice is on. Press Start.' : 'Normal speed. Press Start.');
  });
  // No timing at all: four taps, one for each group, whenever the visitor likes.
  free.addEventListener('click', () => {
    if (running) stop('');
    ownPace = !ownPace;
    free.setAttribute('aria-pressed', String(ownPace));
    slow.hidden = soundButton.hidden = ownPace;
    if (ownPace) mute();
    matched = new Set(); paintBeats();
    said.textContent = ownPace ? 'Tap once for each group of four beats. Take as long as you like.' : 'Press Start when you are ready.';
  });
  function mute() {
    if (ctx) void ctx.close();
    ctx = null; withSound = false;
    soundButton.setAttribute('aria-pressed', 'false'); soundButton.textContent = 'Sound off';
  }
  soundButton.addEventListener('click', async () => {
    if (withSound) { mute(); return; }
    withSound = true;
    soundButton.setAttribute('aria-pressed', 'true'); soundButton.textContent = 'Sound on';
    /** @type {AudioContext | null} */
    let pending = null;
    const failed = () => {
      if (ctx !== pending || !withSound) return;
      mute();
      said.textContent = 'Sound is unavailable. The round works without it.';
    };
    let limit = 0;
    try {
      pending = ctx = new AudioContext();
      // With no audio output some browsers never answer. Give up after five seconds.
      if (pending.state === 'suspended') { limit = window.setTimeout(failed, 5000); await pending.resume(); }
      if (pending.state !== 'running') failed();
    } catch { failed(); }
    clearTimeout(limit);
  });
  next.addEventListener('click', () => {
    stop('');
    tune.selectedIndex = (tune.selectedIndex + 1) % TRACKS.length;
    tune.dispatchEvent(new Event('change'));
    said.textContent = `${TRACKS[tune.selectedIndex].name}. Press Start when you are ready.`;
  });
  tune.addEventListener('change', () => { if (running) stop('A new tune. Press Start.'); });
  const quiet = () => { if (running) stop('Stopped.'); mute(); };
  document.addEventListener('pip-tune-start', quiet);
  document.addEventListener('pip-overlay-open', quiet);
  addEventListener('pagehide', quiet);
  document.addEventListener('visibilitychange', () => { if (document.hidden) quiet(); });
  /** @type {HTMLDetailsElement} */ ($('signal')).addEventListener('toggle', () => { if (!/** @type {HTMLDetailsElement} */ ($('signal')).open) quiet(); });
}
