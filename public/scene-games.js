// Seven film settings, seven short games. The shelf and the film share this order,
// so the number on a scene always finds the same game later, in any language.
// Games 8 to 14 have no film setting. They follow the seven on the shelf and in the dialog.
import { leave } from './screens.js';
import { t } from './speak.js';
import { step } from './life.js';
import { PIP_COLOR } from './duel.js';
import { pipFace } from './scenes.js';
import { mountFlightGame } from './scene-flight.js';
import { mountLights } from './scene-lights.js';
import { mountQuiz } from './scene-quiz.js';
import { arcadeTitles, ARCADE_IDS, isArcade, mountArcade } from './scene-arcade.js';
import { extraTitles, EXTRA_IDS, isExtra, mountExtra } from './scene-extra.js';
import { replayFlight } from './game-scores.js';

/** @typedef {'stars'|'rocket'|'flight'|'ai'|'music'|'family'|'pairs'} GameId */
/** @typedef {Parameters<typeof import('./film-art.js').filmArt>[0]} Shot */
/** @typedef {{id: GameId, shot: Shot, title: string, n: number}} FilmGame */
/** @typedef {{id: GameId|import('./scene-arcade.js').ArcadeId|import('./scene-extra.js').ExtraId, shot?: Shot, title: string, n: number}} SceneGame */
/** @typedef {(game: string, score: number, actions?: number[]) => void} OnScore */
/** The best score of whoever is playing now, or undefined. @typedef {(id: SceneGame['id']) => number | undefined} Best */
/** A finished game: mistakes made in games 1-7, a zodiac score or a flight's taps. Games 8-12 report nothing.
 * @typedef {number | {score: number, actions?: number[]} | {flaps: number[]}} Result */
/** @returns {FilmGame[]} */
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

