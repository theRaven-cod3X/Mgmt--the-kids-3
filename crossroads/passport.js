// Pip's passport page (passport.html): the passport behind its PIN. Making one is the same journey as on Mars
// (passport-steps.js), and passport control (passport-desk.js) follows at once, because this page has no flight. The
// rules are in passport-core.js and the keeping in passport-store.js. Nothing on this page is sent.
import { BOARD_OPEN, boardCard, boardLink, isYoung, AGE_GROUPS, COVERS, HIDDEN, JOBS, NO_MARK, NO_TUNE, WEARS, markCells, markOf, ledgerRecord, lanternsLit, medalFor, nameWords, opens } from './passport-core.js';
import { MOST_PILOTS, keptJourney, coverKept, jobKept, markKept, soundKept, tuneKept, worldKept, wearKept, lockToYoungest, forget, keepAge, keptAge, keptPassport, keptPilots } from './passport-store.js';

const ANIMALS = [['🐀', 'Rat'], ['🐂', 'Ox'], ['🐅', 'Tiger'], ['🐇', 'Rabbit'], ['🐉', 'Dragon'], ['🐍', 'Snake'], ['🐎', 'Horse'], ['🐐', 'Goat'], ['🐒', 'Monkey'], ['🐓', 'Rooster'], ['🐕', 'Dog'], ['🐖', 'Pig']];
// The element, not the planet: small letters here, and the page (.pp-element) writes the first one large.
const ELEMENT = { wood: 'Wood', fire: 'Fire', earth: 'earth', metal: 'Metal', water: 'Water' };
const COVER = { blue: 'Blue', green: 'Green', purple: 'Purple', red: 'Red', orange: 'Orange' };
const WEAR = { none: ['', 'Nothing'], hat: ['🎩', 'Hat'], crown: ['👑', 'Crown'], star: ['⭐', 'Star'], heart: ['❤️', 'Heart'] };
/** The jobs in Pip's crew: the word, and what Pip says to whoever takes it. @type {Record<Exclude<import('./passport-core.js').Job, 'none'>, [string, string]>} */
const JOB = {
  navigator: ['Navigator', '“You find the way, and I fly.”'],
  gardener: ['Gardener', '“With you on board, something green will grow on Mars.”'],
  inventor: ['Inventor', '“When something squeaks, you will have an idea.”'],
  storyteller: ['Storyteller', '“A long flight feels short when you tell a story.”'],
  musician: ['Musician', '“You play, and the whole rocket hums along.”'],
  watcher: ['Star-watcher', '“You see the smallest lights first.”'],
};
const AGE = { kids: ['Kids', 'Under 13'], teens: ['Teenagers', '13 to 17'], youngadults: ['Young adults', '18 to 24'], adults: ['Adults', '25 and over'] };
import { passportDesk, portrait, shareCards, tool } from './passport-desk.js';
import { NOTES, playTune, sing } from './knock.js';
import { inLanguage } from './flags.js';
import { figure } from './star-animal.js';
import { SCALE, buzz, calm, tone } from './tour-kit.js';
import { marsPage } from './navigation.js';
import { passportSteps, starsOf } from './passport-steps.js';
import { tellMars } from './passport-trip.js';
import { STAMP_ART, badgeSound, lanternBoard, stampBook, stampsFor, treasureMap } from './passport-badges.js';
import { pilotPattern } from './passport-pattern.js';

const root = /** @type {HTMLElement} */ (document.getElementById('passport')), maker = /** @type {HTMLElement} */ (document.getElementById('passport-make'));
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
 * @param {string} title @param {(HTMLElement | string)[]} parts */
function show(title, ...parts) {
  const heading = make('h2', title);
  heading.tabIndex = -1;
  maker.hidden = true;
  maker.replaceChildren();
  root.replaceChildren(heading, ...parts.map((part) => typeof part === 'string' ? make('p', part) : part));
  root.hidden = false;
  heading.focus({ preventScroll: true });
}

/** The tool of a job as a small picture. @param {import('./passport-core.js').Job} job */
function toolPicture(job) {
  const one = make('span', '', 'pp-tool-sign');
  one.setAttribute('aria-hidden', 'true');
  one.innerHTML = `<svg viewBox="-1 -1 38 34" focusable="false">${tool(job)}</svg>`;
  return one;
}

