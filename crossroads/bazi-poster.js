// The Journey of Life as one sheet of paper: the years ahead with their element, a theme, a game and lines to write on.
// It is made from the roadmap alone. No birth date, time, place or pillar of the reader is handed to it, so none can be on it.
import { COLOUR, ELEMENT_NAME, animalFor, picture, pillarWords, plain } from './bazi-art.js';
import { branchOf } from './bazi-signs.js';
import { pip } from './film-art.js';
import { make } from './tour-kit.js';
import { ELEMENT_ART } from './zodiac-wheel.js';

/** @typedef {{ year: string, pillar: import('./bazi-signs.js').Pillar, themes: string[], game: { name: string, picture: string } | null }} Row */
export const MOST_YEARS = 12;

/** @param {readonly Row[]} years @param {{ signs: boolean, look: 'chinese' | 'vietnamese' | 'signs' }} how signs: show each year's two characters and its animal
 * @param {(name: string) => HTMLElement} art the small picture of a game @returns {HTMLElement} */
export function poster(years, { signs, look }, art) {
  const sheet = make('article', 'bz-poster'), head = make('header'), face = make('span', 'bz-poster-pip'), words = make('div'), owner = make('p', 'bz-poster-who'), list = make('ol'), notes = make('div', 'bz-poster-notes');
  const shown = years.slice(0, MOST_YEARS);
  face.innerHTML = `<svg viewBox="-38 -60 76 100" aria-hidden="true">${pip(2.5)}</svg>`;
  owner.append(make('span', '', 'This roadmap belongs to'), make('i'));
  words.append(make('h3', '', 'The Journey of Life'), owner);
  head.append(face, words);
  for (const { year, pillar, themes, game } of shown) {
    const one = make('li'), title = make('b'), under = make('span', 'bz-poster-theme');
    one.style.setProperty('--bz', COLOUR[pillar.element]);
    title.append(plain('span', year), ' ', picture(ELEMENT_ART[pillar.element]), ' ', make('span', 'pp-element', ELEMENT_NAME[pillar.element]));
    themes.forEach((theme, i) => { if (i) under.append(' · '); under.append(make('span', '', theme)); });
    one.append(title, under);
    if (signs) {
      const sign = make('span', 'bz-poster-sign');
      sign.append(...(look === 'signs' ? [] : [picture(animalFor(branchOf(pillar.branch).index, pillar.animal, look)[0]), ' ']), plain('span', pillar.stem + pillar.branch), ' ', pillarWords(pillar, look));
      one.append(sign);
    }
    if (game) { const play = make('span', 'bz-poster-game'); play.append(art(game.picture), make('span', '', game.name)); one.append(play); }
    one.append(make('i', 'bz-poster-line'));
    list.append(one);
  }
  notes.append(make('b', '', 'Room for notes'), ...Array.from({ length: 16 }, () => make('i', 'bz-poster-line')));
  sheet.append(head, list, notes, make('p', 'bz-poster-foot', 'These are ideas for play. Take what you like.'));
  return sheet;
}
