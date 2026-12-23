// The stamps and their matching cards are one local collection. Updating a
// sticker never replaces the controls, so focus survives a late book update.
import { el } from './elements.js';
import { t } from './speak.js';
import { STATIONS, stationWords, phaseOf } from './stations.js';
import { stationOn } from './season.js';

/** @param {HTMLElement} target @param {HTMLElement} [scrollTo] */
function find(target, scrollTo = target) {
  target.focus({ preventScroll: true });
  const calm = document.documentElement.matches('.calm, .slow') || matchMedia('(prefers-reduced-motion: reduce)').matches;
  scrollTo.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: calm ? 'instant' : 'smooth' });
}

export function stickerBook() {
  const name = t('Pip’s twelve stations');
  const track = el('ol', { class: 'station-track', 'aria-label': name });
  const grid = el('div', { class: 'stations' });
  const count = el('p', { class: 'stations-count', role: 'status' });
  const stamps = STATIONS.map(st => {
    const words = stationWords(st.id), here = Number(st.id) === stationOn().at;
    const label = t('Station {n}', { n: Number(st.id) });
    const title = label + ' · ' + words.animal;
    const sign = el('span', { 'aria-hidden': 'true', text: st.emoji });
    const stamp = el('button', { type: 'button', class: 'station-jump', 'data-tip': title, 'aria-label': title,
      'aria-controls': 'station-' + st.id, onclick: () => find(card) }, sign);
    const chip = el('li', { class: here ? 'now' : '' }, stamp);
    const world = el('p', { class: 'station-world' });
    const card = el('article', { class: 'station' + (here ? ' station-now' : ''), tabindex: '-1',
      id: 'station-' + st.id, 'aria-label': title }, [
      el('div', { class: 'station-top' }, [
        el('span', { class: 'station-emoji', 'aria-hidden': 'true', text: st.emoji }),
        el('span', { class: 'station-no', text: label }), el('span', { class: 'station-phase', text: phaseOf(st) }),
      ]),
      el('h2', { text: words.animal }), el('p', { class: 'station-challenge', text: words.challenge }),
      el('p', { class: 'station-pip' }, [el('span', { class: 'sr-only', text: t('Pip says') + ': ' }), words.pip]),
      world,
      el('div', { class: 'station-foot' }, [
        here ? el('span', { class: 'station-here', text: t('Pip is here') }) : null,
        el('button', { class: 'station-return', type: 'button', 'aria-label': t('Back') + ' · ' + name,
          'data-tip': name, onclick: () => find(stamp, track) }, [
          el('span', { 'aria-hidden': 'true', text: '↑' }), t('Back'),
        ]),
      ]),
    ]);
    track.append(chip);
    grid.append(card);
    return { id: st.id, chip, stamp, card, title, world, here };
  });
  /** @param {Record<string, string>} [book] */
  function paint(book = {}) {
    count.textContent = t('{n} of 12 stickers', { n: stamps.filter(st => book[st.id]).length });
    for (const { id, chip, stamp, card, title, world, here } of stamps) {
      const match = book[id];
      chip.classList.toggle('earned', !!match);
      card.classList.toggle('earned', !!match);
      world.classList.toggle('soft', !match);
      world.textContent = match ? '✓ ' + t('Sticker earned by world {id}.', { id: match }) : t('No sticker yet.');
      stamp.setAttribute('aria-label', [title, here ? t('Pip is here') : '', world.textContent].filter(Boolean).join(' · '));
    }
  }
  return { track, grid, count, paint };
}
