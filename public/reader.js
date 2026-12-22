// The little book's presentation. Its copy and chapter order live in book.js.
// This reader accepts navigation callbacks. It never writes history itself.
import { el } from './elements.js';
import { BOOK } from './book.js';
import { MILESTONE, SITES } from './config.js';
import { plain, t } from './speak.js';
import { icon, roadmapLink } from './stage.js';

/** @param {import('./book.js').BookPage} page @param {boolean} large */
function chapterBody(page, large) {
  if (page.road) {
    const stops = page.road.map(m => el('li', {
      class: 'road-step road-' + m.key + (m.key === MILESTONE ? ' now' : ''),
    }, [
      el('span', { class: 'road-mark', 'aria-hidden': 'true', text: m.mark }),
      el('div', {}, [
        el('h2', { text: plain(m.name) }), el('p', { class: 'when', text: plain(m.when) }),
        el('p', { text: plain(m.text) }), m.key === MILESTONE ? el('span', { class: 'here', text: plain('You are here') }) : null,
      ]),
    ]));
    stops.push(el('li', { class: 'road-journey' }, [roadmapLink(), el('a', {
      href: SITES.crossroads + '/roadmap.html#view-' + (large ? 'seniors' : 'adults'), rel: 'noreferrer',
      text: plain('Pip’s journey: the twelve stations of the roadmap, one for each animal of the zodiac'),
    })]));
    return el('ol', { class: 'road' }, stops);
  }
  if (page.guide) return el('div', { class: 'book-guide' }, [
    el('p', { class: 'book-intro', text: plain(page.intro) }),
    el('dl', {}, page.guide.map(x => el('div', { class: 'guide-item' }, [
      el('dt', {}, [el('span', { class: 'guide-icon', 'aria-hidden': 'true', text: x.icon }), el('span', { text: plain(x.name) })]),
      el('dd', { text: plain(x.text) }),
    ]))),
  ]);
  if (page.list) return el('ol', { class: 'book-list' }, page.list.map(x => el('li', { text: plain(x) })));
  return el('div', { class: 'book-lines' }, page.lines.map(x => el('p', { text: plain(x) })));
}

/** @param {number} index @param {(to:number) => void} move @param {boolean} large */
export function reader(index, move, large) {
  const page = BOOK[index];
  const contents = el('details', { class: 'book-index' }, [
    el('summary', {}, [
      el('span', { class: 'book-label' }, [el('span', { html: icon('book'), 'aria-hidden': 'true' }), t('The little book')]),
      el('span', { class: 'book-count' }, [t('Pages') + ' ', el('bdi', { dir: 'ltr', text: `${index + 1} / ${BOOK.length}` })]),
    ]),
    el('nav', { class: 'book-chapters', 'aria-label': t('Pages') }, BOOK.map((chapter, i) =>
      el('button', { type: 'button', class: 'book-chapter', 'aria-current': i === index ? 'page' : null,
        onclick: () => move(i) }, [
        el('span', { class: 'book-number', text: String(i + 1) }),
        el('span', { text: plain(chapter.title) }),
        el('span', { 'aria-hidden': 'true', text: chapter.art }),
      ]))),
  ]);
  contents.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || !contents.hasAttribute('open')) return;
    event.preventDefault();
    event.stopPropagation();
    contents.removeAttribute('open');
    contents.querySelector('summary')?.focus();
  });
  return el('div', { class: 'column reader' }, [
    contents,
    el('article', { class: 'book-page', 'data-chapter': page.id, 'aria-labelledby': 'chapter-title' }, [
      el('header', {}, [
        el('span', { class: 'book-art', 'aria-hidden': 'true', text: page.art }),
        el('h1', { id: 'chapter-title', tabindex: '-1', 'data-first': true, text: plain(page.title) }),
      ]),
      chapterBody(page, large),
    ]),
  ]);
}
