// Pip's passport page (passport.html): one question a screen. The rules are in passport-core.js and the keeping in
// passport-store.js. The birth date lives only in the three boxes on the screen: it is read once, turned into an
// animal, an element and an age group, and the boxes are emptied. Nothing on this page is sent.
import { BOARD_OPEN, boardCard, isYoung, AGE_GROUPS, COVERS, NO_MARK, WEARS, markCells, markOf, addStamp, ledgerRecord, fromBirthDate, lockFor, nameWords, newPassport, opens, suggestNames, validPin } from './passport-core.js';
import { MOST_PILOTS, coverKept, markKept, soundKept, wearKept, lockToYoungest, forget, keepAge, keepPassport, keptAge, keptPassport, keptPilots } from './passport-store.js';

const ANIMALS = [['🐀', 'Rat'], ['🐂', 'Ox'], ['🐅', 'Tiger'], ['🐇', 'Rabbit'], ['🐉', 'Dragon'], ['🐍', 'Snake'], ['🐎', 'Horse'], ['🐐', 'Goat'], ['🐒', 'Monkey'], ['🐓', 'Rooster'], ['🐕', 'Dog'], ['🐖', 'Pig']];
const ELEMENT = { wood: 'Wood', fire: 'Fire', earth: 'Earth', metal: 'Metal', water: 'Water' };
const COVER = { blue: 'Blue', green: 'Green', purple: 'Purple', red: 'Red', orange: 'Orange' };
const WEAR = { none: ['', 'Nothing'], hat: ['🎩', 'Hat'], crown: ['👑', 'Crown'], star: ['⭐', 'Star'], heart: ['❤️', 'Heart'] };
const AGE = { kids: ['Kids', 'Under 13'], teens: ['Teenagers', '13 to 17'], youngadults: ['Young adults', '18 to 24'], adults: ['Adults', '25 and over'] };
import { STAMP_ART, badgeSound, stampBook, treasureMap } from './passport-badges.js';
import { pilotPattern } from './passport-pattern.js';

const root = /** @type {HTMLElement} */ (document.getElementById('passport'));
/** @template {keyof HTMLElementTagNameMap} K @param {K} tag @param {string} [text] @param {string} [cls] @returns {HTMLElementTagNameMap[K]} */
function make(tag, text = '', cls = '') {
  const one = document.createElement(tag);
  if (text) one.textContent = text;
  if (cls) one.className = cls;
  return one;
}
/** @param {string} text @param {() => void} act @param {string} [cls] */
function press(text, act, cls = '') {
  const one = make('button', text, cls);
  one.type = 'button';
  one.addEventListener('click', act);
  return one;
}
/** One screen replaces the last, and the heading takes the focus so a screen reader starts at the question.
 * @param {number} step 0 for a screen outside the four steps @param {string} title @param {(HTMLElement | string)[]} parts */
function show(step, title, ...parts) {
  const heading = make('h2', title), steps = make('ol', '', 'pp-steps');
  heading.tabIndex = -1;
  steps.setAttribute('aria-hidden', 'true');
  for (let i = 1; i <= 4; i++) steps.append(make('li', '', i <= step ? 'done' : ''));
  root.replaceChildren(...(step ? [steps] : []), heading, ...parts.map((part) => typeof part === 'string' ? make('p', part) : part));
  root.hidden = false;
  heading.focus({ preventScroll: true });
}

/** What the visitor has chosen so far. It is gone when the page closes, unless a PIN locks it into a passport.
 * @type {{ age: import('./passport-core.js').AgeGroup | null, animal: number | null, element: import('./passport-core.js').Element | null, name: import('./passport-core.js').Name | null }} */
let draft = { age: null, animal: null, element: null, name: null };

/** @param {import('./passport-core.js').Passport} passport */
function card(passport) {
  const box = make('div', '', 'pp-card'), words = make('div'), stamps = make('div', '', 'pp-book');
  const [icon, animal] = passport.animal === null ? ['🛸', ''] : ANIMALS[passport.animal];
  const sign = make('span', icon, 'animal');
  sign.setAttribute('aria-hidden', 'true');
  words.append(/** @type {HTMLElement} */ (/** @type {unknown} */ (markPicture(passport.mark))), make('b', nameWords(passport.name)));
  const line = make('small');
  if (passport.element) line.append(make('span', ELEMENT[passport.element]), ' ', make('span', animal), ' · ');
  line.append(make('span', AGE[passport.age][0]));
  words.append(line);
  stamps.append(...stampBook(passport));
  if (passport.element) box.dataset.element = passport.element; // the card takes its element's colour; only here, behind the PIN
  box.dataset.cover = passport.cover;
  box.append(sign, words, stamps);
  return box;
}

