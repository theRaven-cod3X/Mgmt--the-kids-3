// Seven film settings, seven short games. The shelf and the film share this order,
// so the number on a scene always finds the same game later, in any language.
import { t } from './i18n.js';
import { step } from './life.js';
import { mountFlightGame } from './scene-flight.js';
import { mountLights } from './scene-lights.js';
import { mountQuiz } from './scene-quiz.js';

/** @typedef {'stars'|'rocket'|'flight'|'ai'|'music'|'family'|'pairs'} GameId */
/** @typedef {Parameters<typeof import('./film-art.js').filmArt>[0]} Shot */
/** @typedef {{id: GameId, shot: Shot, title: string, n: number}} SceneGame */
/** @returns {SceneGame[]} */
export function sceneGames() {
  return [
    { n: 1, id: 'stars', shot: 'title', title: t('Star trail') },
    { n: 2, id: 'rocket', shot: 'mars', title: t('Rocket workshop') },
    { n: 3, id: 'flight', shot: 'earth', title: t('Meteor flight') },
    { n: 4, id: 'ai', shot: 'city', title: t('AI alignment quiz') },
    { n: 5, id: 'music', shot: 'window', title: t('Window melody') },
    { n: 6, id: 'family', shot: 'family', title: t('2+1 family alignment quiz') },
    { n: 7, id: 'pairs', shot: 'farewell', title: t('Matching pairs') },
  ];
}

/** @param {Shot} shot */
export function gameForShot(shot) {
  const game = sceneGames().find(item => item.shot === shot);
  if (!game) throw new RangeError('Unmapped film setting');
  return game;
}

/** @param {keyof HTMLElementTagNameMap} tag @param {string} cls @param {string} [text] */
function element(tag, cls, text = '') {
  const node = document.createElement(tag);
  node.className = cls;
  if (text) node.textContent = text;
  return node;
}

/** @param {string} cls @param {string} label @param {() => void} click */
function control(cls, label, click) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = cls;
  button.textContent = button.dataset.tip = label;
  button.addEventListener('click', click);
  return button;
}

// Use the same small illustrations on the launch button, shelf and game header.
// No SVG IDs, so a badge can appear in the film and a dialog at the same time.
/** @param {GameId|'life'} id */
export function gameBadge(id) {
  const drawings = {
    stars: '<path d="M8 32 19 13 40 22 28 39Z" stroke="#dac2ff" stroke-dasharray="2 4"/><path d="m19 4 2.4 6.6L28 13l-6.6 2.4L19 22l-2.4-6.6L10 13l6.6-2.4Z" fill="#ffe086"/><g fill="#ffefac"><circle cx="8" cy="32" r="3"/><circle cx="40" cy="22" r="3"/><circle cx="28" cy="39" r="3"/></g>',
    rocket: '<g transform="rotate(32 24 24)"><path d="m17 24-7 6v8l9-4m12-10 7 6v8l-9-4" fill="#ff8466"/><path d="M17 33q-3-21 7-30 10 9 7 30Z" fill="#fff5da"/><path d="m19 11 5-8 5 8" fill="#ff8466"/><circle cx="24" cy="20" r="4" fill="#5ed5ed" stroke="#342e57"/><path d="M21 37 24 45 27 37" fill="#ffdb72"/></g>',
    flight: '<path d="m5 21 9-9M22 30l17-17M27 37l10-10" stroke="#fdd098" stroke-width="2.7"/><path d="M10 28 31 7l10-2-2 10L18 36Z" fill="#ffbb65"/><path d="m25 22 7-7m0 4 4-4" stroke="#fff9ba"/><circle cx="14" cy="32" r="10" fill="#ea7663"/><path d="m8 31 5-4m3 9 2-2" stroke="#9e4251" stroke-width="4"/>',
    ai: '<path d="M24 7v7M6 22v8m36-8v8" stroke="#ffdf91" stroke-width="4"/><circle cx="24" cy="6" r="3" fill="#ffe2a1"/><rect x="9" y="13" width="30" height="27" rx="9" fill="#d2fbff"/><rect x="13" y="18" width="22" height="13" rx="6" fill="#1d2449"/><path d="M19 23v3m10-3v3" stroke="#83efd4" stroke-width="3"/><path d="M21 35h6" stroke="#50648d"/>',
    music: '<g fill="#ffe49e"><path d="M16 33V14l21-5v21" stroke="#ffe49e" stroke-width="3"/><path d="M15 14v5l23-6V8Z"/><ellipse cx="11" cy="35" rx="7" ry="5"/><ellipse cx="32" cy="30" rx="7" ry="5"/></g><path d="M6 9v8m-4-4h8m16 24v6m-3-3h6" stroke="#9bf1f1"/>',
    family: '<path d="M24 30C-5 14 15-2 24 12c9-14 29 2 0 18Z" fill="#ff8fa2"/><path d="M12 43C-6 33 6 22 12 31c6-9 18 2 0 12Z" fill="#ffde88"/><path d="M36 43c-18-10-6-21 0-12 6-9 18 2 0 12Z" fill="#8df3d5"/>',
    pairs: '<g transform="rotate(-13 14 22)"><rect x="5" y="7" width="23" height="31" rx="4" fill="#ffdf91"/><path d="m16 14 3 6 5 2-5 2-3 6-3-6-5-2 5-2Z" fill="#6a4992"/></g><g transform="rotate(12 32 25)"><rect x="22" y="11" width="22" height="31" rx="4" stroke="#332d65" fill="#b5acff"/><path d="m33 19 2 5 5 2-5 2-2 6-3-6-5-2 5-2Z" fill="#433966"/></g>',
    life: '<path d="M17 5h10v10H17zM30 18h10v10H30zM4 31h10v10H4zM17 31h10v10H17zM30 31h10v10H30z" fill="#adffdf"/>',
  };
  const badge = element('span', 'scene-badge');
  badge.setAttribute('aria-hidden', 'true');
  badge.innerHTML = '<svg viewBox="0 0 48 48" fill="none" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">' + drawings[id] + '</svg>';
  return badge;
}

