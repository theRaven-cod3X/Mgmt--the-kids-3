// A small Game of Life to play with, shared by Pip's garden (for kids) and Pip's workshop (for teenagers).
// It keeps nothing and sends nothing: no storage, no cookies, no network call. Close the page and it is gone.

/** One generation on a square board that wraps at its edges. @param {number[]} cells @param {number} n @returns {number[]} */
export function step(cells, n) {
  return cells.map((alive, i) => {
    const x = i % n, y = Math.floor(i / n);
    let near = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (dx || dy) near += cells[((y + dy + n) % n) * n + ((x + dx + n) % n)];
    return near === 3 || (alive && near === 2) ? 1 : 0;
  });
}

// Pip, as he is drawn in the game: a little ghost with two antennae.
export const PIP = `<svg viewBox="356 204 88 104" aria-hidden="true" focusable="false"><g stroke="#1E2A44" stroke-width="5" stroke-linejoin="round">
  <path d="M368 300 V262 A32 32 0 0 1 432 262 V300 L421.3 292 L410.7 300 L400 292 L389.3 300 L378.7 292 Z" fill="#F4F6FA"/>
  <path d="M386 233 L380 217 M414 233 L420 217" fill="none" stroke-linecap="round"/><circle cx="380" cy="215" r="5" fill="#3E9B5F"/><circle cx="420" cy="215" r="5" fill="#3E9B5F"/>
  <ellipse cx="388" cy="262" rx="5" ry="7" fill="#1E2A44" stroke="none"/><ellipse cx="412" cy="262" rx="5" ry="7" fill="#1E2A44" stroke="none"/>
  <path d="M391 279 Q400 286 409 279" fill="none" stroke-linecap="round"/></g></svg>`; // nearly on Earth, with someone to play with, he smiles (on Mars, alone, he does not)

// A waving version for the garden and workshop.
export const WAVING_PIP = `<svg viewBox="0 0 124 90" aria-hidden="true" focusable="false">
  <g fill="#ffb400"><path d="M15 10Q16 19 24 21Q16 22 15 32Q13 23 5 21Q13 19 15 10M6 32Q7 38 12 39Q7 40 6 46Q5 40 0 39Q5 38 6 32"/>
  <path d="m105 23 1-7m6 11 4-6m1 11 4-2" stroke="#ffb400" stroke-width="4" stroke-linecap="round"/></g>
  <g stroke="#101c40" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="white" transform="rotate(-6 58 50)">
    <path d="M49 25 43 9M73 24l5-13"/><g fill="#27943e"><circle cx="43" cy="8" r="6"/><circle cx="78" cy="9" r="6"/></g>
    <path class="pip-wave" d="M87 54q11-4 14-10c5-10 18-3 13 6-4 8-14 14-26 18Z"/>
    <path d="M29 83V51a31 31 0 1 1 62 0v32l-9-7-10 8-10-7-11 7-9-8Z"/><ellipse cx="22" cy="68" rx="12" ry="8" transform="rotate(-28 22 68)"/>
    <g fill="#101c40" stroke="none"><rect x="49" y="41" width="7" height="13" rx="4"/><rect x="73" y="41" width="7" height="13" rx="4"/>
    <path d="M56 57Q65 59 74 57C73 71 57 71 56 57"/><g fill="#ffb987"><ellipse cx="46" cy="59" rx="6" ry="4"/><ellipse cx="83" cy="59" rx="6" ry="4"/></g></g>
  </g></svg>`; // nearly on Earth, with someone to play with, he smiles (on Mars, alone, he does not)

/** @param {number[]} cells */
export const living = (cells) => cells.reduce((sum, c) => sum + c, 0);

/**
 * Runs a board to its end, or to the cap. 'empty': nothing left. 'still': frozen. 'loop': repeating. 'restless': still
 * changing when the cap was reached.
 * @param {number[]} cells @param {number} n @param {number} [cap]
 * @returns {{ ending: 'empty' | 'still' | 'loop' | 'restless', generations: number, alive: boolean }}
 */
export function settle(cells, n, cap = 300) {
  const seen = new Map();
  let now = cells, generation = 0;
  for (;;) {
    const key = now.join('');
    if (!living(now)) return { ending: 'empty', generations: generation, alive: false };
    if (seen.has(key)) return { ending: generation - seen.get(key) === 1 ? 'still' : 'loop', generations: generation, alive: true };
    if (generation >= cap) return { ending: 'restless', generations: generation, alive: true };
    seen.set(key, generation);
    now = step(now, n);
    generation++;
  }
}

