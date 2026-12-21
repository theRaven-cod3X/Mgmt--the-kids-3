// Each lane grows upwards, starting at row zero. A move encodes one
// planting: lane 0–4, or 5–9 for the same lanes with the seeds reversed.
const WIDTH = 5, HEIGHT = 7, TURNS = 24;
/** @typedef {number[][]} Beds */
/** @typedef {{beds:Beds, falls:Beds, blooms:number[]}} Frame */

/** Seed packets are fixed before the first move. Neither flips nor cascades consume randomness.
 * @param {number} seed @param {boolean} relaxed */
function packets(seed, relaxed) {
  const draw = (/** @type {number} */ n) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return Math.floor((seed / 4294967296) * n) + 1;
  };
  return Array.from({ length: TURNS }, (_, turn) => {
    const kinds = relaxed ? 3 : 3 + Math.floor(turn / 8);
    const bottom = draw(kinds), top = draw(kinds - 1);
    return [bottom, top >= bottom ? top + 1 : top];
  });
}

/** Two almost-ripe patches let a first-time player discover both orders.
 * @param {number[]} pair */
function start([a, b]) {
  const c = 6 - a - b;
  return [[b, a], [a, a], [c], [b, c], [b, b]];
}

/** @param {Beds} beds */
const full = beds => beds.every(lane => lane.length + 2 > HEIGHT);

/** All connected patches bloom simultaneously. Gravity moves survivors before
 * the next search, so each wave earns a higher musical note and multiplier.
 * @param {Beds} beds @param {number[]} pair @param {number} move @param {Frame[]} [frames] */
function plant(beds, pair, move, frames) {
  const lane = move % WIDTH;
  let board = beds.slice();
  board[lane] = [...beds[lane], ...order(pair, move >= WIDTH)];
  /** @type {Beds} */
  let falls = frames ? beds.map(() => []) : [];
  if (frames) {
    const at = beds[lane].length;
    falls[lane][at] = falls[lane][at + 1] = HEIGHT - at;
  }
  let flowers = 0, score = 0, wave = 0;
  for (;;) {
    const visited = new Uint8Array(WIDTH * HEIGHT);
    /** @type {number[]} */
    const blooms = [];
    /** @type {number[]} */
    const patch = [];
    for (let x = 0; x < WIDTH; x++) {
      for (let y = 0; y < board[x].length; y++) {
        const first = x * HEIGHT + y;
        if (visited[first]) continue;
        const kind = board[x][y];
        patch.length = 0;
        patch.push(first);
        visited[first] = 1;
        for (let i = 0; i < patch.length; i++) {
          const id = patch[i], row = id % HEIGHT;
          for (const step of [-HEIGHT, HEIGHT, -1, 1]) {
            if ((step === -1 && row === 0) || (step === 1 && row === HEIGHT - 1)) continue;
            const next = id + step;
            if (visited[next] || board[Math.floor(next / HEIGHT)]?.[next % HEIGHT] !== kind) continue;
            visited[next] = 1;
            patch.push(next);
          }
        }
        if (patch.length >= 4) {
          blooms.push(...patch);
          flowers++;
        }
      }
    }
    frames?.push({ beds: board, falls, blooms });
    if (!blooms.length) break;
    score += 25 * blooms.length * ++wave;
    for (const id of blooms) visited[id] = 2;
    if (frames) falls = beds.map(() => []);
    board = board.map((column, x) => {
      const kept = [];
      for (let y = 0; y < column.length; y++) {
        if (visited[x * HEIGHT + y] !== 2) {
          if (frames) falls[x].push(y - kept.length);
          kept.push(column[y]);
        }
      }
      return kept;
    });
  }
  return { beds: board, score, flowers, chains: Math.max(0, wave - 1) };
}

/** @param {number[]} pair @param {boolean} flip */
const order = (pair, flip) => flip ? [pair[1], pair[0]] : pair;

/** Pure replay for the browser and the score verifier.
 * @param {number} seed @param {readonly number[]} actions @param {boolean} relaxed */
