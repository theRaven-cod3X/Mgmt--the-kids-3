// Pip's passport, made on Mars between "How old are you?" and the flight, in the page's own look: the same heading,
// the same three dashes and the same cards as the rocket's parts, under the same sky. Three small games, each with a
// way past it: join the stars of the animal of your year, pick a name card, lock the hatch with four digits.
// No clock, no points, nothing to lose. The rules are in passport-core.js, the keeping in passport-store.js.
// The birth date lives only in the three boxes on the screen; nothing here is sent.
import { AGE_GROUPS, addStamp, fromBirthDate, isYoung, lockFor, nameWords, newPassport, suggestNames, validPin } from './passport-core.js';
import { keepAge, keepPassport } from './passport-store.js';
import { calm, cheer, make, SCALE, tone } from './tour-kit.js';
import { INTRO_STAMPS, stampRow } from './passport-badges.js';

const ANIMALS = [['🐀', 'Rat'], ['🐂', 'Ox'], ['🐅', 'Tiger'], ['🐇', 'Rabbit'], ['🐉', 'Dragon'], ['🐍', 'Snake'], ['🐎', 'Horse'], ['🐐', 'Goat'], ['🐒', 'Monkey'], ['🐓', 'Rooster'], ['🐕', 'Dog'], ['🐖', 'Pig']];
const ELEMENT = { wood: 'Wood', fire: 'Fire', earth: 'Earth', metal: 'Metal', water: 'Water' };
const STARS = 7;
const ns = 'http://www.w3.org/2000/svg';

/** Seven stars for an animal: the same seven every time, in a 300 by 200 sky. @param {number} animal @returns {[number, number][]} */
export function starsOf(animal) {
  return Array.from({ length: STARS }, (_, i) => {
    const turn = (i / STARS) * Math.PI * 2 + animal * .52, far = 58 + ((animal * 7 + i * 13) % 5) * 7 - (i % 2) * 22;
    return [Math.round(Math.min(276, Math.max(24, 150 + Math.cos(turn) * far * 1.75))), Math.round(Math.min(176, Math.max(24, 100 + Math.sin(turn) * far)))];
  });
}

/** @param {HTMLElement} panel the page's passport section
 * @param {string | null} age nothing for a pilot Pip does not know: the birth date is asked in place of "How old are you?"
 *   and gives the age group and the star animal. An age group for a pilot who picked it without a date: no date is asked.
 * @param {{ done: (age: import('./passport-core.js').AgeGroup) => void, back: () => void, rebuild?: () => void }} options
 *   done: on to Pip's questions and the flight, as this age group; back: pick the age group by hand; rebuild: the rocket again */
