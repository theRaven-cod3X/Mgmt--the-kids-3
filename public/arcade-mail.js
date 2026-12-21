// Mars Mail. A path tile has exactly two exits in the order north, east, south, west.
// Each trip begins with a known continuous route. Shuffling turns never changes which pieces fit.
const N = 1, E = 2, S = 4, W = 8;
const MAPS = [
  { side: 4, routes: [[0, 1, 5, 6, 10, 14, 15], [4, 5, 1, 2, 6, 10, 11]] },
  { side: 5, routes: [[0, 1, 6, 11, 12, 13, 18, 19], [5, 6, 11, 12, 7, 8, 13, 18, 19]] },
  { side: 5, routes: [[0, 1, 6, 11, 16, 17, 12, 7, 8, 13, 18, 23, 24], [5, 6, 1, 2, 3, 8, 7, 12, 11, 16, 17, 18, 19]] },
];

/** @param {number} tile */
const turn = tile => ((tile << 1) & 15) | (tile >>> 3);
/** @param {number} from @param {number} to */
const edge = (from, to) => to === from - 1 ? W : to === from + 1 ? E : to > from ? S : N;

/** @param {number} seed @param {number} index */
function puzzle(seed, index) {
  const { side, routes } = MAPS[index];
  let rnd = (seed + Math.imul(index + 1, 0x9e3779b1)) >>> 0;
  const pick = (/** @type {number} */ n) => {
    rnd = (Math.imul(rnd, 1664525) + 1013904223) >>> 0;
    return (rnd >>> 8) % n;
  };
  const reverse = pick(2);
  const route = routes[pick(routes.length)].map(i =>
    reverse ? (side - 1 - Math.floor(i / side)) * side + i % side : i);
  const start = route[0], end = route[route.length - 1];
  // Asteroids are impassable. Extra bends give the player alternative routes to try.
  const tiles = Array.from({ length: side * side }, () => [0, 0, N | E, E | S, S | W, W | N, N | S, E | W][pick(8)]);
  const rocks = tiles.map((_, i) => i).filter(i => !route.includes(i));
  for (let i = 0; i < 3; i++) tiles[rocks.splice(pick(rocks.length), 1)[0]] = 0;
  tiles[start] = E;
  tiles[end] = W;
  for (let i = 1; i < route.length - 1; i++) {
    const at = route[i];
    let tile = edge(at, route[i - 1]) | edge(at, route[i + 1]);
    // The first bend always points away from Mars, even when a decoy could make a second route.
    const twists = i === 1 ? (tile & N ? 1 : 2) + pick(2) : pick(4);
    for (let j = 0; j < twists; j++) tile = turn(tile);
    tiles[at] = tile;
  }
  return { side, start, end, tiles, route };
}

/** @typedef {ReturnType<typeof puzzle>} Puzzle */
/** @param {Puzzle} board */
function trace({ tiles, start, side, end }) {
  const path = [start];
  let at = start, outgoing = tiles[at];
  while (at !== end && outgoing) {
    if ((outgoing === E && at % side === side - 1) || (outgoing === W && at % side === 0)) break;
    at += outgoing === E ? 1 : outgoing === W ? -1 : outgoing === N ? -side : side;
    const incoming = turn(turn(outgoing));
    if (!(tiles[at] & incoming) || path.includes(at)) break;
    path.push(at);
    outgoing = tiles[at] ^ incoming;
  }
  return path;
}

/** @param {Puzzle} board @param {number} at */
const movable = (board, at) => at !== board.start && at !== board.end && !!board.tiles[at];

/** @param {number} seed @param {readonly number[]} actions @param {boolean} relaxed */
export function simulate(seed, actions, relaxed) {
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff || typeof relaxed !== 'boolean'
    || !Array.isArray(actions)) return null;
  const budget = relaxed ? 64 : 40;
  if (actions.length > MAPS.length * budget) return null;
  let index = 0, board = puzzle(seed, index), moves = 0, score = 0, done = false;
  const stats = { deliveries: 0, moves: actions.length, difficulty: 0 };
  const outcomes = [];
  let path = trace(board);
  for (const at of actions) {
    if (done || !Number.isInteger(at) || !movable(board, at)) return null;
    board.tiles[at] = turn(board.tiles[at]); moves++;
    path = trace(board);
    const delivered = path.at(-1) === board.end;
    if (!delivered && moves < budget) continue;
    outcomes.push(delivered);
    if (delivered) {
      score += 1000 - moves;
      stats.deliveries++;
      stats.difficulty = index + 1;
    }
    if (index + 1 === MAPS.length) { done = true; continue; }
    board = puzzle(seed, ++index); path = trace(board); moves = 0;
  }
  return { done, won: stats.deliveries === MAPS.length, score, stats, index, budget, moves, board, path, outcomes };
}

/** Pip sometimes follows a detour. Beep lines up the guaranteed path from the starting planet.
 * @param {number} seed @param {boolean} _relaxed @param {boolean} smart */
