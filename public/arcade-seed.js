// One Seed of Life. The four dying worlds and their rules are shared by the board, bots and server replay.
const SIDE = 7;
const LIMITS = [6, 12, 24, 48];
// All-age hosts serve this one-colour toy independently of the full game. The replay tests
// compare each seeded trajectory with life.js, including cells born across opposite edges.
/** @param {Uint8Array} board */
function population(board) {
  let total = 0;
  for (const cell of board) total += cell;
  return total;
}
/** @param {Uint8Array} board */
function step(board) {
  const next = new Uint8Array(board.length);
  for (let i = 0; i < board.length; i++) {
    const x = i % SIDE, y = Math.floor(i / SIDE);
    let count = 0;
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      if (dx || dy) count += board[((y + dy + SIDE) % SIDE) * SIDE + (x + dx + SIDE) % SIDE];
    }
    if (count === 3 || (count === 2 && board[i])) next[i] = 1;
  }
  return next;
}

// Row-major offsets inside a four-by-four patch. Each pattern dies within five steps without help.
// A rotation, reflection and translation preserve its solutions on the wrapping board.
const WORLDS = [
  [[0, 1], [0, 7]],
  [[0, 8, 22], [3, 7, 16], [1, 14, 23]],
  [[3, 7, 9, 15, 22], [3, 7, 8, 15, 17], [0, 1, 14, 15, 16]],
  [[0, 1, 3, 7, 8, 9], [0, 2, 8, 9, 10, 21, 23], [0, 1, 3, 9, 15, 17, 22]],
];

/** @param {number} seed @param {number} round */
function world(seed, round) {
  const layouts = WORLDS[round];
  const variant = Math.imul((seed ^ (seed >>> 16)) + round, 0x9e3779b1) >>> 0;
  let points = layouts[variant % layouts.length].map(i => [i % SIDE, Math.floor(i / SIDE)]);
  if (variant & 256) points = points.map(([x, y]) => [y, x]);
  const width = Math.max(...points.map(([x]) => x)) + 1;
  const height = Math.max(...points.map(([, y]) => y)) + 1;
  const cells = new Uint8Array(SIDE * SIDE);
  for (const [x, y] of points) {
    const col = ((variant >>> 10) % (SIDE - width - 1)) + 1 + (variant & 64 ? width - 1 - x : x);
    const row = ((variant >>> 18) % (SIDE - height - 1)) + 1 + (variant & 128 ? height - 1 - y : y);
    cells[row * SIDE + col] = 1;
  }
  return cells;
}

/** @param {Uint8Array} start @param {number} at @param {number} limit */
function grow(start, at, limit) {
  /** @type {Uint8Array} */
  let board = start.slice();
  let generations = 0;
  board[at] = 1;
  while (generations < limit) {
    board = step(board);
    if (!population(board)) break;
    generations++;
  }
  return { board, generations, count: population(board) };
}

/** @param {number} seed @param {readonly number[]} actions @param {boolean} relaxed */
export function simulate(seed, actions, relaxed) {
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff || typeof relaxed !== 'boolean'
    || !Array.isArray(actions) || actions.length > LIMITS.length) return null;
  /** @type {Uint8Array} */
  let board = world(seed, 0);
  const stats = { rescued: 0, generations: 0, population: 0 };
  const outcomes = [];
  for (let i = 0; i < actions.length; i++) {
    const at = actions[i];
    if (!Number.isInteger(at) || board[at] !== 0) return null;
    const result = grow(board, at, LIMITS[i]);
    outcomes.push(result.count > 0);
    if (result.count) stats.rescued++;
    stats.generations += result.generations;
    stats.population += result.count;
    board = i + 1 === LIMITS.length ? result.board : world(seed, i + 1);
  }
  const done = actions.length === LIMITS.length;
  // A rescue always outweighs both tie breakers combined.
  const score = stats.rescued * 1000 + stats.generations * 4 + stats.population;
  return { done, won: stats.rescued === LIMITS.length, score, stats, board, outcomes };
}

/** Pip considers nearby spaces, Beep compares the final populations.
 * @param {number} seed @param {boolean} _relaxed @param {boolean} smart */
export function bot(seed, _relaxed, smart) {
  return LIMITS.map((limit, round) => {
    const board = world(seed, round);
    let best = -1, value = -1;
    for (let i = 0; i < board.length; i++) {
      const at = (i + seed + round * 7) % board.length;
      if (board[at]) continue;
      const result = grow(board, at, smart ? limit : 1);
      const points = result.count * 100 + result.generations;
      if (points > value) { value = points; best = at; }
    }
    return best;
  });
}

const SPROUT = '<svg aria-hidden="true" viewBox="0 0 32 32" fill="#146452" stroke="#103e43" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M16 26V15M16 21Q4 22 3 10Q14 9 16 21Z"/><path fill="#66c976" d="M16 16Q16 4 29 4Q29 16 16 16Z"/><path d="M9 28Q16 23 23 28" fill="none"/></svg>';

