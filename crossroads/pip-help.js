// Pip needs help. Pip's home is Mars. He flew his little spaceship all the way to Earth. Kids and teenagers see him land
// in the opening film, so on their pages he has landed and asks for help to feel at home; on the adults' pages he still
// hovers just above Earth and can't land on his own. On the pages around the game his ship waits in a corner of the screen; tapping it
// opens a card where Pip asks for help. What he asks for depends on who the page is for:
//   kids: play with him, and drawings, songs and ideas on a postcard to show a grown-up. Never money, never a name.
//   teenagers: the same, puzzles in the workshop, and a look at the code on the workshop site. Never money.
//   adults: ideas and feedback, drawings and worlds, songs, code, a donation if they wish, and later a node for the DAO.
//   everyone (Mars and the journey): the two youth groups, with adult requests kept on the adult site.
// Nothing is kept and nothing is sent: a few links and a dialog. Nothing is counted, nothing is rewarded, and the card
// always has a "Not now" (ai/RULES.md, "Games, not traps"; no child is ever asked to pay).
//
// One file, copied as it is into crossroads/, playground/ and public/, because each site serves only its own folder.
// test/roadmap.test.js checks that the copies are the same, and that Pip's station is the roadmap's.

import { leave } from './screens.js';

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
  everyone: Object.freeze(/** @type {GameKey[]} */ (['garden', 'workshop', 'ideas'])),
});
/** @typedef {keyof typeof AUDIENCES} Audience */

// ---------- what Pip asks for, by who he talks to ----------
/** @typedef {'kids' | 'teens' | 'adults'} AgeGroup */
/** @typedef {'repo' | 'talk' | 'donate'} PlaceKey */
/** @typedef {GameKey | PlaceKey} LinkKey */
/**
 * One way to help Pip land. `to` is where it happens: one of Pip's places, the game's code, the ideas corner of its
 * discussions, or the game's donate page; null when there is nowhere to go yet. `money` marks the one way that costs
 * money (adults only); `later` a way that is not open yet.
 * @typedef {{ key: string, title: string, line: string, to: LinkKey | null, cells: string[], money?: true, later?: true }} Way
 */

// The other places a way can lead to. The donate page is the game's own (gameoflife.digital/#donate), for adults.
/** @type {Readonly<Record<PlaceKey, string>>} */
export const PLACES = Object.freeze({
  repo: 'https://github.com/theRaven-cod3X/mgmt--the-kids-3',
  talk: 'https://github.com/theRaven-cod3X/mgmt--the-kids-3/discussions/categories/ideas',
  donate: 'https://gameoflife.digital/#donate',
});

// Little pictures in cells for the ways, like the games'.
const CELLS = Object.freeze({
  drawing: ['...##', '..###', '.###.', '###..', '#....'],
  song: ['..###', '..#.#', '..#..', '###..', '###..'],
  idea: ['.###.', '#...#', '#...#', '.###.', '..#..'],
  puzzle: ['.##..', '####.', '.####', '####.', '.##..'],
  code: ['##.##', '#...#', '#...#', '#...#', '##.##'],
  talk: ['#####', '#...#', '#####', '.#...', '#....'],
  worlds: ['.....', '..#..', '...#.', '.###.', '.....'],
  heart: ['.#.#.', '#####', '#####', '.###.', '..#..'],
  node: ['#.#.#', '.....', '#.#.#', '.....', '#.#.#'],
});