/**
 * Games have no account, saved answers, URL changes or requests. A film owns its
 * continuation. A shelf launch, by contrast, can play all seven in order.
 * @param {SceneGame} first
 * @param {{variant?: number, scene?: {label: string, advance: () => void}, solved?: (game: SceneGame) => void}} [options]
 */
export function openSceneGame(first, { variant = 0, scene, solved } = {}) {
  const dialog = document.createElement('dialog');
  dialog.className = 'scene-game';
  dialog.setAttribute('aria-labelledby', 'scene-title');
  dialog.setAttribute('aria-describedby', 'scene-number');
  const games = sceneGames();
  let selected = first;
  let round = new AbortController();
  const number = element('span', 'scene-number');
  number.id = 'scene-number';
  const heading = element('h2', 'scene-title');
  heading.id = 'scene-title';
  heading.tabIndex = -1;
  const banner = element('div', 'scene-banner tw:flex tw:items-center tw:gap-3');
  // Mark the current chapter only. A visit does not mean someone solved a game.
  const trail = element('div', 'scene-trail tw:flex tw:gap-1.5 tw:mb-4');
  trail.setAttribute('aria-hidden', 'true');
  const stops = games.map(() => element('span', ''));
  trail.append(...stops);
  const stage = element('div', 'scene-board');
  const outcome = element('span', 'scene-outcome');
  outcome.setAttribute('role', 'status');
  const header = element('div', 'scene-toolbar tw:flex tw:flex-wrap tw:items-center tw:justify-between tw:gap-2');
  const back = control('scene-back', scene ? t('Back to scene') : t('Pip’s games'), close);
  const replay = control('scene-replay', t('Replay'), () => start(selected));
  const next = control('scene-next', '', () => {
    if (scene) { close(); scene.advance(); }
    else if (selected.n === games.length) close();
    else start(games[selected.n]);
  });
  const actions = element('div', 'scene-buttons tw:flex tw:items-stretch tw:gap-2 tw:sm:gap-3 tw:mt-4');
  header.append(back, outcome);
  actions.append(replay, next);
  dialog.append(header, banner, trail, stage, actions);
  function close() {
    round.abort();
    if (dialog.open) dialog.close();
    dialog.remove();
  }
  dialog.addEventListener('cancel', event => { event.preventDefault(); close(); });
  dialog.addEventListener('close', close, { once: true });
  /** @param {SceneGame} game */
  function start(game) {
    round.abort();
    round = new AbortController();
    const { signal } = round;
    selected = game;
    const { n, id, title } = game;
    dialog.dataset.game = id;
    dialog.classList.remove('is-done');
    const progress = n + ' / ' + games.length;
    number.textContent = t('Game {n}', { n: document.dir === 'rtl' ? '\u2066' + progress + '\u2069' : progress });
    stops.forEach((stop, index) => stop.classList.toggle('scene-current', index + 1 === n));
    heading.textContent = title;
    const labels = element('div', 'scene-labels tw:flex-1 tw:min-w-0');
    labels.append(number, heading);
    banner.replaceChildren(gameBadge(id), labels);
    stage.replaceChildren();
    outcome.textContent = '';
    next.textContent = next.dataset.tip = scene ? scene.label :
      n === games.length ? t('Pip’s games') : t('Play game {n}', { n: n + 1 });
    const done = () => {
      if (signal.aborted || dialog.classList.contains('is-done')) return;
      dialog.classList.add('is-done');
      outcome.textContent = '✓ ' + t('Done');
      solved?.(game);
      // A solved puzzle may have disabled its last key. Keep keyboard focus
      // in the dialog, while respecting quizzes that focus their feedback.
      if (document.activeElement === document.body || document.activeElement?.matches(':disabled')) next.focus();
    };
    if (id === 'ai' || id === 'family') mountQuiz(stage, id, variant, done, signal);
    else if (id === 'rocket' || id === 'flight') mountFlightGame(stage, id, variant, done, signal);
    else mountLights(stage, id, variant, done, signal);
    if (!dialog.open) dialog.showModal();
    heading.focus({ preventScroll: true });
    dialog.scrollTop = 0;
  }
  document.body.append(dialog);
  start(first);
  return close;
}