/** Five covers to choose from. The choice is kept with the passport on this device.
 * @param {import('./passport-core.js').Passport} passport @param {boolean} kept @returns {HTMLElement[]} */
function covers(passport, kept) {
  if (!kept) return [];
  const title = make('h3', 'Choose a cover', 'pp-cover-title'), row = make('div', '', 'pp-covers');
  row.setAttribute('role', 'group');
  row.setAttribute('aria-label', 'Choose a cover');
  for (const cover of COVERS) {
    const one = press('', () => {
      if (!coverKept(cover)) return;
      passport.cover = cover; // "Keep my passport" shows this same passport again
      for (const other of row.children) other.setAttribute('aria-pressed', String(other === one));
      const shown = /** @type {HTMLElement | null} */ (root.querySelector('.pp-card'));
      if (shown) shown.dataset.cover = cover;
      redraw(passport);
      document.dispatchEvent(new CustomEvent('pip-passport', { detail: 'cover' }));
    }, 'pp-cover');
    one.dataset.cover = cover;
    one.setAttribute('aria-label', COVER[cover]);
    one.setAttribute('aria-pressed', String(cover === passport.cover));
    row.append(one);
  }
  return [title, row];
}

/** The pilot's own badge as a small picture of 8 by 8 cells; empty cells are not drawn. @param {string} mark */
function markPicture(mark) {
  const ns = 'http://www.w3.org/2000/svg', picture = document.createElementNS(ns, 'svg'), path = document.createElementNS(ns, 'path');
  picture.setAttribute('class', 'pp-mark');
  picture.setAttribute('viewBox', '0 0 8 8');
  picture.setAttribute('aria-hidden', 'true');
  path.setAttribute('d', markCells(mark).map((on, i) => on ? `M${i % 8} ${Math.floor(i / 8)}h1v1h-1z` : '').join(''));
  picture.append(path);
  picture.toggleAttribute('hidden', mark === NO_MARK);
  return picture;
}

/** Draw your own badge: 64 cells to switch on and off. It is kept with the passport on this device and goes nowhere else.
 * @param {import('./passport-core.js').Passport} passport @param {boolean} kept @returns {HTMLElement[]} */
function drawing(passport, kept) {
  if (!kept) return [];
  const title = make('h3', 'Draw your own badge', 'pp-cover-title'), board = make('div', '', 'pp-draw'), cells = markCells(passport.mark);
  board.setAttribute('role', 'group');
  board.setAttribute('aria-label', 'Draw your own badge');
  const keep = () => {
    const mark = markOf(cells);
    if (!markKept(mark)) return;
    passport.mark = mark;
    root.querySelector('.pp-card .pp-mark')?.replaceWith(markPicture(mark));
    redraw(passport);
  };
  cells.forEach((on, i) => {
    const one = press('', () => { cells[i] = !cells[i]; one.setAttribute('aria-pressed', String(cells[i])); keep(); }, 'pp-cell');
    one.translate = false;
    one.setAttribute('aria-label', `${Math.floor(i / 8) + 1} · ${i % 8 + 1}`);
    one.setAttribute('aria-pressed', String(on));
    board.append(one);
  });
  const clear = press('Clear', () => { cells.fill(false); for (const one of board.children) one.setAttribute('aria-pressed', 'false'); keep(); }, 'plain');
  return [title, board, clear];
}

/** The pattern on the page follows every choice at once. @param {import('./passport-core.js').Passport} passport @param {boolean} [grow] */
function redraw(passport, grow = false) {
  root.querySelector('.pp-pattern')?.replaceWith(pilotPattern(passport, { grow }));
}

/** The pilot's own pattern, drawn from their choices alone (passport-pattern.js). Nothing new is kept for it.
 * @param {import('./passport-core.js').Passport} passport @returns {HTMLElement[]} */
