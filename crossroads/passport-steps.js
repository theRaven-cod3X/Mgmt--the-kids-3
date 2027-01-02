// Pip's passport, made on Mars before the flight, in the page's own look: the same heading, the same three dashes and
// the same cards as the rocket's parts, under the same sky. Pip shows his own passport and asks for the pilot's. The
// pilot tells an age, the zodiac wheel turns to the sign of that year, and three small games follow, each with a way
// past it: join the stars of the animal, pick a name card, lock the hatch with four digits. The pilot's own passport
// lies open above the games and fills in while they are played; the last screen asks for its cover. After the landing Pip shows
// both passports (passport-desk.js). No clock, no points, nothing to lose. The rules are in passport-core.js, the
// keeping in passport-store.js. The age lives only in the box on the screen; no birth date is asked and nothing is sent.
import { AGE_GROUPS, COVERS, addStamp, fromAge, isYoung, lockFor, nameStyle, nameWords, newPassport, suggestNames, validPin } from './passport-core.js';
import { coverKept, keepAge, keepPassport } from './passport-store.js';
import { calm, cheer, make, SCALE, tone } from './tour-kit.js';
import { ANIMAL_ART, INTRO_STAMPS, stampRow } from './passport-badges.js';
import { ANIMAL_NAMES, pipPassport } from './passport-desk.js';
import { starCells, starsOf } from './star-animal.js';
import { ELEMENT_ART, zodiacWheel } from './zodiac-wheel.js';

// The element, not the planet: small letters here, and the page (.pp-element) writes the first one large.
const ELEMENT = { wood: 'Wood', fire: 'Fire', earth: 'earth', metal: 'Metal', water: 'Water' };
const STARS = 7;
const COVER = { blue: 'Blue', green: 'Green', purple: 'Purple', red: 'Red', orange: 'Orange' };
const ns = 'http://www.w3.org/2000/svg';

/** @param {HTMLElement} panel the page's passport section
 * @param {string | null} age nothing for a pilot Pip does not know: the age in years gives the age group and the sign.
 *   An age group for a pilot who picked one by hand: no age is asked and there is no sign.
 * @param {{ done: (age: import('./passport-core.js').AgeGroup) => void, back: (how: 'visit' | 'pick') => void, rebuild?: () => void, wanted?: boolean, made?: (passport: import('./passport-core.js').Passport, kept: boolean) => void }} options
 *   done: on to Pip's questions and the flight, as this age group; back: pick the age group by hand, to visit without a
 *   passport or to make one; rebuild: the rocket again; wanted: the pilot has asked for a passport already;
 *   made: what follows a new passport on a page without a flight, and whether the browser kept it */
