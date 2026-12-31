// The Year of the Goat comes to Mars on the Lunar New Year, 6 February 2027: a string of lanterns hangs over Pip's house
// until the Lantern Festival on 20 February, and a lantern opens a short scene where the horse says goodbye and hands its
// light to the goat. It opens only when it is tapped, asks nothing, keeps nothing and sends nothing. Whoever missed it, or
// wants to see it early, opens malign.io/#year-of-the-goat. The garden greets the goat on the same days (playground/kids.js).
import { pip } from './film-art.js';
import { today } from './season.js';
import { STAR_ANIMALS } from './star-animal.js';
import { cheer, make } from './tour-kit.js';

export const FROM = '2027-02-06', UNTIL = '2027-02-20', ADDRESS = '#year-of-the-goat';
/** @param {string} day YYYY-MM-DD, by the visitor's own clock */
export const isGoatTime = (day) => day >= FROM && day <= UNTIL;

const lantern = (/** @type {number} */ x, /** @type {number} */ y, size = 1, colour = '#E5383B') => `<g transform="translate(${x} ${y})"><g class="gy-swing"><path d="M0 0V${9 * size}" stroke="#FFCE63" stroke-width="2"/><g transform="translate(0 ${8 * size}) scale(${size})">
  <path fill="#FFCE63" d="M-7 0H7V4H-7ZM-7 26H7V30H-7Z"/><path fill="${colour}" d="M-9 4H9L14 9V21L9 26H-9L-14 21V9Z"/><path fill="#FF9A5C" opacity=".75" d="M-4 4H4V26H-4Z"/><path stroke="#FFCE63" stroke-width="2" d="M-4 30V38M0 30V41M4 30V38"/></g></g></g>`;
const STRING = `<svg viewBox="0 0 390 84" aria-hidden="true" fill="none"><path stroke="#FFCE63" stroke-width="2" d="M0 6Q65 34 130 14T260 14T390 6"/>${lantern(34, 17)}${lantern(96, 21, .8, '#F0592A')}${lantern(162, 9)}${lantern(228, 8, .8, '#F0592A')}${lantern(292, 18)}${lantern(354, 12, .8, '#F0592A')}</svg>`;
/** @param {number} animal its place in the passport's order @param {string} colour */
const beast = (animal, colour) => `<svg viewBox="0 0 80 70" aria-hidden="true">${STAR_ANIMALS[animal].flatMap((row, y) => [...row].map((cell, x) => cell === '#' ? `<rect x="${x * 10 + .5}" y="${y * 10 + .5}" width="9" height="9" rx="1.5" fill="${colour}"/>` : '')).join('')}</svg>`;
const LIGHT = `<svg class="gy-light" viewBox="-16 0 32 50" aria-hidden="true" fill="none">${lantern(0, 0)}</svg>`;

/** The scene, as a dialog over the page. @param {HTMLElement} box @returns {HTMLDialogElement} */
export function goatScene(box) {
  const dialog = /** @type {HTMLDialogElement} */ (make('dialog', 'gy-scene')), title = make('h2', '', 'The Year of the Goat'), stage = make('div', 'gy-stage'), said = make('p', 'gy-said'), go = make('button', 'gy-go', 'Say goodbye to the horse'), close = make('button', 'gy-close', 'Close');
  title.id = 'gy-title';
  title.tabIndex = -1;
  dialog.setAttribute('aria-labelledby', title.id);
  stage.innerHTML = `<div class="gy-string">${STRING}</div><div class="gy-horse">${beast(6, '#F0803C')}${LIGHT}</div><div class="gy-goat">${beast(7, '#FFF6E6')}${LIGHT}</div><svg class="gy-pip" viewBox="-38 -60 76 100" aria-hidden="true">${pip(2.5)}</svg>`;
  said.setAttribute('role', 'status');
  const who = make('b'), words = make('span');
  said.append(who, ' ', words);
  const speak = (/** @type {string} */ name, /** @type {string} */ line) => { who.textContent = name; words.textContent = line; };
  speak('Horse', 'What a fast year that was! Thank you for riding with me. Now I will rest for a while.');
  let part = 0;
  go.addEventListener('click', () => {
    part++;
    if (part === 1) { stage.classList.add('gy-gone'); speak('Horse', 'Goat, my light is yours. Take good care of our friends.'); go.textContent = 'Welcome the goat'; return; }
    if (part === 2) { stage.classList.add('gy-here'); speak('Goat', 'Hello! I walk slowly, and nobody is left behind. Shall we make something beautiful together?'); go.textContent = 'Happy New Year!'; cheer(); return; }
    dialog.close();
  });
  close.addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => dialog.remove(), { once: true });
  dialog.append(close, title, stage, said, go, make('p', 'gy-small', 'The Lunar New Year is on 6 February 2027.'));
  box.append(dialog);
  dialog.showModal();
  title.focus({ preventScroll: true });
  return dialog;
}

if (typeof document !== 'undefined') {
  const stage = document.getElementById('stage');
  if (stage && isGoatTime(today())) {
    const string = make('div', 'gy-string gy-sky'), door = make('button', 'gy-door');
    string.innerHTML = STRING;
    door.innerHTML = LIGHT;
    door.append(make('span', '', 'The Year of the Goat'));
    door.addEventListener('click', () => { goatScene(document.body); });
    stage.append(string, door);
  }
  const arrive = () => {
    if (location.hash !== ADDRESS || document.querySelector('.gy-scene')) return;
    history.replaceState(history.state, '', location.pathname + location.search);
    goatScene(document.body);
  };
  addEventListener('hashchange', arrive);
  arrive();
}