// Shapes to stamp on the board: [x, y] of each living square, from the shape's top left corner.
/** @type {Record<string, { name: string, about: string, cells: [number, number][] }>} */
export const SHAPES = {
  block: { name: 'Block', about: 'Four friends. They never move.', cells: [[0, 0], [1, 0], [0, 1], [1, 1]] },
  blinker: { name: 'Blinker', about: 'Three in a row. It flips, and flips back.', cells: [[0, 1], [1, 1], [2, 1]] },
  glider: { name: 'Glider', about: 'Five squares that walk across the board.', cells: [[1, 0], [2, 1], [0, 2], [1, 2], [2, 2]] },
  toad: { name: 'Toad', about: 'Six squares that hop on the spot.', cells: [[1, 0], [2, 0], [3, 0], [0, 1], [1, 1], [2, 1]] },
  ship: { name: 'Spaceship', about: 'Nine squares that fly in a straight line.', cells: [[1, 0], [4, 0], [0, 1], [0, 2], [4, 2], [0, 3], [1, 3], [2, 3], [3, 3]] },
  rpent: { name: 'R-pentomino', about: 'Only five squares, and a very long story.', cells: [[1, 0], [2, 0], [0, 1], [1, 1], [1, 2]] },
  // Four arms of three on each side of a cross: every row and column 0, 5, 7 and 12 carries squares 2-4 and 8-10.
  pulsar: { name: 'Pulsar', about: 'A star that beats in three steps.', cells: [0, 5, 7, 12].flatMap((edge) => [2, 3, 4, 8, 9, 10].flatMap((k) => /** @type {[number, number][]} */ ([[k, edge], [edge, k]]))) },
};

/**
 * Puts a shape in the middle of a board (or at a corner given), wrapping at the edges.
 * @param {number[]} cells @param {number} n @param {[number, number][]} shape @param {[number, number]} [at]
 * @returns {number[]}
 */
export function stamp(cells, n, shape, at) {
  const wide = Math.max(...shape.map(([x]) => x)) + 1, tall = Math.max(...shape.map(([, y]) => y)) + 1;
  const [ox, oy] = at || [Math.floor((n - wide) / 2), Math.floor((n - tall) / 2)];
  const out = [...cells];
  for (const [x, y] of shape) out[((oy + y + n) % n) * n + ((ox + x + n) % n)] = 1;
  return out;
}

/**
 * The board on the page: a grid of squares to tap, with play, pause and step. One square can be reached with Tab;
 * the arrow keys move from square to square, and Space or Enter plants or picks.
 * @param {{ mount: HTMLElement, size: number, label: string, speed?: number, onChange?: (state: { cells: number[], generation: number, playing: boolean }) => void }} options
 */
export function createBoard({ mount, size, label, speed = 450, onChange = () => {} }) {
  let cells = Array(size * size).fill(0), generation = 0, timer = 0, pace = speed, at = 0;
  mount.classList.add('board');
  mount.setAttribute('role', 'grid');
  mount.setAttribute('aria-label', label);
  mount.style.setProperty('--n', String(size));
  /** @type {HTMLButtonElement[]} */
  const squares = [];
  for (let y = 0; y < size; y++) {
    const row = document.createElement('div');
    row.setAttribute('role', 'row');
    row.className = 'board-row';
    for (let x = 0; x < size; x++) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'square'; b.tabIndex = -1;
      b.setAttribute('role', 'gridcell');
      b.dataset.i = String(y * size + x);
      squares.push(b); row.append(b);
    }
    mount.append(row);
  }
  squares[0].tabIndex = 0;
  const paint = () => {
    squares.forEach((b, i) => {
      b.classList.toggle('on', !!cells[i]);
      b.setAttribute('aria-pressed', String(!!cells[i]));
      b.setAttribute('aria-label', `Row ${Math.floor(i / size) + 1}, square ${(i % size) + 1}: ${cells[i] ? 'alive' : 'empty'}`);
    });
    onChange({ cells: [...cells], generation, playing: !!timer });
  };
  const pause = () => { clearInterval(timer); timer = 0; paint(); };
  const tick = () => {
    const next = step(cells, size);
    if (next.join('') === cells.join('')) return pause(); // frozen or empty: nothing more will happen
    cells = next; generation++; paint();
  };
  mount.addEventListener('click', (event) => {
    const b = /** @type {HTMLElement} */ (event.target).closest('.square');
    if (!b) return;
    const i = Number(/** @type {HTMLElement} */ (b).dataset.i);
    cells[i] = cells[i] ? 0 : 1; generation = 0; paint();
  });
  mount.addEventListener('keydown', (event) => {
    const move = /** @type {Record<string, number>} */ ({ ArrowRight: 1, ArrowLeft: -1, ArrowDown: size, ArrowUp: -size })[event.key];
    if (!move) return;
    event.preventDefault();
    const x = at % size, y = Math.floor(at / size);
    const nx = (x + (move === 1 ? 1 : move === -1 ? -1 : 0) + size) % size, ny = (y + (move === size ? 1 : move === -size ? -1 : 0) + size) % size;
    squares[at].tabIndex = -1; at = ny * size + nx; squares[at].tabIndex = 0; squares[at].focus();
  });
  mount.addEventListener('focusin', (event) => {
    const b = /** @type {HTMLElement} */ (event.target).closest('.square');
    if (b) { squares[at].tabIndex = -1; at = Number(/** @type {HTMLElement} */ (b).dataset.i); squares[at].tabIndex = 0; }
  });
  paint();
  return {
    size,
    get cells() { return [...cells]; },
    get generation() { return generation; },
    get playing() { return !!timer; },
    /** @param {number[]} next */
    set(next) { pause(); cells = [...next]; generation = 0; paint(); },
    clear() { pause(); cells = cells.map(() => 0); generation = 0; paint(); },
    /** @param {number} [share] how much of the board comes alive */
    surprise(share = 0.3) { pause(); cells = cells.map(() => (Math.random() < share ? 1 : 0)); generation = 0; paint(); },
    /** @param {string} key */
    stamp(key) { pause(); cells = stamp(cells.map(() => 0), size, SHAPES[key].cells); generation = 0; paint(); },
    stepOnce() { pause(); tick(); },
    play() { if (!timer && living(cells)) { timer = window.setInterval(tick, pace); paint(); } },
    pause,
    /** @param {number} ms */
    setPace(ms) { pace = ms; if (timer) { clearInterval(timer); timer = window.setInterval(tick, pace); } },
  };
}

