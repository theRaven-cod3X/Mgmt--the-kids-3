import { t } from './i18n.js';
import { SITES } from './config.js';
import { sound } from './sound.js';
import { store } from './store.js';
import { handbookText } from './handbook.js';

const paths = {
  menu: 'M3 6h18M3 12h18M3 18h18',
  external: 'M15 4h5v5M20 4l-9 9M9 5H5v14h14v-4',
  compass: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M16 8l-2.5 5.5L8 16l2.5-5.5z',
  film: 'M3 5h18v14H3zM10 9l5 3-5 3z',
  note: 'M9 17V5l11-2v12M9 9l11-2M9 17c0 4-7 5-7 1s7-5 7-1M20 15c0 4-7 5-7 1s7-5 7-1',
  games: 'M6 6h12q2 0 3 4l1 7q0 4-4 1l-3-3H9l-3 3q-4 3-4-1l1-7q1-4 3-4ZM6 10.5h4M8 8.5v4M15 11h.2M18 9h.2',
  play: 'M6 3.5v17l14-8.5z',
  star: 'm12 2 3 6.5 7 1-5 5 1.2 7-6.2-3.3-6.2 3.3 1.2-7-5-5 7-1z',
  book: 'M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1v14',
  gallery: 'M3 4h18v16H3zM3 17l6-6 4 4 3-3 5 5M16 8h.2',
  podium: 'M2 21V10h7m6 4h7v7H2M9 21V4h6v17',
  path: 'M6 16h10a3 3 0 0 0 0-6H8a3 3 0 0 1 0-6h10M4 16a2 2 0 1 0 4 0 2 2 0 1 0-4 0M16 2l3 2-3 2',
  help: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 5 2l-2 2v1m0 3h.01',
  info: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 7h.01M11 11h1v6',
  community: 'M3 4h18v13H9l-6 4zM7 9h10M7 13h6',
  letter: 'M2 5h20v14H2zM2 5l10 8L22 5',
  heart: 'M12 21 3 12C-2 5 7-1 12 6c5-7 14-1 9 6z',
  close: 'M6 6l12 12M6 18L18 6',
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
    play: t('Play'),
    practice: t('Practice'), who: t('Choose player'), new: t('New player'), human: t('New player'), pin: t('PIN'),
    about: t('About'), hero: t('My hero'), friends: t('Unsung Heroes'), language: t('Language'), manual: t('The little book'),
    gallery: t('Gallery'), players: t('Your player'), credits: t('Credits'), finale: t('Credits'), settings: t('Settings'),
    leaderboard: t('Leaderboard'), howto: t('How to play'), games: t('Pip’s games'), invite: t('Invite'), inbox: t('Inbox'),
    wallet: t('Wallet'), matters: t('Your answer'), stations: t('Pip’s twelve stations'), donate: t('Donate'),
    you: t('Nickname and colour'), profiles: t('Players'), handbook: t('Help'), roadmap: t('Roadmap'),
  };
  return labels[route] || '';
}

/** @param {HTMLElement} nav @param {string} route
 * @param {{signedIn: boolean, adult: boolean, tools: HTMLElement, ages: HTMLElement, close: () => void}} options */
export function groupNavigation(nav, route, { signedIn, adult, tools, ages, close }) {
  const closer = document.createElement('button');
  closer.type = 'button'; closer.className = 'drawer-close'; closer.innerHTML = icon('close');
  closer.setAttribute('aria-label', t('Close menu')); closer.dataset.tip = t('Close menu'); closer.onclick = close;
  const heading = document.createElement('div'), place = label(locationLabel(route) || t('Home'));
  heading.className = 'drawer-head'; place.className = 'drawer-location';
  heading.append(label(t('Menu')), place, closer);

  /** @param {string} text @param {...HTMLElement} entries */
  function section(text, ...entries) {
    const group = document.createElement('section');
    group.className = 'drawer-section'; group.setAttribute('aria-label', text);
    const title = document.createElement('h2'); title.textContent = text; group.append(title, ...entries);
    return group;
  }
  // Real destinations work with copied links and new tabs. External links
  // carry only the chosen presentation, never a player or invitation.
  /** @param {string} id @param {keyof typeof paths} art @param {string} [name] @param {string} [href] */
  function link(id, art, name = locationLabel(id), href = '#' + id) {
    const a = document.createElement('a');
    a.href = href; a.innerHTML = icon(art); a.append(label(name));
    if (href.startsWith('https:')) a.rel = 'noreferrer';
    const hint = handbookText('nav.' + id);
    if (hint) a.dataset.tip = t(hint);
    if (href === '#' + route || (id === 'credits' && route === 'finale')) a.setAttribute('aria-current', 'page');
    return a;
  }
  const large = store.slow(), audience = large ? 'seniors' : 'adults', size = large ? '?slow=1' : '';
  const play = section(t('Play'), link('home', 'home', t('Home')), link('play', 'play', t('Play'), signedIn ? '#play' : '#practice'),
    link('games', 'games'), link('howto', 'help'), link('gallery', 'gallery'), link('leaderboard', 'podium'));
  const discover = section(t('Discover'), link('friends', 'star'), link('stations', 'path'),
    link('map', 'compass', t('Map'), SITES.crossroads + '/map.html#' + audience), link('books', 'book', t('Books'), 'books.html' + size));
  const music = section(t('Music'), link('music', 'note', t('Pip’s music'), SITES.crossroads + '/music.html#view-' + audience), link('credits', 'film'));
  const community = section(t('Community'), link('community', 'community', t('Community'), 'community.html' + size), link('invite', 'letter'));
  if (adult) {
    const inbox = link('inbox', 'letter'), badge = label('');
    badge.className = 'inbox-badge'; badge.hidden = true; badge.setAttribute('aria-label', t('new messages'));
    inbox.append(badge); community.append(inbox, link('donate', 'heart'));
  }
  const settings = section(t('Settings'), link('about', 'info'), link('handbook', 'book'), tools);
  nav.replaceChildren(heading, ages, play, discover, music, community, settings);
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
    const visible = [...panel.querySelectorAll('a[href],summary,button:not(:disabled)')].filter(n => n.getClientRects().length);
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
  button.append(label(t('Music')));
  button.setAttribute('aria-label', t('Pip’s music'));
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
