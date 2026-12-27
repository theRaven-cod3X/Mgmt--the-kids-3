// Pip's passport, made on the way to Earth: after Pip's six questions and before the countdown (alignment.js), in the
// same box and the same look as the questions. Four short steps, each with a way past it: what kind of profile, the
// animal of the birth year, a made-up name, a PIN. The rules are in passport-core.js, the keeping in passport-store.js.
// The birth date lives only in the three boxes on the screen; nothing here is sent.
import { AGE_GROUPS, addStamp, fromBirthDate, isYoung, lockFor, nameWords, newPassport, suggestNames, validPin } from './passport-core.js';
import { keepAge, keepPassport, keptPassport } from './passport-store.js';
import { make, SCALE, tone } from './tour-kit.js';

const ANIMALS = [['🐀', 'Rat'], ['🐂', 'Ox'], ['🐅', 'Tiger'], ['🐇', 'Rabbit'], ['🐉', 'Dragon'], ['🐍', 'Snake'], ['🐎', 'Horse'], ['🐐', 'Goat'], ['🐒', 'Monkey'], ['🐓', 'Rooster'], ['🐕', 'Dog'], ['🐖', 'Pig']];
const ELEMENT = { wood: 'Wood', fire: 'Fire', earth: 'Earth', metal: 'Metal', water: 'Water' };

/** @param {HTMLElement} box the quiz's box @param {string} age the path the pilot chose
 * @param {{ done: () => void, again: () => void }} options done: start the countdown; again: the date showed a younger
 *   pilot than the chosen path, so the paths are offered once more */
