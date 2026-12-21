// The front door never inspects the player list. All three choices work the
// same way on a shared device, including a return from a handoff.
import { el } from './elements.js';
import { t } from './i18n.js';
import { AI_NAME, SITES } from './config.js';
import { filmArt } from './film-art.js';
import { sketch } from './scenes.js';
import { handbookText } from './handbook.js';
import { icon, roadmapLink } from './stage.js';
import { seasonWords } from './stations.js';

/** @param {string} picture */
const mark = picture => el('span', { 'aria-hidden': 'true', html: picture });

/** @param {{returning: boolean, invited: boolean, large: boolean, play: () => void,
 * choose: () => void, create: () => void, replay: () => void, tour: () => void,
 * install: (() => void) | null}} actions */
export function homePanel(actions) {
  const { returning, invited, large, play, choose, create, replay, tour, install } = actions;
  const start = el('div', { class: 'start tw:flex tw:flex-col' }, [
    invited ? el('p', { class: 'invited', text: t('A friend invited you to beat {ai}.', { ai: AI_NAME }) }) : null,
    el('button', { class: 'btn go big', type: 'button', 'data-tip': t(handbookText('start.practice')),
      'aria-describedby': 'home-practice-hint', onclick: play }, [mark(icon('play')), el('span', { text: t('Play') })]),
    el('small', { class: 'practice-hint', id: 'home-practice-hint',
      text: t('Practice') + ' · ' + t('Nothing is saved.') + ' ' + t('The game is for ages 18 and over.') }),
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
      el('p', { class: 'home-hello', text: t('Draw a world. Predict its future. Can you outsmart {ai}?', { ai: AI_NAME }) }),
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
  // The seven places of the adults' game, in the order a player meets them. Play starts the same round as the big button.
  const guides = el('nav', { class: 'guides', 'aria-label': t('Discover') }, [
    el('button', { class: 'how', type: 'button', 'data-tip': t(handbookText('start.practice')), onclick: play }, [mark(icon('play')), t('Play')]),
    el('a', { class: 'how', href: '#practice' }, [mark(icon('compass')), t('Practice')]),
    el('a', { class: 'how', href: '#games' }, [mark(icon('games')), t('Mini-games')]),
    el('a', { class: 'how', href: '#gallery' }, [mark(icon('home')), t('My worlds')]),
    el('a', { class: 'how', href: 'community.html' + slow }, [mark(icon('heart')), t('Community')]),
    el('a', { class: 'how', href: 'dao.html' + slow }, [mark(icon('letter')), 'DAO']),
    el('a', { class: 'how', href: '#howto' }, [mark(icon('book')), t('Learn')]),
  ]);
  const more = el('nav', { class: 'guides-more', 'aria-label': t('Pip the Bot') }, [
    el('a', { class: 'how', href: SITES.crossroads + '/music.html#view-' + (large ? 'seniors' : 'adults'), rel: 'noreferrer' }, [mark(icon('note')), t('Music')]),
    el('a', { class: 'how', href: '#credits' }, [mark(icon('film')), t('Credits')]),
    el('a', { class: 'how', href: '#friends' }, [mark(icon('heart')), t('Unsung Heroes')]),
    road,
  ]);
  const steps = [['draw', t('Draw on the small square')], ['wake', t('Wake it up')],
    ['prophecy', t('Make your prophecy')], ['watch', t('Watching it play out')]];
  const howto = el('section', { class: 'howto', 'aria-labelledby': 'howto-title' }, [
    guides, more,
    el('h2', { id: 'howto-title' }, el('a', { href: '#howto', text: t('How to play') })),
    el('ol', { class: 'howto-steps' }, steps.map(([art, words], i) => el('li', {}, [
      el('span', { class: 'howto-no', 'aria-hidden': 'true', text: String(i + 1) }),
      el('span', { class: 'howto-art', html: sketch(art), 'aria-hidden': 'true' }), el('span', { class: 'howto-words', text: words }),
    ]))),
  ]);
  return el('div', { class: 'arrival' + (returning ? ' again' : '') }, [
    sky, howto,
    install ? el('button', { class: 'how install', type: 'button', text: t('Install the game'), onclick: install }) : null,
    el('p', { class: 'season' }, seasonWords()),
  ]);
}