function pattern(passport) {
  return [make('h3', 'Your pattern', 'pp-cover-title'),
    make('p', 'This picture grows from what you choose, draw and collect here. It is not your real fingerprint and reads nothing from your device.'),
    /** @type {HTMLElement} */ (/** @type {unknown} */ (pilotPattern(passport))), press('Watch it grow', () => redraw(passport, true), 'plain')];
}

/** The sticker album: the twelve animals. A pilot's own animal is in it from the start; the others come from the
 * zodiac game on the journey page, which leads there while any is missing. @param {import('./passport-core.js').Passport} passport @returns {HTMLElement[]} */
function album(passport) {
  const title = make('h3', 'Sticker album', 'pp-cover-title'), list = make('ul', '', 'pp-album');
  ANIMALS.forEach(([icon, name], animal) => {
    const got = animal === passport.animal || passport.met.includes(animal), one = make('li', '', got ? 'got' : ''), sign = make('span', icon);
    sign.setAttribute('aria-hidden', 'true');
    one.append(sign, make('span', name));
    list.append(one);
  });
  const way = make('a', 'Pip’s zodiac game', 'pp-album-way');
  way.href = 'roadmap.html#zodiac';
  return ANIMALS.every((_, animal) => animal === passport.animal || passport.met.includes(animal)) ? [title, list] : [title, list, way];
}

/** Pip's short story of each animal in the old race across the river, Rat to Pig. The owner approved every line (27 Dec 2026). */
const STORY = [
  'The Rat rode across on the Ox and jumped off first. I like a clever shortcut.',
  'The Ox carried a friend across and still came second. Steady gets far.',
  'The Tiger swam against the river and came out roaring. Brave and wet.',
  'The Rabbit hopped over on stones and a floating log. I like a plan with hops in it.',
  'The Dragon could fly, but stopped to bring rain to a village. That is a good reason to be late.',
  'The Snake hid by the Horse’s hoof and surprised everyone. Quiet ones notice a lot.',
  'The Horse galloped the whole way and got a small fright at the end. Even fast friends jump sometimes.',
  'The Goat shared a raft with the Monkey and the Rooster. Three friends, one raft, no arguing.',
  'The Monkey cleared the weeds so the raft could move. Busy hands, good crew.',
  'The Rooster found the raft in the first place. Good eyes start good trips.',
  'The Dog was the best swimmer and stopped to play in the water. I would have too.',
  'The Pig stopped for a snack and a nap and still arrived. There is always room for the last one.',
];

/** Pip tells how the pilot's animal crossed the river. It is about the animal, and says so first.
 * @param {import('./passport-core.js').Passport} passport @returns {HTMLElement[]} */
function story(passport) {
  if (passport.animal === null) return [];
  const box = make('div', '', 'pp-story'), sign = make('span', ANIMALS[passport.animal][0]);
  sign.setAttribute('aria-hidden', 'true');
  box.append(sign, make('p', 'This is an old story about a race across a river. It is about the animals, not about you.', 'note'), make('p', STORY[passport.animal]));
  return [box];
}

/** What the star animal beside Pip on Mars wears. Only a pilot with an animal is asked.
 * @param {import('./passport-core.js').Passport} passport @param {boolean} kept @returns {HTMLElement[]} */
function wears(passport, kept) {
  if (!kept || passport.animal === null) return [];
  const title = make('h3', 'Dress your animal', 'pp-cover-title'), row = make('div', '', 'pp-wears');
  row.setAttribute('role', 'group');
  row.setAttribute('aria-label', 'Dress your animal');
  for (const wear of WEARS) {
    const [icon, word] = WEAR[wear], one = press('', () => {
      if (!wearKept(wear)) return;
      passport.wear = wear;
      redraw(passport);
      for (const other of row.children) other.setAttribute('aria-pressed', String(other === one));
      document.dispatchEvent(new CustomEvent('pip-passport', { detail: 'wear' }));
    }, 'pp-wear');
    if (icon) { const sign = make('span', icon); sign.setAttribute('aria-hidden', 'true'); one.append(sign, ' '); }
    one.append(make('span', word));
    one.setAttribute('aria-pressed', String(wear === passport.wear));
    row.append(one);
  }
  return [title, row];
}

/** Five notes for a new stamp, off until its pilot turns them on. Turning them on plays them once.
 * @param {import('./passport-core.js').Passport} passport @param {unknown} kept @returns {HTMLElement[]} */