/** Draw the same coordinates that will be planted. @param {[number, number][]} points */
export function shapePreview(points) {
  const w = Math.max(...points.map(([x]) => x)) + 1, h = Math.max(...points.map(([, y]) => y)) + 1;
  const cells = points.map(([x, y]) => `<rect x="${x}" y="${y}" width=".84" height=".84" rx=".15"/>`);
  return `<svg class="shape-preview" viewBox="0 0 ${w} ${h}" aria-hidden="true">${cells.join('')}</svg>`;
}

// Both youth boards use the same controls. Audio exists only for this visit, after a tap.
/** @param {HTMLElement} bar */
function soundControls(bar) {
  /** @type {AudioContext | undefined} */
  let audio;
  let loop = 0;
  /** @param {number} pitch */
  function note(pitch) {
    if (!audio || !pitch || document.hidden) return;
    const oscillator = audio.createOscillator(), gain = audio.createGain(), now = audio.currentTime;
    oscillator.frequency.value = pitch;
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(0.055, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);
    oscillator.connect(gain).connect(audio.destination);
    oscillator.start(); oscillator.stop(now + 0.44);
  }
  /** @param {string} title @param {string} art @param {(pressed: boolean) => void} change */
  function toggle(title, art, change) {
    const button = document.createElement('button');
    button.type = 'button'; button.className = 'play-sound';
    button.setAttribute('aria-label', title);
    button.setAttribute('aria-pressed', 'false');
    button.title = title;
    button.innerHTML = icon(art + '<path class="mute-line" d="M7 6l26 28" stroke-width="4"/>');
    button.disabled = !window.AudioContext;
    button.addEventListener('click', () => {
      const on = button.getAttribute('aria-pressed') !== 'true';
      if (on) {
        audio ??= new AudioContext();
        void audio.resume();
      }
      button.setAttribute('aria-pressed', String(on));
      change(on);
    });
    bar.append(button);
    return button;
  }
  const sounds = toggle('Sound effects', '<path fill="currentColor" d="M4 15h7l10-8v26l-10-8H4Z"/><path d="M27 13q5 7 0 14m6-19q8 12 0 24"/>', on => { if (on) note(660); });
  const tune = [392, 494, 587, 0, 659, 587, 494, 0, 440, 523, 659, 784, 587, 0, 392, 0, 0, 0, 0, 0];
  const music = toggle('Music', '<path fill="currentColor" d="M13 26V9l19-4v18a5 4 0 1 1-3-4v-8l-13 3v13a5 4 0 1 1-3-4Z"/>', on => {
    clearInterval(loop);
    if (!on) return;
    let index = 0;
    const next = () => note(tune[index++ % tune.length]);
    next(); loop = window.setInterval(next, 430);
  });
  const effect = () => { if (sounds.getAttribute('aria-pressed') === 'true') note(523); };
  document.querySelector('main')?.addEventListener('click', e => {
    if (e.target instanceof Element && e.target.closest('#board, #play, #step, #grow, .seed, .shape')) effect();
  });
  document.getElementById('board')?.addEventListener('keydown', e => {
    if (e.target instanceof HTMLCanvasElement && (e.key === ' ' || e.key === 'Enter')) effect();
  });
  const silence = () => { clearInterval(loop); music.setAttribute('aria-pressed', 'false'); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) silence(); });
  window.addEventListener('pagehide', silence);
}