// Pip speaks in the first person here. Kids and teenagers are never asked for money, and nobody is asked for a name.
/** @type {Readonly<Record<AgeGroup, readonly Readonly<Way>[]>>} */
export const ASKS = Object.freeze({
  kids: Object.freeze([
    Object.freeze({ key: 'drawing', title: 'A drawing', line: 'Draw me a picture on a postcard in my idea box.', to: 'ideas', cells: CELLS.drawing }),
    Object.freeze({ key: 'song', title: 'A song', line: 'Make up a little song for me, and write its first words on your postcard.', to: 'ideas', cells: CELLS.song }),
    Object.freeze({ key: 'idea', title: 'An idea', line: 'Tell me your idea for a game. Show your postcard to a grown-up.', to: 'ideas', cells: CELLS.idea }),
  ]),
  teens: Object.freeze([
    Object.freeze({ key: 'postcard', title: 'Ideas, drawings and songs', line: 'Put them on a postcard in my idea box.', to: 'ideas', cells: CELLS.idea }),
    Object.freeze({ key: 'puzzle', title: 'Puzzles', line: 'Solve the puzzles at my twelve stations, in the workshop.', to: 'workshop', cells: CELLS.puzzle }),
    Object.freeze({ key: 'code', title: 'Code', line: 'Read the rules in the workshop’s code and experiment with a pattern.', to: 'workshop', cells: CELLS.code }),
  ]),
  adults: Object.freeze([
    Object.freeze({ key: 'feedback', title: 'Ideas and feedback', line: 'Tell us what to make next, or what to fix, in the ideas corner of the game’s discussions.', to: 'talk', cells: CELLS.talk }),
    Object.freeze({ key: 'worlds', title: 'Drawings and worlds', line: 'Play the Game of Life and share your worlds in the gallery.', to: 'life', cells: CELLS.worlds }),
    Object.freeze({ key: 'song', title: 'A song', line: 'Write me a song for the journey, and share it in the ideas corner.', to: 'talk', cells: CELLS.song }),
    Object.freeze({ key: 'code', title: 'Code', line: 'The game is open source: read it, fix something, suggest something.', to: 'repo', cells: CELLS.code }),
    Object.freeze({ key: 'donate', title: 'Buy Pip a Coffee', line: 'Share an idea, play together or explore optional gifts on the game’s donate page.', to: 'donate', money: true, cells: CELLS.heart }),
    Object.freeze({ key: 'node', title: 'Later: a node', line: 'When the DAO is ready, run a node for it. One day its nodes may train my own voice.', to: null, later: true, cells: CELLS.node }),
  ]),
});
// How each age group is named, and the one line under its ways.
/** @type {Readonly<Record<AgeGroup, Readonly<{ title: string, note: string }>>>} */
export const GROUPS = Object.freeze({
  kids: Object.freeze({ title: 'For kids', note: 'Kids never pay. Never write your name, your school or where you live.' }),
  teens: Object.freeze({ title: 'For teenagers', note: 'Nothing to pay. Keep your name and where you live to yourself.' }),
  adults: Object.freeze({ title: 'For adults, 18 and over', note: 'Only if you want to. I’m glad you’re here either way.' }),
});
// Whose ways each kind of page shows: a page for one age group shows only that group's.
/** @type {Readonly<Record<Audience, readonly AgeGroup[]>>} */
export const ASKED = Object.freeze({
  kids: Object.freeze(/** @type {AgeGroup[]} */ (['kids'])),
  teens: Object.freeze(/** @type {AgeGroup[]} */ (['teens'])),
  adults: Object.freeze(/** @type {AgeGroup[]} */ (['adults'])),
  everyone: Object.freeze(/** @type {AgeGroup[]} */ (['kids', 'teens'])),
});

/** Has Pip landed on this page? Everywhere but on the adults' pages. @param {Audience} audience */
const landed = (audience) => audience !== 'adults';

/** What Pip says first on the card. @param {Audience} audience */
export function pipSays(audience) {
  return landed(audience)
    ? 'I flew all the way from Mars, my home, in my little spaceship. Now I’ve landed on Earth, and everything here is new to me. Will you help me?'
    : `I flew from Mars, my home, in my little spaceship. I’m at station ${STATION.at} of ${STATION.of}, and I can’t land on my own. Will you help me?`;
}