/** The portrait is a toy: a tap makes the animal and its tool hop. @param {import('./passport-core.js').Passport} passport */
function face(passport) {
  const one = press('', () => {
    one.classList.remove('now');
    void one.offsetWidth;
    one.classList.add('now');
    tone(SCALE[step++ % SCALE.length]);
    buzz(15);
  }, 'pp-portrait');
  let step = 0;
  one.dataset.cover = passport.cover;
  one.setAttribute('aria-label', 'My animal');
  one.append(portrait(passport, passport.animal === null ? [] : starsOf(passport.animal)));
  return one;
}

/** Both pages of the passport take the element's colour, here behind the PIN only, and the cover's.
 * @param {HTMLElement} box @param {import('./passport-core.js').Passport} passport */
function dress(box, passport) {
  if (passport.element) box.dataset.element = passport.element;
  box.dataset.cover = passport.cover;
  const all = stampsFor(passport.age);
  box.classList.toggle('full', medalFor(all.filter((stamp) => passport.stamps.includes(stamp)).length, all.length) === 'gold');
  return box;
}

/** The pilot's own page: the portrait, the made-up name, the job, four small counts that lead to their pages, and the line
 * of capitals that every passport has at its foot. That line holds the name and nothing else.
 * @param {import('./passport-core.js').Passport} passport @param {boolean} [kept] without a kept passport there is no page to choose on */
function card(passport, kept = true) {
  const box = make('div', '', 'pp-card'), words = make('div', '', 'pp-who'), tiles = make('div', '', 'pp-tiles'), foot = make('p', '', 'pp-capitals');
  const [icon, animal] = passport.animal === null ? ['🛸', ''] : ANIMALS[passport.animal];
  const sign = make('span', icon, 'animal'), called = make('b', nameWords(passport.name)), line = make('small');
  sign.setAttribute('aria-hidden', 'true');
  called.translate = false;
  line.append(sign, ' ');
  if (passport.element) line.append(make('span', ELEMENT[passport.element], 'pp-element'), ' ', make('span', animal), ' · ');
  line.append(make('span', AGE[passport.age][0]));
  words.append(/** @type {HTMLElement} */ (/** @type {unknown} */ (markPicture(passport.mark))), called, line);
  if (passport.job === 'none') { if (kept) words.append(press('Choose a job', () => turn('mine', '.pp-jobs'), 'pp-job-way')); } else {
    const job = make('p', '', 'pp-job-now');
    job.append(toolPicture(passport.job), make('span', JOB[passport.job][0]));
    words.append(job, make('p', JOB[passport.job][1], 'pp-job-said'));
  }
  const list = stampsFor(passport.age), met = ANIMALS.filter((_, one) => one === passport.animal || passport.met.includes(one)).length;
  for (const [art, got, all, name, page, place] of /** @type {const} */ ([['🪪', list.filter((stamp) => passport.stamps.includes(stamp)).length, list.length, 'My stamps', 'stamps', ''],
    ['🏮', lanternsLit(passport).filter(Boolean).length, 12, 'Pip’s cabin', 'cabin', ''], ['🐾', met, ANIMALS.length, 'Sticker album', 'stamps', '.pp-album'], ['⭐', passport.found.length, HIDDEN.length, 'Hidden stars', 'stamps', '.vn-pp-hidden']])) {
    const one = press('', () => turn(page, place), 'pp-tile'), picture = make('span', art), count = make('b', `${got} / ${all}`);
    picture.setAttribute('aria-hidden', 'true');
    count.translate = false;
    count.dir = 'ltr';
    one.append(picture, count, make('span', name));
    tiles.append(one);
  }
  foot.textContent = ('P<PIP<<' + nameWords(passport.name).toUpperCase().replace(/[^A-Z]+/g, '<')).padEnd(30, '<').slice(0, 30);
  foot.translate = false;
  foot.dir = 'ltr';
  foot.setAttribute('aria-hidden', 'true');
  box.append(face(passport), words, tiles, foot);
  return dress(box, passport);
}

/** The page of stamps. @param {import('./passport-core.js').Passport} passport */
function leaf(passport) {
  const box = make('div', '', 'pp-leaf'), stamps = make('div', '', 'pp-book');
  stamps.append(...stampBook(passport));
  box.append(stamps);
  return dress(box, passport);
}

