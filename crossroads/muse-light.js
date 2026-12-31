// "Who left this light?" on the muses' page (muses.html): the picture of one muse comes alive a few squares at a time, and the
// visitor picks whose it is. There is no clock and no score: a wrong name only brings more light. Everything is read from the
// cards below the game, so the list, the names and the pictures are the ones of muses.js. Nothing is kept or sent.
// It is a script of its own, and its part of the page stays hidden without it: the page works on a server with an older list.
import { calm, make } from './tour-kit.js';

/** The share of the picture that shows at the start, and that every request adds. */
export const STEP = .15;
/** How many squares of a picture show after some requests for light. @param {number} all @param {number} asked */
export const shining = (all, asked) => Math.min(all, Math.ceil(all * STEP * (asked + 1)));
/** A shuffled copy. @template T @param {readonly T[]} list @param {() => number} [random] @returns {T[]} */
export function mixed(list, random = Math.random) {
  const all = [...list];
  for (let i = all.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [all[i], all[j]] = [all[j], all[i]]; }
  return all;
}

if (typeof document !== 'undefined' && document.getElementById('light')) {
  const box = /** @type {HTMLElement} */ (document.getElementById('light')), cards = /** @type {HTMLAnchorElement[]} */ ([...document.querySelectorAll('.h-grid .h-card')]);
  const stage = make('div', 'h-light'), names = make('div', 'h-names'), said = make('p', 'h-said'), clue = make('p', 'h-clue'), acts = make('div', 'h-acts');
  const more = make('button', '', 'More light'), hint = make('button', '', 'Give me a clue'), again = make('button', '', 'Another light'), way = /** @type {HTMLAnchorElement} */ (make('a', 'go', 'Open this muse’s page'));
  /** @param {Element} card @param {string} part */
  const words = (card, part) => card.querySelector(part)?.textContent || '';
  let last = -1, asked = 0;
  /** @type {SVGElement[]} */
  let squares = [];
  said.setAttribute('role', 'status');

  function light() {
    const on = shining(squares.length, asked);
    squares.forEach((square, i) => square.classList.toggle('dark', i >= on));
    more.toggleAttribute('hidden', on >= squares.length || !way.hidden);
  }
  function round() {
    const free = cards.map((_, i) => i).filter((i) => i !== last), at = mixed(free)[0], card = cards[at];
    const picture = /** @type {SVGElement} */ (/** @type {Element} */ (card.querySelector('svg')).cloneNode(true));
    last = at;
    asked = 0;
    picture.setAttribute('class', 'h-art' + (calm.matches ? '' : ' h-glow'));
    squares = mixed(/** @type {SVGElement[]} */ ([...picture.children]));
    stage.replaceChildren(picture);
    said.textContent = '';
    clue.textContent = words(card, 'small');
    clue.hidden = way.hidden = again.hidden = true;
    hint.hidden = false;
    names.replaceChildren(...mixed([at, ...mixed(cards.map((_, i) => i).filter((i) => i !== at)).slice(0, 3)]).map((i) => {
      const name = /** @type {HTMLButtonElement} */ (make('button', '', words(cards[i], 'b')));
      name.addEventListener('click', () => {
        if (i !== at) { name.disabled = true; asked++; light(); said.textContent = 'Not this one. Here is a little more light.'; return; }
        for (const other of /** @type {HTMLButtonElement[]} */ ([...names.children])) { other.disabled = true; other.classList.toggle('yes', other === name); }
        said.replaceChildren(make('span', '', 'You found it! This light belongs to:'), ' ', make('b', '', words(card, 'b')));
        way.href = card.href;
        way.hidden = again.hidden = false;
        hint.hidden = true;
        asked = squares.length;
        light();
        way.focus({ preventScroll: true });
      });
      return name;
    }));
    light();
  }
  more.addEventListener('click', () => { asked++; light(); if (more.hidden) /** @type {HTMLElement | null} */ (names.querySelector('button:enabled'))?.focus(); });
  hint.addEventListener('click', () => { clue.hidden = false; hint.hidden = true; more.focus(); });
  again.addEventListener('click', () => { round(); /** @type {HTMLElement} */ (names.firstElementChild).focus({ preventScroll: true }); });
  clue.setAttribute('role', 'status');
  acts.append(more, hint, way, again);
  box.append(stage, clue, names, said, acts);
  if (cards.length > 3) { round(); box.hidden = false; }
}