// A small glider and a blinker on a floating board. Draw the next four
// generations once from the same rules as the full game. No animation clock.
function lifeArt() {
  const art = element('span', 'scene-world');
  art.setAttribute('aria-hidden', 'true');
  const size = 9;
  const board = new Uint8Array(size ** 2);
  for (const i of [12, 22, 29, 30, 31]) board[i] = 2;
  for (const i of [52, 61, 70]) board[i] = 1;
  const frames = Array.from({ length: 5 }, (_, frame) => {
    if (frame) board.set(step(board, size));
    // Back to front so a nearer block covers the base of its neighbour.
    const cells = Array.from(board, (color, i) => {
      if (!color) return '';
      const x = i % size, y = Math.floor(i / size);
      return `<g transform="translate(${178 + (x-y)*16} ${54 + (x+y)*8})">
        <path d="M-15 0V10L0 17L15 10V0" fill="${color === 1 ? '#ef7a44' : '#16c9ae'}"/>
        <path d="M0 7V17L15 10V0" fill="#141536" opacity=".25"/>
        <path d="M0-7L15 0L0 7L-15 0Z" fill="${color === 1 ? '#ffe19b' : '#aeffdb'}" stroke="#fdffe5"/>
      </g>`;
    }).join('');
    return `<g class="scene-frame">${cells}</g>`;
  });
  const grid = Array.from({ length: size - 1 }, (_, i) =>
    `M${i+1} 0v9M0 ${i+1}h9`).join('');
  art.innerHTML = `<svg viewBox="0 0 400 216" fill="none" stroke-linejoin="round" stroke-linecap="round">
    <path d="M12 167Q177 201 384 36M10 89Q127 7 367 169" stroke="#c5ebff" opacity=".45" stroke-dasharray="3 7"/>
    <path fill="#ffdf91" d="M78 18q0 12 11 12-11 0-11 12 0-12-11-12 11 0 11-12M349 129q0 17 15 17-15 0-15 17 0-17-15-17 15 0 15-17"/>
    <circle cx="33" cy="69" r="4" fill="#e1fff7"/><circle cx="291" cy="187" r="3" fill="#e1fff7"/>
    <path fill="#383477" stroke="#ab98fa" stroke-width="2" d="M30 126v12l148 74 148-74v-12"/>
    <path fill="#201e5e" d="M178 200v11l147-74v-10Z"/>
    <path fill="#112d4a" stroke="#a4fcea" stroke-width="3" d="M30 126l148-74 148 74-148 74Z"/>
    <path d="${grid}" transform="matrix(16 8 -16 8 178 54)" stroke="#508497" stroke-width=".08"/>
    ${frames.join('')}
    <g transform="translate(247 4) rotate(10 53 53)">
      <g stroke="#101c40" stroke-width="4">
        <path d="M55 15v20"/><circle cx="55" cy="14" r="9" fill="#ffbb40"/>
        <rect x="3" y="52" width="104" height="28" rx="10" fill="#7486c3"/>
        <rect x="13" y="30" width="84" height="70" rx="19" fill="#c6d9fc"/>
      </g>
      <path d="M21 57v-6a13 13 0 0 1 13-13h34" stroke="white" stroke-width="5"/>
      <g fill="#13204a"><rect x="29" y="50" width="18" height="22" rx="6"/><rect x="61" y="50" width="18" height="22" rx="6"/></g>
      <g fill="white"><circle cx="35" cy="57" r="3"/><circle cx="67" cy="57" r="3"/></g>
      <path d="M39 85h31" stroke="#18234b" stroke-width="6"/>
      <path d="M102 39l12-5m-18-5 8-11" stroke="#ffce72" stroke-width="4"/>
    </g>
  </svg>`;
  return art;
}

