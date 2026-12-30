import { menuIcon } from './menu-icons.mjs';
// Render public destinations at authoring time. No account, query or invitation
// is needed to show the same stops in a new tab or with scripting disabled.
// Five stops are one press away. The sixth opens the whole list, a plain popover that needs no script.
const paths = {
  games: 'M6 6h12l2 3 2 9-3 1-4-4H9l-4 4-3-1 2-9z M6 11h4m-2-2v4m7-3h.1m2 2h.1',
  dao: 'M3 9l9-6 9 6H3zm3 3v6m6-6v6m6-6v6M3 21h18',
  wallet: 'M4 7l13-4v4M5 7h15v13H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2m15 5h-5a2.5 2.5 0 0 0 0 5h5',
  forum: 'M4 4h16v13H9l-5 4zm4 5h8m-8 4h5',
  wiki: 'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
  menu: 'M4 6h16M4 12h16M4 18h16',
};

/** @typedef {[string, string, string?]} Entry A name, its address and, for a game, the name of its drawing. */
/** @typedef {{name: string, links: Entry[]}} Shelf */

/** The games of public/scene-games.js in their own order. A test compares the two. @type {[string, string][]} */
export const GAMES = [
  ['stars', 'Star trail'], ['rocket', 'Rocket workshop'], ['flight', 'Meteor flight'], ['ai', 'AI alignment quiz'],
  ['music', 'Window melody'], ['family', '2+1 family alignment quiz'], ['pairs', 'Matching pairs'], ['falling', 'Falling Garden'],
  ['beat', 'Bonnie’s Beat'], ['mail', 'Mars Mail'], ['comet', 'Comet Curling'], ['seed', 'One Seed of Life'],
  ['flappy', 'Flappy Rocket'], ['zodiac', 'Chinese zodiac'],
];

/** @param {string} s */
const esc = s => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
/** @param {string} href */
const rel = href => href.startsWith('https://') ? ' rel="noreferrer"' : '';
/** @param {string} path */
const drawing = path => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>`;

/** The sixth stop and the list behind it. All on one line, without a nested nav, so a page can be refreshed in place.
 * Every menu, here, in the game (public/stage.js) and on Mars (crossroads/shell.js), has the same shelves in the same order:
 * Play, All of Pip’s games, Discover, Community, DAO, Music, Raven. A site leaves out what its visitors may not see.
 * @param {string} id @param {Shelf[]} shelves @param {string} [here] The file this menu stands on, so its own link is marked. */
export function menuStop(id, shelves, here) {
  const lists = shelves.map(({ name, links }) => {
    const entries = links.map(([text, href, game]) => `<a href="${href}"${here && href.split(/[?#]/)[0] === here ? ' aria-current="true"' : ''}${rel(href)}>${menuIcon(text, game)}<span>${esc(text)}</span></a>`);
    return `<div class="pip-shelf${links[0][2] ? ' pip-games' : ''}" role="group" aria-label="${esc(name)}"><b aria-hidden="true">${esc(name)}</b>${entries.join('')}</div>`;
  });
  return `<button type="button" class="pip-menu-open" popovertarget="${id}">${drawing(paths.menu)}<span>Menu</span></button>`
    + `<div popover class="pip-menu" id="${id}" role="dialog" aria-label="Menu"><div class="pip-menu-top"><strong aria-hidden="true">Menu</strong>`
    + `<button type="button" popovertarget="${id}" popovertargetaction="hide" aria-label="Close menu">${drawing('M6 6l12 12M18 6L6 18')}</button></div>${lists.join('')}</div>`;
}

/** The game's own list for the adults' bookshop, whose menu is drawn by crossroads/shell.js. */
export const gameList = () => '<template id="game-list">' + GAMES.map(([id, name]) =>
  `<a href="https://gameoflife.digital/#game-${id}" rel="noreferrer">${menuIcon(name, id)}<span>${esc(name)}</span></a>`).join('') + '</template>';

