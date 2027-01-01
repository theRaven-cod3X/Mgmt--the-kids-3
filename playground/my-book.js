// "Make a little book" on Pip's books page (pip-books.html): the child picks an animal, a place and an ending, and Pip puts a story
// of eight small pages together from sentences written in advance. It prints on one sheet of paper that folds into a real book.
// Nothing is typed, kept or sent: the choice is gone with the page. The words are the owner's to approve, like every story here.
// Its part of the page and its tab stay hidden without this script, so the page also works on a server with an older list.
import { ANIMALS, cellsOf } from './animals.js';

/** Who Pip meets on page 3. The keys are those of animals.js. */
export const FRIENDS = Object.freeze({
  rabbit: 'By the gate sits a rabbit with long ears. “I can hear that you are kind,” says the rabbit.',
  dragon: 'By the gate sits a small dragon. “I only breathe warm air,” says the dragon. “It is good for cold hands.”',
  tiger: 'By the gate sits a tiger, very quietly. “I look big,” says the tiger, “but I am a little shy.”',
  goat: 'By the gate stands a goat with a leaf in its mouth. “I saved half for you,” says the goat.',
  dog: 'By the gate sits a dog with a stick. “It is my best one,” says the dog. “You can hold it.”',
  monkey: 'On the gate hangs a monkey, upside down. “From here, everybody smiles,” says the monkey.',
});
/** Where the two go, and what is hard there: pages 4 and 5. */
export const PLACES = Object.freeze({
  moon: { name: 'The moon', emoji: '🌙', there: 'They fly to the moon. One jump is as high as a house, so they jump all morning.', then: 'Then it gets very quiet. “It is so big here,” whispers Pip’s friend.' },
  sea: { name: 'The sea', emoji: '🌊', there: 'They go to the sea. They build a sandcastle and give every window a shell.', then: 'Then a big wave takes the sandcastle away. The beach is flat again.' },
  forest: { name: 'The forest', emoji: '🌲', there: 'They go to the forest. The trees are tall, and a snail shows them the way, slowly.', then: 'Then it gets dark under the trees. Something goes crack. It is only a twig.' },
  hill: { name: 'The snowy hill', emoji: '⛄', there: 'They climb the snowy hill. From the top they can see a light in every window.', then: 'Then the sledge slides down without them. It is a long way to walk.' },
});
/** How it ends: page 7. */
export const ENDINGS = Object.freeze({
  nap: { name: 'A nap', emoji: '💤', words: 'After that they lie down under one blanket and count the stars. They fall asleep before ten.' },
  party: { name: 'A party', emoji: '🎈', words: 'After that they invite everybody. There is soup, a song and a cake with too many cherries.' },
  home: { name: 'The way home', emoji: '🏡', words: 'After that they walk home, very slowly, because it was such a good day. “See you soon,” says Pip.' },
});
export const TITLE = 'Pip makes a friend';
const MORNING = 'One morning Pip wakes up and wants to make a friend. He puts on his best smile and goes out.';
const TOGETHER = '“Shall we do it together?” asks Pip. His friend nods, and now it is only half as hard.';
const LAST = 'You made this book. Read it to somebody you like.';

/** The words of the eight pages, from the front to the back.
 * @param {keyof typeof FRIENDS} friend @param {keyof typeof PLACES} place @param {keyof typeof ENDINGS} ending @returns {string[]} */
export const story = (friend, place, ending) => [TITLE, MORNING, FRIENDS[friend], PLACES[place].there, PLACES[place].then, TOGETHER, ENDINGS[ending].words, LAST];

