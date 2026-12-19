// Seven film settings, seven short games. The shelf and the film share this order,
// so the number on a scene always finds the same game later, in any language.
import { t } from './i18n.js';
import { arcadeChoices } from './arcade.js';
import { cover } from './arcade-art.js';
import { mountFlightGame } from './scene-flight.js';
import { mountLights } from './scene-lights.js';
import { mountQuiz } from './scene-quiz.js';
import { CLASSIC_TILES, CLASSIC_TUNES, competitiveClassic, verifyClassic } from './arcade-classics.js';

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
 * @param {{variant?: number, scene?: {label: string, advance: () => void}, solved?: (game: SceneGame) => void, record?:boolean}} [options]
 */
export function openSceneGame(first, { variant = 0, scene, solved, record = true } = {}) {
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
  const banner = element('div', 'scene-banner');
  const stage = element('div', 'scene-board');
  const outcome = element('span', 'scene-outcome');
  outcome.setAttribute('role', 'status');
  // Show the current stop, without implying that earlier games have been solved.
  const trail = element('span', 'scene-trail');
  trail.setAttribute('aria-hidden', 'true');
  const stops = games.map(() => element('span', 'scene-stop'));
  trail.append(...stops);
  const header = element('div', 'scene-toolbar');
  const back = control('scene-back', scene ? t('Back to scene') : t('Pip’s games'), close);
  const replay = control('scene-replay', t('Replay'), () => start(selected));
  const next = control('scene-next', '', () => {
    if (scene) { close(); scene.advance(); }
    else if (selected.n === games.length) close();
    else start(games[selected.n]);
  });
  const actions = element('div', 'scene-buttons');
  header.append(back, trail, outcome);
  actions.append(replay, next);
  dialog.append(header, banner, stage, actions);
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
    number.textContent = t('Game {n}', { n }) + ' / ' + games.length;
    stops.forEach((stop, i) => stop.classList.toggle('is-current', i === n - 1));
    heading.textContent = title;
    const labels = element('div', 'scene-labels');
    labels.append(number, heading);
    banner.replaceChildren(gameBadge(id), labels);
    stage.replaceChildren();
    outcome.textContent = '';
    next.textContent = scene ? scene.label :
      n === games.length ? t('Pip’s games') : t('Play game {n}', { n: n + 1 });
    next.dataset.tip = !scene && n < games.length ? next.textContent + ' · ' + games[n].title : next.textContent;
    next.setAttribute('aria-label', next.dataset.tip);
    /** @param {number[]} [moves] */
    const done = (moves = []) => {
      if (signal.aborted || dialog.classList.contains('is-done')) return;
      dialog.classList.add('is-done');
      outcome.textContent = '✓ ' + t('Done');
      solved?.(game);
      // A solved puzzle may have disabled its last key. Keep keyboard focus
      // in the dialog, while respecting quizzes that focus their feedback.
      if (document.activeElement === document.body || document.activeElement?.matches(':disabled')) next.focus();
      // Only a completed game leaves the dialog. Quizzes never carry answers,
      // family arrangements or even the film variant into the local passport.
      const seed = id === 'music' ? variant % CLASSIC_TUNES.length :
        id === 'pairs' ? variant % CLASSIC_TILES.length : id === 'flight' ? variant % 3 : 0;
      const relaxed = !competitiveClassic(id);
      /** @type {import('./arcade-types.js').Round} */
      const detail = { version: 1, game: id, seed, actions: relaxed ? [] : [...moves], relaxed };
      if (record && verifyClassic(id, seed, detail.actions, relaxed)?.done) {
        window.dispatchEvent(new CustomEvent('pip-arcade-finish', { detail }));
      }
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

/** @param {(view:import('./arcade-types.js').ArcadeView) => void} openArcade */
export function gameShelf(openArcade) {
  const shelf = element('div', 'scene-shelf');
  const doors = element('nav', 'scene-doors');
  doors.setAttribute('aria-label', t('Games'));
  const arcade = control('scene-arcade', t('Arcade') + ' · \u20668–12\u2069', () => openArcade('games'));
  const leaderboard = control('scene-leaderboard', t('Leaderboard'), () => openArcade('scores'));
  for (const door of [arcade, leaderboard]) {
    door.setAttribute('aria-haspopup', 'dialog');
    doors.append(door);
  }
  shelf.append(doors);
  /** @type {Map<GameId, HTMLButtonElement>} */
  const cards = new Map();
  let dispose = () => {};
  /** @param {SceneGame} game */
  const solved = game => {
    const card = cards.get(game.id);
    card?.classList.add('is-done');
    card?.querySelector('.scene-card-number')?.replaceChildren(t('Game {n}', { n: game.n }), element('span', 'sr-only', ' · ' + t('Done')));
  };
  for (const game of sceneGames()) {
    const card = control('scene-card', '', () => { dispose(); dispose = openSceneGame(game, { solved }); });
    card.dataset.game = game.id;
    card.setAttribute('aria-haspopup', 'dialog');
    card.dataset.tip = t('Play game {n}', { n: game.n });
    cards.set(game.id, card);
    card.append(gameBadge(game.id), element('span', 'scene-card-number', t('Game {n}', { n: game.n })),
      element('span', 'scene-card-title', game.title));
    shelf.append(card);
  }
  for (const { id, n, title } of arcadeChoices(t)) {
    const card = control('scene-card scene-extra pa-tile-' + id, '', () => { dispose(); openArcade({ game: id }); });
    card.dataset.game = id;
    card.dataset.tip = t('Play game {n}', { n });
    card.setAttribute('aria-haspopup', 'dialog');
    const art = cover(id);
    art.classList.add('scene-badge');
    card.append(art, element('span', 'scene-card-number', t('Game {n}', { n })),
      element('span', 'scene-card-title', title));
    shelf.append(card);
  }
  return { shelf, dispose: () => dispose() };
}
