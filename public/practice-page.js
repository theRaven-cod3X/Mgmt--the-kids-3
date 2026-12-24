// The practice page: one long page that teaches the game, lets a visitor try it, and shows every game Pip has.
// Order: the short film, How to play (open), Try it now, Play for real, Scared of AI or aligned?, all of
// Pip's games (each with its own How to play), then Pip's other places. Nothing on it is kept or sent.
import { t } from './speak.js';
import { marsPage } from './views.js';
import { mountExplainer } from './explainer.js';
import { sceneGames, gameBadge, openSceneGame } from './scene-games.js';
import { sketch } from './scenes.js';

/** @typedef {import('./scene-games.js').GameId} GameId */
/** @typedef {import('./scene-games.js').SceneGame} SceneGame */

/** How each of Pip's small games is played, in one line. @returns {Record<GameId, string>} */
export function gameRules() {
  return {
    stars: t('Connect the stars in number order.'),
    rocket: t('Build the rocket from the bottom up.'),
    flight: t('Choose a clear path to Earth.'),
    ai: t('Answer Pip’s three questions about people and AI. Every answer gets a reply from Pip.'),
    music: t('Watch the windows. Tap or press 1–4 to repeat the tune.'),
    family: t('Give and receive one heart each.'),
    pairs: t('Find three matching pairs.'),
  };
}

/** The steps of How to play: the same words as the film's captions. @returns {[string, string, string][]} */
export function howToSteps() {
  return [
    ['draw', t('Draw on the small square'), t('Tap a square to bring it to life. Tap again to switch it off.')],
    ['wake', t('Wake it up'), t('Watch it run on its own. Does it live, or die out? That is your first hint.')],
    ['grow', t('Draw on the bigger square, and wake it up too'), t('This one is 16 by 16. That is your second hint.')],
    ['versus', t('The two drawings meet'), t('Both drawings join one 32 by 32 board, where they can meet.')],
    ['prophecy', t('Make your prophecy'), t('Pip draws on your board too, with no more squares than you, and makes his own prophecy.')],
    ['watch', t('Watch: the rules decide'), t('In the Game of Life a square lives on with two or three neighbours, and a new one is born with exactly three. From that come gliders, flowers and whole worlds.')],
    ['cake', t('Your mosaic'), t('Right prophecy? You win. The world becomes a mosaic that stays on this device.')],
  ];
}

/** @param {string} tag @param {string} cls @param {string} [text] */
function part(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text) node.textContent = text;
  return node;
}
/** @param {string} label @param {() => void} click @param {string} [cls] @param {string} [tip] */
function button(label, click, cls = 'btn', tip = label) {
  const node = /** @type {HTMLButtonElement} */ (part('button', cls, label));
  node.type = 'button';
  node.dataset.tip = tip;
  node.addEventListener('click', click);
  return node;
}
/**
 * A How to play drawer. It opens and closes with a slide where the browser can, and is found by find-in-page.
 * @param {string} summary @param {Node[]} body @param {{ open?: boolean, group?: string, cls?: string }} [o]
 */
export function drawer(summary, body, { open = false, group = '', cls = '' } = {}) {
  const node = /** @type {HTMLDetailsElement} */ (part('details', 'drawer' + (cls ? ' ' + cls : '')));
  if (group) node.setAttribute('name', group);
  node.open = open;
  const head = part('summary', 'drawer-summary');
  head.append(part('span', 'drawer-label', summary), part('span', 'drawer-mark'));
  head.lastElementChild?.setAttribute('aria-hidden', 'true');
  const inner = part('div', 'drawer-body');
  inner.append(...body);
  node.append(head, inner);
  return node;
}
/** The screens that belong together, each with its own address in the game. @param {[string, string][]} screens @param {string} here */
export function screenRow(screens, here) {
  const row = part('nav', 'view-row');
  row.setAttribute('aria-label', t('Discover'));
  for (const [route, name] of screens) {
    const link = /** @type {HTMLAnchorElement} */ (part('a', '', name));
    link.href = '#' + route;
    if (route === here) link.setAttribute('aria-current', 'page');
    row.append(link);
  }
  return row;
}
/** @param {string} id @param {string} kicker @param {string} heading @param {string} [cls] */
function section(id, kicker, heading, cls = '') {
  const node = part('section', 'pp-section' + (cls ? ' ' + cls : ''));
  node.id = 'pp-' + id;
  const title = part('h2', 'pp-title', heading);
  title.id = 'pp-' + id + '-title';
  node.setAttribute('aria-labelledby', title.id);
  if (kicker) node.append(part('p', 'pp-kicker', kicker));
  node.append(title);
  return node;
}

