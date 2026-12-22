// The front door never inspects the player list. All three choices work the
// same way on a shared device, including a return from a handoff.
import { el } from './elements.js';
import { t } from './speak.js';
import { AI_NAME, SITES } from './config.js';
import { PIP_NAME } from './duel.js';
import { filmArt } from './film-art.js';
import { sketch } from './scenes.js';
import { handbookText } from './handbook.js';
import { icon, roadmapLink } from './stage.js';
import { seasonWords } from './stations.js';

/** @param {string} picture */
const mark = picture => el('span', { 'aria-hidden': 'true', html: picture });

/** @param {{returning: boolean, invited: boolean, large: boolean, play: () => void,
 * choose: () => void, create: () => void, shelf: HTMLElement, replay: () => void, tour: () => void,
 * install: (() => void) | null}} actions */
export function homePanel(actions) {
  const { returning, invited, large, play, choose, create, shelf, replay, tour, install } = actions;
  const start = el('div', { class: 'start tw:flex tw:flex-col' }, [
    invited ? el('p', { class: 'invited', text: t('A friend invited you to beat {ai}.', { ai: AI_NAME }) }) : null,
    el('button', { class: 'btn go big', type: 'button', 'data-tip': t(handbookText('start.practice')),
      'aria-describedby': 'home-practice-hint', onclick: play }, [mark(icon('play')), el('span', { text: t('Play') })]),
    el('small', { class: 'practice-hint', id: 'home-practice-hint', text: t('The game is for ages 18 and over.') }),
    el('a', { class: 'btn big games-go', href: '#home-games-title', 'data-tip': t('Pip’s games'),
      onclick: (/** @type {Event} */ e) => { e.preventDefault(); document.getElementById('home-games')?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); } },
      [el('span', { 'aria-hidden': 'true', text: '🎮' }), el('span', { text: t('Pip’s games') })]),
    el('div', { class: 'home-players tw:grid tw:grid-cols-2 tw:gap-3' }, [
      el('button', { type: 'button', class: 'btn', 'data-tip': t('Choose player'), onclick: choose }, [mark(sketch('human')), t('Choose player')]),
      el('button', { type: 'button', class: 'btn', 'data-tip': t(handbookText('start.new')), onclick: create }, [mark(sketch('plus')), t('New player')]),
    ]),
    el('small', { class: 'storage-hint', text: t('Players are kept on this device only.') }),
  ]);
  const sky = el('div', { class: 'home-sky' }, [
    el('div', { class: 'home-scenery film-still', 'aria-hidden': 'true', html: filmArt(returning ? 'window' : 'city') }),
    el('div', { class: 'home-words' }, [
      el('p', { class: returning ? 'home-again' : 'home-kicker', text: returning ? t('Welcome back') : t('Pip the Bot is coming.') }),
      el('h1', { class: 'title', text: t('PIP the Bot LLM') }),
      el('p', { class: 'tagline', text: t('The Game of Life') }),
      el('p', { class: 'home-hello', text: t('Draw a world. Predict its future. Can you outsmart {ai}?', { ai: PIP_NAME }) }),
      start,
    ]),
    el('div', { class: 'home-caption tw:flex tw:flex-wrap tw:items-center' }, [
      el('button', { type: 'button', class: 'home-tour', 'data-tip': t(handbookText('start.tour')), onclick: tour },
        [mark(icon('compass')), t('Take a tour')]),
      el('button', { type: 'button', class: 'home-replay', 'data-tip': t(handbookText('start.film')), onclick: replay },
        [mark(icon('film')), t('Opening film')]),
    ]),
  ]);

  const road = roadmapLink('how');
  road.prepend(mark(icon('route')));
  const slow = large ? '?slow=1' : '';
  /** @param {string} href @param {Parameters<typeof icon>[0]} picture @param {string} words */
  const link = (href, picture, words) => el('a', { class: 'how', href }, [mark(icon(picture)), words]);
  /** One group of the game home: a short heading and its links, in the order a player meets them.
   * @param {string} id @param {string} heading @param {(HTMLElement | null)[]} items */
  const group = (id, heading, items) => el('section', { class: 'guide-group', 'aria-labelledby': id }, [
    el('h2', { class: 'guide-head', id, text: heading }), el('div', { class: 'guide-links' }, items)]);
  // The adults' game home in five groups (the navigation handover, 21 Dec 2026): Play, My worlds, Community, DAO
  // and Learn. Play starts the same round as the big button. Profiles and preferences stay in the player menu.
  const guides = el('nav', { class: 'guides', 'aria-label': t('Discover') }, [
    group('home-play', t('Play'), [
      el('button', { class: 'how go', type: 'button', 'data-tip': t(handbookText('start.practice')), onclick: play }, [mark(icon('play')), t('Play')]),
      link('#games', 'games', t('Pip’s games')),
    ]),
    group('home-worlds', t('My worlds'), [
      link('#gallery', 'home', t('Gallery')),
      link('#stations', 'route', t('Pip’s twelve stations')),
    ]),
    group('home-community', t('Community'), [
      link('community.html' + slow, 'heart', t('The community')),
      link('forum.html' + slow, 'letter', t('Forum')),
      link('wiki.html' + slow, 'book', 'Wiki'),
    ]),
    group('home-dao', 'DAO', [
      link('dao.html' + slow, 'compass', t('Guide')),
      link('dao.html' + slow + '#senate', 'heart', t('Senate')),
      link('dao.html' + slow + '#wallet', 'letter', t('Wallet')),
    ]),
    group('home-learn', t('Learn'), [
      link('#howto', 'book', t('How to play')),
      el('a', { class: 'how', href: SITES.crossroads + '/music.html#view-' + (large ? 'seniors' : 'adults'), rel: 'noreferrer' }, [mark(icon('note')), t('Music')]),
      link('#credits', 'film', t('Credits')),
      link('#friends', 'heart', t('Unsung Heroes')),
      road,
    ]),
  ]);
  const steps = [['draw', t('Draw on the small square')], ['wake', t('Wake it up')],
    ['prophecy', t('Make your prophecy')], ['watch', t('Watching it play out')]];
  const howto = el('section', { class: 'howto', 'aria-labelledby': 'howto-title' }, [
    guides,
    el('h2', { id: 'howto-title' }, el('a', { href: '#howto', text: t('How to play') })),
    el('ol', { class: 'howto-steps' }, steps.map(([art, words], i) => el('li', {}, [
      el('span', { class: 'howto-no', 'aria-hidden': 'true', text: String(i + 1) }),
      el('span', { class: 'howto-art', html: sketch(art), 'aria-hidden': 'true' }), el('span', { class: 'howto-words', text: words }),
    ]))),
  ]);
  const games = el('section', { class: 'games-sky home-games', id: 'home-games', 'aria-labelledby': 'home-games-title' }, [
    el('h2', { class: 'home-games-title', id: 'home-games-title', text: t('Pip’s games') }), shelf]);
  return el('div', { class: 'arrival' + (returning ? ' again' : '') }, [
    sky, games, howto,
    install ? el('button', { class: 'how install', type: 'button', text: t('Install the game'), onclick: install }) : null,
    el('p', { class: 'season' }, seasonWords()),
  ]);
}
