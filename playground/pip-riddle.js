// Pip's little books: choose an age, one of its books and a language. Young children can also play some pages here.
// The lists of links on the page need no script. Nothing is counted, kept or sent, and every page can be skipped.

const byId = (/** @type {string} */ id) => globalThis.document?.getElementById(id) ?? null;

// ---------- One picker for every age and book ----------
/** @typedef {{ link: HTMLAnchorElement, name: string, title: string, lang: string, dir: string }} Edition */
/** @type {Record<string, { list: string, about: string }>} */
const SHELF = {
  dreams: { list: '#book-dreams .book', about: 'A bridge to the moon, hops, stomps and one brave little step. Read it on a lap. 50 pages.' },
  weather: { list: '#book-weather .book', about: 'The weather inside, four ways to cool down, and brave steps. 50 pages.' },
  map: { list: '#book-map .book', about: 'A map to write in: dreams, storms, a quiet lake and a ladder for fears. 50 pages.' },
  still: { list: '#book-still .book', about: 'Dreams, loud emotions, and fears that don’t get to drive. With numbers to call. 50 pages.' },
  grown: { list: '#book-grown .book', about: 'How to read with a child, and gentle pages for a goodbye. 50 pages.' },
  heart: { list: '#book-heart .book', about: 'Old stories, new dreams and small brave steps, for everyone who has been young for a long time. Large print. 50 pages.' },
  little: { list: '#little-books .book', about: 'The whole first book. It also talks about death, so read it together. 66 pages.' },
  ai: { list: '#ai-books .book', about: 'A Christmas picture book: an AI is nothing to be afraid of. 19 pages.' },
  pets: { list: '#pet-books .book', about: 'A joke book to read to your pet in a silly voice. 65 pages.' },
};

/** Every edition of one book, by its code. @param {string} list @returns {Map<string, Edition>} */
function editionsOf(list) {
  const editions = new Map();
  for (const link of document.querySelectorAll(list)) {
    const label = link.querySelector('span[lang], span[translate]');
    const code = link.querySelector('b')?.textContent?.toLowerCase();
    if (!(link instanceof HTMLAnchorElement) || !(label instanceof HTMLElement) || !code) continue;
    const pet = code === 'cat' ? '🐱 Meow' : code === 'dog' ? '🐶 Woof' : '';
    editions.set(code, { link, name: pet || label.firstChild?.textContent?.trim() || code, title: label.querySelector('small')?.textContent || '', lang: pet ? 'en' : label.lang, dir: label.dir || 'ltr' });
  }
  return editions;
}

// The books for readers of 18 and over (data-adult) have no file on this site: a grown-up signs in and reads them on the
// adults' own site. Here they show what they are and the way there, which leads through Mars.
const CLOSED = 'For readers aged 18 and over. A grown-up signs in to read this book. The way there is through Mars.';
const THROUGH_MARS = 'https://malign.io/#adults-books';

