// The passport button in the bar at the top (shell.js) opens this: the pilot's made-up name, animal and age group,
// every stamp there is to earn with the earned ones in colour, and the way to the passport page. It reads the passport
// kept on this device and sends nothing. Without a passport it says so and offers to make one.
import { nameWords, opens, spokeAnother } from './passport-core.js';
import { MOST_PILOTS, metKept, flyAs, keepAge, keptAge, keptPassport, keptPilots, lockToYoungest } from './passport-store.js';
import { ANIMAL_ART, earn, hideStar, isStamp, lanternBoard, stampBook } from './passport-badges.js';
import { carryHome } from './passport-trip.js';
import './offline.js';

const ANIMAL = ['Rat', 'Ox', 'Tiger', 'Rabbit', 'Dragon', 'Snake', 'Horse', 'Goat', 'Monkey', 'Rooster', 'Dog', 'Pig'];
const AGE = { kids: 'Kids', teens: 'Teenagers', youngadults: 'Young adults', adults: 'Adults' };

/** @template {keyof HTMLElementTagNameMap} K @param {K} tag @param {string} [cls] @param {string} [text] @returns {HTMLElementTagNameMap[K]} */
function make(tag, cls = '', text = '') {
  const one = document.createElement(tag);
  if (cls) one.className = cls;
  if (text) one.textContent = text;
  return one;
}

/** The picture for the button: the pilot's animal, a saucer for a passport without one, a blank pass otherwise. */
export function avatar() {
  const kept = keptPassport();
  return !kept ? '🪪' : kept.passport.animal === null ? '🛸' : ANIMAL_ART[kept.passport.animal];
}

/** The family's other pilots on this device. Each takes the seat with their own PIN; the page then starts again as theirs.
 * A grown-up who is done can lock the device, which then flies as its youngest pilot again. @returns {HTMLElement[]} */
function crew() {
  const { pilots, flying } = keptPilots(), box = make('section', 'vn-pp-crew'), list = make('ul', 'vn-pp-pilots'), tools = make('p', 'vn-pp-tools');
  box.append(make('h3', '', 'Who’s flying?'), list, tools);
  pilots.forEach((kept, pilot) => {
    if (pilot === flying) return;
    const one = make('button'), face = make('span', '', kept.passport.animal === null ? '🛸' : ANIMAL_ART[kept.passport.animal]), called = make('b', '', nameWords(kept.passport.name));
    one.type = 'button';
    face.setAttribute('aria-hidden', 'true');
    called.translate = false;
    one.append(face, called);
    one.addEventListener('click', () => {
      const label = make('label', '', 'PIN'), pin = make('input'), go = make('button', 'vn-pp-go', 'Open my passport'), said = make('p', 'vn-pp-said'), who = make('p', 'vn-pp-who');
      Object.assign(pin, { type: 'password', inputMode: 'numeric', maxLength: 4, autocomplete: 'off' });
      go.type = 'button';
      said.setAttribute('role', 'alert');
      who.append(face.cloneNode(true), called.cloneNode(true));
      label.append(pin);
      const enter = async () => {
        if (!await opens(pin.value, kept)) { said.textContent = 'That PIN does not open this passport.'; pin.value = ''; pin.focus(); return; }
        pin.value = '';
        flyAs(pilot);
        keepAge(kept.passport.age, { unlocked: true });
        location.reload();
      };
      go.addEventListener('click', () => void enter());
      pin.addEventListener('keydown', (event) => { if (event.key === 'Enter') void enter(); });
      box.replaceChildren(who, label, said, go);
      pin.focus();
    });
    const item = make('li');
    item.append(one);
    list.append(item);
  });
  if (pilots.length < MOST_PILOTS) { const add = make('a', '', 'Make a passport'); add.href = 'passport.html#new'; tools.append(add); }
  if (pilots.length > 1) { const home = make('a', '', 'Our home print'); home.href = 'passport.html#home'; tools.append(home); }
  const ages = ['kids', 'teens', 'youngadults', 'adults'], youngest = Math.min(...pilots.map((kept) => ages.indexOf(kept.passport.age)));
  if (pilots.length > 1 && ages.indexOf(keptAge() || 'kids') > youngest) {
    const lock = make('button', '', 'Lock');
    lock.type = 'button';
    lock.addEventListener('click', () => { lockToYoungest(); location.reload(); });
    tools.append(lock);
  }
  return [box];
}