/** All fourteen, in shelf order: the seven film games, then 8 to 12, then 13 and 14. @returns {SceneGame[]} */
export function allGames() {
  const titles = arcadeTitles(), extra = extraTitles();
  return [...sceneGames(), ...ARCADE_IDS.map((id, i) => ({ n: 8 + i, id, title: titles[id] })),
    ...EXTRA_IDS.map((id, i) => ({ n: 13 + i, id, title: extra[id] }))];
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
/** The drawing alone, as markup: the static menus use it too. @param {SceneGame['id']|'life'} id */
export function gamePicture(id) {
  // One heart of seeds for One Seed of Life, drawn from the same rows as its cover.
  const seeds = ['01010', '11111', '01110', '00100'].flatMap((row, y) => [...row].map((on, x) =>
    `<rect x="${7 + x * 7}" y="${4 + y * 7}" width="6" height="6" rx="2" fill="${on === '1' ? '#8de8b0' : '#c9ffe431'}" stroke="none"/>`)).join('');
  const drawings = {
    stars: '<path d="M8 32 19 13 40 22 28 39Z" stroke="#dac2ff" stroke-dasharray="2 4"/><path d="m19 4 2.4 6.6L28 13l-6.6 2.4L19 22l-2.4-6.6L10 13l6.6-2.4Z" fill="#ffe086"/><g fill="#ffefac"><circle cx="8" cy="32" r="3"/><circle cx="40" cy="22" r="3"/><circle cx="28" cy="39" r="3"/></g>',
    rocket: '<g transform="rotate(32 24 24)"><path d="m17 24-7 6v8l9-4m12-10 7 6v8l-9-4" fill="#ff8466"/><path d="M17 33q-3-21 7-30 10 9 7 30Z" fill="#fff5da"/><path d="m19 11 5-8 5 8" fill="#ff8466"/><circle cx="24" cy="20" r="4" fill="#5ed5ed" stroke="#342e57"/><path d="M21 37 24 45 27 37" fill="#ffdb72"/></g>',
    flight: '<path d="m5 21 9-9M22 30l17-17M27 37l10-10" stroke="#fdd098" stroke-width="2.7"/><path d="M10 28 31 7l10-2-2 10L18 36Z" fill="#ffbb65"/><path d="m25 22 7-7m0 4 4-4" stroke="#fff9ba"/><circle cx="14" cy="32" r="10" fill="#ea7663"/><path d="m8 31 5-4m3 9 2-2" stroke="#9e4251" stroke-width="4"/>',
    ai: '<path d="M24 7v7M6 22v8m36-8v8" stroke="#ffdf91" stroke-width="4"/><circle cx="24" cy="6" r="3" fill="#ffe2a1"/><rect x="9" y="13" width="30" height="27" rx="9" fill="#d2fbff"/><rect x="13" y="18" width="22" height="13" rx="6" fill="#1d2449"/><path d="M19 23v3m10-3v3" stroke="#83efd4" stroke-width="3"/><path d="M21 35h6" stroke="#50648d"/>',
    music: '<g fill="#ffe49e"><path d="M16 33V14l21-5v21" stroke="#ffe49e" stroke-width="3"/><path d="M15 14v5l23-6V8Z"/><ellipse cx="11" cy="35" rx="7" ry="5"/><ellipse cx="32" cy="30" rx="7" ry="5"/></g><path d="M6 9v8m-4-4h8m16 24v6m-3-3h6" stroke="#9bf1f1"/>',
    family: '<path d="M24 30C-5 14 15-2 24 12c9-14 29 2 0 18Z" fill="#ff8fa2"/><path d="M12 43C-6 33 6 22 12 31c6-9 18 2 0 12Z" fill="#ffde88"/><path d="M36 43c-18-10-6-21 0-12 6-9 18 2 0 12Z" fill="#8df3d5"/>',
    pairs: '<g transform="rotate(-13 14 22)"><rect x="5" y="7" width="23" height="31" rx="4" fill="#ffdf91"/><path d="m16 14 3 6 5 2-5 2-3 6-3-6-5-2 5-2Z" fill="#6a4992"/></g><g transform="rotate(12 32 25)"><rect x="22" y="11" width="22" height="31" rx="4" stroke="#332d65" fill="#b5acff"/><path d="m33 19 2 5 5 2-5 2-2 6-3-6-5-2 5-2Z" fill="#433966"/></g>',
    falling: '<path d="M24 30v15" stroke="#aaf18e" stroke-width="3"/><path d="M24 41q-9 0-11-8 9-1 11 8" fill="#aaf18e" stroke="#154e39"/><g fill="#ff91b3" stroke="#52235a"><circle cx="24" cy="10" r="6.5"/><circle cx="34" cy="17" r="6.5"/><circle cx="30" cy="29" r="6.5"/><circle cx="18" cy="29" r="6.5"/><circle cx="14" cy="17" r="6.5"/></g><circle cx="24" cy="20" r="6.5" fill="#ffda75" stroke="#52235a"/>',
    beat: '<path d="M43 3v12" stroke="#ffda7c" stroke-width="3"/><ellipse cx="40" cy="15" rx="4" ry="3" fill="#ffda7c"/><g fill="#ffcc92" stroke="#432448"><path d="M10 35q0-11 11-11t11 11q0 8-11 8T10 35Z"/><ellipse cx="7" cy="24" rx="4" ry="5"/><ellipse cx="15" cy="15" rx="4" ry="5"/><ellipse cx="27" cy="15" rx="4" ry="5"/><ellipse cx="35" cy="24" rx="4" ry="5"/></g><path d="M17 35q4 3 8 0" stroke="#ff7892" stroke-width="2.5"/>',
    mail: '<circle cx="9" cy="39" r="7.5" fill="#f8856c"/><circle cx="40" cy="8" r="5.5" fill="#7adeff"/><path d="M11 30Q13 12 33 10" stroke="#ffda7c" stroke-dasharray="2 3"/><g transform="rotate(-12 26 27)"><rect x="13" y="18" width="27" height="19" rx="3" fill="#fff2cb" stroke="#273455"/><path d="m14 20 12.5 9 12.5-9" stroke="#273455"/><path d="M26.5 27c-3-4-7 1 0 5 7-4 3-9 0-5Z" fill="#ff6279"/></g>',
    comet: '<ellipse cx="33" cy="38" rx="13" ry="6" fill="#673b79" stroke="#ffacbe" stroke-width="2.5"/><ellipse cx="33" cy="38" rx="6" ry="2.6" fill="#fc6594" stroke="#fff"/><path d="M2 5q18 2 23 15l-6 6Q13 13 3 9Z" fill="#ff905d"/><path d="M9 9q10 3 13 10" stroke="#ffdc68" stroke-width="2.5"/><circle cx="23" cy="24" r="8" fill="#fff0b0" stroke="#f48940" stroke-width="2.5"/>',
    seed: seeds + '<path d="M24 34v11" stroke="#aaf18e" stroke-width="3"/><path d="M24 40q-9 0-10-7 9-1 10 7m0-2q8 0 10-7-9-1-10 7" fill="#aaf18e" stroke="#154e39"/>',
    flappy: '<circle cx="36" cy="12" r="7" fill="#fa9a63" stroke="#ffe0a2"/><circle cx="34" cy="10" r="2.5" fill="#803651"/><circle cx="12" cy="38" r="5" fill="#ca5f53"/><g transform="rotate(50 22 26)"><path d="M17 33q-3-19 6-27 9 8 6 27Z" fill="#fff5da"/><path d="m17 25-5 5v6l6-3m11-8 5 5v6l-6-3" fill="#ff8466"/><circle cx="23" cy="19" r="3.4" fill="#5ed5ed" stroke="#342e57"/><path d="M20 35 23 42 26 35" fill="#ffdb72"/></g><path d="M3 30q5-4 9-1m-6 7q3-3 6-1" stroke="#9bf1f1"/>',
    zodiac: '<circle cx="24" cy="24" r="19" fill="#2c2b63" stroke="#ffdf91" stroke-width="2.5"/><g fill="#ffdf91">' +
      Array.from({ length: 12 }, (_, i) => `<circle cx="${(24 + 14 * Math.sin(i * Math.PI / 6)).toFixed(1)}" cy="${(24 - 14 * Math.cos(i * Math.PI / 6)).toFixed(1)}" r="${i ? 1.8 : 3}"/>`).join('') +
      '</g><path d="m24 14 2.6 6.5L33 22l-6.4 2.6L24 31l-2.6-6.4L15 22l6.4-1.5Z" fill="#ff91b3" stroke="#52235a" stroke-width="1.5"/>',
    life: '<path d="M17 5h10v10H17zM30 18h10v10H30zM4 31h10v10H4zM17 31h10v10H17zM30 31h10v10H30z" fill="#adffdf"/>',
  };
  return '<svg viewBox="0 0 48 48" fill="none" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">' + drawings[id] + '</svg>';
}
/** @param {SceneGame['id']|'life'} id */
export function gameBadge(id) {
  const badge = element('span', 'scene-badge');
  badge.setAttribute('aria-hidden', 'true');
  badge.innerHTML = gamePicture(id);
  return badge;
}

/**
 * Games have no account, saved answers, URL changes or requests. A film owns its
 * continuation. A shelf launch, by contrast, can play all seven in order.
 * @param {SceneGame} first
 * @param {{variant?: number, seed?: number, scene?: {label: string, advance: () => void}, solved?: (game: SceneGame) => void, onScore?: OnScore, onFlight?: (flaps: number[]) => void, best?: Best}} [options]
 */
export function openSceneGame(first, { variant = 0, seed, scene, solved, onScore, onFlight, best } = {}) {
  const dialog = document.createElement('dialog');
  dialog.className = 'scene-game';
  dialog.setAttribute('aria-labelledby', 'scene-title');
  dialog.setAttribute('aria-describedby', 'scene-number');
  const games = allGames();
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
  header.append(back, number, outcome);
  actions.append(replay, next);
  dialog.append(header, banner, trail, stage, actions);
  function close() {
    round.abort();
    if (dialog.open) dialog.close();
    leave(dialog);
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
    labels.append(heading);
    banner.replaceChildren(gameBadge(id), labels);
    const previousBest = best?.(id);
    const invited = id === first.id ? seed : undefined;
    const daily = isArcade(id) && invited === undefined && !variant;
    if (previousBest !== undefined || daily) {
      const marks = element('div', 'scene-record');
      if (daily) marks.append(element('span', 'scene-daily', t('Daily challenge')));
      if (previousBest !== undefined) marks.append(element('span', 'scene-best', t('Your best') + ' ' + previousBest));
      banner.append(marks);
    }
    stage.replaceChildren();
    outcome.textContent = '';
    next.textContent = next.dataset.tip = scene ? scene.label :
      n === games.length ? t('Pip’s games') : t('Next') + ' · ' + games[n].title;
    /** @param {Result} [result] */
    const done = result => {
      if (signal.aborted || !dialog.open || dialog.classList.contains('is-done')) return;
      const flaps = typeof result === 'object' && 'flaps' in result ? result.flaps : null;
      const score = typeof result === 'number' ? Math.max(10, 100 - result * 10)
        : flaps ? replayFlight(flaps)?.score : typeof result === 'object' && 'score' in result ? result.score : undefined;
      dialog.classList.add('is-done');
      const top = best?.(id); // read before this round is added, so only an earlier and better round is named
      outcome.textContent = '✓ ' + t('Done') + (score === undefined ? '' : ' · ' + t('Score') + ' ' + score +
        (top !== undefined && top > score ? ' · ' + t('Your best') + ' ' + top : ''));
      solved?.(game);
      // A solved puzzle may have disabled its last key. Keep keyboard focus
      // in the dialog, while respecting quizzes that focus their feedback.
      if (document.activeElement === document.body || document.activeElement?.matches(':disabled')) next.focus();
      if (flaps) onFlight?.(flaps);
      else if (score !== undefined) onScore?.(id, score, typeof result === 'object' && 'actions' in result ? result.actions : undefined);
    };
    if (id === 'ai' || id === 'family') mountQuiz(stage, id, variant, done, signal);
    else if (id === 'rocket' || id === 'flight') mountFlightGame(stage, id, variant, done, signal);
    else if (isArcade(id)) mountArcade(stage, id, variant, done, signal, invited);
    else if (isExtra(id)) mountExtra(stage, id, done, signal);
    else mountLights(stage, id, variant, done, signal);
    if (!dialog.open) dialog.showModal();
    // The paw keys are live as soon as the music starts. Keep 1–4 in the scoped beat handler.
    const firstPad = stage.querySelector('.beat-pads button');
    (firstPad instanceof HTMLButtonElement ? firstPad : heading).focus({ preventScroll: true });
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
    <g transform="rotate(8 304 56)">${pipFace('', PIP_COLOR).replace('<svg ', '<svg x="247" y="2" width="113" height="120" ')}</g>
  </svg>`;
  return art;
}

/**
 * @param {() => void} mainGame @param {OnScore} [onScore] @param {(flaps: number[]) => void} [onFlight]
 * @param {Record<string, string>} [rules] one short line for each game, shown under its title
 * @param {{best?: Best, kept?: boolean}} [seat] the best score of whoever is playing, and whether this device keeps it
 */
export function gameShelf(mainGame, onScore, onFlight, rules = {}, { best, kept = false } = {}) {
  const shelf = element('div', 'scene-shelf tw:grid tw:grid-cols-2 tw:md:grid-cols-12 tw:gap-2.5 tw:sm:gap-3 tw:my-4');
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
    t('Games') + ' \u20661–14\u2069');
  // A player's scores are kept in their own passport; a visitor's are gone when they leave.
  label.append(element('span', '', kept ? t('Scores stay on this device until you share one.') : t('Nothing is saved.')));
  const filters = element('div', 'scene-filters');
  filters.setAttribute('role', 'group');
  filters.setAttribute('aria-label', t('Pip’s games'));
  shelf.append(life, label, filters);
  /** @type {Map<SceneGame['id'], HTMLButtonElement>} */
  const cards = new Map();
  // Keep the cards mounted so the same player, best score and return focus survive a filter.
  const groups = [t('All games'), t('Daily challenge'), t('Opening film'), '13–14'];
  groups.forEach((name, group) => {
    const filter = control('scene-filter', name, () => {
      for (const other of filters.children) other.setAttribute('aria-pressed', String(other === filter));
      for (const [id, card] of cards) {
        const category = isArcade(id) ? 1 : isExtra(id) ? 3 : 2;
        card.hidden = group !== 0 && category !== group;
      }
    });
    if (group === 3) filter.dataset.tip = t('Flappy Rocket') + ' · ' + t('Chinese zodiac');
    filter.setAttribute('aria-label', t('Games') + ' · ' + name + (group === 3 ? ' · ' + filter.dataset.tip : ''));
    filter.setAttribute('aria-pressed', String(group === 0));
    filters.append(filter);
  });
  /** @type {Map<SceneGame['id'], HTMLElement>} */
  const marks = new Map();
  // Only this player's own best, never anyone else's. The daily challenge is the same board for everyone today.
  const refresh = () => {
    for (const [id, mark] of marks) {
      const top = best?.(id);
      mark.replaceChildren(...(isArcade(id) ? [element('span', 'scene-daily', t('Daily challenge'))] : []),
        ...(top === undefined ? [] : [element('span', 'scene-best', t('Your best') + ' ' + top)]));
      mark.hidden = !mark.childElementCount;
    }
  };
  let dispose = () => {};
  /** @param {SceneGame} game */
  const solved = game => {
    const card = cards.get(game.id);
    card?.classList.add('is-done');
    card?.querySelector('.scene-card-number')?.replaceChildren('✓ ' + t('Game {n}', { n: game.n }));
  };
  // Two columns on a phone, four on a tablet, six on a wide screen: twelve fill every row,
  // and games 13 and 14 share a last row of their own.
  for (const game of allGames()) {
    const card = control('scene-card scene-small tw:grid tw:min-w-0 tw:gap-y-1.5 ' + (game.n > 12 ? 'scene-wide ' : '') +
      (game.n > 12 ? 'tw:md:col-span-6' : 'tw:md:col-span-3 tw:xl:col-span-2'),
      '', () => { dispose(); dispose = openSceneGame(game, { solved, best,
        onScore: (id, score, actions) => { onScore?.(id, score, actions); refresh(); },
        onFlight: flaps => { onFlight?.(flaps); refresh(); } }); });
    card.dataset.game = game.id;
    card.setAttribute('aria-haspopup', 'dialog');
    card.dataset.tip = t('Play game {n}', { n: game.n });
    cards.set(game.id, card);
    // A real picture of the game's first screen (public/game-<id>.webp, taken from the game itself), with its badge.
    const shot = element('span', 'scene-shot');
    shot.style.setProperty('--cover-x', `${game.n % 3 * 50}%`);
    shot.style.setProperty('--cover-y', `${Math.floor(game.n / 3) * 25}%`);
    const picture = document.createElement('img');
    Object.assign(picture, { src: 'game-' + game.id + '.webp', alt: '', width: 480, height: 300, loading: 'lazy', decoding: 'async' });
    shot.append(picture, gameBadge(game.id));
    card.append(shot, element('span', 'scene-card-number tw:flex tw:items-center tw:justify-between tw:gap-1', t('Game {n}', { n: game.n })),
      element('span', 'scene-card-title', game.title));
    if (rules[game.id]) card.append(element('span', 'scene-rule', rules[game.id]));
    const mark = element('span', 'scene-marks');
    marks.set(game.id, mark);
    card.append(mark);
    shelf.append(card);
  }
  refresh();
  return { shelf, refresh, dispose: () => dispose() };
}