const picker = byId('book-picker');
const language = picker?.querySelector('select');
const download = picker?.querySelector('a');
if (picker && language && download) {
  const about = byId('book-about');
  const cover = byId('book-cover');
  const onlyEnglish = byId('book-english');
  const size = byId('book-size'), openNote = size?.textContent || '', get = download.textContent || '';
  let closed = false;
  const ages = [...document.querySelectorAll('#age-pick a')].filter((a) => a instanceof HTMLAnchorElement);
  const from = (/** @type {Element} */ a) => Number(a.closest('li')?.dataset.from);
  // Younger ages keep their place on every older shelf: the newest book first, back to the first one.
  const covers = [...document.querySelectorAll('.book-trio a')].filter((a) => a instanceof HTMLAnchorElement).sort((a, b) => from(b) - from(a));
  const shelf = document.querySelector('.book-trio');
  for (const a of covers) { const place = a.closest('li'); if (shelf && place) shelf.append(place); }
  /** @type {Map<string, Edition>} */
  let editions = new Map();
  /** The language last chosen by hand, kept while a book has no copy in it. */
  let wanted = '';

  const showEdition = () => {
    const edition = editions.get(language.value);
    if (!edition) return;
    language.lang = edition.lang;
    language.dir = edition.dir;
    if (closed) return;
    download.href = edition.link.href;
    download.dataset.tip = edition.link.dataset.tip || '';
    download.setAttribute('aria-label', 'Get PDF · ' + edition.name);
    // The site speaks a few languages that the books do not speak yet.
    if (onlyEnglish) onlyEnglish.hidden = !!wanted || editions.has(document.documentElement.lang);
    // Only the Little Book has a picture of its first page in every language.
    if (cover && editions.size > 5 && byId('little-books')?.contains(edition.link)) cover.className = 'cover cover-' + language.value.toUpperCase();
  };
  /** The books with a title for every language carry it in the language of the reader. */
  const nameCovers = () => {
    for (const a of covers) {
      const all = editionsOf(SHELF[a.dataset.book || 'dreams'].list);
      const edition = all.get(wanted) || all.get(document.documentElement.lang) || all.get('en');
      for (const title of [a.querySelector('b[translate]'), document.querySelector(`${a.hash} > summary[translate]`)]) {
        if (title instanceof HTMLElement && edition) Object.assign(title, { textContent: edition.title, lang: edition.lang, dir: edition.dir });
      }
    }
  };
  /** @param {string} key */
  const showBook = (key) => {
    const kept = wanted || document.documentElement.lang;
    editions = editionsOf(SHELF[key].list);
    const inOrder = [...editions].sort(([a, x], [b, y]) => Number(a.length > 2) - Number(b.length > 2) || x.name.localeCompare(y.name, 'en'));
    language.replaceChildren(...inOrder.map(([code, { name, lang, dir }]) => Object.assign(new Option(name, code), { lang, dir, translate: false })));
    language.value = editions.has(kept) ? kept : 'en';
    if (about) about.textContent = SHELF[key].about;
    closed = covers.some((a) => a.dataset.book === key && a.dataset.adult !== undefined);
    if (size) size.textContent = closed ? CLOSED : openNote;
    download.textContent = closed ? 'To the books through Mars' : get;
    for (const part of picker.querySelectorAll('.book-actions :is(label, select)')) if (part instanceof HTMLElement) part.hidden = closed;
    if (onlyEnglish) onlyEnglish.hidden = true;
    if (closed) {
      download.href = THROUGH_MARS;
      delete download.dataset.tip;
      download.removeAttribute('aria-label');
    }
    for (const a of covers) {
      if (a.dataset.book === key) a.setAttribute('aria-current', 'true');
      else a.removeAttribute('aria-current');
    }
    showEdition();
  };
  /** Shows one age's books: its own book first, then those for everyone younger. Young adults have no book of their own
   * yet, so their shelf opens at the one named in data-opens. @param {string} age */
  const showAge = (age) => {
    for (const a of ages) {
      if (a.dataset.age === age) a.setAttribute('aria-current', 'true');
      else a.removeAttribute('aria-current');
    }
    const opens = ages.find((a) => a.dataset.age === age)?.dataset.opens;
    for (const a of opens ? [...covers.filter((a) => a.dataset.book === opens), ...covers.filter((a) => a.dataset.book !== opens)] : covers) {
      const place = a.closest('li');
      if (!place) continue;
      place.hidden = from(a) > Number(age);
      place.parentElement?.append(place); // the book the shelf opens at stands first
    }
    // The pages to play are for young children.
    document.body.classList.toggle('no-play', !['3', '6'].includes(age));
    nameCovers();
    showBook(covers.find((a) => a.closest('li')?.id === 'age-' + age)?.dataset.book || opens || 'dreams');
  };
  const ageAsked = () => ages.find((a) => a.hash === location.hash)?.dataset.age;
  for (const a of ages) {
    a.addEventListener('click', (event) => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      showAge(a.dataset.age || '3');
    });
  }
  // A link such as pip-books.html#age-9 opens at that age.
  addEventListener('hashchange', () => { const age = ageAsked(); if (age) showAge(age); });
  for (const a of covers) {
    a.addEventListener('click', (event) => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      showBook(a.dataset.book || 'dreams');
      // A long shelf pushes the language and the button off a phone's screen.
      picker.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    });
  }
  language.addEventListener('change', () => { wanted = language.value; nameCovers(); showEdition(); });
  // The shell sets the page's language from its own script, a moment later or earlier than this one.
  showAge(ageAsked() || '3');
  picker.hidden = false;
}

