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
  close: 'M6 6l12 12M6 18L18 6',
  home: 'M3 11l9-8 9 8v10h-6v-7H9v7H3z',
  gallery: 'M4 4h16v16H4zM4 16l5-5 4 4 3-3 4 4M15 8h.1',
  scores: 'M3 20h18M5 16v-6h3v6m3 0V4h3v12m3 0v-3h3v3',
  people: 'M13 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0M2 20c0-7 14-7 14 0M17 5a4 4 0 0 1 0 7m1 3q4 1 4 5',
  passport: 'M6 3h12a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2M9 17h6M12 6l1.2 2.4 2.8.4-2 2 .5 2.7-2.5-1.3-2.5 1.3.5-2.7-2-2 2.8-.4z',
  invite: 'M3 5h18v14H3zM3 6l9 7 9-7',
  gamepad: 'M6 6h12c2 0 3 3 4 10 0 4-3 4-6-1H8c-3 5-6 5-6 1 1-7 2-10 4-10M6 10h4m-2-2v4m7-1h.1M18 9h.1',
  heart: 'M12 20 4 12C-2 5 7 0 12 7c5-7 14-2 8 5z',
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
    practice: t('Practice'), who: t('Choose player'), new: t('New player'), human: t('New player'), pin: t('PIN'),
    about: t('About'), hero: t('My hero'), friends: t('Unsung Heroes'), language: t('Language'), manual: t('The little book'),
    gallery: t('Gallery'), players: t('Your player'), credits: t('Credits'), finale: t('Credits'), settings: t('Settings'),
    leaderboard: t('Leaderboard'), howto: t('How to play'), games: t('Pip’s games'), invite: t('Invite'), inbox: t('Inbox'),
    wallet: t('Wallet'), matters: t('Your answer'), stations: t('Pip’s twelve stations'), donate: t('Donate'),
    you: t('Nickname and colour'), profiles: t('Players'), handbook: t('Help'), roadmap: t('Roadmap'),
  };
  return labels[route] || '';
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
    group.className = 'drawer-section'; group.setAttribute('aria-label', text);
    const title = document.createElement('h2'); title.textContent = text; group.append(title);
    for (const id of routes) {
      const match = id === 'music' ? 'a[href*="/music.html"]' : id === 'community' ? 'a[href^="community.html"]' : 'a[href="#' + id + '"]';
      let link = nav.querySelector(match);
      if (!link && ['home','credits','friends','howto','stations'].includes(id)) {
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
  const play = section(t('Play'), ['home','play','practice','games','gallery','leaderboard']);
  if (route === 'practice') play.querySelector('[href="#practice"]')?.setAttribute('aria-current','page');
  const discover = section(t('Discover'), ['howto','friends','stations']);
  // Use real destinations for keyboard navigation, copied links and new tabs.
  // Never reuse the current player's URL, fragment or invitation.
  const large = store.slow();
  const map = document.createElement('a'), books = document.createElement('a');
  map.href = SITES.crossroads + '/map.html#' + (large ? 'seniors' : 'adults');
  map.rel = 'noreferrer'; map.textContent = t('Map');
  books.href = 'books.html' + (large ? '?slow=1' : ''); books.textContent = t('Books');
  discover.append(map, books);
  const music = section(t('Music'), ['music','credits']);
  const community = section(t('Community'), ['community','inbox','invite','donate']);
  const settings = section(t('Settings'), ['about']);
  if (tools) settings.append(tools);
  nav.replaceChildren(heading, play, discover, music, community, settings);
  if (ages) nav.append(ages);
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
