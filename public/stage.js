import { plain, t } from './speak.js';
import { SUPPORT_WORDS } from './support-words.js';
import { SITES } from './config.js';
import { marsPage, roadmapUrl } from './views.js';
import { sound } from './sound.js';
import { store } from './store.js';
import { handbookText } from './handbook.js';
import { allGames, gameBadge } from './scene-games.js';

const paths = {
  play: 'M7 4 20 12 7 20Z',
  book: 'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
  games: 'M6 6h12l2 3 2 9-3 1-4-4H9l-4 4-3-1 2-9z M6 11h4m-2-2v4m7-3h.1m2 2h.1',
  heart: 'M12 21 3.8 12C-2 4.5 8 0 12 6.8 16 0 26 4.5 20.2 12Z',
  menu: 'M3 6h18M3 12h18M3 18h18',
  external: 'M15 4h5v5M20 4l-9 9M9 5H5v14h14v-4',
  letter: 'M3 5h18v14H3z M3 6l9 7 9-7',
  compass: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M16 8l-2.5 5.5L8 16l2.5-5.5z',
  film: 'M3 5h18v14H3zM10 9l5 3-5 3z',
  note: 'M9 17V5l11-2v12M9 9l11-2M9 17c0 4-7 5-7 1s7-5 7-1M20 15c0 4-7 5-7 1s7-5 7-1',
  close: 'M6 6l12 12M6 18L18 6',
  route: 'M6 4a2 2 0 1 1-4 0 2 2 0 1 1 4 0M18 20a2 2 0 1 0 4 0 2 2 0 1 0-4 0M6 4h10a4 4 0 0 1 0 8H8a4 4 0 0 0 0 8h10',
  home: 'M3 11l9-8 9 8v10h-6v-7H9v7H3z',
};
/** @param {keyof typeof paths} key */
export const icon = key => '<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + paths[key] + '"/></svg>';

/** @param {string} text */
function label(text) {
  const node = document.createElement('span'); node.textContent = text; return node;
}

/** @param {string} route */
export function locationLabel(route) {
  /** @type {Record<string, string>} */
  const labels = {
    practice: t('Practice'), learn: t('How to play'), who: t('Choose player'), new: t('New player'), human: t('New player'), pin: t('PIN'),
    about: t('About'), hero: t('My hero'), friends: t('Unsung Heroes'), language: t('Language'), manual: t('The little book'),
    gallery: t('Gallery'), players: t('Your player'), credits: t('Credits'), finale: t('Credits'), settings: t('Settings'),
    leaderboard: t('Leaderboard'), howto: t('How to play'), games: t('Pip’s games'), invite: t('Invite'), inbox: t('Inbox'),
    wallet: t('Wallet'), matters: t('Your answer'), stations: t('Pip’s twelve stations'), donate: plain(SUPPORT_WORDS.pool),
    jury: t('Pip’s world jury'), rules: t('Pip’s games'), places: t('Pip’s other games'),
    you: t('Nickname and colour'), profiles: t('Players'), handbook: t('Help'), roadmap: t('Roadmap'),
  };
  return labels[route] || '';
}

// Map shows Pip’s places. The Raven roadmap explains the twelve milestones.
/** @param {string} [className] @param {() => void} [onFollow] */
export function roadmapLink(className = '', onFollow) {
  const link = document.createElement('a');
  link.href = roadmapUrl(store.slow());
  link.rel = 'noreferrer';
  link.textContent = t('Roadmap');
  link.dataset.tip = 'Raven · ' + link.textContent;
  if (className) link.className = className;
  if (onFollow) link.addEventListener('click', onFollow);
  return link;
}

/** One little picture for every place in the menu, by route or file: the same as in the menus of Pip’s other pages. */
export const MENU_PICTURES = {
  home: '🏠', play: '🎲', who: '🎲', games: '🎮', gallery: '🖼️', leaderboard: '🏆', howto: '🎓', learn: '🎬', players: '🧑‍🚀', new: '🧑‍🚀',
  mars: '🪐', map: '🗺️', books: '📚', shop: '🛍️', stations: '🚉', places: '👾', friends: '⭐', community: '💬', forum: '🗣️', wiki: '📖',
  inbox: '📬', invite: '💌', donate: '☕', dao: '🏛️', chamber: '🗳️', treasury: '💰', tokenomics: '🪙', office: '💼', codes: '🎟️', 'project-guides': '📘', 'with-pip': '👻', support: '☕', senate: '⚖️', patrons: '🖋️', wallet: '👛',
  music: '🎵', artists: '🎧', credits: '🎬', about: '🔒', raven: '🌌', roadmap: '🛤️', author: '✉️',
};
/** @param {HTMLAnchorElement} a */
function pictureOf(a) {
  const to = new URL(a.href), file = to.pathname.replace(/^.*\/|\.html$/g, '');
  const key = to.origin === location.origin && (!file || file === 'index') ? to.hash.slice(1)
    : /^#(wallet|treasury)$/.test(to.hash) ? to.hash.slice(1) : file || (to.host.startsWith('shop.') ? 'shop' : /^(raven|crypto)\./.test(to.host) ? 'raven' : 'mars');
  return Object.hasOwn(MENU_PICTURES, key) ? MENU_PICTURES[/** @type {keyof typeof MENU_PICTURES} */ (key)] : '';
}