function sounds(passport, kept) {
  if (!kept) return [];
  const title = make('h3', 'Badge sound', 'pp-cover-title'), row = make('div', '', 'pp-wears pp-sounds');
  row.setAttribute('role', 'group');
  row.setAttribute('aria-label', 'Badge sound');
  for (const on of [true, false]) {
    const one = press(on ? 'Sound on' : 'Sound off', () => {
      if (!soundKept(on)) return;
      passport.sound = on;
      for (const other of row.children) other.setAttribute('aria-pressed', String(other === one));
      if (on) badgeSound();
    }, 'pp-wear');
    one.setAttribute('aria-pressed', String(on === passport.sound));
    row.append(one);
  }
  return [title, row];
}

function hello() {
  show(0, 'Make a passport', 'I can make you a passport: your animal, a made-up name and a PIN. It stays on this device and is never sent.',
    make('p', 'You can play everything without a passport.', 'note'), press('Make my passport', askDate, 'go'), ...flying());
}

/** Without a passport the device may still keep an age group. It is shown here, with the way to remove it. */
function flying() {
  const age = keptAge();
  if (!age) return [];
  const line = make('p');
  line.append(make('span', 'This device flies as'), ': ', make('b', AGE[age][0]));
  return [line, press('Forget this', () => { forget(); hello(); }, 'plain')];
}

function askDate() {
  const row = make('div', '', 'pp-row'), said = make('p', '', 'said');
  said.setAttribute('role', 'alert');
  /** @param {string} name @param {[string, string][]} options */
  const pick = (name, options) => {
    const label = make('label', name), list = make('select');
    list.append(new Option('', ''), ...options.map(([value, text]) => new Option(text, value)));
    label.append(list);
    row.append(label);
    return list;
  };
  const now = new Date(), months = new Intl.DateTimeFormat(document.documentElement.lang || 'en', { month: 'long', timeZone: 'UTC' });
  const day = pick('Day', Array.from({ length: 31 }, (_, i) => [String(i + 1), String(i + 1)]));
  const month = pick('Month', Array.from({ length: 12 }, (_, i) => [String(i + 1), months.format(Date.UTC(2001, i, 1))]));
  const year = pick('Year', Array.from({ length: now.getFullYear() - 1900 }, (_, i) => [String(now.getFullYear() - i), String(now.getFullYear() - i)]));
  show(1, 'When were you born?', 'I look up the animal of your year. Then I forget the date.', row, said,
    press('Find my animal', () => {
      const found = fromBirthDate(Number(year.value), Number(month.value), Number(day.value), { year: now.getFullYear(), month: now.getMonth() + 1, day: now.getDate() });
      if (!found) { said.textContent = 'I cannot find that date. Please choose a day, a month and a year.'; return; }
      for (const list of [day, month, year]) list.value = ''; // the date is gone from the page as well
      draft = { ...draft, ...found };
      keepAge(found.age);
      showAnimal();
    }, 'go'),
    press('Skip. I will pick my age group', askAge, 'plain'));
}

function askAge() {
  const row = make('div', '', 'pp-row');
  for (const age of AGE_GROUPS) {
    const one = press('', () => { draft = { ...draft, age, animal: null, element: null }; keepAge(age); askName(); });
    one.append(make('b', AGE[age][0]), make('br'), make('small', AGE[age][1]));
    row.append(one);
  }
  show(1, 'How old are you?', row);
}

function showAnimal() {
  const [icon, animal] = ANIMALS[/** @type {number} */ (draft.animal)], big = make('p'), sign = make('span', icon, 'animal');
  sign.setAttribute('aria-hidden', 'true');
  sign.style.fontSize = '4rem';
  big.append(sign, make('br'), make('b', ELEMENT[/** @type {import('./passport-core.js').Element} */ (draft.element)]), ' ', make('b', animal));
  show(2, 'This is your animal', big, 'I have forgotten the date.', press('Go on', askName, 'go'));
}

