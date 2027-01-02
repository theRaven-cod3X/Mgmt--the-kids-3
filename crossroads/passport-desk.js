// Passport control on Earth. After the landing Pip shows his own passport together with the pilot's, both get their
// stamp, and a grown-up is asked how the passport is to be kept: on this device, partly shared or public. That answer is
// a wish kept with the passport; nothing is sent, because the visitors' board is not open. Kids and teenagers are told
// that theirs stays here and see no other way. The same two passports open the making of one (passport-steps.js).
import { BOARD_OPEN, SHARES, isYoung, nameWords } from './passport-core.js';
import { keptPassport, shareKept } from './passport-store.js';
import { ANIMAL_ART, journeyWay } from './passport-badges.js';
import { pip } from './film-art.js';
import { buzz, cheer, make } from './tour-kit.js';

export const ANIMAL_NAMES = Object.freeze(['Rat', 'Ox', 'Tiger', 'Rabbit', 'Dragon', 'Snake', 'Horse', 'Goat', 'Monkey', 'Rooster', 'Dog', 'Pig']);
/** The three ways to keep a passport, as cards. @type {Record<import('./passport-core.js').Share, [string, string, string]>} */
const WAYS = {
  device: ['🔒', 'Only on this device', 'Nobody else sees it.'],
  partly: ['🎭', 'Partly shared', 'A visitor number with your animal and stamps. No name.'],
  public: ['🌍', 'Public', 'A username you choose, with your animal and stamps.'],
};

/** @param {HTMLElement} face @param {HTMLElement} called @param {HTMLElement[]} lines */
function booklet(face, called, ...lines) {
  const card = make('div', 'pass-booklet'), words = make('div'), mark = make('span', 'pass-landed', '🌍');
  face.setAttribute('aria-hidden', 'true');
  mark.setAttribute('aria-hidden', 'true');
  words.append(called, ...lines);
  card.append(face, words, mark);
  return card;
}
/** Pip's own passport. He was born on 1 January 2027, before Chinese New Year, so he is a Fire Horse. */
export function pipPassport() {
  const face = make('span', 'pass-face'), called = make('b', '', 'Pip'), sign = make('small');
  face.innerHTML = `<svg viewBox="-38 -60 76 100">${pip(2.5)}</svg>`;
  called.translate = false;
  sign.append(make('span', '', 'Fire'), ' ', make('span', '', 'Horse'), ' 🐎');
  return booklet(face, called, sign, make('small', '', 'Pip’s birthday is 1 January 2027.'));
}
/** The pilot's passport as others may see it: without the element, which with the animal tells the birth year.
 * @param {import('./passport-core.js').Passport} passport */
export function pilotPassport(passport) {
  const called = make('b', '', nameWords(passport.name));
  called.translate = false;
  return booklet(make('span', 'pass-face', passport.animal === null ? '🛸' : ANIMAL_ART[passport.animal]), called, ...(passport.animal === null ? [] : [make('small', '', ANIMAL_NAMES[passport.animal])]));
}

/** The three cards, for a grown-up's kept passport; the kept answer is the one picked. Nothing for the young.
 * @param {import('./passport-core.js').Passport} passport @returns {HTMLElement[]} */
export function shareCards(passport) {
  if (isYoung(passport.age)) return [];
  const row = make('div', 'pass-cards pass-ways');
  row.setAttribute('role', 'group');
  row.setAttribute('aria-label', 'How shall I keep your passport?');
  for (const share of SHARES) {
    const [icon, word, line] = WAYS[share], one = make('button'), sign = make('span', 'pass-icon', icon);
    sign.setAttribute('aria-hidden', 'true');
    one.append(sign, make('span', '', word), make('small', '', line));
    one.setAttribute('aria-pressed', String(share === passport.share));
    one.addEventListener('click', () => {
      if (!shareKept(share)) return;
      passport.share = share;
      for (const other of row.children) other.setAttribute('aria-pressed', String(other === one));
    });
    row.append(one);
  }
  return [row, make('p', 'pass-note', BOARD_OPEN ? 'Choose what your card shows. On our page for grown-ups you sign in, pick a username or stay anonymous, and publish. You can delete your card there at any time.' : 'Nothing is shared yet: the board is not open. I will ask you again before anything is sent.')];
}

/** The desk itself, without its heading. @param {import('./passport-core.js').Passport} passport @param {boolean} saved
 * false when the browser could not keep it: the kept passport is then another pilot's and is neither shown nor changed
 * @param {() => void} done @param {boolean} [offer] after the stamp Pip offers the Journey of Life too */
export function passportDesk(passport, saved, done, offer = false) {
  const desk = make('div', 'pass-desk'), pair = make('div', 'pass-pair'), said = make('p', 'pass-hello', '“Hello, Earth! This is my passport, and this is my friend’s.”'), go = make('button', 'pass-go', 'Stamp my passport');
  const kept = saved ? keptPassport()?.passport : null, ways = kept ? shareCards(kept) : [];
  pair.append(pipPassport(), pilotPassport(passport));
  let stamped = false;
  go.addEventListener('click', () => {
    if (stamped) { done(); return; }
    stamped = true;
    pair.classList.add('stamped');
    said.textContent = 'Welcome to Earth!';
    go.textContent = 'Go on';
    if (offer) go.after(make('p', 'pass-hello', 'Would you like to see the Journey of Life now? You can also do it later.'), journeyWay('pass-journey'));
    cheer();
    buzz([30, 40, 60]);
  });
  said.setAttribute('role', 'status');
  desk.append(said, pair, ...(ways.length ? [make('h3', '', 'How shall I keep your passport?'), ...ways] : [make('p', 'pass-note', kept ? 'It is kept in this browser only.' : 'This browser would not keep it, so it lasts until you close this page.')]), go);
  return desk;
}

/** The desk as a whole screen over the landing (arcade.js). It closes when the flight does; closed early, the passport
 * stays as it is: on this device. @param {HTMLElement} box @param {import('./passport-core.js').Passport} passport @param {AbortSignal} signal */
export function openDesk(box, passport, signal) {
  const dialog = /** @type {HTMLDialogElement} */ (make('dialog', 'tour-sheet passport pass-control')), head = make('header'), title = make('h2', '', 'Passport control on Earth'), close = make('button', 'tour-btn tour-close', 'Close');
  title.id = 'pass-control-title';
  title.tabIndex = -1;
  dialog.setAttribute('aria-labelledby', title.id);
  dialog.dataset.place = 'mars';
  close.addEventListener('click', () => dialog.close());
  head.append(title, close);
  dialog.append(head, passportDesk(passport, true, () => dialog.close(), true));
  // Escape closes the desk and not the flight behind it.
  dialog.addEventListener('cancel', (event) => event.stopPropagation());
  dialog.addEventListener('close', () => { dialog.remove(); document.getElementById('home-title')?.focus({ preventScroll: true }); }, { once: true });
  signal.addEventListener('abort', () => dialog.close(), { once: true });
  box.append(dialog);
  dialog.showModal();
  title.focus({ preventScroll: true });
}