/** A job in Pip's crew. The pilot picks it and can change it or give it back; no game and no answer decides it.
 * @param {import('./passport-core.js').Passport} passport @param {boolean} kept @returns {HTMLElement[]} */
function jobs(passport, kept) {
  if (!kept) return [];
  const row = make('div', '', 'pp-jobs'), said = make('p', '', 'pp-job-said');
  row.setAttribute('role', 'group');
  row.setAttribute('aria-label', 'Your job in Pip’s crew');
  said.setAttribute('role', 'status');
  if (passport.job !== 'none') said.textContent = JOB[passport.job][1];
  for (const job of JOBS) {
    if (job === 'none') continue;
    const one = press('', () => {
      const now = passport.job === job ? 'none' : job;
      if (!jobKept(now)) return;
      passport.job = now;
      for (const other of row.children) other.setAttribute('aria-pressed', String(other === one && now !== 'none'));
      said.textContent = now === 'none' ? '' : JOB[now][1];
      if (now !== 'none') { tone(SCALE[JOBS.indexOf(now)]); buzz(15); }
      redraw(passport);
      document.dispatchEvent(new CustomEvent('pip-passport', { detail: 'job' })); // the cabin draws the tool too
    }, 'pp-job');
    one.append(toolPicture(job), make('span', JOB[job][0]));
    one.setAttribute('aria-pressed', String(passport.job === job));
    row.append(one);
  }
  return [make('h3', 'Your job in Pip’s crew', 'pp-cover-title'), make('p', 'Pip has six jobs on board. Take the one you like. You can change it at any time.'), row, said];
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

/** Draw your own melody: sixteen beats with one of five notes each, or a rest. It is kept with the passport on this device,
 * and plays at the lift-off (crossroads.js) and at the goodbye (goodbye.js).
 * @param {import('./passport-core.js').Passport} passport @param {boolean} kept @returns {HTMLElement[]} */
function melody(passport, kept) {
  if (!kept) return [];
  const board = make('div', '', 'pp-tune'), notes = [...passport.tune].map(Number), row = make('div', '', 'pp-wears');
  let hush = () => {}, playing = false;
  board.setAttribute('role', 'group');
  board.setAttribute('aria-label', 'Your own melody');
  const columns = notes.map((_, beat) => {
    const column = make('div');
    for (let note = NOTES; note > 0; note--) {
      const one = press('', () => { hush(); notes[beat] = notes[beat] === note ? 0 : note; sing(notes[beat]); keep(); }, 'pp-cell');
      one.translate = false;
      one.setAttribute('aria-label', `${beat + 1} · ${note}`);
      column.append(one);
    }
    board.append(column);
    return column;
  });
  const paint = () => columns.forEach((column, beat) => [...column.children].forEach((one, i) => one.setAttribute('aria-pressed', String(notes[beat] === NOTES - i))));
  const play = press('Play', () => {
    if (playing) { hush(); return; }
    playing = true;
    play.textContent = 'Stop';
    hush = playTune(notes.join(''), (beat) => {
      columns.forEach((column, i) => column.classList.toggle('now', i === beat));
      if (beat < 0) { playing = false; play.textContent = 'Play'; }
    });
  }, 'plain'), clear = press('Clear', () => { hush(); notes.fill(0); keep(); }, 'plain');
  function keep() {
    const tune = notes.join('');
    if (tuneKept(tune)) passport.tune = tune;
    play.disabled = clear.disabled = tune === NO_TUNE;
    paint();
  }
  play.disabled = clear.disabled = passport.tune === NO_TUNE;
  paint();
  row.append(play, clear);
  return [make('h3', 'Your own melody', 'pp-cover-title'), make('p', 'Tap one square for each beat. Pip plays your melody when you fly and when you say goodbye.'), board, row];
}

/** The pattern, the pilot's page and the portrait follow every choice at once. @param {import('./passport-core.js').Passport} passport @param {boolean} [grow] */
function redraw(passport, grow = false) {
  root.querySelector('.pp-pattern')?.replaceWith(pilotPattern(passport, { grow }));
  if (grow) return;
  root.querySelector('.pp-card')?.replaceWith(card(passport));
  root.querySelector('.pp-look .pp-portrait')?.replaceWith(face(passport));
  const stamps = /** @type {HTMLElement | null} */ (root.querySelector('.pp-leaf'));
  if (stamps) dress(stamps, passport);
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
  way.href = marsPage('roadmap.html#zodiac');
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
  show('Make a passport', 'I can make you a passport: your animal, a made-up name and a PIN. It stays on this device and is never sent.',
    make('p', 'You can play everything without a passport.', 'note'), press('Make my passport', () => journey(), 'go'), ...moveWay('open'), ...flying());
}

/** Without a passport the device may still keep an age group. It is shown here, with the way to remove it. */
function flying() {
  const age = keptAge();
  if (!age) return [];
  const line = make('p');
  line.append(make('span', 'This device flies as'), ': ', make('b', AGE[age][0]));
  return [line, press('Forget this', () => { forget(); if (!tellMars()) hello(); }, 'plain')];
}

/** The journey that makes a passport, as on Mars. Another pilot of the family gets one beside the others.
 * @param {import('./passport-core.js').AgeGroup | null} [age] picked by hand: then no age is asked and there is no sign */
function journey(age = null) {
  root.hidden = true;
  maker.hidden = false;
  passportSteps(maker, age, {
    wanted: age !== null,
    done: start, // no passport after all
    back: (how) => how === 'visit' ? start() : askAge(),
    made: (passport, saved) => {
      keepAge(passport.age);
      const title = make('h2', 'Passport control on Earth', 'ask');
      title.tabIndex = -1;
      maker.replaceChildren(title, passportDesk(passport, saved, () => { const kept = saved ? keptPassport() : null; open(kept?.passport || passport, Boolean(kept)); }));
      title.focus({ preventScroll: true });
      scrollTo({ top: 0, behavior: 'instant' });
    },
  });
}

function askAge() {
  const row = make('div', '', 'pp-row');
  for (const age of AGE_GROUPS) {
    const one = press('', () => { if (isYoung(age)) keepAge(age); journey(age); });
    one.append(make('b', AGE[age][0]), make('br'), make('small', AGE[age][1]));
    row.append(one);
  }
  show('How old are you?', row);
}

/** For grown-ups: how the passport is to be kept. The answer can change here at any time; nothing is sent.
 * @param {import('./passport-core.js').Passport} passport @param {boolean} kept @returns {HTMLElement[]} */
function sharing(passport, kept) {
  const ways = kept ? shareCards(passport) : [], box = make('div', '', 'passport pp-share');
  if (!ways.length) return [];
  box.append(...ways);
  return [make('h3', 'How shall I keep your passport?', 'pp-cover-title'), box];
}

// cabin.js and passport-move.js are scripts of their own, like home-print.js and for the same reason.
/** @type {typeof import('./cabin.js').pipsCabin | undefined} */
let pipsCabin;
/** @type {typeof import('./passport-move.js').moves | undefined} */
let moves;
/** The passport opens into Pip's cabin. @param {import('./passport-core.js').Passport} passport @param {boolean} kept @returns {HTMLElement[]} */
function cabin(passport, kept) {
  const spot = make('div', '', 'pp-cabin');
  const fill = () => { if (pipsCabin) spot.replaceChildren(...pipsCabin(passport, kept)); };
  fill();
  document.addEventListener('pip-passport', function follow() { if (spot.isConnected) fill(); else document.removeEventListener('pip-passport', follow); });
  if (!pipsCabin) document.addEventListener('pip-cabin', fill, { once: true });
  return [spot];
}
document.addEventListener('pip-cabin', (event) => { pipsCabin = /** @type {CustomEvent} */ (event).detail; }, { capture: true });

/** The two ways of passport-move.js: save this passport as a locked file, or open such a file here. @param {'save' | 'open'} way @returns {HTMLElement[]} */
function moveWay(way) {
  if (way === 'open' && keptPilots().pilots.length >= MOST_PILOTS) return [];
  const one = press(way === 'save' ? 'Move to a new phone' : 'I have a saved passport', () => {
    const kept = keptPassport();
    if (!moves) return;
    if (way === 'open') show('I have a saved passport', ...moves.open(() => start('Your passport is here now. Open it with your PIN.')), press('Back', () => start(), 'plain'));
    else if (kept) show('Move to a new phone', ...moves.save(kept), press('Back', () => open(kept.passport), 'plain'));
  }, 'plain pp-move-way');
  one.hidden = !moves;
  return [one];
}
document.addEventListener('pip-move', (event) => {
  moves = /** @type {CustomEvent} */ (event).detail;
  for (const way of document.querySelectorAll('.pp-move-way')) /** @type {HTMLElement} */ (way).hidden = false;
});

/** The pages of an open passport, in the look of the other long pages' views (nav.vn-tabs). @type {readonly (readonly [string, string, string])[]} */
const PAGES = [['pilot', '🪪', 'Pilot'], ['mine', '🎨', 'Make it mine'], ['stamps', '📖', 'My stamps'], ['cabin', '🏮', 'Pip’s cabin'], ['grown', '🔑', 'For grown-ups']];
/** Turn to a page of the open passport. @param {string} page @param {string} [place] what to bring into view there */
function turn(page, place = '') {
  for (const one of /** @type {NodeListOf<HTMLElement>} */ (root.querySelectorAll('.pp-page'))) one.hidden = one.dataset.page !== page;
  for (const tab of /** @type {NodeListOf<HTMLElement>} */ (root.querySelectorAll('.pp-tabs button'))) {
    if (tab.dataset.page === page) tab.setAttribute('aria-current', 'page'); else tab.removeAttribute('aria-current');
  }
  if (!place && document.activeElement?.closest('.pp-tabs')) return;
  const to = /** @type {HTMLElement | null} */ ((place && root.querySelector(`.pp-page[data-page="${page}"] ${place}`)) || root.querySelector('.pp-tabs [aria-current]'));
  if (!to) return;
  if (place) to.tabIndex = -1;
  to.focus({ preventScroll: true });
  to.scrollIntoView({ block: 'center', behavior: 'instant' });
}

/** @param {import('./passport-core.js').Passport} passport @param {boolean} [kept] @param {string} [first] the page it opens at */
function open(passport, kept = true, first = 'pilot') {
  const tabs = make('nav', '', 'pp-tabs'), look = make('div', '', 'pp-look');
  tabs.setAttribute('aria-label', 'On this page');
  for (const [page, icon, name] of PAGES) {
    const one = press('', () => turn(page)), sign = make('span', icon);
    one.dataset.page = page;
    sign.setAttribute('aria-hidden', 'true');
    one.append(sign, make('b', name));
    tabs.append(one);
  }
  look.append(face(passport));
  /** @type {Record<string, HTMLElement[]>} */
  const inside = {
    pilot: [card(passport, kept), make('p', kept ? 'It is kept in this browser only.' : 'This browser would not keep it, so it lasts until you close this page.'), ...pattern(passport), ...journeyDoor(), press('Print my passport', () => print(), 'plain'), ...homeWay()],
    mine: [...(kept ? [look] : []), ...jobs(passport, kept), ...wears(passport, kept), ...covers(passport, kept), ...drawing(passport, kept), ...melody(passport, kept), ...sounds(passport, kept)],
    stamps: [leaf(passport), make('h3', 'Treasure map', 'pp-cover-title'), /** @type {HTMLElement} */ (/** @type {unknown} */ (treasureMap(passport))), ...album(passport), ...story(passport)],
    cabin: [...cabin(passport, kept), lanternBoard(passport)],
    grown: [...sharing(passport, kept), ...corner(), ...(kept ? moveWay('save') : []), ...ledger(passport), ...board(passport)],
  };
  for (const [page] of PAGES) if (!inside[page].length) tabs.querySelector(`[data-page="${page}"]`)?.remove();
  show('Your passport', tabs, ...PAGES.filter(([page]) => inside[page].length).map(([page]) => {
    const one = make('div', '', 'pp-page');
    one.dataset.page = page;
    one.append(...inside[page]);
    return one;
  }), press('Lock', () => { lockToYoungest(); document.dispatchEvent(new CustomEvent('pip-passport', { detail: 'locked' })); if (!tellMars()) start(); }), ...(kept ? [press('Forget me', () => sure(passport), 'leave')] : []));
  for (const one of /** @type {NodeListOf<HTMLElement>} */ (root.querySelectorAll('.pp-page'))) one.hidden = one.dataset.page !== first;
  tabs.querySelector(`[data-page="${first}"]`)?.setAttribute('aria-current', 'page');
}

/** The closed passport. It is seen without the PIN, so it shows only what the first screen and the passport's menu show
 * without one: the cover's colour, the animal with what it wears, and the made-up name.
 * @param {import('./passport-core.js').Passport} passport */
function shut(passport) {
  const book = make('div', '', 'pp-shut'), front = make('div', '', 'pp-front'), seal = make('span', '', 'pp-seal'), called = make('b', nameWords(passport.name));
  book.dataset.cover = passport.cover;
  called.translate = false;
  seal.setAttribute('aria-hidden', 'true');
  seal.innerHTML = '<svg viewBox="-34 -34 68 68" focusable="false"></svg>';
  if (passport.animal === null) seal.textContent = '🛸';
  else { const one = figure(passport.animal, passport.wear, '#FFCE63'); one.setAttribute('transform', `translate(-20 ${passport.wear === 'none' ? -16 : -10}) scale(1.12)`); seal.firstElementChild?.append(one); }
  front.append(seal, called);
  book.append(front);
  return book;
}

/** Where a passport leads: the old calendar and a roadmap for play. Every age may go; only grown-ups are asked for a birth date there. @returns {HTMLElement[]} */
function journeyDoor() {
  const box = make('div', '', 'passport pp-journey'), way = make('a', 'Open the Journey of Life', 'pp-journey-way');
  way.href = 'bazi.html';
  box.append(make('p', 'An old calendar, five elements and a roadmap for play. The player chooses the journey.'), way);
  return [make('h3', 'The Journey of Life', 'pp-cover-title'), box];
}

/** For grown-ups: what this device keeps, in plain words. Shown under every open passport. @returns {HTMLElement[]} */
function corner() {
  return [make('h3', 'For grown-ups', 'pp-ledger'), ...['This device keeps a made-up name, an animal and its element, an age group, the badges, the presents you caught, your knock, what you chose and drew here, and a PIN lock. Nothing else.', 'The stamps of the garden and the workshop and the pictures in the cabin are kept with it.', 'The age is used once to find the animal and the age group. It is never kept.', BOARD_OPEN ? 'Nothing is sent, unless a grown-up publishes a card on the visitors’ board. There is no account here, no tracking and no advertising.' : 'Nothing is sent. There is no account, no tracking and no advertising.', 'The PIN is a curtain, not a safe. Someone who knows computers and has this device could read what is kept.', 'Each family member can have a passport with their own PIN. “Lock” puts the youngest pilot back in the seat.', '“Forget me” removes a passport from this device for good.', ...(keptJourney() ? ['A Journey of Life is kept on this device too, locked with a password of its own. It is deleted on its own page, or with the last passport.'] : [])].map((line) => make('p', line, 'pp-ledger pp-corner'))];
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
  go.disabled = !BOARD_OPEN; // while the board is closed the button only shows where publishing will be
  const shows = () => ({ animal: ticks.animal.checked, stamps: ticks.stamps.checked, stars: ticks.stars.checked });
  // Open: the adults' page asks for the sign-in and the username. Only the ticked facts go with the visitor.
  go.addEventListener('click', () => { const way = boardLink(passport, shows()); if (way) location.href = inLanguage(way); });
  function draw() {
    const card = boardCard(passport, input.value, shows());
    view.hidden = !card;
    input.setAttribute('aria-invalid', String(!card && input.value.trim() !== ''));
    if (!card) return;
    view.textContent = [card.name + '#····', card.animal === undefined ? '' : ANIMALS[card.animal][0], card.stamps ? card.stamps.map((stamp) => STAMP_ART[stamp][0]).join('') : '', card.stars === undefined ? '' : '★ ' + card.stars].filter(Boolean).join('  ');
  }
  input.addEventListener('input', draw);
  draw();
  if (BOARD_OPEN) return [make('h3', 'The visitors’ board', 'pp-ledger'), make('p', 'Choose what your card shows. On our page for grown-ups you sign in, pick a username or stay anonymous, and publish. You can delete your card there at any time.', 'pp-ledger'), picks, go].map((one) => { one.classList.add('pp-board'); return one; });
  return [make('h3', 'The visitors’ board', 'pp-ledger'), make('p', 'Grown-ups may one day sign in and put a card on our visitors’ board. Choose a username and what the card shows.', 'pp-ledger'), label, hint, picks, view,
    make('p', 'The board is not open yet, so nothing is sent or kept. Your number comes when you publish.', 'pp-ledger'), go].map((one) => { one.classList.add('pp-board'); return one; });
}

/** @param {import('./passport-core.js').Passport | null} passport the open passport to go back to, or none from the PIN screen */
function sure(passport) {
  show('Forget your passport?', 'Your name, your animal and your stamps are removed from this device. This cannot be undone.',
    press('Keep my passport', () => passport ? open(passport) : start(), 'go'), press('Yes, forget me', () => { forget(); document.dispatchEvent(new CustomEvent('pip-passport', { detail: 'forgotten' })); if (!tellMars()) start(); }, 'leave'));
}

/** The home print, for a device with two pilots or more. It opens without a PIN and shows nothing that needs one. A child
 * alone is not told that others are missing. @returns {HTMLElement[]} the way to it */
// home-print.js is a script of its own on this page and calls when it is there. So the passport still opens on a server
// whose list of files (deploy/vps-setup.sh) is older than this page, only without the way to the home print.
/** @type {typeof import('./home-print.js').homePrint | undefined} */
let homePrint;
function homeWay() {
  if (keptPilots().pilots.length < 2) return [];
  const way = press('Our home print', home, 'plain pp-home-way');
  way.hidden = !homePrint;
  return [way];
}
function home() {
  if (homePrint) show('Our home print', 'Every pilot on this device has a ring in this house. Tap yours.', ...homePrint(keptPilots().pilots.map(({ passport }) => passport)), press('Back', () => start(), 'plain'));
}
document.addEventListener('pip-home-print', (event) => {
  homePrint = /** @type {CustomEvent} */ (event).detail;
  if (document.documentElement.dataset.leaving !== undefined) return;
  for (const way of document.querySelectorAll('.pp-home-way')) /** @type {HTMLElement} */ (way).hidden = false;
  if (location.hash === '#home') start();
});

/** A world from the garden arrives after the # (playground/kids.js) and hangs in the flying pilot's cabin. @returns {string} what to say */
function hang() {
  const world = /^#hang-([0-9a-f]{64})$/.exec(location.hash)?.[1];
  if (!world) return '';
  history.replaceState(history.state, '', location.pathname + location.search);
  let went = 'no';
  try { went = worldKept(world); } catch { /* an empty picture is no picture */ }
  return went === 'kept' ? 'Your picture hangs in the cabin now. Open your passport to see it.' : went === 'full' ? 'Six pictures hang here already. Take one down, then bring the new one.' : '';
}

/** @param {string} [news] what has just happened, said above the PIN */
function start(news = '') {
  const hung = hang();
  news ||= hung;
  if (location.hash === '#home' && homePrint) { history.replaceState(history.state, '', location.pathname + location.search); if (keptPilots().pilots.length > 1) return home(); }
  // Another pilot of the family: the passport button's "Make a passport" comes here to add one beside the others.
  if (location.hash === '#new') { history.replaceState(history.state, '', location.pathname + location.search); if (keptPilots().pilots.length < MOST_PILOTS) return journey(); }
  const kept = keptPassport();
  if (!kept) return hello();
  const book = shut(kept.passport), first = news && hung ? 'cabin' : 'pilot';
  const row = make('div', '', 'pp-row'), said = make('p', '', 'said'), label = make('label', 'PIN'), input = make('input', '', 'pin');
  said.setAttribute('role', 'alert');
  Object.assign(input, { type: 'password', inputMode: 'numeric', maxLength: 4, autocomplete: 'off' });
  label.append(input);
  row.append(label);
  show('Welcome back', ...(news ? [make('p', news, 'note')] : []), book, row, said,
    press('Open my passport', async () => {
      if (book.classList.contains('open')) return;
      if (!await opens(input.value, kept)) { said.textContent = 'That PIN does not open this passport.'; input.value = ''; input.focus(); return; }
      input.value = '';
      keepAge(kept.passport.age, { unlocked: true });
      book.classList.add('open'); // the cover turns, in a quarter of a second
      if (!calm.matches && !document.body.classList.contains('vn-larger')) await new Promise((done) => { setTimeout(done, 250); });
      if (book.isConnected) open(kept.passport, true, first);
    }, 'go'),
    press('I forgot my PIN', () => sure(null), 'plain'), ...moveWay('open'), ...homeWay());
}

if (document.documentElement.dataset.leaving === undefined) start(); // else the page is on its way to malign.io and back (shell.js)
// The same link on this very page changes the address only.
addEventListener('hashchange', () => { if (location.hash === '#new' || location.hash === '#home' || location.hash.startsWith('#hang-')) start(); });