export function simulate(seed, actions, relaxed) {
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff ||
      !Array.isArray(actions) || actions.length > TURNS || typeof relaxed !== 'boolean') return null;
  const pairs = packets(seed, relaxed);
  let beds = start(pairs[0]), score = 0;
  const stats = { flowers: 0, chains: 0, turns: 0 };
  for (const move of actions) {
    if (!Number.isInteger(move) || move < 0 || move >= 2 * WIDTH || beds[move % WIDTH].length + 2 > HEIGHT) return null;
    const result = plant(beds, pairs[stats.turns], move);
    beds = result.beds;
    score += result.score;
    stats.flowers += result.flowers;
    stats.chains += result.chains;
    stats.turns++;
  }
  const won = stats.turns === TURNS;
  return { score, stats, beds, pairs, won, done: won || full(beds) };
}

/** @param {Beds} beds */
function space(beds) {
  let total = 0;
  for (const lane of beds) total -= lane.length ** 2 + (lane.length + 2 > HEIGHT ? 20 : 0);
  return total;
}

/** Pip keeps the beds level. Beep also plans blooms one packet ahead.
 * @param {number} seed @param {boolean} relaxed @param {boolean} smart */
export function bot(seed, relaxed, smart) {
  const pairs = packets(seed, relaxed);
  const actions = [];
  let beds = start(pairs[0]);
  for (let turn = 0; turn < TURNS && !full(beds); turn++) {
    let best = -Infinity, choice = 0, chosen = beds;
    for (let move = 0; move < WIDTH * 2; move++) {
      if (beds[move % WIDTH].length + 2 > HEIGHT) continue;
      const result = plant(beds, pairs[turn], move);
      let value = result.score + space(result.beds);
      if (smart && turn + 1 < TURNS) {
        let reply = -1000;
        for (let next = 0; next < WIDTH * 2; next++) {
          if (result.beds[next % WIDTH].length + 2 > HEIGHT) continue;
          const future = plant(result.beds, pairs[turn + 1], next);
          reply = Math.max(reply, future.score + space(future.beds));
        }
        value += reply;
      }
      if (value > best) { best = value; choice = move; chosen = result.beds; }
    }
    actions.push(choice);
    beds = chosen;
  }
  return actions;
}

// The outline and silhouette identify each seed even without colour. Every SVG
// fragment is a local drawing. Player data and translated text never enter SVG.
const seeds = [
  '',
  '<path fill="#ff758d" d="M5 18Q5 4 15 10Q20-1 25 10Q35 4 35 18Q35 32 20 34Q5 32 5 18Z"/><path fill="#78d8a0" d="M20 33Q4 38 3 26Q12 25 20 33Q28 25 37 26Q36 38 20 33Z"/><path d="M11 16Q11 12 15 13" stroke="white" fill="none"/>',
  '<path fill="#5ed5ff" d="M20 3C18 9 6 16 6 24A14 13 0 0 0 34 24C34 16 22 9 20 3Z"/><path d="m12 20 4-5" stroke="white"/>',
  '<path fill="#b9ec66" d="M35 5C7 3 0 22 11 31C24 43 39 27 35 5Z"/><path d="M4 37 13 28M25 14l4-3" stroke="#264625"/><path d="M11 17Q13 13 18 12" stroke="white" fill="none"/>',
  '<path fill="#d3a6ff" d="M20 2 26 13 38 15 29 24 31 36 20 30 9 36 11 24 2 15 14 13Z"/><path d="M19 14l1-3" stroke="white"/>',
  '<path fill="#ff9b43" d="m20 1 5 6 8-1 1 8 5 6-5 5-1 9-8-1-5 6-5-6-8 1-1-9-5-5 5-6 1-8 8 1Z"/><circle cx="20" cy="20" r="13" fill="#ffda54"/><path d="M13 14l3-2" stroke="white"/>',
];
/** @param {string} drawing */
const art = drawing => '<svg viewBox="0 0 40 40" aria-hidden="true" fill="#14193b" stroke="#14193b" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round">' + drawing + '</svg>';
const flower = art('<path fill="#fff6e3" d="M14 10C14-1 26-1 26 10C36 4 42 17 31 20C42 23 36 36 26 30C26 41 14 41 14 30C4 36-2 23 9 20C-2 17 4 4 14 10Z"/><circle fill="#ffc94e" cx="20" cy="20" r="8"/>');
const faces = seeds.map(seed => art(seed + '<path d="M15 20v2m10-2v2"/><path d="M18 24q2 3 4 0" fill="none" stroke-width="1.7"/>'));
const arrow = art('<path d="M20 6v26L8 20m12 12 12-12" stroke="currentColor" stroke-width="4" fill="none"/>');
const swap = art('<path d="M12 32V7l-7 7M28 8v25l7-7" stroke-width="4" fill="none"/>');
const links = art('<g fill="none" stroke-width="5" stroke="#ae96ff"><path d="m23 10 3-3a6 6 0 0 1 8 9l-8 8a6 6 0 0 1-8 0"/><path d="m17 30-3 3a6 6 0 0 1-8-9l8-8a6 6 0 0 1 8 0"/></g>');

