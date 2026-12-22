// The bottom menu on phones: Home, Play, Games, Gallery and Menu, under the thumb. Games opens a sheet with
// every one of Pip's games. Inside a question or a round the bar's own arrows take its place (styles: dock.css).
import { leave } from './screens.js';
import { t } from './speak.js';
import { SITES } from './config.js';
import { allGames, gameBadge, openSceneGame } from './scene-games.js';
import { arcadeRules, isArcade } from './scene-arcade.js';
import { gameRules } from './practice-page.js';

/** Where a game's score goes, and the best one so far. @typedef {{ onScore: import('./scene-games.js').OnScore,
 * onFlight: (flaps: number[]) => void, best: import('./scene-games.js').Best }} GameSeat */

const ICONS = {
  home: '<path d="M4 11 12 4l8 7v9h-5v-6H9v6H4Z"/>',
  play: '<path d="M8 5v14l11-7Z"/>',
  games: '<rect x="3" y="7" width="18" height="11" rx="5"/><path d="M8 10v5M5.5 12.5h5" stroke="var(--dock-bg,#fff)" stroke-width="2"/><circle cx="16" cy="11" r="1.4" fill="var(--dock-bg,#fff)"/><circle cx="18" cy="14" r="1.4" fill="var(--dock-bg,#fff)"/>',
  gallery: '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="m5 18 5-6 4 4 2-2 3 4Z" fill="var(--dock-bg,#fff)"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" fill="none"/>',
};
/** @param {keyof typeof ICONS} name */
const icon = (name) => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">${ICONS[name]}</svg>`;

/** @param {string} tag @param {string} cls @param {string} [text] */
function part(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text) node.textContent = text;
  return node;
}

/**
 * Draws the bottom menu into its bar.
 * @param {HTMLElement} dock
 * @param {{ route: string, playRoute: string, openMenu: (event: Event) => void, tip: (key: string) => string, adults: string, seat?: () => GameSeat }} o
 */
export function drawDock(dock, { route, playRoute, openMenu, tip, adults, seat }) {
  dock.setAttribute('aria-label', t('Quick menu'));
  /** @param {keyof typeof ICONS} name @param {string} label @param {string} key */
  const face = (name, label, key) => {
    const node = part('span', 'dock-face');
    node.innerHTML = icon(name);
    node.append(part('span', 'dock-label', label));
    node.dataset.key = key;
    return node;
  };
  /** @param {string} href @param {keyof typeof ICONS} name @param {string} label @param {string[]} here */
  const link = (href, name, label, here) => {
    const a = /** @type {HTMLAnchorElement} */ (part('a', 'dock-item'));
    a.href = href;
    a.dataset.tip = tip('dock.' + name);
    if (here.includes(route)) a.setAttribute('aria-current', 'page');
    a.append(face(name, label, name));
    return a;
  };
  /** @param {keyof typeof ICONS} name @param {string} label @param {(event: Event) => void} click */
  const action = (name, label, click) => {
    const b = /** @type {HTMLButtonElement} */ (part('button', 'dock-item'));
    b.type = 'button';
    b.dataset.tip = tip('dock.' + name);
    b.addEventListener('click', click);
    b.append(face(name, label, name));
    return b;
  };
  const games = action('games', t('Games'), () => openGamesSheet({ tip, playRoute, adults, seat, opener: games }));
  games.setAttribute('aria-haspopup', 'dialog');
  if (route === 'games') games.setAttribute('aria-current', 'page');
  const menu = action('menu', t('Menu'), openMenu);
  menu.setAttribute('aria-controls', 'nav');
  menu.setAttribute('aria-expanded', 'false');
  dock.replaceChildren(
    link('#home', 'home', t('Home'), ['home']),
    link('#' + playRoute, 'play', t('Play'), ['play', 'who']),
    games,
    link('#gallery', 'gallery', t('Gallery'), ['gallery']),
    menu,
  );
}

/**
 * Every game in one sheet that rises from the bottom. Esc, the back gesture or a tap outside closes it.
 * @param {{ tip: (key: string) => string, playRoute: string, adults: string, seat?: () => GameSeat, opener?: HTMLElement }} o
 */
