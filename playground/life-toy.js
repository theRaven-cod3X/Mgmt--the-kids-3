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
  <path d="M391 279 Q400 286 409 279" fill="none" stroke-linecap="round"/></g></svg>`; // on Earth, with someone to play with, he smiles (on Mars, alone, he does not)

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
  mount.setAttribute('aria-multiselectable', 'true');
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
      b.setAttribute('aria-selected', String(!!cells[i]));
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
    /** Draws or clears one square. @param {number} i @param {boolean} on */
    put(i, on) { if (timer) pause(); cells[i] = on ? 1 : 0; generation = 0; paint(); },
    clear() { pause(); cells = cells.map(() => 0); generation = 0; paint(); },
    /** @param {number} [share] how much of the board comes alive */
    surprise(share = 0.3) { pause(); cells = cells.map(() => (Math.random() < share ? 1 : 0)); generation = 0; paint(); },
    /** Alone in the middle, or with its middle on square `spot`, beside what is there. @param {string} key @param {number} [spot] */
    stamp(key, spot) {
      pause();
      const shape = SHAPES[key].cells, half = (/** @type {0 | 1} */ k) => Math.floor((Math.max(...shape.map((c) => c[k])) + 1) / 2);
      cells = spot === undefined ? stamp(cells.map(() => 0), size, shape) : stamp(cells, size, shape, [(spot % size) - half(0), Math.floor(spot / size) - half(1)]);
      generation = 0; paint();
    },
    stepOnce() { pause(); tick(); },
    play() { if (!timer && living(cells)) { timer = window.setInterval(tick, pace); paint(); } },
    pause,
    /** @param {number} ms */
    setPace(ms) { pace = ms; if (timer) { clearInterval(timer); timer = window.setInterval(tick, pace); } },
  };
}

// Short paths on the same page. Nothing enters history, the address or storage.
// Work with the real canvas or the currently selected square in the workshop.
/** @param {string} id */
export function visitToy(id) {
  const part = document.getElementById(id);
  if (!part) return;
  part.dispatchEvent(new Event('pip-show', { bubbles: true })); // shell.js opens the view that holds it
  let focus = part;
  if (part instanceof HTMLDetailsElement) {
    part.open = true;
    focus = part.querySelector('summary') || part;
  } else if (id === 'board') {
    focus = part.querySelector('[role=gridcell][tabindex="0"]') || part;
  } else {
    part.tabIndex = -1;
  }
  focus.focus({ preventScroll: true });
  const target = id === 'board' ? part.closest('.toy-desk') || part : part;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  target.scrollIntoView({ block: 'start', behavior: calm ? 'instant' : 'smooth' });
  if (!calm && id !== 'board' && typeof part.animate === 'function') {
    part.animate([{ opacity: .7, transform: 'translateY(4px)' }, { opacity: 1, transform: 'none' }], { duration: 200 });
  }
}

export function toyStops() {
  for (const button of document.querySelectorAll('button[data-jump]')) {
    if (!(button instanceof HTMLButtonElement)) continue;
    const id = button.dataset.jump;
    if (!id || !document.getElementById(id)) continue;
    button.setAttribute('aria-controls', id);
    button.addEventListener('click', () => visitToy(id));
    if (button.id !== 'station-now') button.hidden = false;
  }
  for (const row of document.querySelectorAll('.toy-stops')) row.removeAttribute('hidden');
}

// Draw the actual squares that the button plants. No second catalogue of patterns.
/** @param {(typeof SHAPES)[string]} shape */
export function shapeButton(shape) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'btn shape';
  const ns = 'http://www.w3.org/2000/svg';
  const art = document.createElementNS(ns, 'svg');
  const w = Math.max(...shape.cells.map(([x]) => x)) + 1;
  const h = Math.max(...shape.cells.map(([, y]) => y)) + 1;
  const size = Math.max(4, w, h);
  art.setAttribute('viewBox', `${(w - size) / 2} ${(h - size) / 2} ${size} ${size}`);
  art.setAttribute('aria-hidden', 'true');
  art.setAttribute('focusable', 'false');
  for (const [x, y] of shape.cells) {
    const pixel = document.createElementNS(ns, 'rect');
    for (const [attr, value] of Object.entries({ x: x + .06, y: y + .06, width: .88, height: .88, rx: .14 })) {
      pixel.setAttribute(attr, String(value));
    }
    art.append(pixel);
  }
  b.append(art, Object.assign(document.createElement('b'), { textContent: shape.name }),
    Object.assign(document.createElement('small'), { textContent: shape.about }));
  return b;
}

// The languages the Little Book of Pip is printed in (pip-books.html lists the same 32; a test compares them).
export const BOOK_LANGUAGES = Object.freeze(['en', 'sk', 'cs', 'ru', 'uk', 'de', 'es', 'fr', 'it', 'pt', 'pl', 'nl', 'sv', 'ro', 'hu', 'el', 'fi', 'lt', 'tr', 'ar', 'he', 'fa', 'hi', 'bn', 'ta', 'zh', 'ja', 'ko', 'vi', 'th', 'id', 'sw']);

/** Show the Little Book's cover in the language the page already speaks, and name that language in its own words.
 * The books page picks the same edition. Nothing is asked, kept or sent.
 * @param {Element} card @param {string} heading the card's title, which the language name follows */
export function bookInPageLanguage(card, heading) {
  const code = document.documentElement.lang;
  if (code === 'en' || !BOOK_LANGUAGES.includes(code)) return;
  card.querySelector('.cover')?.classList.replace('cover-EN', `cover-${code.toUpperCase()}`);
  const own = new Intl.DisplayNames([code], { type: 'language' }).of(code);
  if (!own || own === code) return;
  const name = Object.assign(document.createElement('span'), { className: 'book-tongue', lang: code, textContent: own });
  card.querySelector(heading)?.append(' ', name);
}
