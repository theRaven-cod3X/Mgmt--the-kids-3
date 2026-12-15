// Pip needs help. On the pages around the game, Pip flies towards Earth in a corner of the screen, stops just short of
// it and asks for help. Tapping him opens a short list of games to play with him, chosen for the people the page is
// for: a kids' page never lists the adults' game. Nothing is kept and nothing is sent: a few links and a dialog.
//
// One file, copied as it is into crossroads/, playground/ and public/, because each site serves only its own folder.
// test/roadmap.test.js checks that the copies are the same, and that Pip's station is the roadmap's.

/** Where Pip is on his way to Earth: the station he has reached on the roadmap (crossroads/roadmap.js). */
export const STATION = Object.freeze({ at: 6, of: 12 });

/** @typedef {'life' | 'garden' | 'workshop' | 'ideas' | 'journey'} GameKey */
/** @typedef {{ key: GameKey, title: string, line: string, who: string, href: string, cells: string[] }} Game */

// Each game has a small picture made of Game of Life cells, like everything else of Pip's.
/** @type {Readonly<Record<GameKey, Readonly<Game>>>} */
export const GAMES = Object.freeze({
  life: Object.freeze({ key: 'life', title: 'The Game of Life', line: 'Draw two patterns, make your prophecy, and play against Beep.', who: 'Adults, 18 and over', href: 'https://gameoflife.digital',
    cells: ['.#...', '..#..', '###..', '.....', '.....'] }),
  garden: Object.freeze({ key: 'garden', title: 'Pip’s garden', line: 'Plant seeds and watch them grow.', who: 'For kids', href: 'https://malign.me',
    cells: ['.#.#.', '#.#.#', '.###.', '..#..', '.###.'] }),
  workshop: Object.freeze({ key: 'workshop', title: 'Pip’s workshop', line: 'Draw a start, say how it ends, and let the rules decide.', who: 'For teenagers', href: 'https://malign.tech',
    cells: ['.#.#.', '#####', '.#.#.', '#####', '.#.#.'] }),
  ideas: Object.freeze({ key: 'ideas', title: 'Pip’s idea box', line: 'Draw an idea and make a postcard for Pip.', who: 'In Pip’s shop', href: 'https://malign.shop',
    cells: ['.###.', '#...#', '#...#', '.#.#.', '.###.'] }),
  journey: Object.freeze({ key: 'journey', title: 'Pip’s journey', line: 'Twelve stations from Mars to Earth: where he is, and what comes next.', who: 'The roadmap', href: 'https://malign.io/roadmap.html',
    cells: ['#....', '.#...', '..#..', '...##', '...##'] }),
});

// Which games each kind of page lists. Kids' pages list only Pip's own places: never the adults' game, never the roadmap.
/** @type {Readonly<Record<'kids' | 'teens' | 'adults' | 'everyone', readonly GameKey[]>>} */
export const AUDIENCES = Object.freeze({
  kids: Object.freeze(/** @type {GameKey[]} */ (['garden', 'ideas', 'workshop'])),
  teens: Object.freeze(/** @type {GameKey[]} */ (['workshop', 'garden', 'ideas', 'journey'])),
  adults: Object.freeze(/** @type {GameKey[]} */ (['life', 'garden', 'workshop', 'ideas', 'journey'])),
  everyone: Object.freeze(/** @type {GameKey[]} */ (['life', 'garden', 'workshop', 'ideas'])),
});

const PIP = `<g stroke="#1E2A44" stroke-width="5" stroke-linejoin="round">
  <path d="M368 300 V262 A32 32 0 0 1 432 262 V300 L421.3 292 L410.7 300 L400 292 L389.3 300 L378.7 292 Z" fill="#F4F6FA"/>
  <path d="M386 233 L380 217 M414 233 L420 217" fill="none" stroke-linecap="round"/><circle cx="380" cy="215" r="5" fill="#3E9B5F"/><circle cx="420" cy="215" r="5" fill="#3E9B5F"/>
  <ellipse cx="388" cy="262" rx="5" ry="7" fill="#1E2A44" stroke="none"/><ellipse cx="412" cy="262" rx="5" ry="7" fill="#1E2A44" stroke="none"/>
  <path d="M391 279 Q400 286 409 279" fill="none" stroke-linecap="round"/></g>`;

/** A picture of cells: each '#' is a living cell. @param {readonly string[]} rows */
export function cellPicture(rows) {
  const size = 10, cells = rows.flatMap((row, y) => [...row].map((c, x) => (c === '#' ? `<rect x="${x * size + 1}" y="${y * size + 1}" width="${size - 2}" height="${size - 2}" rx="2"/>` : '')));
  return `<svg class="pip-help-cells" viewBox="0 0 ${rows[0].length * size} ${rows.length * size}" aria-hidden="true" focusable="false">${cells.join('')}</svg>`;
}