/** @param {string} art */
function icon(art) {
  return '<svg viewBox="0 0 40 40" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">' + art + '</svg>';
}
const sprout = '<path fill="#79bc31" stroke="#215213" d="M20 24Q4 26 2 10Q19 7 20 24Q21 5 38 6Q36 23 20 24Z"/><path stroke="#215213" d="M20 35V24l9-10m-9 10-9-7"/>';
const pad = '<path fill="#dac2ff" d="M13 9q7 2 14 0c11-2 17 26 6 24-5 0-5-5-13-5s-8 5-13 5C-3 33 2 7 13 9Z"/><path d="M8 20h8m-4-4v8m13-4h.3m4-4h.3m3 4h.3m-4 4h.3" stroke-width="3.6"/>';
const compass = '<circle cx="20" cy="20" r="17" fill="#ffb629"/><circle cx="20" cy="20" r="12" fill="#fff1d2" stroke="none"/><path fill="#fff" d="m11 29 6-12 12-6-6 12Z"/><path fill="currentColor" d="m29 11-12 6 6 6Z"/>';

/** @param {'kids'|'teens'} audience @param {() => void} pause */
export function mountPlayBar(audience, pause) {
  const bar = document.querySelector('.vn-bar'), hud = document.querySelector('.vn-hud');
  const explore = hud?.querySelector('.vn-explore'), route = document.querySelector('.vn-places');
  if (!(bar instanceof HTMLElement) || !hud || !explore || !route) return;
  document.body.classList.add('play-space');
  soundControls(bar);
  const kids = audience === 'kids';
  const board = document.createElement('button'), games = document.createElement('button');
  board.type = games.type = 'button';
  board.innerHTML = icon(kids ? sprout : '<path fill="#92d7b3" d="M16 4h8v8h-8zM6 14h8v8H6zM26 14h8v8h-8zM16 24h8v8h-8z"/>');
  board.append(kids ? 'Garden' : 'Workshop');
  board.setAttribute('aria-current', 'page');
  board.addEventListener('click', () => {
    for (const section of document.querySelectorAll('main details[open]')) section.removeAttribute('open');
    const target = document.querySelector('#board [tabindex="0"]') || document.getElementById('board');
    if (target instanceof HTMLElement) target.focus({preventScroll: true});
    window.scrollTo(0, 0);
    if (!kids) target?.scrollIntoView({block: 'nearest'});
  });
  games.innerHTML = icon(pad); games.append('Pip’s games');
  games.setAttribute('aria-haspopup', 'dialog');
  explore.innerHTML = icon(compass); explore.append('Explore');
  explore.addEventListener('click', pause, true);
  const settings = document.createElement('div');
  settings.className = 'play-settings';
  settings.append(...hud.querySelectorAll('.vn-view-open, .vn-credits-open'));
  route.append(settings);
  hud.replaceChildren(board, games, explore);
  hud.setAttribute('role', 'navigation');
  hud.setAttribute('aria-label', 'Play with Pip');
  const menu = document.createElement('dialog');
  menu.className = 'play-menu';
  menu.setAttribute('aria-labelledby', 'play-heading');
  menu.innerHTML = '<header><h2 id="play-heading">Pip’s games</h2><button type="button">Close</button></header>';
  menu.querySelector('button')?.addEventListener('click', () => menu.close());
  for (const id of kids ? ['patterns'] : ['patterns', 'puzzles', 'prediction']) {
    const section = document.getElementById(id);
    if (!(section instanceof HTMLDetailsElement)) continue;
    const entry = document.createElement('button');
    entry.type = 'button';
    entry.textContent = id === 'patterns' ? (kids ? 'Seeds & shapes' : 'Patterns') : id === 'puzzles' ? 'Station puzzles' : 'Make a prophecy';
    entry.addEventListener('click', () => {
      menu.close();
      section.open = true;
      section.querySelector('summary')?.focus({preventScroll: true});
      section.scrollIntoView({block: 'start'});
    });
    menu.append(entry);
  }
  for (const [label, href] of [
    ['Flappy Rocket Bird + AI quiz', 'https://malign.io/#' + audience + '-flight'],
    ['Balanced Family · 2 + 1', 'https://malign.io/family.html#view-' + audience],
  ]) {
    const link = document.createElement('a');
    link.href = href; link.textContent = label;
    link.addEventListener('click', e => {
      if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) menu.close();
    });
    menu.append(link);
  }
  const hint = document.createElement('p');
  hint.textContent = kids ? 'Before leaving, keep your garden in My worlds if you want to play it later.' : 'Leaving the workshop clears this board.';
  menu.append(hint);
  document.body.append(menu);
  games.addEventListener('click', () => { pause(); menu.showModal(); });
  window.addEventListener('pagehide', pause);
}