/** @param {HTMLElement} root @param {import('./arcade-types.js').ArcadeContext} ctx */
export function mount(root, ctx) {
  const page = document.createElement('div'), t = ctx.t;
  page.className = 'pa-seed';
  const hint = document.createElement('p'), track = document.createElement('ol');
  const grid = document.createElement('div'), play = document.createElement('button');
  hint.setAttribute('role', 'status');
  track.setAttribute('aria-label', t('Generations'));
  grid.className = 'pas-board'; grid.setAttribute('role', 'grid'); grid.setAttribute('aria-label', t('The board'));
  play.type = 'button'; play.className = 'pas-play';
  page.append(hint, track, grid, play); root.append(page);
  const progress = LIMITS.map(n => {
    const item = document.createElement('li');
    item.textContent = String(n); track.append(item); return item;
  });
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  let round = ctx.actions.length, selected = -1, cursor = 0, timer = 0, reviewing = false;
  const initial = simulate(ctx.seed, ctx.actions, ctx.relaxed);
  if (!initial || initial.done) return () => page.remove();
  let board = initial.board;

  /** @type {HTMLButtonElement[]} */
  const cells = [];
  for (let y = 0; y < SIDE; y++) {
    const row = document.createElement('div');
    row.setAttribute('role', 'row');
    for (let x = 0; x < SIDE; x++) {
      const i = y * SIDE + x, cell = document.createElement('button');
      cell.type = 'button'; cell.setAttribute('role', 'gridcell');
      cell.addEventListener('focus', () => {
        cells[cursor].tabIndex = -1; cursor = i; cell.tabIndex = 0;
      });
      cell.addEventListener('click', () => {
        if (reviewing || board[i]) return;
        selected = i; play.disabled = false;
        paint(board); ctx.note(440);
      });
      cell.addEventListener('keydown', e => {
        const dx = Number(e.key === 'ArrowRight') - Number(e.key === 'ArrowLeft');
        const dy = Number(e.key === 'ArrowDown') - Number(e.key === 'ArrowUp');
        if (dx || dy) {
          e.preventDefault();
          cells[((y + dy + SIDE) % SIDE) * SIDE + (x + dx + SIDE) % SIDE].focus();
        }
      });
      cells.push(cell); row.append(cell);
    }
    grid.append(row);
  }

  /** @param {Uint8Array} frame */
  function paint(frame) {
    cells.forEach((cell, i) => {
      const picked = i === selected && !reviewing, live = !!frame[i];
      cell.classList.toggle('pas-live', live);
      cell.classList.toggle('pas-picked', picked);
      if (live || picked) {
        if (!cell.firstChild) cell.innerHTML = SPROUT;
      } else if (cell.firstChild) cell.replaceChildren();
      cell.tabIndex = cursor === i ? 0 : -1;
      cell.setAttribute('aria-selected', String(picked));
      cell.setAttribute('aria-disabled', String(live || reviewing));
      const label = `${String.fromCharCode(65 + i % SIDE)}${1 + Math.floor(i / SIDE)} · ${live || picked ? t('alive') : t('empty')}`;
      cell.setAttribute('aria-label', label); cell.dataset.tip = label;
    });
  }
  /** @param {boolean[]} outcomes */
  function showTrack(outcomes) {
    progress.forEach((item, i) => {
      if (i === round) item.setAttribute('aria-current', 'step');
      else item.removeAttribute('aria-current');
      item.textContent = `${i < outcomes.length ? outcomes[i] ? '✓ ' : '× ' : ''}${LIMITS[i]}`;
      item.classList.toggle('pas-lost', outcomes[i] === false);
    });
  }
  /** @param {boolean[]} outcomes */
  function draw(outcomes) {
    reviewing = false; selected = -1;
    hint.textContent = t('Plant one seed to keep life going.');
    play.textContent = play.dataset.tip = t('Play'); play.disabled = true;
    showTrack(outcomes); paint(board);
  }
  draw(initial.outcomes);
  play.addEventListener('click', event => {
    if (timer) return;
    if (reviewing) {
      const next = simulate(ctx.seed, ctx.actions, ctx.relaxed);
      if (!next || next.done) return;
      round = ctx.actions.length; board = next.board;
      draw(next.outcomes); cells[cursor].focus({ preventScroll: true });
      return;
    }
    if (selected < 0 || !ctx.act(selected)) return;
    reviewing = true;
    play.disabled = true;
    const limit = LIMITS[round];
    /** @type {Uint8Array} */
    let frame = board.slice();
    let generation = 0;
    frame[selected] = 1;
    const preview = () => {
      const until = Math.min(limit, generation + (reduced.matches ? limit : Math.ceil(limit / 9)));
      while (generation < until && population(frame)) {
        frame = step(frame); generation++;
      }
      paint(frame);
      const count = population(frame);
      if (count && generation < limit) {
        timer = window.setTimeout(preview, ctx.actions.length === LIMITS.length ? 52 : ctx.relaxed ? 160 : 100);
        return;
      }
      hint.textContent = t('Generation {g}: {n} cells alive.').replace('{g}', String(generation)).replace('{n}', String(count));
      timer = 0;
      const after = simulate(ctx.seed, ctx.actions, ctx.relaxed);
      if (!after) return;
      showTrack(after.outcomes);
      ctx.note(count ? 784 : 262, 0.18);
      if (after.done) { play.hidden = true; return; }
      play.textContent = play.dataset.tip = t('Next'); play.disabled = false;
      if (event.detail === 0 && document.activeElement === document.body) play.focus({ preventScroll: true });
    };
    preview();
  });
  return () => { window.clearTimeout(timer); page.remove(); };
}