/**
 * @param {{
 *   calm: boolean,
 *   tip: (key: string) => string,
 *   tryArea?: HTMLElement,
 *   create: () => void,
 *   choose: () => void,
 *   hasPlayers: boolean,
 *   larger: boolean,
 *   screen?: 'film' | 'games',
 * }} o One screen of two (the film and the steps, or the rules of every game); without it, everything on one page.
 * @returns {{ page: HTMLElement, dispose: () => void }}
 */
export function practicePage({ calm, tip, tryArea, create, choose, hasPlayers, larger, screen }) {
  const page = part('div', 'pp');
  let closeGame = () => {};
  const games = sceneGames(), rules = gameRules();
  /** @param {SceneGame} game */
  const playGame = (game) => { closeGame(); closeGame = openSceneGame(game, { solved: markSolved }); };
  /** @param {SceneGame} game */
  function markSolved(game) {
    // The featured card and its row show the same result, only until this page is left.
    const done = t('Game {n}', { n: game.n }) + ' · ✓ ' + t('Done');
    page.querySelectorAll('[data-game="' + game.id + '"] .pp-number').forEach(label => label.replaceChildren(done));
  }

  // 1. The film.
  const top = part('header', 'pp-top'), scenery = part('div', 'pl-land');
  scenery.setAttribute('aria-hidden', 'true');
  top.append(part('p', 'kicker', tryArea ? t('Practice') : t('How to play')),
    part('h1', '', screen === 'games' ? t('Pip’s games') : t('Learn the Game of Life in one minute')), scenery);
  if (screen) top.append(screenRow([['learn', t('How to play')], ['rules', t('Pip’s games')]], screen === 'games' ? 'rules' : 'learn'));
  const hero = part('div', 'pp-hero');
  const filmHost = part('div', 'pp-film');
  hero.append(filmHost, part('p', 'pp-chip', t('Nothing is saved.')));
  const stopFilm = screen === 'games' ? () => {} : mountExplainer(filmHost, { calm, tip });

  // 2. How to play, open.
  const steps = part('ol', 'pp-steps');
  for (const [art, title, text] of howToSteps()) {
    const item = part('li', 'pp-step');
    const picture = part('span', 'pp-step-art');
    picture.innerHTML = sketch(art);
    const copy = part('div', '');
    copy.append(part('strong', '', title), part('p', '', text));
    item.append(picture, copy);
    steps.append(item);
  }
  const howTo = drawer(t('How to play'), [steps,
    part('p', 'pp-note', t('The hints are honest but incomplete: on the big board the two drawings meet, and they can rescue or destroy each other.'))],
  { open: true, cls: 'pp-howto' });

  // 3. Try it now: the small board, or the quick age check before it. The How to play page (#learn) has none.
  const trying = tryArea ? section('try', t('Practice'), t('Try it now')) : '';
  if (trying && tryArea) trying.append(tryArea);

  // 4. Play for real: a player on this device, against Beep.
  const real = section('real', t('The main game'), t('Play for real'), 'pp-real');
  const actions = part('div', 'pp-actions');
  actions.append(button(t('Make your player'), create, 'btn primary pp-big', tip('practice.create')));
  if (hasPlayers) actions.append(button(t('Choose player'), choose, 'btn', tip('practice.choose')));
  real.append(part('p', '', t('A player lives only on this device: a nickname, a colour and a 4-digit PIN. No account, no e-mail. Then draw against Beep.')), actions);

  // 5. Scared of AI, or aligned? The balance games, side by side.
  const aligned = section('aligned', t('Pip’s games'), t('Scared of AI, or aligned?'), 'pp-aligned');
  aligned.append(part('p', 'pp-lead', t('Pip is an AI. Should that be scary? Or can an AI be aligned with what people care about? Play these and decide for yourself.')));
  const featured = part('div', 'pp-featured');
  for (const id of /** @type {GameId[]} */ (['ai', 'family'])) {
    const game = /** @type {SceneGame} */ (games.find((g) => g.id === id));
    const card = part('article', 'pp-feature');
    card.dataset.game = id;
    const top = part('div', 'pp-feature-top');
    const label = part('span', 'pp-number', t('Game {n}', { n: game.n }));
    const heading = part('div', '');
    heading.append(label, part('h3', '', game.title));
    top.append(gameBadge(id), heading);
    card.append(top, part('p', '', rules[id]), button(t('Play'), () => playGame(game), 'btn', tip('practice.game')));
    featured.append(card);
  }
  const land = /** @type {HTMLAnchorElement} */ (part('a', 'pp-feature pp-door'));
  land.href = marsPage('', larger);
  land.rel = 'noreferrer';
  land.dataset.tip = tip('practice.land');
  const landTop = part('div', 'pp-feature-top');
  const earth = part('span', 'pp-door-art');
  earth.innerHTML = sketch('earth');
  const landWords = part('div', '');
  landWords.append(part('span', 'pp-number', 'malign.io'), part('h3', '', t('Help Pip land on Earth')));
  landTop.append(earth, landWords);
  land.append(landTop, part('p', '', t('Fly with Pip to Earth and answer his last questions on the way.')), part('span', 'btn', t('Open')));
  featured.append(land);
  aligned.append(featured);

  // 6. Every game, each with its own How to play.
  const all = section('games', screen ? '' : t('Pip’s games'), t('All of Pip’s games'), 'pp-all');
  all.append(part('p', 'pp-lead', screen ? t('Nothing is saved.') : t('Seven small games. Each takes a minute. Nothing is saved.')));
  const list = part('div', 'pp-list');
  for (const game of games) {
    const label = part('span', 'pp-number', t('Game {n}', { n: game.n }));
    const row = drawer(game.title, [
      part('p', '', rules[game.id]),
      button(t('Play game {n}', { n: game.n }), () => playGame(game), 'btn', tip('practice.game')),
    ], { group: 'pip-games', cls: 'pp-game' });
    row.dataset.game = game.id;
    const summary = /** @type {HTMLElement} */ (row.querySelector('summary'));
    summary.prepend(gameBadge(game.id));
    summary.querySelector('.drawer-label')?.prepend(label, ' ');
    list.append(row);
  }
  all.append(list);
  const places = part('nav', 'pp-places');
  places.setAttribute('aria-label', t('Pip’s other games'));
  /** @param {string} href @param {string} text @param {boolean} [away] */
  const place = (href, text, away = false) => {
    const a = /** @type {HTMLAnchorElement} */ (part('a', 'btn', text));
    a.href = href;
    if (away) a.rel = 'noreferrer';
    places.append(a);
  };
  place('#stations', '🐀 ' + t('Pip’s twelve stations'));
  place('#games', '🎮 ' + t('Pip’s games'));
  place(marsPage('family.html', larger), '♥ 2+1 · ' + t('Family'), true);
  place(marsPage('roadmap.html', larger), '🚀 ' + t('See Pip’s journey'), true);
  if (!screen) all.append(places); // the menu and the games' own screens list the same places

  if (screen === 'film') page.append(top, hero, howTo, real);
  else if (screen === 'games') page.append(top, all, aligned);
  else page.append(top, hero, howTo, trying, real, aligned, all);
  return { page, dispose: () => { stopFilm(); closeGame(); } };
}