export function passportSteps(box, age, { done, again }) {
  const path = AGE_GROUPS.find((group) => group === age);
  // A device that has a passport already, or a path this file does not know, flies on without a question.
  if (!path || keptPassport()) { done(); return; }
  /** @type {{ age: import('./passport-core.js').AgeGroup, animal: number | null, element: import('./passport-core.js').Element | null, name: import('./passport-core.js').Name | null }} */
  let draft = { age: path, animal: null, element: null, name: null };

  /** @param {string} text @param {() => void} act @param {string} [cls] */
  const press = (text, act, cls = 'tour-btn') => { const one = document.createElement('button'); Object.assign(one, { type: 'button', className: cls, textContent: text }); one.addEventListener('click', act); return one; };
  /** One step replaces the last; its heading takes the focus. @param {number} step @param {string} title @param {(HTMLElement | string)[]} parts */
  function show(step, title, ...parts) {
    const track = make('ol', 'pass-track'), heading = make('h3', 'quiz-question', title);
    track.setAttribute('aria-hidden', 'true');
    for (let i = 1; i <= 4; i++) track.append(make('li', i <= step ? 'done' : ''));
    heading.tabIndex = -1;
    box.replaceChildren(track, heading, ...parts.map((part) => typeof part === 'string' ? make('p', 'pass-line', part) : part));
    tone(SCALE[step + 1], .25);
    heading.focus({ preventScroll: true });
  }
  const alert = () => { const said = make('p', 'pass-said'); said.setAttribute('role', 'alert'); return said; };
  const row = (/** @type {HTMLElement[]} */ ...parts) => { const one = make('div', 'quiz-options'); one.append(...parts); return one; };

  function kind() {
    show(1, 'Shall I remember you?', 'I can make you a passport: your animal, a made-up name and a PIN. It stays on this device and is never sent.',
      ...(isYoung(path || 'kids') ? [] : ['An account online, for grown-ups only, comes later. It will be your own choice.']),
      row(press('Make my passport', born, 'tour-btn go'), press('Just visiting', done)));
  }

  function born() {
    const boxes = make('div', 'pass-row'), said = alert();
    /** @param {string} name @param {[string, string][]} options */
    const pick = (name, options) => {
      const label = make('label', '', name), list = document.createElement('select');
      list.append(new Option('', ''), ...options.map(([value, text]) => new Option(text, value)));
      label.append(list);
      boxes.append(label);
      return list;
    };
    const now = new Date(), months = new Intl.DateTimeFormat(document.documentElement.lang || 'en', { month: 'long', timeZone: 'UTC' });
    const day = pick('Day', Array.from({ length: 31 }, (_, i) => [String(i + 1), String(i + 1)]));
    const month = pick('Month', Array.from({ length: 12 }, (_, i) => [String(i + 1), months.format(Date.UTC(2001, i, 1))]));
    const year = pick('Year', Array.from({ length: now.getFullYear() - 1900 }, (_, i) => [String(now.getFullYear() - i), String(now.getFullYear() - i)]));
    show(2, 'When were you born?', 'I look up the animal of your year. Then I forget the date.', boxes, said,
      row(press('Find my animal', () => {
        const found = fromBirthDate(Number(year.value), Number(month.value), Number(day.value), { year: now.getFullYear(), month: now.getMonth() + 1, day: now.getDate() });
        if (!found) { said.textContent = 'I cannot find that date. Please choose a day, a month and a year.'; return; }
        for (const list of [day, month, year]) list.value = ''; // the date is gone from the page as well
        // The younger of the chosen path and the date counts. A younger date than the path: back to the paths.
        const younger = AGE_GROUPS.indexOf(found.age) < AGE_GROUPS.indexOf(draft.age);
        draft = { ...draft, animal: found.animal, element: found.element, age: younger ? found.age : draft.age };
        if (younger) { keepAge(found.age); again(); return; }
        animal();
      }, 'tour-btn go'), press('No animal for me', name)));
  }

  function animal() {
    const [icon, word] = ANIMALS[/** @type {number} */ (draft.animal)], big = make('p', 'pass-animal'), sign = make('span', '', icon);
    sign.setAttribute('aria-hidden', 'true');
    big.append(sign, make('b', '', ELEMENT[/** @type {import('./passport-core.js').Element} */ (draft.element)]), ' ', make('b', '', word));
    show(2, 'This is your animal', big, 'I have forgotten the date.', row(press('Go on', name, 'tour-btn go')));
  }

  function name() {
    const names = make('div', 'quiz-options'), go = press('This is my name', pin, 'tour-btn go');
    go.disabled = true;
    const deal = () => {
      draft = { ...draft, name: null };
      go.disabled = true;
      names.replaceChildren(...suggestNames().map((offer) => {
        const one = press(nameWords(offer), () => {
          draft = { ...draft, name: offer };
          for (const other of names.children) other.setAttribute('aria-pressed', String(other === one));
          go.disabled = false;
        });
        one.translate = false; // Pip's names stay as they are in every language
        one.setAttribute('aria-pressed', 'false');
        return one;
      }));
    };
    deal();
    show(3, 'Choose a name', 'I cannot say real names, so I made some up. Nothing is typed.', names, row(go, press('Other names', deal)));
  }

  function pin() {
    const boxes = make('div', 'pass-row'), said = alert();
    /** @param {string} label */
    const field = (label) => {
      const wrap = make('label', '', label), input = document.createElement('input');
      Object.assign(input, { className: 'pin', type: 'password', inputMode: 'numeric', maxLength: 4, autocomplete: 'off' });
      wrap.append(input);
      boxes.append(wrap);
      return input;
    };
    const first = field('PIN'), second = field('Once more');
    show(4, 'Lock your passport', 'Choose four digits. They open your passport on this device. A PIN is a curtain, not a safe.', boxes, said,
      row(press('Lock my passport', async () => {
        if (!validPin(first.value)) { said.textContent = 'A PIN is four digits.'; first.focus(); return; }
        if (first.value !== second.value) { said.textContent = 'The two PINs are not the same.'; second.focus(); return; }
        if (!draft.name) { name(); return; }
        let passport = addStamp(newPassport({ lang: (document.documentElement.lang || 'en').slice(0, 2).toLowerCase(), age: draft.age, name: draft.name, animal: draft.animal, element: draft.element }), 'pilot');
        if (passport.animal !== null) passport = addStamp(passport, 'animal');
        const kept = keepPassport(passport, await lockFor(first.value));
        first.value = second.value = '';
        ready(passport, kept);
      }, 'tour-btn go')));
  }

  /** @param {import('./passport-core.js').Passport} passport @param {boolean} kept */
  function ready(passport, kept) {
    const who = make('p', 'pass-animal'), sign = make('span', '', passport.animal === null ? '🛸' : ANIMALS[passport.animal][0]), called = make('b', '', nameWords(passport.name));
    sign.setAttribute('aria-hidden', 'true');
    called.translate = false;
    who.append(sign, called);
    show(4, 'Your passport is ready', who, kept ? 'It is kept in this browser only. You find it under Passport.' : 'This browser would not keep it, so it lasts until you close this page.',
      row(press('Start the countdown', done, 'tour-btn go')));
  }

  kind();
}