/** @param {'forum'|'wiki'|'raven'|'dao'|'guides'|'office'|'community'|'books'|'chamber'|'tokenomics'} page @param {boolean} [large] @param {string} [here] The page's own file. dao.js marks the DAO's sections itself. */
export function siteMenu(page, large = false, here = page + '.html') {
  const away = page === 'raven';
  const base = away ? 'https://gameoflife.digital/' : '';
  const query = large ? '?slow=1' : '';
  const reading = large ? '?slow=1#larger' : '';
  const section = { forum: 'community', wiki: 'guide', guides: 'guide', office: 'wallets', dao: 'dao', community: 'community', books: 'guide', chamber: 'dao', tokenomics: 'dao', raven: '' }[page];
  const raven = large ? 'https://crypto.gameoflife.digital/' : 'https://raven.gameoflife.digital/';
  /** @param {string} name @param {string} [hash] */
  const at = (name, hash = '') => base + name + '.html' + query + hash;
  /** @param {string} id A section of the DAO page */
  const dao = id => page === 'dao' ? '#' + id : at('dao', '#' + id);
  const view = query + '#view-adults', place = query + '#adults';
  /** @param {string} file A page on Mars, in this reading view */
  const mars = file => 'https://malign.io/' + file + '.html' + view;
  /** @type {Array<[keyof typeof paths, string, string]>} */
  const links = [
    ['games', 'Games', at('index', '#games')],
    ['dao', 'DAO', page === 'dao' ? '#overview' : at('dao')],
    ['wallet', 'Wallet', dao('wallet')],
    ['forum', 'Forum', base + 'forum.html' + reading],
    ['wiki', 'Wiki', base + 'wiki.html' + reading],
  ];
  /** @type {Shelf[]} */
  const shelves = [
    { name: 'Play', links: [['Home', at('index', '#home')], ['Pip’s games', at('index', '#games')], ['Gallery', at('index', '#gallery')], ['Leaderboard', at('index', '#leaderboard')], ['How to play', at('index', '#howto')]] },
    { name: 'All of Pip’s games', links: GAMES.map(([id, name]) => [name, at('index', '#game-' + id), id]) },
    { name: 'Discover', links: [['Mars', 'https://malign.io/' + place], ['Map', 'https://malign.io/map.html' + place], ['Family', mars('family')],
      ['Books', at('books')], ['Bookshop', 'https://shop.gameoflife.digital/' + query], ['Book codes', at('codes')], ['Project guides', at('project-guides')]] },
    { name: 'Community', links: [['Community', at('community')], ['Forum', base + 'forum.html' + reading], ['Wiki', base + 'wiki.html' + reading],
      ['Unsung Heroes', mars('heroes')], ['The muses', 'https://malign.me/makers/muses.html' + view], ['Support', at('support')]] },
    { name: 'DAO', links: [['Overview', dao('overview')], ['DAO chamber', at('chamber')], ['The Senate', at('senate')], ['The patrons', at('patrons')],
      ['Treasury', dao('treasury')], ['Tokenomics', at('tokenomics')], ['Wallet', dao('wallet')], ['Pip’s office', at('office')]] },
    { name: 'Music', links: [['Music', mars('music')], ['Artists', mars('artists')]] },
    { name: 'Raven', links: [['Project map', away ? './' : raven + '#' + section], ['Roadmap', (away ? '' : raven) + 'roadmap.html'], ['Author', (away ? '' : raven) + 'author.html']] },
  ];
  const entries = links.map(([key, text, href]) =>
    `<a href="${href}"${key === 'wallet' ? ' class="pip-wide"' : ''}${page === key ? ' aria-current="page"' : page === 'tokenomics' && key === 'dao' ? ' aria-current="true"' : ''}${rel(href)}>${drawing(paths[key])}<span>${text}</span></a>`);
  return `<nav class="pip-sites tw:grid tw:grid-cols-6 tw:gap-1" aria-label="Pip’s places">${entries.join('')}${menuStop('pip-menu' + (large ? '-large' : ''), shelves, here)}</nav>`;
}