export function bot(seed, _relaxed, smart) {
  /** @type {number[]} */
  const actions = [];
  for (let index = 0; index < MAPS.length; index++) {
    const board = puzzle(seed, index);
    const { tiles, route } = board;
    const twist = (/** @type {number} */ at) => {
      tiles[at] = turn(tiles[at]);
      actions.push(at);
      return trace(board).at(-1) === board.end;
    };
    if (!smart) {
      const detour = tiles.findIndex((tile, i) => !!tile && !route.includes(i));
      if (detour >= 0) {
        for (let i = 0; i < 1 + (seed + index) % 3; i++) twist(detour);
      }
    }
    for (let i = 1; i < route.length - 1; i++) {
      const at = route[i], target = edge(at, route[i - 1]) | edge(at, route[i + 1]);
      while (tiles[at] !== target) if (twist(at)) break;
      if (trace(board).at(-1) === board.end) break;
    }
  }
  return actions;
}

const MARS = '<circle cx="32" cy="32" r="24" fill="#ff896c"/><path fill="#cd514d" stroke="none" d="M11 35q4-6 10-4t11 6q8 6 22 0a23 23 0 0 1-43-2Z"/><path fill="none" stroke="#ffd398" d="M17 25q3-8 12-10"/><g fill="#ad464b" stroke="none"><circle cx="39" cy="24" r="5"/><circle cx="26" cy="43" r="4"/></g>';
const EARTH = '<circle cx="32" cy="32" r="24" fill="#73d9ff"/><path fill="#69ce86" stroke="none" d="m13 24 6-7 12-6 7 3-10 8 3 6-4 5-6-4ZM19 35l12 2 3 5-9 10Zm19-6 6-6 8 1 1 14-9 9-5-5Z"/><path fill="none" stroke="#fff" d="M15 31q2-9 8-12"/>';
const ROCK = '<path fill="#7e82aa" d="m12 26 10-12 16-3 13 14-1 16-18 12-16-8Z"/><path stroke="none" fill="#555d88" d="m14 29 15 11 19-9v9L32 51l-14-7Z"/><g fill="#464f7a" stroke="none"><circle cx="29" cy="24" r="6"/><circle cx="40" cy="32" r="4"/><circle cx="26" cy="41" r="3"/></g>';
const CARGO = [
  '<path fill="#ff8aa3" d="M32 54C-12 26 17-3 32 19 47-3 76 26 32 54Z"/><path stroke="#fff3db" d="m17 24 4-4"/>',
  '<path fill="#8eead3" d="M11 24h42v32H11Z"/><path fill="#ffce6f" d="M8 19h48v10H8ZM28 19h8v37h-8Z"/><path fill="#ff8aa3" d="M32 19C13-13 3 23 32 19 51-13 61 23 32 19Z"/>',
  '<path fill="#d2b2ff" d="M20 40V15l31-7v35a9 7 0 1 1-7-7V22l-17 4v21a10 8 0 1 1-7-7Z"/>',
];
/** @param {string} contents */
const icon = contents => `<svg aria-hidden="true" viewBox="0 0 64 64" stroke="#101c41" stroke-linecap="round" stroke-linejoin="round" stroke-width="3.5">${contents}</svg>`;
const exits = [N, E, S, W];
/** Draw a continuous lit rail through every tile connected to Mars.
 * @param {Puzzle} board @param {number} at */
function tileArt(board, at) {
  const tile = board.tiles[at];
  if (!tile) return icon(ROCK);
  const ends = ['32 0', '64 32', '32 64', '0 32'].filter((_, i) => tile & exits[i]);
  const path = `M${ends[0]} Q32 32 ${ends[1] || '32 32'}`;
  const planet = at === board.start ? MARS : at === board.end ? EARTH : '';
  return icon(`<path d="${path}" fill="none" stroke-width="18"/><path d="${path}" fill="none" stroke="currentColor" stroke-width="11"/>${planet}`);
}