// ---------- Pages to play ----------
/** @typedef {{ pic: string, label: string, say: string, right?: boolean, mood?: string }} Answer a picture, a word and what Pip says */
/** @typedef {{ chapter: number, ask: string, scene: string, answers: Answer[] }} Page */

/** @param {string} pic @param {string} label @param {string} say @param {boolean} [right] @param {string} [mood] @returns {Answer} */
const answer = (pic, label, say, right = false, mood = '') => ({ pic, label, say, right, mood });

/** Chapters for children under six, from The Little Book of Pip. The later ones are for reading with a grown-up, never for play. */
export const CHAPTERS = [
  { name: 'Hello, Pip', age: '3+' }, { name: 'Being brave', age: '3+' }, { name: 'Let’s play', age: '4+' },
  { name: 'Safe and strong', age: '4+' }, { name: 'Music, colours and dreams', age: '4+' }, { name: 'Everything changes', age: '5+' },
];

const INK = '#171433';
const pip = (/** @type {number} */ x, /** @type {number} */ y, w = 40, more = '') => `<use href="#book-pip" x="${x}" y="${y}" width="${w}" height="${w * 1.25}"${more}/>`;
const star = (/** @type {number} */ x, /** @type {number} */ y, w = 26, more = '') => `<use href="#book-star" x="${x}" y="${y}" width="${w}" height="${w}"${more}/>`;
const drawing = (/** @type {string} */ inside) => `<svg viewBox="0 0 320 150" aria-hidden="true" focusable="false">${inside}</svg>`;
const dot = (/** @type {string} */ colour, r = 20) => `<svg viewBox="0 0 48 48" aria-hidden="true" focusable="false"><circle cx="24" cy="24" r="${r}" fill="${colour}" stroke="${INK}" stroke-width="3"/></svg>`;
/** A tree in one season. @param {number} x @param {string} crown @param {string} [more] */
const tree = (x, crown, more = '') => `<g transform="translate(${x} 0)"><path d="M0 128V78m0 24-14-16m14 6 14-16" stroke="#7A4A22" stroke-width="8" stroke-linecap="round" fill="none"/>${crown ? `<circle cy="58" r="30" fill="${crown}" stroke="${INK}" stroke-width="3"/>` : ''}${more}</g>`;
const square = (/** @type {number} */ x, /** @type {number} */ y, live = false, more = '') =>
  `<rect x="${x}" y="${y}" width="36" height="36" fill="${live ? '#7CCB1E' : '#FFF'}" stroke="${INK}" stroke-width="3"${more}/>`;
const claps = [22, 11, 22, 11].map((r, i) => `<circle cx="${50 + i * 52}" cy="75" r="${r}" fill="${['#E5202B', '#FF9B21', '#FFE234', '#6CC31D'][i]}" stroke="${INK}" stroke-width="3" class="beat beat-${i}"/>`).join('');
const stars = (/** @type {number} */ left, /** @type {number} */ many) => Array.from({ length: many }, (_, i) =>
  star(left + (i % 2) * 34, 18 + Math.floor(i / 2) * 25, 24)).join('');

const DARK = 'That makes the dark smaller. It was only the wind saying goodnight.';

