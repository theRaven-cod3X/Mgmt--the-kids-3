// Heart and Soul (malign.io/music.html, with Music for SAUL inside): Pip the Bot’s own tunes, each played live by a tiny Game of Life, the
// way the game's own music is made (public/sound.js): every column of an 8 by 16 board is a beat, every living cell in
// it a note. When the board has been played through, the rules of Life make the next one. No audio files, nothing
// fetched, nothing kept: nothing sounds until a visitor presses play.

import { seasonLine } from './season.js';
import { SAUL, artSvg } from './heroes.js';

const ROWS = 8, COLS = 16;
// The scales, low row to high row. The pentatonic of the game; the Slovak soul (Dorian with a raised sixth); Mars, low.
const PENTA = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51];
const SOUL = [440.0, 493.88, 523.25, 587.33, 659.25, 739.99, 783.99, 880.0];
const LOW = PENTA.map((f) => f / 2);
const BELLS = [1567.98, 2093.0, 1760.0, 2349.32];
const BASS = [130.81, 98.0, 110.0, 87.31];

/** @typedef {{ name: string, line: string, clue: string, scale: number[], beat: number, seed: string, bells?: boolean, shape?: OscillatorType }} Track */
/** Each seed is the first board, written as rows of dots and hashes. @type {Track[]} */
export const TRACKS = [
  { name: 'For SAUL', line: 'A heart of cells, and the Slovak soul',
    clue: 'The middle of the heart was crowded. A cell with more than three neighbours goes dark.',
    scale: SOUL, beat: 0.38, seed: '................|..##.##.........|.#######........|.#######........|..#####.........|...###..........|....#...........|................' },
  { name: 'Pip’s lullaby', line: 'Three blinkers, rocking on Mars',
    clue: 'Each row turns into a column. Three notes that took turns now sound together.',
    scale: PENTA, beat: 0.36, seed: '................|..###.....###...|................|................|......###.......|................|................|................' },
  { name: 'Christmas bells', line: 'Two gliders, and the bells between the beats',
    clue: 'Each glider loses two cells and gains two. The notes move to new places.',
    scale: PENTA, beat: 0.3, bells: true, seed: '.#..............|..#.......#.....|###........#....|..........###...|................|................|................|................' },
  { name: 'Mars at night', line: 'The acorn, slow and low',
    clue: 'Look above the row of three. A dark cell with exactly three bright neighbours lights up.',
    scale: LOW, beat: 0.5, shape: 'triangle', seed: '................|................|.....#..........|.......#........|....##..###.....|................|................|................' },
  { name: 'Beep bets the other way', line: 'The R-pentomino, quick, never the same twice',
    clue: 'One crowded cell goes dark and two new cells light up. Can you spot them?',
    scale: PENTA, beat: 0.22, shape: 'square', seed: '................|................|.......##.......|......##........|.......#........|................|................|................' },
];

/** @param {string} seed */
export const board = (seed) => Uint8Array.from(seed.split('|').join(''), (c) => (c === '#' ? 1 : 0));
/** One step of Life on the wrapping 8 by 16 board. @param {Uint8Array} cells */
export function lifeStep(cells) {
  const out = new Uint8Array(ROWS * COLS);
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    let n = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (dx || dy) n += cells[((y + dy + ROWS) % ROWS) * COLS + ((x + dx + COLS) % COLS)];
    out[y * COLS + x] = n === 3 || (cells[y * COLS + x] && n === 2) ? 1 : 0;
  }
  return out;
}

// Always compare the opening pattern, even if the full tune has already moved on.
/** @param {Track} track */
export function signalFor(track) {
  const before = board(track.seed), after = lifeStep(before);
  const start = before.filter(Boolean).length, end = after.filter(Boolean).length;
  const change = end === start ? 'The same number of' : end > start ? 'More' : 'Fewer';
  const answer = end === start ? 'same' : end > start ? 'more' : 'fewer';
  return { before, after, start, end, answer, result: `${change} bright cells. ${start} at the start, ${end} after 16 beats. ${track.clue}` };
}

/** What Pip says about a prediction: right or not, kindly, never a score. @param {string} guess @param {string} answer */
export function verdictFor(guess, answer) {
  if (!guess) return '';
  return guess === answer ? 'You predicted it! ' : 'Not this time, and that’s how we learn. ';
}