/** @param {HTMLElement} button the button that opened it, which takes the focus back */
export function openPassportMenu(button) {
  const kept = keptPassport(), dialog = make('dialog', 'vn-language-dialog vn-passport-dialog'), head = make('div', 'vn-view-head'), title = make('h2', 'vn-view-title', 'Your passport'), close = make('button', 'vn-view-close', '✕');
  title.id = 'vn-passport-title';
  dialog.setAttribute('aria-labelledby', title.id);
  Object.assign(close, { type: 'button', ariaLabel: 'Close' });
  head.append(title, close);
  dialog.append(head);
  if (kept) {
    const { passport } = kept, card = make('div', 'vn-pp-card'), sign = make('span', 'vn-pp-animal', avatar()), words = make('div'), called = make('b', '', nameWords(passport.name)), line = make('small');
    card.dataset.cover = passport.cover;
    sign.setAttribute('aria-hidden', 'true');
    called.translate = false;
    // The element stays behind the PIN, on the passport page: together with the animal it tells the birth year.
    if (passport.animal !== null) line.append(make('span', '', ANIMAL[passport.animal]), ' · ');
    line.append(make('span', '', AGE[passport.age]));
    words.append(called, line);
    card.append(sign, words);
    const open = make('a', 'vn-pp-go', 'Open my passport');
    open.href = 'passport.html';
    dialog.append(card, lanternBoard(passport), ...stampBook(passport), open, ...crew());
  } else {
    const age = keptAge(), make1 = make('a', 'vn-pp-go', 'Make a passport');
    make1.href = 'passport.html';
    dialog.append(make('p', 'vn-pp-none', 'You can play everything without a passport.'), ...(age ? [make('p', 'vn-pp-none', AGE[age])] : []), make1);
  }
  close.addEventListener('click', () => dialog.close());
  // A tap beside it closes it, and so does a stamp's link: its game may be on this very page.
  dialog.addEventListener('click', (event) => { if (event.target === dialog || (event.target instanceof Element && event.target.closest('a'))) dialog.close(); });
  dialog.addEventListener('close', () => { dialog.remove(); button.focus(); }, { once: true });
  document.body.append(dialog);
  dialog.showModal();
  title.tabIndex = -1;
  title.focus();
}

carryHome(); // on malign.me: a link back to Mars takes the changes along
// Take over the bar's passport button, once the shell has drawn it.
const button = /** @type {HTMLAnchorElement | null} */ (document.querySelector('.vn-top .vn-avatar'));
if (button) {
  const face = () => { const mark = button.firstElementChild; if (mark) mark.textContent = avatar(); };
  face();
  button.setAttribute('aria-haspopup', 'dialog');
  button.addEventListener('click', (event) => {
    event.preventDefault();
    document.dispatchEvent(new Event('pip-overlay-open')); // a round on the page can stop itself
    openPassportMenu(button);
  });
  document.addEventListener('pip-passport', () => {
    face();
    button.classList.remove('vn-avatar-hop');
    void button.offsetWidth;
    button.classList.add('vn-avatar-hop');
  });
}

// A game on one of malign.io's own pages says that it was played; the passport, if there is one, gets its stamp.
document.addEventListener('pip-played', (event) => {
  const stamp = /** @type {CustomEvent<unknown>} */ (event).detail;
  if (typeof stamp === 'string' && isStamp(stamp)) earn(stamp);
});
// The music page already says when a tune starts (music.js): that is its game.
document.addEventListener('pip-tune-start', () => { if (location.pathname.endsWith('/music.html')) earn('music'); });
// A pilot who flies in another language than the one their passport was made in is a word traveller.
{ const kept = keptPassport(); if (kept && spokeAnother(kept.passport, document.documentElement.lang || 'en')) earn('words'); }
// One small star hides on some pages for a pilot to find (passport-badges.js).
hideStar(location.pathname);
document.addEventListener('pip-passport', (event) => { if (/** @type {CustomEvent<unknown>} */ (event).detail === 'made') hideStar(location.pathname); });
// The zodiac game says which animal a made-up date gave: it goes into the passport's sticker album.
document.addEventListener('pip-met', (event) => {
  const animal = /** @type {CustomEvent<unknown>} */ (event).detail;
  if (typeof animal === 'number' && Number.isInteger(animal) && animal >= 0 && animal < 12 && metKept(animal)) document.dispatchEvent(new CustomEvent('pip-passport', { detail: 'sticker' }));
});