// ---------- the drawings: 200 by 140, thick lines, the same on the screen and on paper ----------
const INK = 'hsl(246 40% 14%)';
const pip = (/** @type {number} */ x, /** @type {number} */ y, w = 52) => `<use href="#book-pip" x="${x}" y="${y}" width="${w}" height="${w * 1.25}"/>`;
const star = (/** @type {number} */ x, /** @type {number} */ y, w = 16) => `<use href="#book-star" x="${x}" y="${y}" width="${w}" height="${w}"/>`;
const heart = (/** @type {number} */ x, /** @type {number} */ y, s = 1) => `<path transform="translate(${x} ${y}) scale(${s})" d="M0 6C-12-8-26 6 0 24 26 6 12-8 0 6Z" fill="#E5202B" stroke="${INK}" stroke-width="3"/>`;
const shape = (/** @type {string} */ d, /** @type {string} */ fill) => `<path d="${d}" fill="${fill}" stroke="${INK}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>`;
/** @type {Record<keyof typeof FRIENDS, string>} */
const COAT = { rabbit: '#B9A7E8', dragon: '#6CC31D', tiger: '#FF9B21', goat: '#8FA3C4', dog: '#B5793F', monkey: '#A8623A' };
/** The friend in cells, standing on a line. @param {keyof typeof FRIENDS} key @param {number} x @param {number} foot @param {number} [size] */
function beast(key, x, foot, size = 7) {
  const { rows } = /** @type {typeof ANIMALS[number]} */ (ANIMALS.find((one) => one.key === key));
  const cells = cellsOf(rows).map(([cx, cy]) => `<path d="M${x + cx * size} ${foot - (rows.length - cy) * size}h${size}v${size}h-${size}z"/>`).join('');
  return `<g stroke="${INK}" stroke-width="5" stroke-linejoin="round">${cells}</g><g fill="${COAT[key]}" stroke="${COAT[key]}" stroke-width="1">${cells}</g>`; // the ink fills the eyes
}
/** @type {Record<keyof typeof PLACES, [string, string]>} */
const LAND = {
  moon: [`<path d="M0 0h200v140H0z" fill="#2A2F6B"/>${star(20, 14)}${star(96, 8, 12)}${star(140, 40, 10)}<circle cx="172" cy="28" r="15" fill="#3F7DE8" stroke="${INK}" stroke-width="3"/>${shape('M0 112Q100 84 200 112V140H0Z', '#E9E4F5')}`,
    `<path d="M0 0h200v140H0z" fill="#171B45"/>${star(94, 12, 9)}<circle cx="30" cy="22" r="8" fill="#3F7DE8" stroke="${INK}" stroke-width="2"/>${shape('M0 118Q100 100 200 118V140H0Z', '#CFC8E4')}`],
  sea: [`<path d="M0 0h200v140H0z" fill="#D8F0FF"/>${shape('M0 62q16-10 33 0t33 0 33 0 33 0 34 0 34 0V140H0Z', '#5FB3F0')}${shape('M0 112Q100 96 200 112V140H0Z', '#FFE08A')}${shape('M84 112V84h8v8h8v-8h8v8h8v-8h8v28Z', '#FFC94D')}`,
    `<path d="M0 0h200v140H0z" fill="#D8F0FF"/>${shape('M0 70q30-46 66-30-20 6-10 22 40 6 72-6t72 6V140H0Z', '#5FB3F0')}${shape('M0 116Q100 106 200 116V140H0Z', '#FFE08A')}`],
  forest: [`<path d="M0 0h200v140H0z" fill="#E4F7D4"/>${[8, 88, 158].map((x) => shape(`M${x + 14} 112V96H${x}L${x + 18} 8l18 88h-14v16Z`, '#3E9B4F')).join('')}${shape('M0 112Q100 104 200 112V140H0Z', '#9BD76A')}${shape('M88 128q0-14 12-14t12 14h10l4-10 2 10q-2 6-8 6H86Z', '#FFB98A')}`,
    `<path d="M0 0h200v140H0z" fill="#33486B"/>${[4, 84, 162].map((x) => shape(`M${x + 14} 112V96H${x}L${x + 18} 4l18 92h-14v16Z`, '#1F5A3A')).join('')}${shape('M0 112Q100 104 200 112V140H0Z', '#4F8A4F')}${shape('M86 126l28-6m-14 3 6-8', 'none')}`],
  hill: [`<path d="M0 0h200v140H0z" fill="#BFDDF7"/>${shape('M0 134Q60 96 100 98T200 134V140H0Z', '#FFFFFF')}${[6, 164].map((x) => shape(`M${x} 122V104l15-12 15 12v18Z`, '#FF7A8A') + `<path d="M${x + 10} 107h10v9h-10z" fill="#FFE234" stroke="${INK}" stroke-width="2"/>`).join('')}`,
    `<path d="M0 0h200v140H0z" fill="#BFDDF7"/>${shape('M0 90Q70 92 110 112T200 132V140H0Z', '#FFFFFF')}${shape('M148 121l40 11q8 2 8-7', 'none')}${shape('M146 103l42 12-2 8-42-12Z', '#E5202B')}${shape('M154 114v8m22-2v8', 'none')}`],
};
/** @type {Record<keyof typeof ENDINGS, (friend: keyof typeof FRIENDS) => string>} */
const CLOSE = {
  nap: (friend) => `<path d="M0 0h200v140H0z" fill="#2A2F6B"/>${[14, 52, 92, 130, 168].map((x, i) => star(x, i % 2 ? 8 : 24, 14)).join('')}${pip(24, 44)}${beast(friend, 116, 106)}${shape('M10 96q45-16 90 0t90 0V140H10Z', '#FF9BB0')}`,
  party: (friend) => `<path d="M0 0h200v140H0z" fill="#FFF0C9"/>${['#E5202B', '#3F7DE8', '#6CC31D', '#FF9B21', '#6A35B5'].map((c, i) => shape(`M${i * 40} 6h40l-20 24Z`, c)).join('')}${pip(8, 62)}${beast(friend, 138, 130)}${shape('M72 130V108h52v22Zm8-22V94h36v14Z', '#FFB5C5')}${[84, 96, 108, 98].map((x, i) => `<circle cx="${x + 2}" cy="${i === 3 ? 82 : 90}" r="5" fill="#E5202B" stroke="${INK}" stroke-width="2"/>`).join('')}`,
  home: (friend) => `<path d="M0 0h200v140H0z" fill="#FFD9A8"/><circle cx="112" cy="92" r="26" fill="#FF9B21" stroke="${INK}" stroke-width="3"/>${shape('M0 104Q100 92 200 104V140H0Z', '#9BD76A')}${shape('M144 106V74l22-20 22 20v32Z', '#FFFFFF')}${shape('M160 106V86h12v20Z', '#6A35B5')}${pip(8, 62)}${beast(friend, 70, 130)}`,
};
/** The picture of every page. @param {keyof typeof FRIENDS} friend @param {keyof typeof PLACES} place @param {keyof typeof ENDINGS} ending */
function pictures(friend, place, ending) {
  const [there, then] = LAND[place];
  return [
    `${star(16, 14, 20)}${star(166, 22, 16)}${pip(30, 32, 72)}${beast(friend, 116, 122, 8)}${heart(108, 14)}`,
    `<path d="M0 0h200v140H0z" fill="#FFF0C9"/>${shape('M150 40m-22 0a22 22 0 1 0 44 0a22 22 0 1 0-44 0', '#FFD62E')}${shape('M0 112Q100 94 200 112V140H0Z', '#9BD76A')}${pip(56, 46, 60)}`,
    `<path d="M0 0h200v140H0z" fill="#E4F7D4"/>${shape('M0 116Q100 106 200 116V140H0Z', '#9BD76A')}${shape('M78 122V66h9v56Zm45 0V66h9v56ZM87 78h36v8H87Zm0 22h36v8H87Z', '#FFC49B')}${pip(12, 54)}${friend === 'monkey' ? `<g transform="rotate(180 105 88)">${beast(friend, 81, 98, 6)}</g>` : beast(friend, 142, 130, 6)}`,
    `${there}${pip(place === 'sea' ? 20 : 34, place === 'hill' ? 34 : 38)}${beast(friend, place === 'hill' ? 104 : 134, place === 'hill' ? 98 : 104)}`,
    `${then}${pip(14, place === 'hill' ? 26 : 50)}${beast(friend, place === 'hill' ? 76 : 122, place === 'hill' ? 98 : 118)}`,
    `${pip(24, 34, 68)}${beast(friend, 112, 118, 9)}${heart(100, 30, 1.2)}${star(84, 4, 14)}${star(160, 14, 16)}`,
    CLOSE[ending](friend),
    `${heart(100, 46, 2.2)}${star(40, 36, 24)}${star(136, 36, 24)}`,
  ];
}