function askName() {
  const row = make('div', '', 'pp-row'), go = press('This is my name', askPin, 'go');
  go.disabled = !draft.name;
  const deal = () => {
    row.replaceChildren(...suggestNames().map((name) => {
      const one = press(nameWords(name), () => {
        draft = { ...draft, name };
        for (const other of row.children) other.setAttribute('aria-pressed', String(other === one));
        go.disabled = false;
      });
      one.translate = false; // Pip's names stay as they are in every language
      one.setAttribute('aria-pressed', 'false');
      return one;
    }));
  };
  deal();
  show(3, 'Choose a name', 'I cannot say real names, so I made some up. Nothing is typed.', row,
    press('Other names', () => { draft = { ...draft, name: null }; go.disabled = true; deal(); }, 'plain'), go);
}

function askPin() {
  const row = make('div', '', 'pp-row'), said = make('p', '', 'said');
  said.setAttribute('role', 'alert');
  /** @param {string} name */
  const box = (name) => {
    const label = make('label', name), input = make('input', '', 'pin');
    Object.assign(input, { type: 'password', inputMode: 'numeric', maxLength: 4, autocomplete: 'off' });
    label.append(input);
    row.append(label);
    return input;
  };
  const first = box('PIN'), again = box('Once more');
  show(4, 'Lock your passport', 'Choose four digits. They open your passport on this device. A PIN is a curtain, not a safe.', row, said,
    press('Lock my passport', async () => {
      if (!validPin(first.value)) { said.textContent = 'A PIN is four digits.'; first.focus(); return; }
      if (first.value !== again.value) { said.textContent = 'The two PINs are not the same.'; again.focus(); return; }
      if (!draft.age || !draft.name) return hello();
      let passport = newPassport({ lang: (document.documentElement.lang || 'en').slice(0, 2).toLowerCase(), age: draft.age, name: draft.name, animal: draft.animal, element: draft.element });
      if (passport.animal !== null) passport = addStamp(passport, 'animal');
      const kept = keepPassport(passport, await lockFor(first.value), undefined, { add: true });
      document.dispatchEvent(new CustomEvent('pip-passport', { detail: 'made' }));
      first.value = again.value = '';
      draft = { age: null, animal: null, element: null, name: null };
      open(passport, kept);
    }, 'go'));
}

/** @param {import('./passport-core.js').Passport} passport @param {boolean} [kept] */
function open(passport, kept = true) {
  show(0, 'Your passport', card(passport),
    kept ? 'It is kept in this browser only.' : 'This browser would not keep it, so it lasts until you close this page.',
    ...album(passport), ...story(passport),
    make('h3', 'Treasure map', 'pp-cover-title'), /** @type {HTMLElement} */ (/** @type {unknown} */ (treasureMap(passport))),
    ...covers(passport, kept), ...wears(passport, kept), ...drawing(passport, kept), ...pattern(passport), ...sounds(passport, kept), press('Print my passport', () => print(), 'plain'),
    press('Lock', () => { lockToYoungest(); document.dispatchEvent(new CustomEvent('pip-passport', { detail: 'locked' })); start(); }), press('Forget me', () => sure(passport), 'leave'), ...corner(), ...ledger(passport), ...board(passport));
}

/** For grown-ups: what this device keeps, in plain words. Shown under every open passport. @returns {HTMLElement[]} */
function corner() {
  return [make('h3', 'For grown-ups', 'pp-ledger'), ...['This device keeps a made-up name, an animal and its element, an age group, the badges, what you chose and drew here, and a PIN lock. Nothing else.', 'The birth date is used once to find the animal. It is never kept.', 'Nothing is sent. There is no account, no tracking and no advertising.', 'The PIN is a curtain, not a safe. Someone who knows computers and has this device could read what is kept.', 'Each family member can have a passport with their own PIN. “Lock” puts the youngest pilot back in the seat.', '“Forget me” removes a passport from this device for good.'].map((line) => make('p', line, 'pp-ledger pp-corner'))];
}

/** For grown-ups only: what the public ledger is. It is not open, so there is nothing to press and nothing is sent.
 * @param {import('./passport-core.js').Passport} passport @returns {HTMLElement[]} */
function ledger(passport) {
  if (!ledgerRecord(passport)) return [];
  return [make('h3', 'The public ledger', 'pp-ledger'), make('p', 'Grown-ups may one day add their made-up name, animal and stamps to our public ledger. It is not open yet, so nothing is sent.', 'pp-ledger')];
}

/** The visitors' board, prepared for grown-ups: a username, a choice of what the card shows, and the card as it would
 * look. Nothing typed here is kept or sent; the board is not open. @param {import('./passport-core.js').Passport} passport @returns {HTMLElement[]} */
