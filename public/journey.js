// The non-interactive trail under a story or question. The nearby chapter
// count conveys the same position in words. No progress is stored here.
import { el } from './elements.js';
import { pipFace } from './scenes.js';

/** @param {'film'|'signup'} kind @param {number} count @param {number} [start] */
export function journey(kind, count, start = 0) {
  const film = kind === 'film';
  const stops = Array.from({ length: count }, () => el('span', { class: film ? 'film-step' : '' }));
  const marker = el('i', { class: 'journey-pip', html: pipFace('', '#fffaf1') });
  const element = el('div', { class: 'journey ' + (film ? 'film-steps' : 'step-track'), 'aria-hidden': 'true' },
    [...stops, marker]);
  let current = start;

  /** @param {number} index @param {boolean} [playing] */
  function show(index, playing = false) {
    current = index;
    marker.style.insetInlineStart = (index + .5) / count * 100 + '%';
    stops.forEach((stop, i) => {
      stop.classList.toggle('done', i < index);
      stop.classList.toggle('now', i === index);
      if (film) stop.style.setProperty('--played', i < index || (!playing && i === index) ? '1' : '0');
    });
  }

  /** @param {number} fraction */
  function play(fraction) {
    stops[current].style.setProperty('--played', String(Math.min(fraction, 1)));
  }
  show(start);
  return { element, show, play };
}