export function passportSteps(panel, age, { done: onward, back, rebuild }) {
  const known = AGE_GROUPS.find((group) => group === age) || null, path = known || 'kids';
  const done = () => onward(draft.age);
  /** @type {{ age: import('./passport-core.js').AgeGroup, animal: number | null, element: import('./passport-core.js').Element | null, name: import('./passport-core.js').Name | null }} */
  let draft = { age: path, animal: null, element: null, name: null };
  const title = make('h2', 'ask'), order = make('div', 'work-order'), dashes = make('span', 'assembly'), line = make('p', 'pass-status'), play = make('div', 'pass-play');
  title.tabIndex = -1;
  dashes.setAttribute('aria-hidden', 'true');
  dashes.append(make('i'), make('i'), make('i'));
  line.setAttribute('role', 'status');
  order.append(dashes, line);
  panel.replaceChildren(title, order, play);

  /** @param {string} text @param {() => void} act @param {string} [cls] */
  const press = (text, act, cls = 'pass-go') => { const one = document.createElement('button'); Object.assign(one, { type: 'button', className: cls, textContent: text }); one.addEventListener('click', act); return one; };
  /** A card like a rocket part: a picture above a word. @param {string} icon @param {string} word @param {() => void} act */
  const card = (icon, word, act) => { const one = press('', act, ''), sign = make('span', 'pass-icon', icon); sign.setAttribute('aria-hidden', 'true'); one.append(sign, make('span', '', word)); return one; };
  const cards = (/** @type {HTMLElement[]} */ ...list) => { const grid = make('div', 'pass-cards'); grid.dataset.count = String(list.length); grid.append(...list); return grid; };
  const row = (/** @type {HTMLElement[]} */ ...parts) => { const one = make('div', 'pass-tools'); one.append(...parts); return one; };
  /** The scene above joins in: sparks at the rocket and a hop from Pip, as when a rocket part is fitted. */
  function celebrate() {
    document.body.classList.remove('pass-cheer');
    void document.body.offsetWidth;
    document.body.classList.add('pass-cheer');
    setTimeout(() => document.body.classList.remove('pass-cheer'), 1500);
  }
  /** One step replaces the last; its heading takes the focus. @param {number} game 0 before the games, 1 to 3, 4 when all are done
   * @param {string} head @param {string} words @param {HTMLElement[]} parts */
  function show(game, head, words, ...parts) {
    title.textContent = head;
    line.textContent = words;
    [...dashes.children].forEach((dash, i) => { dash.className = i + 1 < game ? 'fitted' : i + 1 === game ? 'ready' : ''; });
    dashes.hidden = !game;
    play.replaceChildren(...parts);
    play.classList.remove('pass-arrive');
    void play.offsetWidth;
    play.classList.add('pass-arrive');
    tone(SCALE[Math.min(game + 1, SCALE.length - 1)], .25);
    title.focus({ preventScroll: true });
    // A tall game starts at its heading, so the keys and the stars are not under the bar; a short step keeps the sky in view.
    requestAnimationFrame(() => {
      if (panel.getBoundingClientRect().bottom + scrollY > innerHeight - 96) title.scrollIntoView({ block: 'start', behavior: 'instant' });
      else scrollTo({ top: 0, behavior: 'instant' });
    });
  }
  const alert = () => { const said = make('p', 'pass-said'); said.setAttribute('role', 'alert'); return said; };

  function kind() {
    show(0, 'Shall I remember you?', 'Three small games make your passport: a star animal, a made-up name and a lock. It stays on this device and is never sent.',
      cards(card('🪪', 'Make my passport', name), card('👋', 'Just visiting', done)),
      ...(isYoung(draft.age) ? [] : [make('p', 'pass-note', 'An account online, for grown-ups only, comes later. It will be your own choice.')]),
      row(press('Change age', known || isYoung(draft.age) ? back : born, 'text-action')));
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
    show(1, 'Find your star animal', 'When were you born? I look up the animal of your year. Then I forget the date.', boxes, said,
      row(press('Show me the stars', () => {
        const found = fromBirthDate(Number(year.value), Number(month.value), Number(day.value), { year: now.getFullYear(), month: now.getMonth() + 1, day: now.getDate() });
        if (!found) { said.textContent = 'I cannot find that date. Please choose a day, a month and a year.'; return; }
        for (const list of [day, month, year]) list.value = ''; // the date is gone from the page as well
        // The date gives the age group: nobody picks it by hand unless they skip the date. A child's or a teenager's is
        // kept at once, so another try cannot open the grown-ups' paths; *Forget this* on the passport page undoes it.
        if (isYoung(found.age)) keepAge(found.age);
        draft = { ...draft, animal: found.animal, element: found.element, age: found.age };
        stars();
      })), row(press('Skip. I will pick my age group', back, 'text-action'), ...(rebuild ? [press('Build the rocket', rebuild, 'text-action')] : [])));
  }

  // The first game: tap the seven stars in their order and the animal of the year appears. Any star may be tapped;
  // a wrong one only winks. "Draw it for me" finishes the drawing.
  function stars() {
    const points = starsOf(/** @type {number} */ (draft.animal)), sky = make('div', 'pass-sky'), drawing = document.createElementNS(ns, 'svg'), lineTo = document.createElementNS(ns, 'path');
    drawing.setAttribute('viewBox', '0 0 300 200');
    drawing.setAttribute('aria-hidden', 'true');
    drawing.append(lineTo);
    sky.append(drawing);
    let joined = 0;
    const tally = make('p', 'pass-tally');
    tally.translate = false;
    const count = () => { tally.textContent = `${joined} / ${STARS}`; };
    const buttons = points.map(([x, y], i) => {
      const one = press(String(i + 1), () => {
        if (i !== joined) { one.classList.remove('wink'); void one.offsetWidth; one.classList.add('wink'); tone(SCALE[0], .12); return; }
        join();
      }, 'pass-star');
      one.style.left = x / 3 + '%';
      one.style.top = y / 2 + '%';
      sky.append(one);
      return one;
    });
    function join() {
      buttons[joined].classList.add('lit');
      buttons[joined].disabled = true;
      tone(SCALE[Math.min(joined + 1, SCALE.length - 1)], .2);
      joined++;
      lineTo.setAttribute('d', points.slice(0, joined).map(([x, y], i) => (i ? 'L' : 'M') + x + ' ' + y).join('') + (joined === STARS ? 'Z' : ''));
      buttons[joined]?.classList.add('next');
      buttons[joined - 1].classList.remove('next');
      if (joined === STARS) { celebrate(); setTimeout(animal, calm.matches ? 0 : 650); return; }
      count();
    }
    show(1, 'Join the stars', 'Tap the stars in their order.', sky, tally, row(press('Draw it for me', () => { while (joined < STARS) join(); }, 'text-action')));
    buttons[0].classList.add('next');
    count();
  }

  function animal() {
    const [icon, word] = ANIMALS[/** @type {number} */ (draft.animal)], sky = make('div', 'pass-sky drawn'), drawing = document.createElementNS(ns, 'svg'), shape = document.createElementNS(ns, 'path'), sign = make('span', 'pass-beast', icon);
    drawing.setAttribute('viewBox', '0 0 300 200');
    drawing.setAttribute('aria-hidden', 'true');
    shape.setAttribute('d', starsOf(/** @type {number} */ (draft.animal)).map(([x, y], i) => (i ? 'L' : 'M') + x + ' ' + y).join('') + 'Z');
    drawing.append(shape);
    sign.setAttribute('aria-hidden', 'true');
    sky.append(drawing, sign);
    const called = make('p', 'pass-who');
    called.append(make('b', '', ELEMENT[/** @type {import('./passport-core.js').Element} */ (draft.element)]), ' ', make('b', '', word));
    cheer();
    show(2, 'This is your animal', 'I have forgotten the date.', sky, called, row(press('Go on', known ? name : kind)));
    dashes.children[0].className = 'fitted';
    dashes.children[1].className = '';
  }

  // The second game: three name cards, dealt again as often as you like.
  function name() {
    const go = press('This is my name', () => { celebrate(); hatch(); });
    go.disabled = true;
    const hand = make('div', 'pass-cards');
    hand.dataset.count = '3';
    const deal = () => {
      draft = { ...draft, name: null };
      go.disabled = true;
      hand.replaceChildren(...suggestNames().map((offer) => {
        const words = nameWords(offer).split(' '), one = press('', () => {
          draft = { ...draft, name: offer };
          for (const other of hand.children) other.setAttribute('aria-pressed', String(other === one));
          go.disabled = false;
          tone(SCALE[4], .15);
        }, '');
        one.append(make('span', 'pass-first', words[0]), make('span', '', words.slice(1).join(' ')));
        one.translate = false; // Pip's names stay as they are in every language
        one.setAttribute('aria-pressed', 'false');
        return one;
      }));
    };
    deal();
    show(2, 'Pick a name card', 'I cannot say real names, so I made some up. Nothing is typed.', hand, row(go), row(press('Shuffle the cards', deal, 'text-action')));
  }

  // The third game: the PIN is the code of the rocket's hatch. Four lamps, ten keys, and once more to be sure.
  function hatch() {
    const lamps = make('div', 'pass-lamps'), keys = make('div', 'pass-keys'), said = alert();
    let first = '', typed = '';
    lamps.setAttribute('role', 'img');
    lamps.append(make('i'), make('i'), make('i'), make('i'));
    const paint = () => { [...lamps.children].forEach((lamp, i) => lamp.classList.toggle('on', i < typed.length)); lamps.setAttribute('aria-label', `${typed.length} / 4`); };
    /** @param {string} digit */
    async function key(digit) {
      if (typed.length >= 4) return;
      typed += digit;
      said.textContent = '';
      tone(SCALE[typed.length + 1], .12);
      paint();
      if (typed.length < 4) return;
      if (!first) {
        if (!validPin(typed)) { typed = ''; said.textContent = 'A PIN is four digits.'; paint(); return; }
        first = typed; typed = '';
        line.textContent = 'Once more, to be sure.';
        setTimeout(paint, calm.matches ? 0 : 260);
        return;
      }
      if (typed !== first) { first = typed = ''; said.textContent = 'The two PINs are not the same.'; line.textContent = 'Four digits open your passport on this device. A PIN is a curtain, not a safe.'; paint(); return; }
      if (!draft.name) { name(); return; }
      let passport = addStamp(addStamp(newPassport({ lang: (document.documentElement.lang || 'en').slice(0, 2).toLowerCase(), age: draft.age, name: draft.name, animal: draft.animal, element: draft.element }), 'builder'), 'pilot');
      if (passport.animal !== null) passport = addStamp(passport, 'animal');
      const kept = keepPassport(passport, await lockFor(first));
      document.dispatchEvent(new CustomEvent('pip-passport', { detail: 'made' }));
      first = typed = '';
      ready(passport, kept);
    }
    for (const digit of '123456789') keys.append(press(digit, () => key(digit), ''));
    keys.append(press('Clear', () => { typed = ''; said.textContent = ''; paint(); }, 'pass-wide'), press('0', () => key('0'), ''));
    keys.addEventListener('keydown', (event) => { if (/^\d$/.test(event.key)) { event.preventDefault(); key(event.key); } });
    paint();
    show(3, 'Lock the hatch', 'Four digits open your passport on this device. A PIN is a curtain, not a safe.', lamps, keys, said, row(press('No passport after all', done, 'text-action')));
  }

  /** @param {import('./passport-core.js').Passport} passport @param {boolean} kept */
  function ready(passport, kept) {
    const book = make('div', 'pass-book'), who = make('p', 'pass-who'), sign = make('span', 'pass-icon', passport.animal === null ? '🛸' : ANIMALS[passport.animal][0]), called = make('b', '', nameWords(passport.name)), stamps = stampRow(passport.stamps, INTRO_STAMPS);
    sign.setAttribute('aria-hidden', 'true');
    called.translate = false;
    who.append(sign, called);
    book.append(who, stamps);
    cheer();
    celebrate();
    show(4, 'Your passport is ready', kept ? 'It is kept in this browser only. You find it under Passport.' : 'This browser would not keep it, so it lasts until you close this page.', book, make('p', 'pass-note', 'Fly, play, read and make music with me: each one stamps your passport.'), row(press('On to the flight', done)));
  }

  if (known) kind(); else born();
}