if (typeof document !== 'undefined') {
  const $ = (/** @type {string} */ id) => /** @type {HTMLElement} */ (document.getElementById(id));
  $('season').textContent = seasonLine();
  // SAUL's shrine: the note in its little shrine, drawn in cells that come alive, as on the heroes' pages.
  $('shrine').innerHTML = artSvg(SAUL, 'h-art m-shrine-art');
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const grid = $('grid'), list = $('playlist'), now = $('now'), said = $('said'), play = $('play');
  /** @param {HTMLElement} container */
  const squaresFor = (container) => Array.from({ length: ROWS * COLS }, () => {
    const s = document.createElement('span'); container.append(s); return s;
  });
  const squares = squaresFor(grid), before = squaresFor($('before')), after = squaresFor($('after'));
  const signal = /** @type {HTMLDetailsElement} */ ($('signal'));
  const tune = /** @type {HTMLSelectElement} */ ($('signal-tune'));
  const prediction = /** @type {HTMLFieldSetElement} */ ($('prediction'));
  const reveal = $('reveal'), hear = $('hear'), watch = $('watch');
  let watching = 0, inWatch = false;
  /** @type {AudioContext | null} */
  let ctx = null;
  /** @type {GainNode | null} */
  let master = null;
  let at = 0, cells = board(TRACKS[0].seed), column = 0, bars = 0, timer = 0;
  let comparing = false;
  const BARS = 8; // one tune ends here, the next waits for Play

  /** @param {boolean} shown */
  function showSignal(shown) {
    const pair = signalFor(TRACKS[at]);
    tune.selectedIndex = at;
    before.forEach((s, i) => s.classList.toggle('on', !!pair.before[i]));
    after.forEach((s, i) => s.classList.toggle('on', shown && !!pair.after[i]));
    $('after').classList.toggle('unknown', !shown);
    $('before-count').textContent = `${pair.start} cells`;
    $('after-count').textContent = shown ? `${pair.end} cells` : '';
    $('question').textContent = `${pair.start} bright cells now. After 16 beats, will there be…`;
    prediction.disabled = shown;
    if (!shown) for (const radio of prediction.querySelectorAll('input')) radio.checked = false;
    reveal.textContent = shown ? 'Reset' : 'Reveal';
    reveal.dataset.tip = shown ? 'Clear the prediction' : 'Compare the two patterns without sound';
    hear.hidden = !shown;
    watch.hidden = shown;
    const guess = [...prediction.querySelectorAll('input')].find((r) => /** @type {HTMLInputElement} */ (r).checked);
    $('result').textContent = shown ? verdictFor(guess ? /** @type {HTMLInputElement} */ (guess).value : '', pair.answer) + pair.result : '';
    $('signal-sound').textContent = '';
  }

  const draw = () => {
    const moving = ctx && !calm.matches && !document.body.classList.contains('vn-larger');
    squares.forEach((s, i) => { s.className = (cells[i] ? 'on' : '') + (i % COLS === column && moving ? ' beat' : ''); });
    for (const [bar, pattern] of [before, after].entries()) {
      pattern.forEach((s, i) => s.classList.toggle('beat', !!moving && comparing && bar === bars && i % COLS === column));
    }
  };
  /** @param {number} frequency @param {number} when @param {number} [loud] @param {number} [length] @param {OscillatorType} [shape] */
  const beep = (frequency, when, loud = 0.4, length = 0.7, shape = 'sine') => {
    if (!ctx || !master) return;
    const env = ctx.createGain(), osc = ctx.createOscillator();
    env.gain.setValueAtTime(0.0001, when); env.gain.exponentialRampToValueAtTime(loud, when + 0.012); env.gain.exponentialRampToValueAtTime(0.0001, when + length);
    osc.type = shape; osc.frequency.value = frequency; osc.detune.value = (Math.random() - 0.5) * 10;
    osc.connect(env); env.connect(master); osc.start(when); osc.stop(when + length + 0.05);
  };
  const tick = () => {
    if (!ctx) return;
    if (bars >= (comparing ? 2 : BARS) || document.hidden) { stop(); return; }
    const track = TRACKS[at], when = ctx.currentTime + 0.05;
    let notes = 0;
    for (let y = 0; y < ROWS; y++) if (cells[y * COLS + column]) { if (notes++ < 3) beep(track.scale[ROWS - 1 - y], when, 0.22, 0.8, track.shape); }
    if (column % 4 === 0) beep(BASS[(bars % 4)], when, 0.3, 1.2, 'triangle');
    if (track.bells && column % 4 === 2) beep(BELLS[(column / 4 + bars) % 4 | 0], when, 0.08, 0.5);
    draw();
    column++;
    if (column >= COLS) {
      column = 0; bars++;
      const nextCells = lifeStep(cells);
      // A board that died out or stands still starts again from the tune's own seed.
      cells = nextCells.some(Boolean) && nextCells.some((c, i) => c !== cells[i]) ? nextCells : board(track.seed);
    }
    timer = window.setTimeout(tick, track.beat * 1000);
  };
  /** @param {string} message */
  function render(message, forSignal = comparing) {
    play.setAttribute('aria-label', ctx ? 'Stop the music' : 'Play the music');
    play.setAttribute('data-tip', ctx ? 'Stop this tune' : 'Play the selected tune');
    play.classList.toggle('busy', !!ctx);
    hear.textContent = comparing ? 'Stop' : 'Hear both';
    hear.dataset.tip = comparing ? 'Stop the music' : 'Play the two patterns once';
    hear.classList.toggle('busy', comparing);
    for (const [i, button] of list.querySelectorAll('button').entries()) button.setAttribute('aria-current', String(i === at));
    $('number').textContent = `Tune ${at + 1} of ${TRACKS.length}`;
    now.textContent = TRACKS[at].name;
    // One spoken status for both play controls. Mirror it near the smaller player on long pages.
    said.textContent = message;
    $('signal-sound').textContent = forSignal ? message : '';
    draw();
  }
  // Closing the context also silences any notes already scheduled in the browser.
  function stop(message = 'The music stopped.', forSignal = comparing) {
    clearTimeout(timer);
    if (ctx && ctx.state !== 'closed') void ctx.close();
    ctx = null; master = null;
    comparing = false;
    cells = board(TRACKS[at].seed); column = 0; bars = 0;
    render(message, forSignal);
  }
  /** @param {number} i */
  function choose(i) {
    clearTimeout(watching); inWatch = false;
    at = i;
    stop(`${TRACKS[i].name} selected. Press Play.`, false);
    showSignal(false);
  }
  async function toggle(compare = false) {
    if (ctx) {
      const switching = compare && !comparing;
      stop();
      if (!switching) return;
    }
    if (document.hidden) return;
    comparing = compare;
    $('signal-sound').textContent = '';
    document.dispatchEvent(new Event('pip-tune-start'));
    /** @type {AudioContext | null} */
    let pending = null;
    try {
      pending = new AudioContext();
      ctx = pending;
      render('Starting the music…');
      if (pending.state === 'suspended') {
        // With no audio output some browsers never answer. Give the button back after five seconds.
        timer = window.setTimeout(() => { if (ctx === pending) stop('Sound is unavailable. Try Play again.'); }, 5000);
        await pending.resume();
      }
      // A quick Stop, change of tune or hidden tab can cancel a pending start.
      if (ctx !== pending) return;
      clearTimeout(timer);
      if (document.hidden || pending.state !== 'running') { stop('Sound is unavailable. Try Play again.'); return; }
      master = ctx.createGain(); master.gain.value = 0.35;
      const tone = ctx.createBiquadFilter(); tone.type = 'lowpass'; tone.frequency.value = 2600;
      master.connect(tone); tone.connect(ctx.destination);
      render(compare ? 'Playing both patterns once.' : `Playing ${TRACKS[at].name}.`);
      tick();
    } catch {
      if (ctx === pending) stop('Sound is unavailable. Try Play again.');
    }
  }
  TRACKS.forEach((track, i) => {
    tune.add(new Option(track.name, String(i)));
    const li = document.createElement('li'), b = document.createElement('button');
    b.type = 'button';
    b.dataset.number = String(i + 1).padStart(2, '0');
    b.dataset.tip = `Select ${track.name}`;
    const name = document.createElement('b'), line = document.createElement('small');
    name.textContent = track.name; line.textContent = track.line;
    // Each tune is drawn as its first pattern: the picture is the music.
    const art = document.createElement('span');
    art.className = 'm-tune-art';
    art.setAttribute('aria-hidden', 'true');
    for (const c of board(track.seed)) { const cell = document.createElement('i'); if (c) cell.className = 'on'; art.append(cell); }
    b.append(name, line, art);
    b.addEventListener('click', () => choose(i));
    li.append(b); list.append(li);
  });
  tune.addEventListener('change', () => choose(tune.selectedIndex));
  reveal.addEventListener('click', () => {
    clearTimeout(watching);
    if (inWatch) { inWatch = false; showSignal(true); return; }
    if (comparing) stop();
    showSignal(!prediction.disabled);
  });
  hear.addEventListener('click', () => void toggle(true));
  // Round one, slowly: the new pattern appears column by column, one column a beat, without sound.
  // In calm mode, and with Reveal, it appears at once.
  watch.addEventListener('click', () => {
    clearTimeout(watching);
    if (comparing) stop();
    const pair = signalFor(TRACKS[at]);
    if (calm.matches || document.body.classList.contains('vn-larger')) { showSignal(true); return; }
    prediction.disabled = true;
    let col = 0;
    const step = () => {
      after.forEach((s, i) => s.classList.toggle('on', i % COLS < col && !!pair.after[i]));
      $('after-count').textContent = `Beat ${col} of ${COLS}`;
      if (col++ < COLS) watching = window.setTimeout(step, TRACKS[at].beat * 1000);
      else { inWatch = false; showSignal(true); }
    };
    $('after').classList.toggle('unknown', false);
    inWatch = true;
    step();
  });
  const openSignal = () => { signal.open = true; };
  $('beat-invite').addEventListener('click', openSignal);
  if (typeof location !== 'undefined' && location.hash === '#signal') openSignal();
  signal.addEventListener('toggle', () => { if (!signal.open && comparing) stop(); });
  play.addEventListener('click', () => void toggle());
  document.addEventListener('pip-round-start', () => { if (ctx) stop(); });
  $('prev').addEventListener('click', () => choose((at + TRACKS.length - 1) % TRACKS.length));
  $('next').addEventListener('click', () => choose((at + 1) % TRACKS.length));
  addEventListener('pagehide', () => { if (ctx) stop(); });
  document.addEventListener('visibilitychange', () => { if (ctx && document.hidden) stop(); });
  render('Choose a tune, then press Play.');
  showSignal(false);
  $('signal-example').hidden = true;
  $('experiment').hidden = false;
  $('player').hidden = false;
}