const PIP = `<g stroke="#1E2A44" stroke-width="5" stroke-linejoin="round">
  <path d="M368 300 V262 A32 32 0 0 1 432 262 V300 L421.3 292 L410.7 300 L400 292 L389.3 300 L378.7 292 Z" fill="#F4F6FA"/>
  <path d="M386 233 L380 217 M414 233 L420 217" fill="none" stroke-linecap="round"/><circle cx="380" cy="215" r="5" fill="#3E9B5F"/><circle cx="420" cy="215" r="5" fill="#3E9B5F"/>
  <ellipse cx="388" cy="262" rx="5" ry="7" fill="#1E2A44" stroke="none"/><ellipse cx="412" cy="262" rx="5" ry="7" fill="#1E2A44" stroke="none"/>
  <path d="M391 279 Q400 286 409 279" fill="none" stroke-linecap="round"/></g>`;

/** A picture of cells: each '#' is a living cell. @param {readonly string[]} rows @param {string} [className] */
export function cellPicture(rows, className = 'pip-help-cells') {
  const size = 10, cells = rows.flatMap((row, y) => [...row].map((c, x) => (c === '#' ? `<rect x="${x * size + 1}" y="${y * size + 1}" width="${size - 2}" height="${size - 2}" rx="2"/>` : '')));
  return `<svg class="${className}" viewBox="0 0 ${rows[0].length * size} ${rows.length * size}" aria-hidden="true" focusable="false">${cells.join('')}</svg>`;
}

/**
 * Pip in his little spaceship from Mars: a saucer with a glass dome and Pip inside, its landing legs out. Drawn round
 * (0, 0), from -49 to 49 across and from -39 to 32 down, with a white edge like a sticker. SVG markup, no styles of its
 * own, so it works under every site's rules. `pip` is the drawing of Pip to put in the dome (the journey's is worried).
 * @param {string} [pip]
 */
export function saucer(pip = PIP) {
  const dome = 'M-27 0 A27 34 0 0 1 27 0 Z', legs = 'M-24 14 L-31 27 M24 14 L31 27 M-36 27 H-26 M26 27 H36';
  return `<g class="pip-ship">
  <g fill="#FFFFFF" stroke="#FFFFFF" stroke-width="9" stroke-linejoin="round" stroke-linecap="round"><path d="${dome}"/><path d="${legs}"/><ellipse cx="0" cy="20" rx="16" ry="6"/><ellipse cx="0" cy="9" rx="44" ry="10"/></g>
  <path d="${legs}" fill="none" stroke="#1E2A44" stroke-width="3" stroke-linecap="round"/>
  <ellipse cx="0" cy="20" rx="16" ry="6" fill="#6E7CA3" stroke="#1E2A44" stroke-width="3"/>
  <path d="${dome}" fill="#E4F3FF"/>
  <g transform="translate(0 -32) scale(0.38) translate(-400 -210)">${pip}</g>
  <path d="${dome}" fill="#9FD3FF" fill-opacity="0.3" stroke="#1E2A44" stroke-width="3"/>
  <path d="M-18 -16 Q-14 -25 -6 -29" fill="none" stroke="#FFFFFF" stroke-width="3" stroke-linecap="round"/>
  <ellipse cx="0" cy="9" rx="44" ry="10" fill="#A9B6D6" stroke="#1E2A44" stroke-width="3"/>
  <path d="M-36 6 Q0 13 36 6" fill="none" stroke="#7D8BB0" stroke-width="2" stroke-linecap="round"/>
  <circle cx="-26" cy="10" r="3.4" fill="#F5D547" stroke="#1E2A44" stroke-width="1.5"/><circle cx="0" cy="13" r="3.4" fill="#F5D547" stroke="#1E2A44" stroke-width="1.5"/><circle cx="26" cy="10" r="3.4" fill="#F5D547" stroke="#1E2A44" stroke-width="1.5"/></g>`;
}