/** Pip in the corner: Earth below him, the dotted way he came behind him, and he has not landed yet. */
export function shipPicture() {
  return `<svg class="pip-help-picture" viewBox="0 0 120 96" aria-hidden="true" focusable="false">
  <circle class="pip-help-earth" cx="104" cy="112" r="40"/><path class="pip-help-land" d="M76 86 q10 -10 22 -4 q6 6 -4 10z M104 76 q10 -4 14 4 q-6 8 -14 4z"/>
  <path class="pip-help-trail" d="M6 8 C 24 18 34 26 44 40"/>
  <g class="pip-help-pip"><g transform="translate(36 24) scale(0.42) translate(-356 -204)">${PIP}</g></g></svg>`;
}

/**
 * The list of games for an audience, as plain data: what the dialog shows. `here` is the game of this very page.
 * @param {keyof typeof AUDIENCES} audience @param {{ here?: GameKey, links?: Partial<Record<GameKey, string>> }} [options]
 */
export function choicesFor(audience, { here, links = {} } = {}) {
  if (!Object.hasOwn(AUDIENCES, audience)) throw new Error(`No audience called “${audience}”.`);
  return AUDIENCES[audience].map((key) => ({ ...GAMES[key], href: links[key] || GAMES[key].href, here: key === here }));
}

/**
 * Open the dialog: Pip asks for help, and the visitor picks a game. Returns the dialog element.
 * @param {keyof typeof AUDIENCES} audience @param {{ here?: GameKey, links?: Partial<Record<GameKey, string>> }} [options]
 */
export function openHelp(audience, options = {}) {
  document.querySelector('dialog.pip-help-dialog')?.remove();
  const dialog = document.createElement('dialog');
  dialog.className = 'pip-help-dialog';
  dialog.setAttribute('aria-labelledby', 'pip-help-title');
  const head = document.createElement('div');
  head.className = 'pip-help-head';
  head.innerHTML = `<svg class="pip-help-face" viewBox="356 204 88 104" aria-hidden="true" focusable="false">${PIP}</svg>`;
  const title = Object.assign(document.createElement('h2'), { id: 'pip-help-title', textContent: 'Help Pip land on Earth' });
  head.append(title);
  const says = Object.assign(document.createElement('p'), { className: 'pip-help-says',
    textContent: `I have come a long way: I am at station ${STATION.at} of ${STATION.of}. I can’t land on my own. Pick a game and play with me!` });
  const list = document.createElement('ul');
  list.className = 'pip-help-games';
  const close = () => dialog.close();
  for (const game of choicesFor(audience, options)) {
    const item = document.createElement('li');
    const card = /** @type {HTMLAnchorElement | HTMLButtonElement} */ (document.createElement(game.here ? 'button' : 'a'));
    card.className = 'pip-help-game' + (game.here ? ' is-here' : '');
    if (card instanceof HTMLAnchorElement) card.href = game.href;
    else { card.type = 'button'; card.addEventListener('click', close); }
    card.innerHTML = cellPicture(game.cells);
    const words = document.createElement('span');
    words.className = 'pip-help-words';
    words.append(Object.assign(document.createElement('b'), { textContent: game.title }),
      Object.assign(document.createElement('small'), { textContent: game.here ? 'You are here: keep playing' : game.who }),
      Object.assign(document.createElement('span'), { textContent: game.line }));
    card.append(words);
    item.append(card);
    list.append(item);
  }
  const done = Object.assign(document.createElement('button'), { type: 'button', className: 'pip-help-close', textContent: 'Not now' });
  done.addEventListener('click', close);
  dialog.append(head, says, list, done);
  // A tap on the dimmed page around the dialog closes it too.
  dialog.addEventListener('click', (event) => { if (event.target === dialog) close(); });
  dialog.addEventListener('close', () => dialog.remove());
  document.body.append(dialog);
  dialog.showModal();
  return dialog;
}

/**
 * Put Pip in the corner of the page, asking for help. `hideWhileSeen`: an element that already shows Pip asking
 * (the map of the journey); the corner Pip waits while it is on screen, so there are never two of him.
 * @param {{ audience: keyof typeof AUDIENCES, here?: GameKey, links?: Partial<Record<GameKey, string>>, hideWhileSeen?: Element | null }} options
 */
export function mountHelp({ audience, here, links, hideWhileSeen = null }) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'pip-help-ship';
  button.setAttribute('aria-haspopup', 'dialog');
  button.setAttribute('aria-label', 'Pip needs help to land on Earth. Choose a game to play with him.');
  button.innerHTML = `${shipPicture()}<span class="pip-help-bubble" aria-hidden="true">Help me land!</span>`;
  button.addEventListener('click', () => openHelp(audience, { here, links }));
  document.body.append(button);
  document.body.classList.add('has-pip-help');
  if (hideWhileSeen && 'IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => { button.hidden = entry.isIntersecting; }).observe(hideWhileSeen);
  }
  return button;
}