/** @param {HTMLElement} nav @param {string} route @param {() => void} close */
export function groupNavigation(nav, route, close) {
  const tools = nav.querySelector('.nav-tools'), ages = nav.querySelector('.nav-ages');
  const closer = document.createElement('button');
  closer.type = 'button'; closer.className = 'drawer-close'; closer.innerHTML = icon('close');
  closer.setAttribute('aria-label', t('Close menu')); closer.dataset.tip = t('Close menu'); closer.onclick = close;
  const heading = document.createElement('div'); heading.className = 'drawer-head'; heading.append(label(t('Menu')), closer);
  /** @param {string} text @param {string[]} routes */
  function section(text, routes) {
    const group = document.createElement('section');
    group.className = 'drawer-section tw:grid tw:grid-cols-2 tw:gap-2 tw:min-w-0 tw:content-start'; group.setAttribute('aria-label', text);
    const title = document.createElement('h2'); title.textContent = text; group.append(title);
    for (const id of routes) {
      const match = id === 'music' ? 'a[href*="/music.html"]' : id === 'community' ? 'a[href^="community.html"]' : 'a[href="#' + id + '"]';
      let link = nav.querySelector(match);
      if (!link && ['home','credits','friends','learn','places','stations'].includes(id)) {
        const a = document.createElement('a'); a.href = '#' + id;
        a.textContent = id === 'home' ? t('Home') : locationLabel(id);
        a.dataset.tip = a.textContent;
        if (route === id) a.setAttribute('aria-current','page');
        link = a;
      }
      if (link) group.append(link);
    }
    return group;
  }
  // This link is supplied only by the unlocked adult view. Grouping the menu
  // must neither discard it nor grant access based on a URL or large text.
  const dao = nav.querySelector('a[href^="dao.html"]');
  const play = section(t('Play'), ['home','play','practice','games','gallery','leaderboard']);
  const profile = document.createElement('a');
  profile.href = dao ? '#players' : '#new';
  profile.textContent = dao ? t('Your player') : t('New player');
  if (profile.hash === '#' + route) profile.setAttribute('aria-current', 'page');
  play.append(profile);
  if (route === 'practice') play.querySelector('[href="#practice"]')?.setAttribute('aria-current','page');
  // The whole list of games, each a real address (#game-stars), so it can be opened in a new tab or passed on.
  const games = section(t('All of Pip’s games'), []);
  games.classList.add('drawer-games');
  for (const game of allGames()) {
    const a = document.createElement('a');
    a.href = '#game-' + game.id;
    a.dataset.tip = t('Play game {n}', { n: game.n });
    a.append(gameBadge(game.id), label(game.title));
    games.append(a);
  }
  const discover = section(t('Discover'), ['learn','places','friends','stations']);
  // Use real destinations for keyboard navigation, copied links and new tabs.
  // Never reuse the current player's URL, fragment or invitation.
  const large = store.slow();
  const map = document.createElement('a'), books = document.createElement('a');
  map.href = marsPage('map.html', large);
  map.rel = 'noreferrer'; map.textContent = t('Map');
  books.href = 'books.html' + (large ? '?slow=1' : ''); books.textContent = t('Books');
  const project = document.createElement('a');
  project.href = (large ? SITES.ravenLarge : SITES.raven) + '/';
  project.rel = 'noreferrer'; project.textContent = t('Project map');
  const reading = large ? '?slow=1' : '';
  /** Fixed destinations only. Never copy a page query, invitation or game id.
   * @param {string} href @param {string} text */
  const stop = (href, text) => {
    const link = document.createElement('a');
    link.href = href; link.rel = 'noreferrer'; link.textContent = text;
    return link;
  };
  discover.append(map, books);
  discover.append(stop(marsPage('', large), t('Mars')));
  const raven = section('Raven', []);
  const road = roadmapLink();
  raven.append(project, road);
  const author = stop((large ? SITES.ravenLarge : SITES.raven) + '/author.html', t('Author'));
  raven.append(author);
  const music = section(t('Music'), ['music','credits']);
  const artists = stop(marsPage('artists.html', large), t('Artists'));
  artists.dataset.tip = t(handbookText('nav.artists'));
  music.querySelector('a[href*="/music.html"]')?.after(artists);
  const community = section(t('Community'), ['community','inbox','invite','donate']);
  community.classList.add('drawer-community');
  if (dao) community.append(stop('forum.html' + reading + '#room-games', t('Forum')),
    stop('wiki.html' + reading + '#charter', t('Wiki: the Charter')));
  if (dao) discover.append(stop('https://shop.gameoflife.digital/' + reading, t('Bookshop')), stop('codes.html' + reading, t('Book codes')),
    stop('project-guides.html' + reading, t('Project guides')));
  // The DAO's own rooms, for the same unlocked adults who see its link.
  const council = section('DAO', []);
  council.classList.add('drawer-dao');
  if (dao) council.append(dao, stop('dao.html' + reading + '#wallet', t('Wallet')), stop('chamber.html' + reading, t('DAO chamber')),
    stop('senate.html' + reading, t('The Senate')), stop('patrons.html' + reading, t('The patrons')),
    stop('dao.html' + reading + '#treasury', t('Treasury')), stop('tokenomics.html' + reading, t('Tokenomics')), stop('office.html' + reading, t('Pip’s office')));
  const settings = section(t('Settings'), ['about']);
  if (tools) settings.append(tools);
  nav.replaceChildren(heading);
  if (ages) nav.append(ages);
  // The order of every menu (scripts/site-menu.mjs), with this game's own settings at the end.
  const shelves = [play, games, discover, community, ...(dao ? [council] : []), music, raven, settings];
  // On narrow screens the fourteen game links alone can fill a whole page.
  // Jump within the open drawer, using only sections already available to this player.
  const jumps = document.createElement('div');
  jumps.className = 'drawer-jumps';
  jumps.setAttribute('role', 'group');
  jumps.setAttribute('aria-label', t('Menu'));
  for (const shelf of shelves) {
    const title = shelf.querySelector('h2');
    if (!title) continue;
    title.tabIndex = -1;
    const jump = document.createElement('button');
    jump.type = 'button';
    jump.textContent = shelf === games ? t('Games') : title.textContent;
    jump.dataset.tip = t(handbookText('corner.sections'));
    jump.addEventListener('click', () => {
      title.focus({ preventScroll: true });
      shelf.scrollIntoView({ block: 'start', behavior: 'instant' });
    });
    jumps.append(jump);
  }
  heading.after(jumps);
  nav.append(...shelves);
  for (const a of /** @type {NodeListOf<HTMLAnchorElement>} */ (nav.querySelectorAll('.drawer-section > a:not(:has(.scene-badge))'))) {
    const picture = label(pictureOf(a));
    picture.className = 'nav-icon'; picture.setAttribute('aria-hidden', 'true');
    a.prepend(picture);
  }
  // A page jump closes the drawer. An already-current link must also restore focus.
  nav.onclick = (event) => {
    const a = event.target instanceof Element && event.target.closest('a');
    if (a) close();
  };
  trapTab(nav);
}