/** Pip in the corner: the dotted way he came from Mars, his ship, and Earth right below. He has not landed yet. */
export function shipPicture() {
  return `<svg class="pip-help-picture" viewBox="0 0 120 100" aria-hidden="true" focusable="false">
  <circle class="pip-help-earth" cx="106" cy="124" r="42"/><path class="pip-help-land" d="M76 98 q10 -10 22 -4 q6 6 -4 10z M106 88 q10 -4 14 4 q-6 8 -14 4z"/>
  <path class="pip-help-trail" d="M2 30 C 6 38 8 44 10 50"/>
  <g class="pip-help-pip"><g transform="translate(56 46) scale(0.9) rotate(6)">${saucer()}</g></g></svg>`;
}

// The card and each age group’s postcards use the appropriate idea box even in a new tab.
const ideaBox = (/** @type {Audience} */ age) => age === 'teens' ? 'https://shop.malign.tech' : age === 'adults' ? GAMES.ideas.href : 'https://shop.malign.me';

/**
 * The list of games for an audience, as plain data: what the dialog shows. `here` is the game of this very page.
 * @param {Audience} audience @param {{ here?: GameKey, links?: Partial<Record<LinkKey, string>> }} [options]
 */
export function choicesFor(audience, { here, links = {} } = {}) {
  if (!Object.hasOwn(AUDIENCES, audience)) throw new Error(`No audience called “${audience}”.`);
  return AUDIENCES[audience].map((key) => ({ ...GAMES[key], href: key === 'ideas' ? ideaBox(audience) : key === 'journey' && audience === 'teens' ? GAMES.journey.href + '#view-teens' : links[key] || GAMES[key].href, here: key === here }));
}

/**
 * The ways to help Pip land, for an audience, grouped by age, as plain data: what the dialog and the journey show.
 * Each way gets its address (`href`, null when there is nowhere to go yet) and `here` when it leads to this very page
 * (in the dialog, such a way just closes it).
 * @param {Audience} audience @param {{ here?: GameKey, links?: Partial<Record<LinkKey, string>> }} [options]
 */
export function waysFor(audience, { here, links = {} } = {}) {
  if (!Object.hasOwn(ASKED, audience)) throw new Error(`No audience called “${audience}”.`);
  /** @param {LinkKey | null} to @returns {string | null} */
  const address = (to) => (to === null ? null : links[to] || (Object.hasOwn(GAMES, to) ? GAMES[/** @type {GameKey} */ (to)].href : PLACES[/** @type {PlaceKey} */ (to)]));
  return ASKED[audience].map((group) => ({ group, ...GROUPS[group],
    ways: ASKS[group].map((way) => ({ ...way, href: way.to === 'ideas' ? ideaBox(group) : address(way.to), here: !!here && way.to === here })) }));
}

/** @param {string} tag @param {string} className @param {string} [text] */
const make = (tag, className, text) => { const n = document.createElement(tag); n.className = className; if (text !== undefined) n.textContent = text; return n; };

/**
 * The ways to help, as a list for a page or the dialog. `close` closes the dialog when a way leads to this very page.
 * @param {Audience} audience @param {{ here?: GameKey, links?: Partial<Record<LinkKey, string>>, close?: () => void, heading?: 'h3' | 'h4' }} [options]
 */
export function waysList(audience, { here, links, close, heading = 'h3' } = {}) {
  const box = make('div', 'pip-help-ways');
  const groups = waysFor(audience, { here, links });
  for (const g of groups) {
    const part = make('section', `pip-help-group is-${g.group}`);
    if (groups.length > 1) part.append(make(heading, 'pip-help-group-title', g.title));
    const list = make('ul', 'pip-help-way-list');
    for (const way of g.ways) {
      const tag = way.href === null ? 'div' : way.here && close ? 'button' : 'a';
      const card = make(tag, 'pip-help-way' + (way.later ? ' is-later' : '') + (way.here ? ' is-here' : ''));
      if (card instanceof HTMLAnchorElement && way.href) card.href = way.href;
      if (card instanceof HTMLButtonElement && close) { card.type = 'button'; card.addEventListener('click', close); }
      card.innerHTML = cellPicture(way.cells, 'pip-help-way-cells');
      const words = make('span', 'pip-help-words');
      words.append(make('b', '', way.title), make('span', '', way.line));
      card.append(words);
      const item = document.createElement('li');
      item.append(card);
      list.append(item);
    }
    part.append(list, make('p', 'pip-help-note', g.note));
    box.append(part);
  }
  return box;
}