/** Two pages from each chapter, in the book's order. @type {readonly Page[]} */
export const PAGES = [
  { chapter: 0, ask: 'Count the Pips. Then count the stars. Which are more?',
    scene: drawing([[14, 12], [92, 70], [176, 10], [256, 72]].map(([x, y]) => pip(x, y)).join('') + [[62, 20], [30, 98], [140, 22], [156, 104], [232, 24], [224, 104]].map(([x, y]) => star(x, y, 26, ' class="wins"')).join('')),
    answers: [answer('🌈', 'Pips', 'Point at each one and count out loud.'), answer('⭐', 'Stars', 'Yes! Four Pips and six stars.', true), answer('🤝', 'The same', 'Point at each one and count out loud.')] },
  { chapter: 0, ask: 'My favourite word means hi in two countries. Which one is it?',
    scene: drawing(pip(110, 6, 100, ' class="waves"')),
    answers: [answer('👋', 'Ahoj', 'Ahoj! It means hi in Czech and in Slovak. One word, two homes!', true), answer('🤖', 'Beep', 'That’s my light saying hello. Try another one!'), answer('👻', 'Boo', 'Boo is for tickling, not for hello. Try another one!')] },
  { chapter: 1, ask: 'What is AI?',
    scene: drawing(`${pip(46, 14, 88)}<path d="M168 30h112a12 12 0 0 1 12 12v44a12 12 0 0 1-12 12h-76l-26 20 4-20h-14a12 12 0 0 1-12-12V42a12 12 0 0 1 12-12Z" fill="#FFF" stroke="${INK}" stroke-width="3"/><text x="224" y="78" text-anchor="middle" font-size="38" font-weight="900" fill="${INK}">?</text>`),
    answers: [answer('👾', 'A monster', 'It has no teeth and no tummy. Guess again!'), answer('🪄', 'Magic', 'No magic! It makes guesses from what people wrote. Guess again!'), answer('🔧', 'A tool', 'Yes! People make it, like a spoon or a bike. It can be wrong, so check big things with a grown-up.', true)] },
  { chapter: 1, ask: 'It’s dark, and something goes creak! What helps?',
    scene: drawing(`<rect width="320" height="150" fill="#1D2A66" class="dark"/><path d="M262 22a26 26 0 1 0 22 38 22 22 0 0 1-22-38Z" fill="#FFE234"/><circle cx="160" cy="80" r="70" fill="#FFE88A" class="glow"/>${pip(116, 18, 88)}`),
    answers: [answer('💡', 'A night light', DARK, true), answer('🎵', 'A song', DARK, true), answer('🧸', 'A cuddle', DARK, true)] },
  { chapter: 2, ask: 'Six stars and seven stars. Which sign fits?',
    scene: drawing(`<path d="M160 20Q86 2 8 16v112q78-14 152 6 74-20 152-6V16Q234 2 160 20Z" fill="#FFF" stroke="${INK}" stroke-width="3"/><path d="M160 20v114" stroke="${INK}" stroke-width="3"/>${stars(24, 6)}${stars(234, 6)}${star(251, 93, 24, ' class="wins"')}<g text-anchor="middle" font-size="40" font-weight="900" fill="${INK}"><text x="116" y="88">6</text><text x="206" y="88">7</text></g>`),
    answers: [answer('>', 'Greater than', 'Open the wide end towards the bigger number.'), answer('<', 'Less than', 'Yes! Six is less than seven.', true), answer('=', 'Equal to', 'One page has an extra star. Try again!')] },
  { chapter: 2, ask: 'An empty square has three green friends. What happens?',
    scene: drawing([0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => square(106 + (i % 3) * 36, 20 + Math.floor(i / 3) * 36, [0, 2, 7].includes(i), i === 4 ? ' class="wakes"' : '')).join('')),
    answers: [answer('🌱', 'It wakes up', 'Yes! Three friends wake it up. That’s how my garden grows.', true), answer('💤', 'It stays asleep', 'Count its green friends. One, two, three… Try again!')] },
  { chapter: 3, ask: 'Someone online asks where you live. What do you do?',
    scene: drawing(`<rect x="26" y="14" width="78" height="122" rx="12" fill="#FFF" stroke="${INK}" stroke-width="4"/><path d="M40 72l25-22 25 22v32H40Z" fill="#FFB3C7" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/><path d="M58 104V84h14v20" fill="#FFF" stroke="${INK}" stroke-width="3"/><text x="65" y="42" text-anchor="middle" font-size="24" font-weight="900" fill="${INK}">?</text>${pip(180, 14, 92)}`),
    answers: [answer('🧑', 'Tell a grown-up', 'Yes! Your home is private. Telling a grown-up is never wrong.', true), answer('🏠', 'Tell them', 'Stop first! Your name, home and school are private. Try again!'), answer('📷', 'Send a photo', 'Stop first! Your photos are private too. Try again!')] },
  { chapter: 3, ask: 'Which words make a heart feel warm?',
    scene: drawing('<path d="M160 132C40 62 98-4 160 46c62-50 120 16 0 86Z" fill="#FF7AA8" stroke="#171433" stroke-width="4" class="heart"/><path d="M142 72v6m36-6v6" stroke="#171433" stroke-width="7" stroke-linecap="round"/><path d="M146 92q14 12 28 0" fill="none" stroke="#171433" stroke-width="5" stroke-linecap="round"/>'),
    answers: [answer('🤲', 'Can I help?', 'Warm! “Thank you” and “well done” are warm words too.', true), answer('🚪', 'Go away', 'Brr, that feels cold. Try another one!'), answer('🙃', 'You are silly', 'Hmm, that can hurt a little. Try another one!')] },
  { chapter: 4, ask: 'Mix red and yellow. Which colour do you get?',
    scene: drawing(`<circle cx="112" cy="75" r="46" fill="#E5202B" stroke="${INK}" stroke-width="4" class="mix mix-a"/><circle cx="208" cy="75" r="46" fill="#FFE234" stroke="${INK}" stroke-width="4" class="mix mix-b"/><circle cx="160" cy="75" r="50" fill="#FF9B21" stroke="${INK}" stroke-width="4" class="mixed"/>`),
    answers: [answer(dot('#6CC31D'), 'Green', 'Green is yellow and blue. Try again!'), answer(dot('#FF9B21'), 'Orange', 'Orange, like the dust on Mars!', true), answer(dot('#8247C9'), 'Purple', 'Purple is red and blue. Try again!')] },
  { chapter: 4, ask: 'Big circle: clap. Small circle: tap your knees. What comes next?',
    scene: drawing(`${claps}<text x="270" y="92" text-anchor="middle" font-size="48" font-weight="900" fill="${INK}">?</text>`),
    answers: [answer(dot('#3F7DE8', 21), 'Clap', 'Clap! Big, small, big, small, big. Can you make your own?', true), answer(dot('#3F7DE8', 10), 'Tap', 'Say it out loud: big, small, big, small… Try again!')] },
  { chapter: 5, ask: 'Spring, summer, autumn. What comes next?',
    scene: drawing(`<path d="M10 128h300" stroke="${INK}" stroke-width="4" stroke-linecap="round"/>${tree(54, '#FFB3D1')}${tree(126, '#6CC31D')}${tree(198, '#FF9B21')}<g class="winter">${tree(270, '', '<path d="M-24 40h.1M0 26h.1M22 44h.1M-10 58h.1M12 64h.1" stroke="#3F7DE8" stroke-width="8" stroke-linecap="round"/>')}</g><text x="270" y="86" text-anchor="middle" font-size="48" font-weight="900" fill="${INK}" class="unknown">?</text>`),
    answers: [answer('🌸', 'Spring', 'Not yet! First the tree needs a rest. Try again!'), answer('❄️', 'Winter', 'Yes! The tree rests. Then spring comes, and new leaves grow.', true), answer('☀️', 'Summer', 'That was before the leaves turned gold. Try again!')] },
  { chapter: 5, ask: 'Feelings are like weather. What is yours today?',
    scene: drawing(`<circle cx="160" cy="75" r="62" fill="#BFE0FF" class="balloon"/>${pip(116, 18, 88)}`),
    answers: [answer('☀️', 'Sunny', 'Happy! Who can you share your sunshine with?', true), answer('☁️', 'Cloudy', 'A bit sad is okay. A hug from someone you trust can help.', true, 'breathe'),
      answer('⛈️', 'Stormy', 'Big feelings are okay. Breathe with my balloon, then tell a grown-up.', true, 'breathe'), answer('🌈', 'Rainbow', 'Better again! Feelings change, just like the weather.', true)] },
];