export function passportSteps(panel, age, { done: onward, back, rebuild, wanted = false, made }) {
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
  // The passport that is being made: empty at first, and each game puts something in it. It is a picture of what the
  // headings and cards already say, so a screen reader passes it by.
  const open = make('div', 'pass-open'), face = make('span', 'pass-open-face'), called = make('b', 'pass-open-name'), bolt = make('span', 'pass-open-lock', '🔓');
  open.setAttribute('aria-hidden', 'true');
  open.translate = false;
  open.append(face, called, bolt);
  panel.replaceChildren(title, order, open, play);
  /** @param {HTMLElement} spot @param {string} text empty: nothing there yet */
  const fill = (spot, text) => {
    if (spot.textContent === text) return;
    spot.textContent = text;
    spot.classList.toggle('new', Boolean(text));
  };
  const write = () => { fill(face, draft.animal === null ? '' : ANIMAL_ART[draft.animal]); fill(called, draft.name ? nameWords(draft.name) : ''); };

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
    open.hidden = !game || game > 3; // before the games there is none, and after them the real one is shown
    write();
    play.replaceChildren(...parts);
    play.classList.remove('pass-arrive');
    void play.offsetWidth;
    play.classList.add('pass-arrive');
    tone(SCALE[Math.min(game + 1, SCALE.length - 1)], .25);
    settle();
  }
  /** The heading takes the focus. A tall game starts at its heading, so the keys and the stars are not under the bar; a
   * short step keeps the sky in view. */
  function settle() {
    title.classList.toggle('high', Boolean(play.querySelector('.pass-wheel')));
    title.focus({ preventScroll: true });
    requestAnimationFrame(() => {
      if (panel.getBoundingClientRect().bottom + scrollY > innerHeight - 96) title.scrollIntoView({ block: 'start', behavior: 'instant' });
      else scrollTo({ top: 0, behavior: 'instant' });
    });
  }
  const alert = () => { const said = make('p', 'pass-said'); said.setAttribute('role', 'alert'); return said; };

  /** Pip shows his own passport first and asks for the pilot's. */
  function kind() {
    show(0, 'Passports, please!', 'Here is my passport. Let’s make yours, and I will fly us both to Earth.', pipPassport(),
      make('p', 'pass-note', 'Three small games make your passport: a star animal, a made-up name and a lock. It stays on this device and is never sent.'),
      cards(card('🪪', 'Make my passport', known ? name : wheel), card('👋', 'Just visiting', known ? done : () => back('visit'))),
      ...(known ? [row(press('Change age', () => back('pick'), 'text-action'))] : rebuild ? [row(press('Build the rocket', rebuild, 'text-action'))] : []));
  }

  /** The age turns the zodiac wheel. A year of birthdays holds one Chinese New Year, so the wheel mostly stops between
   * two animals, and the pilot says on which side of that day they were born. No date is ever asked. */
  function wheel() {
    const round = zodiacWheel(), box = document.createElement('input'), slide = document.createElement('input'), label = make('label', '', 'Your age'), said = alert(), under = make('div', 'pass-play');
    Object.assign(box, { type: 'number', min: '1', max: '120', inputMode: 'numeric', autocomplete: 'off' });
    Object.assign(slide, { type: 'range', min: '1', max: '100', value: '30', className: 'pass-slide' });
    slide.setAttribute('aria-label', 'Your age');
    label.append(box);
    round.hub.append(label);
    slide.addEventListener('input', () => { box.value = slide.value; said.textContent = ''; });
    box.addEventListener('input', () => { if (box.value) slide.value = box.value; said.textContent = ''; });
    box.addEventListener('keydown', (event) => { if (event.key === 'Enter') void spin(); });
    const go = press('Spin the wheel', () => void spin());
    /** @type {NonNullable<ReturnType<typeof fromAge>>['signs']} */
    let all = [];
    async function spin() {
      const now = new Date(), found = box.value === '' || go.disabled ? null : fromAge(Number(box.value), { year: now.getFullYear(), month: now.getMonth() + 1, day: now.getDate() });
      if (go.disabled) return;
      if (!found || Number(box.value) < 1) { said.textContent = 'Please write your age in whole years.'; box.focus(); return; }
      go.disabled = true;
      box.value = ''; // the age is gone from the page as well
      slide.value = '30';
      const unknown = make('span', 'pass-unknown', '?');
      unknown.setAttribute('aria-hidden', 'true');
      round.hub.replaceChildren(unknown);
      under.replaceChildren();
      line.textContent = '';
      settle();
      // A child's or a teenager's age group is kept at once, so another try cannot open the grown-ups' paths; *Forget
      // this* on the passport page undoes it.
      if (isYoung(found.age)) keepAge(found.age);
      draft = { ...draft, age: found.age };
      all = found.signs;
      await which(all, true);
    }
    /** @param {NonNullable<ReturnType<typeof fromAge>>['signs']} signs the ones still possible @param {boolean} [turning] */
    async function which(signs, turning = false) {
      const [first, second] = signs;
      await round.stop(first.animal + (second ? .5 : 0), first.element, turning);
      if (!play.contains(round.el)) return; // the pilot has gone elsewhere
      if (!second) { sign(first); return; }
      round.el.classList.remove('won');
      round.el.classList.add('asking'); // smaller, so that the two answers are in view
      if (draft.animal !== null) { // the pilot has come back from the animal
        draft = { ...draft, animal: null, element: null };
        write();
        const unknown = make('span', 'pass-unknown', '?');
        unknown.setAttribute('aria-hidden', 'true');
        round.hub.replaceChildren(unknown);
      }
      const day = make('p', 'pass-day'), date = second.from, speak = document.documentElement.lang || 'en';
      if (date) day.textContent = new Intl.DateTimeFormat(speak === 'en' ? 'en-GB' : speak, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(Date.UTC(date.year, date.month - 1, date.day));
      day.translate = false;
      const later = () => void which(signs.slice(1)), likely = signs.reduce((most, one) => one.days > most.days ? one : most);
      title.textContent = 'The wheel stopped between two animals';
      line.textContent = 'Chinese New Year lies between them. It was on this day:';
      under.replaceChildren(day, cards(card(ANIMAL_ART[first.animal], 'My birthday is before it', () => void which([first])), card(ANIMAL_ART[second.animal], 'My birthday is on it or later', later)),
        row(press('I’m not sure', () => void which([likely]), 'text-action')));
      settle();
    }
    /** @param {import('./passport-core.js').Sign} found */
    function sign({ animal, element }) {
      draft = { ...draft, animal, element };
      const called = make('p', 'pass-who'), icon = make('span', 'pass-icon', ELEMENT_ART[element]);
      icon.setAttribute('aria-hidden', 'true');
      round.el.classList.replace('asking', 'won') || round.el.classList.add('won');
      round.hub.replaceChildren(make('span', 'pass-won', ANIMAL_ART[animal]));
      called.append(icon, make('b', 'pp-element', ELEMENT[element]), ' ', make('b', '', ANIMAL_NAMES[animal]));
      title.textContent = 'This is your animal';
      line.textContent = 'I keep the sign and the age group, not your age.';
      write();
      // Back to the question beside the wheel, never to the age: a young pilot could then give an older one.
      under.replaceChildren(called, row(press('Go on', stars)), ...(all.length > 1 ? [row(press('Back', () => void which(all), 'text-action'))] : []));
      cheer();
      celebrate();
      settle();
    }
    under.append(slide, said, row(go), row(press('Back', kind, 'text-action'), press('Skip. I will pick my age group', () => back('pick'), 'text-action')));
    show(1, 'How old are you?', 'Tell me your age and spin the wheel. I remember your sign, never the number.', round.el, under);
  }

  // The first game: tap the seven stars in their order and the animal of the year appears. Any star may be tapped;
  // a wrong one only winks. "Draw it for me" finishes the drawing.
  function stars() {
    const animal = /** @type {number} */ (draft.animal), points = starsOf(animal), cells = starCells(animal), sky = make('div', 'pass-sky'), drawing = document.createElementNS(ns, 'svg'), lineTo = document.createElementNS(ns, 'path'), beast = document.createElementNS(ns, 'g');
    lineTo.setAttribute('class', 'pass-line');
    beast.setAttribute('class', 'pass-wakes');
    drawing.setAttribute('viewBox', '0 0 300 200');
    drawing.setAttribute('aria-hidden', 'true');
    drawing.append(beast, lineTo);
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
      const part = document.createElementNS(ns, 'path'); // the animal's cells wake up star by star
      part.setAttribute('d', cells[joined]);
      beast.append(part);
      joined++;
      lineTo.setAttribute('d', points.slice(0, joined).map(([x, y], i) => (i ? 'L' : 'M') + x + ' ' + y).join('') + (joined === STARS ? 'Z' : ''));
      buttons[joined]?.classList.add('next');
      buttons[joined - 1].classList.remove('next');
      if (joined === STARS) { celebrate(); drawn(); return; }
      count();
    }
    const help = row(press('Draw it for me', () => { while (joined < STARS) join(); }, 'text-action'));
    /** The animal wakes up among its stars. */
    function drawn() {
      const go = press('Go on', name);
      beast.classList.add('pass-beast');
      for (const one of buttons) one.remove();
      sky.classList.add('drawn');
      tally.remove();
      line.textContent = 'Your animal is awake! Its stars will shine over Mars.';
      cheer();
      help.replaceChildren(go);
      go.focus({ preventScroll: true });
    }
    show(1, 'Join the stars', 'Tap the stars in their order.', sky, tally, help);
    buttons[0].classList.add('next');
    count();
  }

  // The second game: three name cards, dealt again as often as you like.
  function name() {
    const go = press('This is my name', () => { celebrate(); hatch(); });
    go.disabled = true;
    const hand = make('div', 'pass-cards');
    hand.dataset.count = '3';
    const deal = () => {
      draft = { ...draft, name: null };
      write();
      go.disabled = true;
      hand.replaceChildren(...suggestNames().map((offer) => {
        const words = nameWords(offer).split(' '), one = press('', () => {
          draft = { ...draft, name: offer };
          for (const other of hand.children) other.setAttribute('aria-pressed', String(other === one));
          go.disabled = false;
          write();
          tone(SCALE[4], .15);
        }, '');
        const { element, animal } = nameStyle(offer), icons = make('span', 'pass-icon', (element ? ELEMENT_ART[element] : '') + (animal === null ? '' : ANIMAL_ART[animal]));
        icons.setAttribute('aria-hidden', 'true');
        one.append(icons, make('span', 'pass-first', words[0]), make('span', '', words.slice(1).join(' ')));
        one.translate = false; // Pip's names stay as they are in every language
        one.setAttribute('aria-pressed', 'false');
        return one;
      }));
    };
    deal();
    show(2, 'Pick a name card', 'An element word and an animal word make a name. I mix them from the whole wheel, so a name never tells your year.', hand, row(go), row(press('Back', draft.animal === null ? kind : stars, 'text-action'), press('Shuffle the cards', deal, 'text-action')));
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
      const kept = keepPassport(passport, await lockFor(first), undefined, { add: true });
      document.dispatchEvent(new CustomEvent('pip-passport', { detail: kept ? 'made' : 'unkept' }));
      first = typed = '';
      if (made) made(passport, kept); else ready(passport, kept);
    }
    for (const digit of '123456789') keys.append(press(digit, () => key(digit), ''));
    keys.append(press('Clear', () => { typed = ''; said.textContent = ''; paint(); }, 'pass-wide'), press('0', () => key('0'), ''));
    keys.addEventListener('keydown', (event) => { if (/^\d$/.test(event.key)) { event.preventDefault(); key(event.key); } });
    paint();
    show(3, 'Lock the hatch', 'Four digits open your passport on this device. A PIN is a curtain, not a safe.', lamps, keys, said, row(press('Back', name, 'text-action'), press('No passport after all', done, 'text-action')));
  }

  /** Five colours for the cover. The passport above changes at once. @param {HTMLElement} book @param {import('./passport-core.js').Passport} passport */
  function covers(book, passport) {
    const box = make('div', 'pass-covers'), hues = make('div', 'pass-hues');
    hues.setAttribute('role', 'group');
    hues.setAttribute('aria-label', 'Choose a cover');
    COVERS.forEach((cover, i) => {
      const one = press('', () => {
        if (!coverKept(cover)) return;
        passport.cover = book.dataset.cover = cover;
        for (const other of hues.children) other.setAttribute('aria-pressed', String(other === one));
        tone(SCALE[i], .15);
        document.dispatchEvent(new CustomEvent('pip-passport', { detail: 'cover' }));
      }, '');
      one.dataset.cover = cover;
      one.setAttribute('aria-label', COVER[cover]);
      one.setAttribute('aria-pressed', String(cover === passport.cover));
      hues.append(one);
    });
    box.append(make('b', '', 'Choose a cover'), hues);
    return box;
  }

  /** @param {import('./passport-core.js').Passport} passport @param {boolean} kept */
  function ready(passport, kept) {
    const book = make('div', 'pass-book'), who = make('p', 'pass-who'), sign = make('span', 'pass-icon', passport.animal === null ? '🛸' : ANIMAL_ART[passport.animal]), called = make('b', '', nameWords(passport.name)), stamps = stampRow(passport.stamps, INTRO_STAMPS);
    sign.setAttribute('aria-hidden', 'true');
    called.translate = false;
    who.append(sign, called);
    book.append(who, stamps);
    book.dataset.cover = passport.cover;
    cheer();
    celebrate();
    show(4, 'Your passport is ready', kept ? 'It is kept in this browser only. You find it under Passport.' : 'This browser would not keep it, so it lasts until you close this page.', book, ...(kept ? [covers(book, passport)] : []), make('p', 'pass-note', 'I will show both our passports when we land.'), ...(kept ? [make('p', 'pass-note', 'If you like, I will also show you the Journey of Life on Earth.')] : []), row(press('On to the flight', done)));
  }

  if (known && wanted) name(); else kind();
}