export function openGamesSheet({ tip, playRoute, adults, seat, opener }) {
  const scoring = seat?.(); // whoever is playing now: their best scores, and where a new one goes
  document.querySelector('dialog.games-sheet')?.remove();
  const sheet = /** @type {HTMLDialogElement} */ (part('dialog', 'games-sheet'));
  sheet.setAttribute('closedby', 'any');
  sheet.setAttribute('aria-labelledby', 'games-sheet-title');
  const head = part('div', 'gs-head');
  const title = part('h2', '', t('All of Pip’s games'));
  title.id = 'games-sheet-title';
  const close = /** @type {HTMLButtonElement} */ (part('button', 'gs-close'));
  close.type = 'button';
  close.setAttribute('aria-label', t('Close'));
  close.dataset.tip = t('Close');
  close.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>';
  close.addEventListener('click', () => sheet.close());
  head.append(part('span', 'gs-grip'), title, close);
  head.firstElementChild?.setAttribute('aria-hidden', 'true');

  const list = part('ul', 'gs-list');
  // Every row is already a tab stop. In Firefox the scroll area would add another before the first game.
  list.tabIndex = -1;
  list.addEventListener('focusin', (event) => {
    const row = event.target;
    if (row instanceof HTMLElement && row.matches('.gs-row:focus-visible')) {
      row.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    }
  });
  /** @param {Node} art @param {string} name @param {string} line @param {string} key @param {string | (() => void)} go @param {boolean} [away] @param {string} [mark] */
  const row = (art, name, line, key, go, away = false, mark = '') => {
    const item = part('li', '');
    const target = typeof go === 'string' ? /** @type {HTMLAnchorElement} */ (part('a', 'gs-row')) : /** @type {HTMLButtonElement} */ (part('button', 'gs-row'));
    if (target instanceof HTMLAnchorElement) {
      target.href = /** @type {string} */ (go);
      if (away) target.rel = 'noreferrer';
      target.addEventListener('click', () => sheet.close());
    } else {
      target.type = 'button';
      target.addEventListener('click', () => { sheet.close(); /** @type {() => void} */ (go)(); });
    }
    target.dataset.tip = tip(key);
    const words = part('span', 'gs-words');
    words.append(part('strong', '', name), part('span', '', line));
    if (mark) words.append(part('span', 'gs-mark', mark));
    target.append(art, words);
    item.append(target);
    list.append(item);
    return target;
  };
  const lifeArt = gameBadge('life');
  row(lifeArt, t('The Game of Life'), t('Draw two patterns. Will life continue?'), 'dock.play', '#' + playRoute);
  row(part('span', 'scene-badge gs-emoji', '🎬'), t('How to play'), t('Learn the Game of Life in one minute'), 'film.play', '#learn')
    .dataset.tip = t('Learn the Game of Life in one minute');
  /** @type {Record<string, string>} */
  const rules = { ...gameRules(), ...arcadeRules() };
  for (const game of allGames()) {
    const top = scoring?.best(game.id);
    const target = row(gameBadge(game.id), t('Game {n}', { n: game.n }) + ' · ' + game.title, rules[game.id], 'practice.game', () => { openSceneGame(game, scoring); },
      false, [isArcade(game.id) ? t('Daily challenge') : '', top === undefined ? '' : t('Your best') + ' ' + top].filter(Boolean).join(' · '));
    target.dataset.tip = t('Play game {n}', { n: game.n }); // a player's score is kept, so not the visitor's "Nothing is saved"
  }
  const earth = part('span', 'scene-badge gs-emoji', '🌍');
  row(earth, t('Help Pip land on Earth'), t('Fly with Pip to Earth and answer his last questions on the way.'), 'practice.land', SITES.crossroads + '/#' + adults, true);
  const stations = part('span', 'scene-badge gs-emoji', '🐀');
  row(stations, t('Pip’s twelve stations'), t('The sticker book: worlds you make earn the stickers.'), 'dock.stations', '#stations');
  const inner = part('div', 'gs-inner');
  inner.append(head, list);
  sheet.append(inner);
  sheet.addEventListener('close', () => { leave(sheet); opener?.focus({ preventScroll: true }); }, { once: true });
  // Where the browser lacks a tap-outside close, a tap on the backdrop closes the sheet anyway.
  sheet.addEventListener('click', (event) => { if (event.target === sheet) sheet.close(); });
  document.body.append(sheet);
  sheet.showModal();
  title.tabIndex = -1;
  title.focus({ preventScroll: true });
  return () => { if (sheet.open) sheet.close(); };
}