/** @param {string} tag @param {Record<string, string>} [attributes] @param {(Node | string)[]} [children] */
const el = (tag, attributes = {}, children = []) => {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  node.append(...children);
  return node;
};
/** A drawing written above, or a sign. @param {string} pic */
const picture = (pic) => {
  const box = el('span', { class: 'answer-picture', dir: 'ltr', 'aria-hidden': 'true' });
  if (pic.startsWith('<svg')) box.innerHTML = pic; else box.textContent = pic;
  return box;
};

const play = byId('pip-play'), leaf = byId('play-leaf'), strip = byId('play-strip'), chapters = byId('play-chapters');
const back = byId('play-back'), next = byId('play-next');
if (play && leaf && strip && chapters && back instanceof HTMLButtonElement && next instanceof HTMLButtonElement) {
  let at = 0;
  /** The pages played in this visit: their part of the rainbow is lit. Never stored. @type {Set<number>} */
  const lit = new Set();
  strip.append(...PAGES.map(() => el('i')));
  const jumps = CHAPTERS.map(({ name }, i) => {
    const button = el('button', { type: 'button', 'aria-label': name, 'data-tip': name }, [String(i + 1)]);
    button.addEventListener('click', () => turnTo(PAGES.findIndex((page) => page.chapter === i)));
    return button;
  });
  chapters.append(...jumps);

  // Only a voice that lives on this device: some browsers read with a voice on a company's server.
  const voice = () => globalThis.speechSynthesis?.getVoices().find((v) => v.localService && v.lang.slice(0, 2) === document.documentElement.lang.slice(0, 2));
  const hush = () => globalThis.speechSynthesis?.cancel();
  const readAloud = () => {
    const spoken = voice();
    if (!spoken) return;
    hush();
    const words = [...play.querySelectorAll('.play-ask, .answer b, .play-says')].map((n) => n.textContent?.trim()).filter(Boolean).join('. ');
    speechSynthesis.speak(Object.assign(new SpeechSynthesisUtterance(words), { voice: spoken, lang: spoken.lang, rate: 0.9 }));
  };
  const listen = el('button', { type: 'button', class: 'play-listen', 'aria-label': 'Read it to me', 'data-tip': 'Read it to me' }, ['🔊']);
  listen.addEventListener('click', readAloud);
  const offerVoice = () => { listen.hidden = !voice(); };
  globalThis.speechSynthesis?.addEventListener?.('voiceschanged', offerVoice);

  /** @param {Page} page */
  const questionPage = (page) => {
    const { name, age } = CHAPTERS[page.chapter];
    const scene = el('div', { class: 'play-scene' });
    scene.innerHTML = page.scene;
    const says = el('p', { class: 'play-says', role: 'status' });
    const buttons = page.answers.map((option) => {
      const button = el('button', { type: 'button', class: 'answer', 'aria-pressed': 'false' }, [picture(option.pic), el('b', {}, [option.label])]);
      button.addEventListener('click', () => {
        for (const other of buttons) other.setAttribute('aria-pressed', String(other === button));
        says.textContent = option.say;
        leaf.classList.toggle('found', !!option.right);
        leaf.classList.toggle('breathe', option.mood === 'breathe');
        if (option.right) { lit.add(at); strip.children[at].classList.add('lit'); }
        next.classList.toggle('ready', !!option.right);
      });
      return button;
    });
    return [
      el('div', { class: 'play-top' }, [el('span', { class: 'play-chapter' }, [name]), listen, el('b', { class: 'play-age', dir: 'ltr' }, [age])]),
      el('h3', { class: 'play-ask', 'aria-live': 'polite' }, [page.ask]), scene,
      el('div', { class: `answers answers-${page.answers.length}`, role: 'group', 'aria-label': page.ask }, buttons), says,
    ];
  };
  const lastPage = () => {
    const scene = el('div', { class: 'play-scene' });
    scene.innerHTML = drawing(pip(110, 6, 100, ' class="waves"') + [[40, 30], [70, 92], [234, 26], [258, 90]].map(([x, y]) => star(x, y)).join(''));
    const again = el('button', { type: 'button', class: 'btn' }, ['Play again']);
    again.addEventListener('click', () => { lit.clear(); for (const part of strip.children) part.classList.remove('lit'); turnTo(0); });
    return [
      el('h3', { class: 'play-ask', 'aria-live': 'polite' }, ['That was fun! The whole book is waiting for you.']), scene,
      el('div', { class: 'play-end' }, [el('a', { class: 'btn go', href: '#book-picker' }, ['Choose a book']), again]),
    ];
  };
  /** @param {number} to */
  function turnTo(to) {
    if (!leaf || !strip || !(back instanceof HTMLButtonElement) || !(next instanceof HTMLButtonElement)) return;
    if (to < 0 || to > PAGES.length) return;
    const way = to < at ? 'turn-back' : 'turn-on';
    const moved = to !== at;
    at = to;
    hush();
    const page = PAGES[at];
    leaf.className = 'play-leaf' + (page ? ' chapter-' + (page.chapter + 1) : ' the-end');
    leaf.replaceChildren(...(page ? questionPage(page) : lastPage()));
    offerVoice();
    if (moved) {
      void leaf.offsetWidth; // begins the turn again when two pages are turned quickly
      leaf.classList.add(way);
      // Turned from below the page: begin the next one at its question.
      if (play && play.getBoundingClientRect().top < 0) play.scrollIntoView({ behavior: 'instant' });
    }
    for (const [i, part] of [...strip.children].entries()) part.classList.toggle('here', i === at);
    for (const [i, jump] of jumps.entries()) {
      if (page?.chapter === i) jump.setAttribute('aria-current', 'true'); else jump.removeAttribute('aria-current');
    }
    // Kept focusable at both ends, so the keyboard does not lose its place.
    back.setAttribute('aria-disabled', String(at === 0));
    next.setAttribute('aria-disabled', String(at === PAGES.length));
    next.classList.remove('ready');
  }
  back.addEventListener('click', () => turnTo(at - 1));
  next.addEventListener('click', () => turnTo(at + 1));
  // A finger can turn the page too.
  let from = { x: 0, y: 0 };
  leaf.addEventListener('touchstart', ({ touches }) => { from = { x: touches[0].clientX, y: touches[0].clientY }; }, { passive: true });
  leaf.addEventListener('touchend', ({ changedTouches }) => {
    const x = changedTouches[0].clientX - from.x, y = changedTouches[0].clientY - from.y;
    if (Math.abs(x) < 60 || Math.abs(x) < 2 * Math.abs(y)) return;
    turnTo(at + ((x < 0) === (document.documentElement.dir !== 'rtl') ? 1 : -1));
  }, { passive: true });
  addEventListener('pagehide', hush);
  turnTo(0);
  play.hidden = false;
}