const FOLD = ['Print it on one side of one sheet of paper.', 'Fold the sheet in half three times, then open it again.', 'Fold it so that the short sides meet. Cut from the fold along the thick line, and stop where the line ends. Ask a grown-up for help.', 'Open it and fold it so that the long sides meet. Push both ends together, and close your book.'];

if (typeof document !== 'undefined' && document.getElementById('my-book')) {
  const box = /** @type {HTMLElement} */ (document.getElementById('my-book')), tab = document.getElementById('my-book-tab');
  /** @param {string} tag @param {string} [name] @param {string} [words] */
  const make = (tag, name = '', words = '') => { const node = document.createElement(tag); if (name) node.className = name; if (words) node.textContent = words; return node; };
  const any = (/** @type {string[]} */ list) => list[Math.floor(Math.random() * list.length)];
  const picked = { friend: /** @type {keyof typeof FRIENDS} */ (any(Object.keys(FRIENDS))), place: /** @type {keyof typeof PLACES} */ (any(Object.keys(PLACES))), ending: /** @type {keyof typeof ENDINGS} */ (any(Object.keys(ENDINGS))) };
  const book = make('ol', 'mb-book');
  /** @type {HTMLElement | null} */
  let sheet = null;
  const tidy = () => { sheet?.remove(); sheet = null; document.body.classList.remove('mb-prints'); };

  function show() {
    tidy();
    const words = story(picked.friend, picked.place, picked.ending), art = pictures(picked.friend, picked.place, picked.ending);
    book.replaceChildren(...words.map((text, i) => {
      const page = make('li', 'mb-page'), leaf = make('div', 'mb-leaf');
      leaf.innerHTML = `<svg viewBox="0 0 200 140" aria-hidden="true" focusable="false">${art[i]}</svg>`;
      if (i === 7) leaf.append(make('b', 'mb-title', 'The end'));
      leaf.append(make(i ? 'p' : 'b', i ? '' : 'mb-title', text));
      if (i === 0) leaf.append(make('small', '', 'This book belongs to'), make('span', 'mb-line'));
      page.append(leaf);
      return page;
    }));
  }
  /** One row of choices. @param {'friend' | 'place' | 'ending'} key @param {string} title @param {[string, string, string][]} all */
  function row(key, title, all) {
    const group = make('div', 'mb-row'), name = make('b', '', title), id = 'mb-' + key;
    name.id = id;
    group.setAttribute('role', 'group');
    group.setAttribute('aria-labelledby', id);
    const buttons = all.map(([value, emoji, words]) => {
      const one = make('button', 'btn'), picture = make('span', '', emoji);
      picture.setAttribute('aria-hidden', 'true');
      one.setAttribute('type', 'button');
      one.setAttribute('aria-pressed', String(picked[key] === value));
      one.append(picture, make('b', '', words));
      one.addEventListener('click', () => {
        Object.assign(picked, { [key]: value });
        for (const other of buttons) other.setAttribute('aria-pressed', String(other === one));
        show();
      });
      return one;
    });
    const choices = make('div', 'mb-choices');
    choices.append(...buttons);
    group.append(name, choices);
    return group;
  }
  const print = make('button', 'btn go', 'Print my book'), how = make('details', 'mb-how'), steps = make('ol');
  print.setAttribute('type', 'button');
  print.addEventListener('click', () => {
    tidy();
    sheet = make('div', 'mb-sheet');
    sheet.setAttribute('aria-hidden', 'true');
    sheet.append(book.cloneNode(true));
    document.body.append(sheet);
    document.body.classList.add('mb-prints');
    window.print();
  });
  addEventListener('afterprint', tidy);
  steps.append(...FOLD.map((step) => make('li', '', step)));
  how.append(make('summary', '', 'How to fold it'), steps);
  box.append(
    row('friend', 'Pick an animal', Object.keys(FRIENDS).map((key) => { const one = /** @type {typeof ANIMALS[number]} */ (ANIMALS.find((a) => a.key === key)); return [key, one.emoji, one.name]; })),
    row('place', 'Pick a place', Object.entries(PLACES).map(([key, { emoji, name }]) => [key, emoji, name])),
    row('ending', 'Pick an ending', Object.entries(ENDINGS).map(([key, { emoji, name }]) => [key, emoji, name])),
    book, print, how);
  show();
  box.hidden = false;
  if (tab) tab.hidden = false;
}