function board(passport) {
  if (isYoung(passport.age)) return [];
  const label = make('label', 'Username', 'pp-board-name'), input = make('input'), hint = make('p', 'Use 3 to 16 letters or numbers, and not your real name.', 'pp-ledger pp-board-hint'), picks = make('div', '', 'pp-board-picks'), view = make('p', '', 'pp-board-card'), go = press('Sign in and publish', () => {}, 'go');
  Object.assign(input, { type: 'text', maxLength: 64, autocomplete: 'off', spellcheck: false });
  input.setAttribute('autocapitalize', 'off');
  hint.id = 'pp-board-hint';
  input.setAttribute('aria-describedby', hint.id);
  label.append(input);
  /** @type {Record<'animal' | 'stamps' | 'stars', HTMLInputElement>} */
  const ticks = { animal: make('input'), stamps: make('input'), stars: make('input') };
  for (const [key, words] of /** @type {const} */ ([['animal', 'My animal'], ['stamps', 'My stamps'], ['stars', 'Hidden stars']])) {
    const one = make('label'), tick = ticks[key];
    tick.type = 'checkbox';
    one.append(tick, ' ', make('span', words));
    picks.append(one);
    tick.addEventListener('change', draw);
  }
  view.translate = false;
  view.setAttribute('aria-live', 'polite');
  go.disabled = !BOARD_OPEN; // no sign-in and no board yet: the button shows where publishing will be
  function draw() {
    const card = boardCard(passport, input.value, { animal: ticks.animal.checked, stamps: ticks.stamps.checked, stars: ticks.stars.checked });
    view.hidden = !card;
    input.setAttribute('aria-invalid', String(!card && input.value.trim() !== ''));
    if (!card) return;
    view.textContent = [card.name + '#····', card.animal === undefined ? '' : ANIMALS[card.animal][0], card.stamps ? card.stamps.map((stamp) => STAMP_ART[stamp][0]).join('') : '', card.stars === undefined ? '' : '★ ' + card.stars].filter(Boolean).join('  ');
  }
  input.addEventListener('input', draw);
  draw();
  return [make('h3', 'The visitors’ board', 'pp-ledger'), make('p', 'Grown-ups may one day sign in and put a card on our visitors’ board. Choose a username and what the card shows.', 'pp-ledger'), label, hint, picks, view,
    make('p', 'The board is not open yet, so nothing is sent or kept. Your number comes when you publish.', 'pp-ledger'), go].map((one) => { one.classList.add('pp-board'); return one; });
}

/** @param {import('./passport-core.js').Passport | null} passport the open passport to go back to, or none from the PIN screen */
function sure(passport) {
  show(0, 'Forget your passport?', 'Your name, your animal and your stamps are removed from this device. This cannot be undone.',
    press('Keep my passport', () => passport ? open(passport) : start(), 'go'), press('Yes, forget me', () => { forget(); document.dispatchEvent(new CustomEvent('pip-passport', { detail: 'forgotten' })); start(); }, 'leave'));
}

function start() {
  // Another pilot of the family: the passport button's "Make a passport" comes here to add one beside the others.
  if (location.hash === '#new') { history.replaceState(history.state, '', location.pathname + location.search); if (keptPilots().pilots.length < MOST_PILOTS) return askDate(); }
  const kept = keptPassport();
  if (!kept) return hello();
  const row = make('div', '', 'pp-row'), said = make('p', '', 'said'), label = make('label', 'PIN'), input = make('input', '', 'pin');
  said.setAttribute('role', 'alert');
  Object.assign(input, { type: 'password', inputMode: 'numeric', maxLength: 4, autocomplete: 'off' });
  label.append(input);
  row.append(label);
  const greet = make('p', nameWords(kept.passport.name));
  greet.translate = false;
  show(0, 'Welcome back', greet, row, said,
    press('Open my passport', async () => {
      if (!await opens(input.value, kept)) { said.textContent = 'That PIN does not open this passport.'; input.value = ''; input.focus(); return; }
      input.value = '';
      keepAge(kept.passport.age, { unlocked: true });
      open(kept.passport);
    }, 'go'),
    press('I forgot my PIN', () => sure(null), 'plain'));
}

start();
// The same link on this very page changes the address only.
addEventListener('hashchange', () => { if (location.hash === '#new') start(); });