/**
 * Open the dialog: Pip tells where he comes from and asks for help, and the visitor picks a game or another way to
 * help. Returns the dialog element.
 * @param {Audience} audience @param {{ here?: GameKey, links?: Partial<Record<LinkKey, string>> }} [options]
 */
export function openHelp(audience, options = {}) {
  document.querySelector('dialog.pip-help-dialog')?.remove();
  const dialog = document.createElement('dialog');
  dialog.className = 'pip-help-dialog';
  dialog.setAttribute('aria-labelledby', 'pip-help-title');
  const head = make('div', 'pip-help-head');
  head.innerHTML = `<svg class="pip-help-face" viewBox="-50 -40 100 73" aria-hidden="true" focusable="false">${saucer()}</svg>`;
  const title = Object.assign(make('h2', ''), { id: 'pip-help-title', textContent: landed(audience) ? 'Help Pip feel at home on Earth' : 'Help Pip land on Earth' });
  head.append(title);
  const says = make('p', 'pip-help-says', pipSays(audience));
  const list = make('ul', 'pip-help-games');
  const close = () => dialog.close();
  for (const game of choicesFor(audience, options)) {
    const item = document.createElement('li');
    const card = /** @type {HTMLAnchorElement | HTMLButtonElement} */ (document.createElement(game.here ? 'button' : 'a'));
    card.className = 'pip-help-game' + (game.here ? ' is-here' : '');
    if (card instanceof HTMLAnchorElement) card.href = game.href;
    else { card.type = 'button'; card.addEventListener('click', close); }
    card.innerHTML = cellPicture(game.cells);
    const words = make('span', 'pip-help-words');
    words.append(make('b', '', game.title), make('small', '', game.here ? 'You are here: keep playing' : game.who), make('span', '', game.line));
    card.append(words);
    item.append(card);
    list.append(item);
  }
  const done = Object.assign(make('button', 'pip-help-close', 'Not now'), { type: 'button' });
  done.addEventListener('click', close);
  dialog.append(head, says, make('h3', 'pip-help-part', 'Play with me'), list,
    make('h3', 'pip-help-part', audience === 'kids' ? 'Or make something for me' : landed(audience) ? 'More ways to help me' : 'More ways to help me land'), waysList(audience, { ...options, close, heading: 'h4' }), done);
  // A tap on the dimmed page around the dialog closes it too.
  dialog.addEventListener('click', (event) => { if (event.target === dialog) close(); });
  dialog.addEventListener('close', () => leave(dialog));
  document.body.append(dialog);
  dialog.showModal();
  return dialog;
}

/**
 * Put Pip's ship in the corner of the page, asking for help. `hideWhileSeen`: an element that already shows Pip asking
 * (the map of the journey); the corner Pip waits while it is on screen, so there are never two of him.
 * @param {{ audience: Audience, here?: GameKey, links?: Partial<Record<LinkKey, string>>, hideWhileSeen?: Element | null }} options
 */
export function mountHelp({ audience, here, links, hideWhileSeen = null }) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'pip-help-ship';
  button.setAttribute('aria-haspopup', 'dialog');
  const bubble = landed(audience) ? 'Play with me' : 'Help me land!';
  button.setAttribute('aria-label', landed(audience) ? bubble : 'Help me land! See how to help Pip bring his spaceship to Earth.');
  button.innerHTML = `${shipPicture()}<span class="pip-help-bubble" aria-hidden="true">${bubble}</span>`;
  button.addEventListener('click', () => openHelp(audience, { here, links }));
  document.body.append(button);
  document.body.classList.add('has-pip-help');
  if (hideWhileSeen && 'IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => { button.hidden = entry.isIntersecting; }).observe(hideWhileSeen);
  }
  return button;
}