/** @param {HTMLElement} panel */
export function trapTab(panel) {
  panel.onkeydown = (event) => {
    if (event.key !== 'Tab') return;
    const visible = [...panel.querySelectorAll('a[href],summary,button:enabled,input:enabled,select:enabled,textarea:enabled')]
      .filter(n => n.getClientRects().length && !n.closest('[inert]') &&
        (!n.closest('details:not([open])') || n.matches('details:not([open]) > summary')));
    const first = visible[0], last = visible.at(-1);
    const target = event.shiftKey && document.activeElement === first ? last :
      !event.shiftKey && document.activeElement === last ? first : null;
    if (target instanceof HTMLElement) { event.preventDefault(); target.focus(); }
  };
}

/** @param {HTMLElement} button */
export function paintMusic(button) {
  const on = sound.isOn();
  button.innerHTML = icon('note');
  button.append(label(t('Game sound')));
  button.setAttribute('aria-label', t('Game sound'));
  button.setAttribute('aria-pressed', String(on));
  button.dataset.tip = on ? t('Turn music off') : t('Turn music on');
}

/** @param {HTMLElement} header @param {boolean} youth @param {() => void} retry */
export function showPersistence(header, youth, retry) {
  let warning = header.querySelector('.save-warning');
  const state = store.persistence();
  if (youth || state === 'saved') { warning?.remove(); return; }
  if (!warning) {
    warning = document.createElement('div'); warning.className = 'save-warning'; warning.setAttribute('role','status');
    header.append(warning);
  }
  const message = state === 'failed' ? t('Could not save your changes on this device.') : t('Only available until you leave this page.');
  if (warning.firstChild?.textContent === message) return;
  const button = document.createElement('button');
  button.type = 'button'; button.textContent = t('Try again'); button.dataset.tip = t(handbookText('save.retry')); button.onclick = retry;
  warning.replaceChildren(label(message),button);
}
