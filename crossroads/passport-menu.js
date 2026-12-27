// The passport button in the bar at the top (shell.js) opens this: the pilot's made-up name, animal and age group,
// every stamp there is to earn with the earned ones in colour, and the way to the passport page. It reads the passport
// kept on this device and sends nothing. Without a passport it says so and offers to make one.
import { nameWords } from './passport-core.js';
import { keptAge, keptPassport } from './passport-store.js';
import { ANIMAL_ART, STAMP_ART, stampsFor } from './passport-badges.js';

const ANIMAL = ['Rat', 'Ox', 'Tiger', 'Rabbit', 'Dragon', 'Snake', 'Horse', 'Goat', 'Monkey', 'Rooster', 'Dog', 'Pig'];
const ELEMENT = { wood: 'Wood', fire: 'Fire', earth: 'Earth', metal: 'Metal', water: 'Water' };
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
    sign.setAttribute('aria-hidden', 'true');
    called.translate = false;
    if (passport.animal !== null && passport.element) line.append(make('span', '', ELEMENT[passport.element]), ' ', make('span', '', ANIMAL[passport.animal]), ' · ');
    line.append(make('span', '', AGE[passport.age]));
    words.append(called, line);
    card.append(sign, words);
    const list = stampsFor(passport.age), got = list.filter((stamp) => passport.stamps.includes(stamp)), tally = make('p', 'vn-pp-tally', `${got.length} / ${list.length}`), row = make('ul', 'vn-pp-stamps');
    tally.translate = false;
    tally.dir = 'ltr';
    for (const stamp of list) {
      const [icon, word] = STAMP_ART[stamp], one = make('li', passport.stamps.includes(stamp) ? 'got' : ''), mark = make('span', '', icon);
      mark.setAttribute('aria-hidden', 'true');
      one.append(mark, make('span', '', word));
      row.append(one);
    }
    const open = make('a', 'vn-pp-go', 'Open my passport');
    open.href = 'passport.html';
    dialog.append(card, tally, row, open);
  } else {
    const age = keptAge(), make1 = make('a', 'vn-pp-go', 'Make a passport');
    make1.href = 'passport.html';
    dialog.append(make('p', 'vn-pp-none', 'You can play everything without a passport.'), ...(age ? [make('p', 'vn-pp-none', AGE[age])] : []), make1);
  }
  close.addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', (event) => { if (event.target === dialog) dialog.close(); });
  dialog.addEventListener('close', () => { dialog.remove(); button.focus(); }, { once: true });
  document.body.append(dialog);
  dialog.showModal();
  title.tabIndex = -1;
  title.focus();
}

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