/** @param {HTMLElement} root @param {import('./arcade-types.js').ArcadeContext} ctx */
export function mount(root, ctx) {
  const page = document.createElement('div'), t = ctx.t;
  page.className = 'pa-mail';
  const hint = document.createElement('p'), strip = document.createElement('div'), packages = document.createElement('ol');
  const grid = document.createElement('div'), turns = document.createElement('span'), next = document.createElement('button');
  hint.textContent = t('Turn the paths to connect Mars and Earth.');
  strip.className = 'pam-strip'; turns.className = 'pam-moves';
  grid.className = 'pam-board'; grid.setAttribute('role', 'grid'); grid.setAttribute('aria-label', t('The board'));
  next.type = 'button'; next.className = 'pam-next'; next.hidden = true; next.textContent = t('Next');
  packages.setAttribute('aria-label', t('Deliveries'));
  const labels = [t('Heart'), t('A gift is on its way'), t('Music')];
  const stamps = CARGO.map((shape, i) => {
    const item = document.createElement('li');
    item.innerHTML = icon(shape); item.setAttribute('aria-label', labels[i]);
    packages.append(item); return item;
  });
  const status = document.createElement('span');
  status.className = 'pam-status'; status.setAttribute('role', 'status');
  strip.append(packages, turns);
  page.append(hint, strip, grid, next, status); root.append(page);
  const initial = simulate(ctx.seed, ctx.actions, ctx.relaxed);
  if (!initial || initial.done) return () => page.remove();
  let state = initial, board = state.board, reviewing = false, cursor = board.start + 1;
  /** @type {HTMLButtonElement[]} */
  let cells = [];
  /** @param {number} i */
  const coord = i => `${String.fromCharCode(65 + i % board.side)}${1 + Math.floor(i / board.side)}`;

  /** @param {number} changed */
  function draw(changed = -1) {
    const outcome = state.outcomes[state.index], { side, start, end, tiles } = board;
    const steps = `${state.moves} / ${state.budget}`;
    turns.textContent = `${t('Moves')}  ${steps}`;
    stamps.forEach((stamp, i) => {
      const result = state.outcomes[i];
      if (i === state.index) stamp.setAttribute('aria-current', 'step');
      else stamp.removeAttribute('aria-current');
      stamp.classList.toggle('pam-delivered', !!result);
      stamp.classList.toggle('pam-missed', result === false);
    });
    const powered = trace(board);
    cells.forEach((cell, i) => {
      cell.classList.toggle('pam-lit', powered.includes(i));
      cell.classList.toggle('pam-rock', !tiles[i]);
      cell.classList.toggle('pam-planet', i === start || i === end);
      cell.setAttribute('aria-disabled', String(reviewing || !movable(board, i)));
      if (changed !== -1 && i !== changed) return;
      const edges = exits.map((bit, j) => {
        if (!(tiles[i] & bit)) return '';
        const neighbor = i + [-side, 1, side, -1][j];
        const outside = neighbor < 0 || neighbor >= tiles.length || (bit === E && !((i + 1) % side)) || (bit === W && !(i % side));
        return outside ? '×' : coord(neighbor);
      }).filter(Boolean).join(' ↔ ');
      const name = i === start ? 'Mars' : i === end ? t('Planet Earth') : '';
      const label = `${coord(i)} ${name} · ${edges || '×'}`;
      cell.setAttribute('aria-label', label); cell.dataset.tip = label;
      cell.innerHTML = tileArt(board, i);
      if (i === changed) cell.firstElementChild?.classList.add('pam-twist');
    });
    if (reviewing) {
      status.textContent = `${t('Deliveries')} ${state.stats.deliveries} / 3 · ${labels[state.index]} ${outcome ? '✓' : '×'}`;
      if (outcome) cells[end].insertAdjacentHTML('beforeend', icon(CARGO[state.index]));
      if (!state.done) { next.hidden = false; next.focus({ preventScroll: true }); }
    } else {
      status.textContent = `${labels[state.index]} · ${t('Moves')} ${steps}`;
    }
  }

  /** Resolve the last turn on the current grid before showing the next delivery.
   * @param {number} at */
  function rotate(at) {
    if (reviewing || !movable(board, at) || !ctx.act(at)) return;
    const updated = simulate(ctx.seed, ctx.actions, ctx.relaxed);
    if (!updated) return;
    reviewing = updated.outcomes.length > state.outcomes.length;
    if (reviewing) {
      board.tiles[at] = turn(board.tiles[at]);
      state.moves++;
      state.outcomes = updated.outcomes;
      state.stats = updated.stats;
      state.done = updated.done;
    } else {
      state = updated; board = state.board;
    }
    ctx.note(reviewing ? state.outcomes[state.index] ? 784 : 220 : 330 + trace(board).length * 26);
    draw(at);
  }
  function startTrip() {
    grid.replaceChildren();
    cells = []; cursor = board.start + 1;
    grid.style.setProperty('--pam-side', String(board.side));
    for (let y = 0; y < board.side; y++) {
      const row = document.createElement('div');
      row.setAttribute('role', 'row');
      for (let x = 0; x < board.side; x++) {
        const i = y * board.side + x, cell = document.createElement('button');
        cell.type = 'button'; cell.setAttribute('role', 'gridcell'); cell.tabIndex = i === cursor ? 0 : -1;
        cell.addEventListener('focus', () => {
          cells[cursor].tabIndex = -1; cursor = i; cell.tabIndex = 0;
        });
        cell.addEventListener('click', () => rotate(i));
        cell.addEventListener('keydown', e => {
          const dx = Number(e.key === 'ArrowRight') - Number(e.key === 'ArrowLeft');
          const dy = Number(e.key === 'ArrowDown') - Number(e.key === 'ArrowUp');
          const n = board.side;
          if (dx || dy) {
            e.preventDefault();
            cells[((y + dy + n) % n) * n + (x + dx + n) % n].focus();
          }
        });
        cells.push(cell); row.append(cell);
      }
      grid.append(row);
    }
    draw();
  }
  startTrip();
  next.addEventListener('click', () => {
    if (!reviewing) return;
    const resume = simulate(ctx.seed, ctx.actions, ctx.relaxed);
    if (!resume || resume.done) return;
    reviewing = false; next.hidden = true; state = resume; board = resume.board;
    startTrip(); cells[cursor].focus({ preventScroll: true });
  });
  return () => page.remove();
}