/** @param {() => void} mainGame */
export function gameShelf(mainGame) {
  const shelf = element('div', 'scene-shelf tw:grid tw:grid-cols-2 tw:md:grid-cols-12 tw:xl:grid-cols-7 tw:gap-2.5 tw:sm:gap-3 tw:my-4');
  const life = control('scene-card scene-feature tw:col-span-full tw:grid tw:items-center tw:min-w-0', '', mainGame);
  life.dataset.game = 'life';
  life.dataset.tip = t('The main game');
  const story = element('span', 'scene-story tw:grid tw:justify-items-start tw:min-w-0 tw:gap-2');
  story.append(element('span', 'scene-card-number', t('The main game')),
    element('span', 'scene-card-title', t('The Game of Life')),
    element('span', 'scene-question', t('Draw two patterns. Will life continue?')),
    element('span', 'scene-go tw:flex tw:items-center tw:justify-center tw:max-w-full', t('Play')));
  life.append(story, lifeArt());
  const label = element('h2', 'scene-heading tw:col-span-full tw:flex tw:flex-wrap tw:items-baseline tw:gap-x-4 tw:gap-y-1',
    t('Games') + ' \u20661–7\u2069');
  label.append(element('span', '', t('Nothing is saved.')));
  shelf.append(life, label);
  /** @type {Map<GameId, HTMLButtonElement>} */
  const cards = new Map();
  let dispose = () => {};
  /** @param {SceneGame} game */
  const solved = game => {
    const card = cards.get(game.id);
    card?.classList.add('is-done');
    card?.querySelector('.scene-card-number')?.replaceChildren('✓ ' + t('Game {n}', { n: game.n }));
  };
  for (const game of sceneGames()) {
    const card = control('scene-card scene-small tw:grid tw:min-w-0 tw:gap-y-1.5 tw:xl:col-span-1',
      '', () => { dispose(); dispose = openSceneGame(game, { solved }); });
    // At tablet sizes give the last three games the whole second row.
    card.classList.add(game.n <= 4 ? 'tw:md:col-span-3' : 'tw:md:col-span-4');
    if (game.id === 'pairs') card.classList.add('tw:col-span-full');
    card.dataset.game = game.id;
    card.setAttribute('aria-haspopup', 'dialog');
    card.dataset.tip = t('Play game {n}', { n: game.n });
    cards.set(game.id, card);
    card.append(gameBadge(game.id), element('span', 'scene-card-number tw:flex tw:items-center tw:justify-between tw:gap-1', t('Game {n}', { n: game.n })),
      element('span', 'scene-card-title', game.title));
    shelf.append(card);
  }
  return { shelf, dispose: () => dispose() };
}