/** @param {HTMLElement} root @param {import('./arcade-types.js').ArcadeContext} ctx */
export function mount(root, ctx) {
  const opening = simulate(ctx.seed, ctx.actions, ctx.relaxed);
  if (!opening) return () => {};
  let state = opening, flipped = false;
  const names = ['', ctx.t('Rose'), ctx.t('Drop'), ctx.t('Leaf'), ctx.t('Star'), ctx.t('Sun')];
  const turns = ctx.t('Turns'), chainLabel = ctx.t('Chains'), flowerLabel = ctx.t('Flowers');
  const laneLabel = ctx.t('Lane'), flipLabel = ctx.t('Flip'), next = ctx.t('Next'), current = ctx.t('Seeds');
  const game = document.createElement('div');
  game.className = 'fg-game';
  const tray = document.createElement('div');
  tray.className = 'fg-tray';
  const flip = document.createElement('button');
  flip.type = 'button'; flip.className = 'fg-flip'; flip.dataset.tip = flipLabel;
  const packet = document.createElement('span');
  packet.className = 'fg-packet';
  const flipText = document.createElement('span');
  flipText.textContent = flipLabel;
  flip.append(packet);
  flip.insertAdjacentHTML('beforeend', swap);
  flip.append(flipText);
  const ahead = document.createElement('span');
  ahead.className = 'fg-next';
  const preview = document.createElement('span');
  preview.className = 'fg-packet';
  ahead.append(next, preview);
  const recipe = document.createElement('span');
  recipe.className = 'fg-recipe';
  recipe.setAttribute('aria-hidden', 'true');
  recipe.innerHTML = '4+ ' + arrow + flower;
  tray.append(flip, ahead, recipe);

  const field = document.createElement('div');
  field.className = 'fg-field';
  const lanes = Array.from({ length: WIDTH }, (_, index) => {
    const button = document.createElement('button');
    button.type = 'button'; button.className = 'fg-lane'; button.dataset.tip = laneLabel + ' ' + (index + 1);
    button.innerHTML = '<span class="fg-arrow">' + arrow + '</span><span class="fg-track"></span>';
    button.addEventListener('click', () => drop(index));
    button.addEventListener('keydown', event => {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      const delta = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0;
      if (!delta) return;
      event.preventDefault();
      lanes[(index + delta + WIDTH) % WIDTH].focus();
    });
    field.append(button);
    return button;
  });
  const stats = document.createElement('div');
  stats.className = 'fg-stats'; stats.setAttribute('role', 'status');
  stats.setAttribute('aria-atomic', 'true');
  /** @param {string} symbol @param {string} title */
  const metric = (symbol, title) => {
    const group = document.createElement('span'), value = document.createElement('b');
    group.innerHTML = symbol;
    group.append(title + ' ', value);
    stats.append(group);
    return value;
  };
  const blossoms = metric(flower, flowerLabel), chain = metric(links, chainLabel), turn = metric('', turns);
  game.append(tray, field, stats);
  root.append(game);

  /** @param {number[]} pair */
  const describe = pair => pair.map(value => names[value]).join(', ');
  function update() {
    const { beds, pairs, stats, done } = state;
    const pair = done ? [] : order(pairs[stats.turns], flipped);
    const later = done ? [] : pairs[stats.turns + 1] || [];
    packet.innerHTML = pair.map(seed => faces[seed]).join('');
    flip.disabled = done;
    flip.setAttribute('aria-label', flipLabel + '. ' + current + ': ' + describe(pair));
    flip.setAttribute('aria-pressed', String(flipped));
    ahead.hidden = !later.length;
    ahead.setAttribute('role', 'img');
    ahead.setAttribute('aria-label', next + ': ' + describe(later));
    preview.innerHTML = later.map(seed => faces[seed]).join('');
    blossoms.textContent = String(stats.flowers);
    chain.textContent = String(stats.chains);
    turn.textContent = stats.turns + '/' + TURNS;
    lanes.forEach((lane, i) => {
      lane.setAttribute('aria-disabled', String(done || beds[i].length + 2 > HEIGHT));
      lane.setAttribute('aria-label', lane.dataset.tip + '. ' + describe(beds[i]));
    });
  }

  /** @param {Beds} beds @param {Frame} [frame] @param {boolean} [last] */
  function render(beds, frame, last = true) {
    lanes.forEach((lane, x) => {
      let html = '';
      for (let y = HEIGHT - 1; y >= 0; y--) {
        const seed = beds[x][y], fall = frame?.falls[x][y] ?? 0;
        const blooms = frame?.blooms.includes(x * HEIGHT + y);
        const ghost = last && !seed && lane.getAttribute('aria-disabled') === 'false' && y < beds[x].length + 2;
        const picture = ghost ? faces[order(state.pairs[state.stats.turns], flipped)[y - beds[x].length]] : seed ? faces[seed] : '';
        html += '<span class="fg-cell' + (ghost ? ' fg-ghost' : '') + (fall ? ' fg-drop fg-fall-' + fall : '') + (blooms ? ' fg-bloom' : '') + '">' + picture + (blooms ? flower : '') + '</span>';
      }
      const track = lane.lastElementChild;
      if (track) track.innerHTML = html;
    });
  }

  /** @type {number[]} */
  let timers = [];
  function stop() {
    for (const timer of timers) clearTimeout(timer);
    timers = [];
  }

  /** @param {number} index */
  function drop(index) {
    if (state.done || state.beds[index].length + 2 > HEIGHT) return;
    const action = index + (flipped ? WIDTH : 0), pair = state.pairs[state.stats.turns];
    if (!ctx.act(action)) return;
    const accepted = simulate(ctx.seed, ctx.actions, ctx.relaxed);
    if (!accepted) return;
    stop();
    /** @type {Frame[]} */
    const frames = [];
    plant(state.beds, pair, action, frames);
    state = accepted;
    flipped = false;
    update();
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const beat = Math.min(290, Math.floor(480 / Math.max(1, frames.length - 1)));
    field.style.setProperty('--fg-beat', beat + 'ms');
    ctx.note(262 + pair[0] * 22, .1);
    frames.forEach((frame, i) => {
      const last = i === frames.length - 1;
      if (i === 0) render(frame.beds, frame, last);
      else timers.push(window.setTimeout(() => render(frame.beds, frame, last), i * beat));
      if (!last) timers.push(window.setTimeout(() => {
        ctx.note([392, 494, 587, 659, 784, 988, 1175, 1319][i], .19);
      }, Math.floor((i + (reduced ? .12 : .52)) * beat)));
    });
  }
  flip.addEventListener('click', () => {
    if (state.done) return;
    stop();
    flipped = !flipped;
    ctx.note(flipped ? 440 : 330, .09);
    update();
    render(state.beds);
  });
  update();
  render(state.beds);
  return () => { stop(); game.remove(); };
}
