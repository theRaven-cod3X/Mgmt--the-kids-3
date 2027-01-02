// One set of destinations for the header, drawer, crumbs and footer. Shared pages always offer the
// same safe content. A fragment only changes the highlighted route and suggested return path.
import { plainPath } from './flags.js';

export const AGES = [
  { key: 'kids', icon: '🌱', name: 'Kids', who: 'under 13' },
  { key: 'teens', icon: '🔧', name: 'Teens', who: '13 to 17' },
  { key: 'youngadults', icon: '🌇', name: 'Young adults', who: '18 to 24' },
  { key: 'adults', icon: '🎮', name: 'Adults', who: '25 and over' },
];

// The makers' pages (the muses) are for every age and live in one folder of malign.me: malign.me/makers/muses.html.
// malign.me's other pages are the garden's own. The folder says nothing about age: it only says whose rules apply.
export const MAKERS = 'https://malign.me/makers/';
/** @param {string} host @param {string} path */
export const isMakers = (host, path) => /^(?:www\.)?malign\.me$/.test(host) && plainPath(path).startsWith('/makers/');
// Pip's passport lives there too, with the pages whose stamps and stars it holds: the music, the artists and the heroes,
// and the grown-ups' Journey of Life. malign.io forwards their old addresses here with ?from=mars.
export const HOME = MAKERS;
/** @param {string} host @param {string} path */
export const isPassportHome = (host, path) => host === 'malign.me' && isMakers(host, path) && /^\/(?:passport|music|artists|heroes|hero-[a-z]+|bazi)\.html$/.test(stopPath(path));
/** Whether a page of the passport's home first fetches what malign.io keeps: on arrival from there, and once a day.
 * @param {{ host: string, path: string, search: string, day: string | null, today: string }} now */
export const looksToMars = ({ host, path, search, day, today }) => isPassportHome(host, path) && (day !== today || new URLSearchParams(search).get('from') === 'mars');
/** A page that stays on malign.io, named from any page of the crossroads' files. In the makers' folder it needs its whole address.
 * @param {string} name such as roadmap.html#zodiac */
export const marsPage = (name) => globalThis.location && isMakers(location.hostname, location.pathname) ? 'https://malign.io/' + name : name;
/** The page of the trip, with the way back. The # part is read by passport-trip.js on this device. @param {string} to */
export const tripStart = (to) => HOME + 'passport-trip.html#go-' + toUrl(JSON.stringify({ to }));
// Every game lives on malign.tech, so the garden is a folder there: malign.tech/garden/. The rest of that site is for
// teenagers. The folder is the garden whatever the address says after it, and it always shows the kids' own view.
export const GARDEN = 'https://malign.tech/garden/';
/** @param {string} host @param {string} path */
export const isGarden = (host, path) => /^(?:www\.)?malign\.tech$/.test(host) && /^\/garden(?:\/|$)/.test(plainPath(path));
// The full games that every age shares have a folder of that domain too: malign.tech/games/. Its front page names every game.
// malign.io forwards their old addresses there, so a link from elsewhere keeps the old one and works before and after that.
export const GAMES = 'https://malign.tech/games/';
/** @param {string} host @param {string} path */
export const isGames = (host, path) => /^(?:www\.)?malign\.tech$/.test(host) && plainPath(path).startsWith('/games/');
/** A page's own name, without a language, the makers', the garden's or the games' folder in front. @param {string} path */
export const stopPath = path => plainPath(path).replace(/^\/games\/$/, '/games.html').replace(/^\/(?:makers|garden|games)(?=\/)/, '');

/** @param {string} host @param {DOMTokenList} classes @param {string} [path] */
export function siteView(host, classes, path = '/') {
  if (isMakers(host, path) || isGames(host, path)) return '';
  if (/(^|\.)malign\.me$/.test(host) || isGarden(host, path)) return 'kids';
  if (/(^|\.)malign\.tech$/.test(host)) return 'teens';
  return classes.contains('kids') ? 'kids' : classes.contains('teens') ? 'teens' : '';
}

// Seniors were an age of their own until December 2026. Their old addresses open the same page for adults.
/** @param {string | undefined} key */
const ageNow = key => key === 'seniors' ? 'adults' : key || '';

/** @param {string} native @param {string} page @param {string} hash */
export function viewFor(native, page, hash) {
  if (native) return native;
  page = stopPath(page);
  const carried = /^#(?:landed(?:-\d+)?-|view-)(kids|teens|youngadults|adults|seniors)$/.exec(hash);
  if (carried) return ageNow(carried[1]);
  if (page === '/roadmap.html' && hash === '#kids-title') return 'kids';
  if (page === '/rooftop.html') return 'youngadults'; // their own page
  if (page === '/map.html') return ageNow(/^#(kids|teens|youngadults|adults|seniors)$/.exec(hash)?.[1]);
  if (page === '/' || page === '/index.html') return ageNow(/^#(kids|teens|youngadults|adults|seniors)(?:-\w+)?$/.exec(hash)?.[1]);
  return '';
}

/** @param {string} page @param {boolean} shop */
export function topicFor(page, shop) {
  if (page === '/community.html') return 'community';
  if (/^\/(?:kids|teens)-talk\.html$/.test(page)) return 'talk';
  if (page === '/pip-books.html') return 'books';
  if (page === '/map.html') return 'map';
  return shop ? 'shop' : 'home';
}

// Only these named stops can carry a topic through Mars. Other fragments still select at most a view.
/** @param {string} hash */
export function marsTopic(hash) {
  if (hash === '#books') return 'books'; // The general entrances have no preferred age.
  return /^#(?:youngadults|adults|seniors)-(shop|books|talk|guide|community|music|earth)$/.exec(hash)?.[1] || '';
}

// A grown-up chooses a destination on Mars. No automatic navigation from a view change.
/** @type {Record<string, Record<string, [string, string]>>} */
export const MATCH = {
  community: { kids: ['https://malign.me/community.html', 'the garden community'], teens: ['https://malign.tech/community.html', 'the workshop community'],
    youngadults: ['https://malign.io/#youngadults-community', 'the community through Mars'], adults: ['https://malign.io/#adults-community', 'the community through Mars'] },
  talk: { kids: ['https://malign.me/kids-talk.html', 'their talk corner'], teens: ['https://malign.tech/teens-talk.html', 'their talk corner'],
    youngadults: ['https://malign.io/#youngadults-talk', 'the forum through Mars'], adults: ['https://malign.io/#adults-talk', 'the forum through Mars'] },
  shop: { kids: ['https://shop.malign.me', 'the kids’ idea box'], teens: ['https://shop.malign.tech', 'the teens’ idea box'],
    youngadults: ['https://malign.io/#youngadults-shop', 'the grown-ups’ shop through Mars'], adults: ['https://malign.io/#adults-shop', 'the grown-ups’ shop through Mars'] },
  books: { kids: ['https://malign.me/pip-books.html', 'Pip’s little books'], teens: ['https://malign.tech', 'Pip’s workshop'],
    youngadults: ['https://malign.io/#youngadults-books', 'the books through Mars'], adults: ['https://malign.io/#adults-books', 'the books through Mars'] },
  guide: { kids: ['https://malign.io/map.html#kids', 'the garden map'], teens: ['https://malign.io/map.html#teens', 'the workshop map'],
    youngadults: ['https://malign.io/#youngadults-guide', 'the guide through Mars'], adults: ['https://malign.io/#adults-guide', 'the guide through Mars'] },
  music: { kids: ['https://malign.io/music.html#view-kids', 'Pip’s music'], teens: ['https://malign.io/music.html#view-teens', 'Pip’s music'],
    youngadults: ['https://malign.io/#youngadults-music', 'the patron of music through Mars'], adults: ['https://malign.io/#adults-music', 'the patron of music through Mars'] },
  earth: { kids: ['https://malign.me/makers/muse-gaia.html#view-kids', 'Gaia’s story'], teens: ['https://malign.me/makers/muse-gaia.html#view-teens', 'Gaia’s story'],
    youngadults: ['https://malign.io/#youngadults-earth', 'the patron of Earth through Mars'], adults: ['https://malign.io/#adults-earth', 'the patron of Earth through Mars'] },
  map: { kids: ['https://malign.io/map.html#kids', 'their island'], teens: ['https://malign.io/map.html#teens', 'their island'],
    youngadults: ['https://malign.io/map.html#youngadults', 'their island'], adults: ['https://malign.io/map.html#adults', 'their island'] },
  home: { kids: ['https://malign.tech/garden/', 'Pip’s garden'], teens: ['https://malign.tech', 'Pip’s workshop'],
    youngadults: ['https://malign.io/#youngadults', 'Mars for young adults'], adults: ['https://malign.io/#adults', 'Mars for adults'] },
};

/** Make the actual link carry the view, so Copy Link, a new tab and the keyboard all agree.
 * Keep specific destinations such as a section of the roadmap or an adult's choice on Mars.
 * @param {string} href Absolute address @param {string} view */
export function viewLink(href, view) {
  if (!Object.hasOwn(MATCH.home, view)) return href;
  const to = new URL(href);
  // The patrons that a shared page links to stand on the adults' path. Young adults reach them on their own.
  if (view === 'youngadults' && to.origin === 'https://malign.io' && to.pathname === '/' && /^#adults-(earth|music)$/.test(to.hash)) {
    to.hash = to.hash.replace('adults', view);
    return to.href;
  }
  if (to.hash || to.protocol !== 'https:') return href;
  if (isMakers(to.hostname, to.pathname) || isGames(to.hostname, to.pathname)) { to.hash = `view-${view}`; return to.href; }
  const young = view === 'kids' || view === 'teens';
  if (to.hostname === 'malign.shop' && to.pathname === '/') return MATCH.shop[view][0];
  if (to.hostname !== 'malign.io') return href;
  if (young && to.pathname === '/community.html') return MATCH.community[view][0];
  if (to.pathname === '/rooftop.html') return href;
  to.hash = to.pathname === '/' || to.pathname === '/map.html' ? view : `view-${view}`;
  return to.href;
}

/** Bigger and slower is a setting of the game, not an age. The game's links carry it as ?slow=1, and the shared pages
 * hand it on to each other and back to the game. The children's and teenagers' own pages never receive it.
 * @param {string} href Absolute address */
export function largerLink(href) {
  const to = new URL(href);
  if (!/^https:\/\/(?:malign\.io|(?:shop\.)?gameoflife\.digital)$/.test(to.origin) && !isMakers(to.hostname, to.pathname) && !isGames(to.hostname, to.pathname)) return href;
  to.searchParams.set('slow', '1');
  return to.href;
}

/** Only fixed destinations may be used for return links. A view is a display preference.
 * @param {string} view @returns {[string, string]} */
export function returnStop(view) {
  if (view === 'kids') return ['🌱 Pip’s garden', MATCH.home.kids[0]];
  if (view === 'teens') return ['🔧 Pip’s workshop', MATCH.home.teens[0]];
  return ['🪐 Mars', viewLink('https://malign.io/', view)];
}

/** A shared page may suggest another all-ages map. Only the adult catalogue
 * supplies its own separate adult link. A presentation hint cannot add one.
 * @param {string} host @param {string} view */
export function ravenMap(host, view) {
  if (host === 'shop.malign.me') return 'https://raven.malign.me/#ideas';
  if (host === 'shop.malign.tech') return 'https://raven.malign.tech/#ideas';
  if (host === 'malign.me' || host === 'www.malign.me') return 'https://raven.malign.me/';
  if (host === 'malign.tech' || host === 'www.malign.tech') return 'https://raven.malign.tech/';
  if (view === 'kids') return 'https://raven.malign.me/';
  if (view === 'teens') return 'https://raven.malign.tech/';
  if (host === 'malign.shop' || host === 'www.malign.shop') return 'https://raven.malign.shop/';
  return 'https://raven.malign.io/';
}

// Raven owns its fragment anchors and has no landing screen. Its pages can
// share the departure animation without receiving any flight or age data.
/** @param {URL} to */
export function ravenFlight(to) {
  if (!/^https:\/\/raven\.malign\.(io|me|tech|shop)$/.test(to.origin) ||
      to.username || to.password || to.search) return '';
  if (to.pathname === '/') return 'Raven map';
  if (to.pathname === '/author.html') return 'About the author';
  if (to.pathname === '/roadmap.html') return 'Roadmap';
  return '';
}

// Labels come from the site's fixed vocabulary, never from a query string, fragment or the text of a link.
/** @param {URL} to */
export function destination(to) {
  if (to.protocol !== 'https:') return '';
  const ravenLabel = ravenFlight(to);
  if (ravenLabel) return ravenLabel;
  const at = stopPath(to.pathname);
  const host = to.hostname.replace(/^www\./, '');
  if (to.port || to.username || to.password || to.search || !/^(?:malign\.(?:io|me|tech|shop)|shop\.malign\.(?:me|tech))$/.test(host)) return '';
  if (/^\/(?:index\.html)?$/.test(at)) {
    if (host === 'malign.io') return 'Pip on Mars';
    if (host === 'malign.me' || isGarden(host, to.pathname)) return 'Pip’s garden';
    if (host === 'malign.tech') return 'Pip’s workshop';
    return host === 'malign.shop' ? 'Pip’s shop' : 'Pip’s idea box';
  }
  if (/^\/hero(?:es|-[a-z-]+)\.html$/.test(at)) return 'Unsung Heroes';
  if (/^\/muse(?:s|-[a-z-]+)\.html$/.test(at)) return 'The muses';
  if (/^\/(?:kids|teens)-talk\.html$/.test(at)) return 'Pip’s talk corner';
  switch (at) {
    case '/rooftop.html': return 'Pip’s rooftop';
    case '/games.html': return 'Pip’s games';
    case '/party.html': return 'Pip’s birthday party';
    case '/family.html': return 'Balanced Family';
    case '/game-night.html': return 'Family game night';
    case '/classroom.html': return 'Pip in the classroom';
    case '/music.html': return 'Heart and Soul';
    case '/artists.html': return 'To the artists';
    case '/roadmap.html': return 'Pip’s journey';
    case '/pip-books.html': return 'Pip’s little books';
    case '/map.html': return 'Pip’s map';
    case '/community.html': return 'Pip’s community';
    default: return '';
  }
}

// ---------- the little games in the menu ----------
// The same small pictures as on the game's shelf (public/scene-games.js gameBadge). The garden's and the workshop's
// own shelf (youth-arcade.js) draws its five cards with them too.
const seeds = ['01010', '11111', '01110', '00100'].flatMap((row, y) => [...row].map((on, x) =>
  `<rect x="${7 + x * 7}" y="${4 + y * 7}" width="6" height="6" rx="2" fill="${on === '1' ? '#8de8b0' : '#c9ffe431'}" stroke="none"/>`)).join('');
/** @type {Record<string, string>} */
export const GAME_PICTURES = {
  flappy: '<circle cx="36" cy="12" r="7" fill="#fa9a63" stroke="#ffe0a2"/><circle cx="34" cy="10" r="2.5" fill="#803651"/><circle cx="12" cy="38" r="5" fill="#ca5f53"/><g transform="rotate(50 22 26)"><path d="M17 33q-3-19 6-27 9 8 6 27Z" fill="#fff5da"/><path d="m17 25-5 5v6l6-3m11-8 5 5v6l-6-3" fill="#ff8466"/><circle cx="23" cy="19" r="3.4" fill="#5ed5ed" stroke="#342e57"/><path d="M20 35 23 42 26 35" fill="#ffdb72"/></g><path d="M3 30q5-4 9-1m-6 7q3-3 6-1" stroke="#9bf1f1"/>',
  family: '<path d="M24 30C-5 14 15-2 24 12c9-14 29 2 0 18Z" fill="#ff8fa2"/><path d="M12 43C-6 33 6 22 12 31c6-9 18 2 0 12Z" fill="#ffde88"/><path d="M36 43c-18-10-6-21 0-12 6-9 18 2 0 12Z" fill="#8df3d5"/>',
  signal: '<g fill="#ffe49e"><path d="M16 33V14l21-5v21" stroke="#ffe49e" stroke-width="3"/><path d="M15 14v5l23-6V8Z"/><ellipse cx="11" cy="35" rx="7" ry="5"/><ellipse cx="32" cy="30" rx="7" ry="5"/></g><path d="M6 9v8m-4-4h8m16 24v6m-3-3h6" stroke="#9bf1f1"/>',
  zodiac: '<circle cx="24" cy="24" r="19" fill="#2c2b63" stroke="#ffdf91" stroke-width="2.5"/><g fill="#ffdf91">' +
      Array.from({ length: 12 }, (_, i) => `<circle cx="${(24 + 14 * Math.sin(i * Math.PI / 6)).toFixed(1)}" cy="${(24 - 14 * Math.cos(i * Math.PI / 6)).toFixed(1)}" r="${i ? 1.8 : 3}"/>`).join('') +
      '</g><path d="m24 14 2.6 6.5L33 22l-6.4 2.6L24 31l-2.6-6.4L15 22l6.4-1.5Z" fill="#ff91b3" stroke="#52235a" stroke-width="1.5"/>',
  puzzles: '<rect x="5" y="5" width="38" height="38" rx="5" fill="#173f45" stroke="#7fe9d8"/><path d="M18 6v36M30 6v36M6 18h36M6 30h36" stroke="#3a86a6" stroke-width="1.5"/><path d="M19 7h10v10H19zM31 19h10v10H31zM7 31h10v10H7zM19 31h10v10H19z" fill="#ffdf91"/><path d="M33 33h6v6h-6z" stroke="#ffdf91" stroke-dasharray="2 2.4"/>',
  falling: '<path d="M24 30v15" stroke="#aaf18e" stroke-width="3"/><path d="M24 41q-9 0-11-8 9-1 11 8" fill="#aaf18e" stroke="#154e39"/><g fill="#ff91b3" stroke="#52235a"><circle cx="24" cy="10" r="6.5"/><circle cx="34" cy="17" r="6.5"/><circle cx="30" cy="29" r="6.5"/><circle cx="18" cy="29" r="6.5"/><circle cx="14" cy="17" r="6.5"/></g><circle cx="24" cy="20" r="6.5" fill="#ffda75" stroke="#52235a"/>',
  beat: '<path d="M43 3v12" stroke="#ffda7c" stroke-width="3"/><ellipse cx="40" cy="15" rx="4" ry="3" fill="#ffda7c"/><g fill="#ffcc92" stroke="#432448"><path d="M10 35q0-11 11-11t11 11q0 8-11 8T10 35Z"/><ellipse cx="7" cy="24" rx="4" ry="5"/><ellipse cx="15" cy="15" rx="4" ry="5"/><ellipse cx="27" cy="15" rx="4" ry="5"/><ellipse cx="35" cy="24" rx="4" ry="5"/></g><path d="M17 35q4 3 8 0" stroke="#ff7892" stroke-width="2.5"/>',
  mail: '<circle cx="9" cy="39" r="7.5" fill="#f8856c"/><circle cx="40" cy="8" r="5.5" fill="#7adeff"/><path d="M11 30Q13 12 33 10" stroke="#ffda7c" stroke-dasharray="2 3"/><g transform="rotate(-12 26 27)"><rect x="13" y="18" width="27" height="19" rx="3" fill="#fff2cb" stroke="#273455"/><path d="m14 20 12.5 9 12.5-9" stroke="#273455"/><path d="M26.5 27c-3-4-7 1 0 5 7-4 3-9 0-5Z" fill="#ff6279"/></g>',
  comet: '<ellipse cx="33" cy="38" rx="13" ry="6" fill="#673b79" stroke="#ffacbe" stroke-width="2.5"/><ellipse cx="33" cy="38" rx="6" ry="2.6" fill="#fc6594" stroke="#fff"/><path d="M2 5q18 2 23 15l-6 6Q13 13 3 9Z" fill="#ff905d"/><path d="M9 9q10 3 13 10" stroke="#ffdc68" stroke-width="2.5"/><circle cx="23" cy="24" r="8" fill="#fff0b0" stroke="#f48940" stroke-width="2.5"/>',
  night: '<rect x="6" y="15" width="23" height="23" rx="5" fill="#fff5da" stroke="#52235a" transform="rotate(-9 17 26)"/><g fill="#a8324a"><circle cx="12" cy="23" r="2.4"/><circle cx="18" cy="27" r="2.4"/><circle cx="24" cy="31" r="2.4"/></g><path d="M37 4l2.4 5.6L45 12l-5.6 2.4L37 20l-2.4-5.6L29 12l5.6-2.4Z" fill="#ffdf91" stroke="#52235a"/><circle cx="38" cy="33" r="6" fill="#8de8b0" stroke="#154e39"/>',
  party: '<g stroke="#ffdf91" stroke-width="3"><path d="M15 21v-7M24 21v-7M33 21v-7"/></g><g fill="#fa9a63" stroke="none"><circle cx="15" cy="9" r="3"/><circle cx="24" cy="9" r="3"/><circle cx="33" cy="9" r="3"/></g><path d="M7 42V26q0-5 5-5h24q5 0 5 5v16Z" fill="#ff91b3" stroke="#52235a"/><path d="M7 29q4 6 8.5 0 4.5 6 8.5 0 4 6 8.5 0 4.5 6 8.5 0" stroke="#fff5da" stroke-width="3"/>',
  seed: seeds + '<path d="M24 34v11" stroke="#aaf18e" stroke-width="3"/><path d="M24 40q-9 0-10-7 9-1 10 7m0-2q8 0 10-7-9-1-10 7" fill="#aaf18e" stroke="#154e39"/>',
};
// Every little game a visitor of any age can open on Pip's own sites, for the menu. Each address opens that game and
// nothing else. The five of the arcade have a gentler round in the garden; `teens` is their address in the workshop.
/** @type {{name: string, picture: string, href: string, teens?: string}[]} */
export const LITTLE_GAMES = [
  { name: 'Flappy Rocket Bird', picture: 'flappy', href: 'https://malign.io/#build' },
  { name: 'Which animal comes next?', picture: 'zodiac', href: 'https://malign.io/roadmap.html#next-title' },
  { name: 'Pip’s signal from Mars', picture: 'signal', href: 'https://malign.io/music.html#signal' },
  { name: 'Falling Garden', picture: 'falling', href: 'https://malign.tech/garden/#game-falling', teens: 'https://malign.tech/#game-falling' },
  { name: 'Bonnie’s Beat', picture: 'beat', href: 'https://malign.tech/garden/#game-beat', teens: 'https://malign.tech/#game-beat' },
  { name: 'Mars Mail', picture: 'mail', href: 'https://malign.tech/garden/#game-mail', teens: 'https://malign.tech/#game-mail' },
  { name: 'Comet Curling', picture: 'comet', href: 'https://malign.tech/garden/#game-comet', teens: 'https://malign.tech/#game-comet' },
  { name: 'One Seed of Life', picture: 'seed', href: 'https://malign.tech/garden/#game-seed', teens: 'https://malign.tech/#game-seed' },
  { name: 'Puzzles', picture: 'puzzles', href: 'https://malign.tech/#stations-title' },
  { name: 'Balanced Family', picture: 'family', href: 'https://malign.io/family.html' },
  { name: 'Family game night', picture: 'night', href: 'https://malign.io/game-night.html' },
  { name: 'Pip’s birthday party', picture: 'party', href: 'https://malign.io/party.html' },
];

// The painted stops on the flight path are a fixed legend. Keep the same symbol at both ends.
/** @type {ReadonlyMap<string, string>} */
const pictures = new Map([
  ['Pip on Mars', '🪐'], ['Pip’s garden', '🌱'], ['Pip’s workshop', '🔧'], ['Pip’s rooftop', '🌇'],
  ['Pip’s shop', '🛍️'], ['Pip’s idea box', '🛍️'], ['Pip’s bookshop', '📚'],
  ['Pip’s journey', '🧭'], ['Pip’s map', '🗺️'], ['Pip’s community', '💬'],
  ['Pip’s talk corner', '💬'], ['Unsung Heroes', '⭐'], ['The muses', '✨'],
  ['Heart and Soul', '🎵'], ['To the artists', '🎵'], ['Music for SAUL', '🎵'], ['Pip’s little books', '📚'], ['Balanced Family', '💞'],
  ['Pip’s games', '🎮'], ['Family game night', '🎲'], ['Pip’s birthday party', '🎂'], ['Pip in the classroom', '🏫'],
  ['Roadmap', '🧭'], ['Raven map', '🗺️'], ['About the author', '🪶'],
]);

/** @param {string} title */
export function stopPicture(title) {
  return pictures.get(title) || '✦';
}

// Walking between pages in the same book should use an ordinary, immediate link.
// A change of book or site, or a trip to a different stop, is a flight.
/** @param {URL} from @param {URL} to */
export function sameBook(from, to) {
  const here = stopPath(from.pathname), there = stopPath(to.pathname);
  if (from.origin !== to.origin || here === there || to.search || to.username || to.password) return false;
  const collections = [/^\/hero(?:es|-[a-z-]+)\.html$/, /^\/muse(?:s|-[a-z-]+)\.html$/, /^\/(?:music|artists)\.html$/];
  return collections.some(book => book.test(here) && book.test(there));
}

// ---------- the boarding pass ----------
// Pip's made-up names: an element word and an animal word. A kept passport holds the places in these lists, so a word
// never moves and new ones go at the end. The first 16 of each are older words that belong to no element or animal.
export const NAME_FIRST = Object.freeze(['Comet', 'Meteor', 'Lunar', 'Solar', 'Starry', 'Cosmic', 'Misty', 'Sunny', 'Frosty', 'Cloudy', 'Breezy', 'Golden', 'Silver', 'Sparkly', 'Dreamy', 'Quiet',
  'Leafy', 'Mossy', 'Swaying', 'Sprouting', 'Rustling', 'Climbing', 'Flying', 'Whistling', // wood
  'Glowing', 'Sparky', 'Toasty', 'Flickering', 'Dancing', 'Crackling', 'Twinkling', 'Beaming', // fire
  'Muddy', 'Dusty', 'Rolling', 'Rocky', 'Lazy', 'Snoozing', 'Bumpy', 'Cosy', // earth
  'Shiny', 'Jingling', 'Clinking', 'Whirring', 'Polished', 'Magnetic', 'Humming', 'Chiming', // metal
  'Splashy', 'Bubbly', 'Drifting', 'Rainy', 'Wavy', 'Floating', 'Foggy', 'Gurgling']); // water
export const NAME_SECOND = Object.freeze(['Otter', 'Fox', 'Owl', 'Hedgehog', 'Seal', 'Robin', 'Badger', 'Squirrel', 'Turtle', 'Dolphin', 'Sparrow', 'Lynx', 'Beaver', 'Heron', 'Mole', 'Stork',
  'Mouse', 'Hamster', 'Dormouse', 'Bison', 'Yak', 'Moose', 'Leopard', 'Ocelot', 'Kitten', 'Bunny', 'Hare', 'Chinchilla', // Rat, Ox, Tiger, Rabbit
  'Gecko', 'Dragonfly', 'Seahorse', 'Frog', 'Newt', 'Eel', 'Pony', 'Zebra', 'Giraffe', 'Lamb', 'Llama', 'Alpaca', // Dragon, Snake, Horse, Goat
  'Lemur', 'Koala', 'Sloth', 'Fly', 'Puffin', 'Duckling', 'Puppy', 'Corgi', 'Husky', 'Tapir', 'Capybara', 'Wombat']); // Monkey, Rooster, Dog, Pig
/** A made-up name is two places in the lists above, never typed text. @typedef {[number, number]} Name */
/** What flies from malign.io to the garden and the workshop, after the # of the address: an age group, one of twelve
 * animals and a made-up name. @typedef {{ age: 'kids' | 'teens' | 'youngadults' | 'adults', animal?: number, name?: Name }} Pass */
/** @param {Name} name */
export const nameWords = (name) => `${NAME_FIRST[name[0]]} ${NAME_SECOND[name[1]]}`;
const place = (/** @type {unknown} */ value, /** @type {number} */ size) => Number.isInteger(value) && /** @type {number} */ (value) >= 0 && /** @type {number} */ (value) < size;
/** Rat 0 to Pig 11. @param {unknown} value @returns {value is number} */
export const isAnimal = (value) => place(value, 12);
/** @param {unknown} value @returns {value is Name} */
export const isName = (value) => Array.isArray(value) && value.length === 2 && place(value[0], NAME_FIRST.length) && place(value[1], NAME_SECOND.length);

const PASS = /^#pass-([A-Za-z0-9_-]{1,400})(?:~([\w-]{1,60}))?$/;
export const toUrl = (/** @type {string} */ text) => btoa(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromUrl = (/** @type {string} */ text) => atob(text.replace(/-/g, '+').replace(/_/g, '/'));

/** Read an arriving boarding pass. Only known fields with known values pass: no text of any kind can ride along.
 * @param {string} hash location.hash @returns {Pass | null} */
export function readPass(hash) {
  const found = PASS.exec(hash);
  if (!found) return null;
  /** @type {Record<string, unknown>} */
  let raw;
  try { raw = JSON.parse(fromUrl(found[1])); } catch { return null; }
  const age = raw && typeof raw === 'object' ? AGES.find((one) => one.key === raw.age)?.key : undefined;
  if (!age) return null;
  /** @type {Pass} */
  const pass = { age: /** @type {Pass['age']} */ (age) };
  if (isAnimal(raw.animal)) pass.animal = raw.animal;
  if (isName(raw.name)) pass.name = [raw.name[0], raw.name[1]];
  return pass;
}

/** The fragment that carries a visitor to the next site. It is never sent to a server.
 * @param {Pass} pass @returns {string} */
export function packPass(pass) {
  const safe = readPass('#pass-' + toUrl(JSON.stringify(pass)));
  if (!safe) throw new RangeError('A boarding pass needs an age group.');
  return '#pass-' + toUrl(JSON.stringify(safe));
}

/** What a passport puts on the pass. The PIN, the stamps, the drawing, the language and the element stay behind: the
 * element and the animal together would tell the birth year.
 * @param {{ animal: number | null, name: Name }} passport @param {Pass['age']} age the age group the device keeps @returns {Pass} */
export const passFor = ({ animal, name }, age) => ({ age, name, ...(animal === null ? {} : { animal }) });

/** An arriving pass, as the plain age answer that profileHop reads and the pass to keep on this site. Any other
 * address comes back as it is, with no pass. @param {string} hash @returns {{ hash: string, pass: string }} */
export function landPass(hash) {
  const pass = readPass(hash), was = PASS.exec(hash)?.[2];
  return pass ? { hash: '#pip-age-' + pass.age + (was ? '~' + was : ''), pass: packPass(pass) } : { hash, pass: '' };
}

// ---------- the marks that go home ----------
// The garden, the workshop, their small games and Balanced Family stamp the passport too (owner's card, 31 Dec 2026). A site keeps one yes or
// no for each game below, for the pilot whose made-up name came with the boarding pass, and carries them to malign.io after
// the # of an address, which no server receives. Nothing else travels: no score, no time and no count. The name is the
// one malign.io gave this site itself; it is there so that a mark never lands in another family member's passport.
export const MARKS = /** @type {const} */ (['garden', 'workshop', 'world', 'falling', 'beat', 'mail', 'comet', 'seed', 'family']);
/** @typedef {typeof MARKS[number]} Mark */
/** @param {unknown} value @returns {value is Mark} */
export const isMark = (value) => MARKS.some((mark) => mark === value);
/** @param {Name} name @param {readonly string[]} got @param {string} [to] the page to go on to @returns {string} */
export const packMarks = (name, got, to = '') => `#marks-${MARKS.map((mark) => got.includes(mark) ? 1 : 0).join('')}-${name[0]}-${name[1]}${to ? '~' + toUrl(encodeURI(to)) : ''}`;
/** @param {string} hash @returns {{ name: Name, got: Mark[], to: string } | null} */
export function readMarks(hash) {
  const found = /^#marks-([01]{8,9})-(\d{1,2})-(\d{1,2})(?:~([\w-]{1,600}))?$/.exec(hash), name = found && [Number(found[2]), Number(found[3])];
  if (!found || !isName(name)) return null;
  let to = '';
  try { to = found[4] ? fromUrl(found[4]) : ''; } catch { /* the marks count, and the way on is Mars */ }
  return { name, got: MARKS.filter((_, i) => found[1][i] === '1'), to };
}
/** The address that takes new marks home on the way to one of the two sites that keep the passport, or '' for any other link.
 * @param {string} kept a site's own packMarks @param {string} href @returns {string} */
export function marksTrip(kept, href) {
  const marks = readMarks(kept);
  let to;
  try { to = new URL(href); } catch { return ''; }
  const home = to.protocol === 'https:' && !to.port && (to.hostname === 'malign.io' && /^\/(?:[a-z]{2}\/)?(?:[\w-]+\.html)?$/.test(to.pathname) || to.hostname === 'malign.me' && isMakers(to.hostname, to.pathname));
  return marks && marks.got.length && home ? AGE_ANSWER + packMarks(marks.name, marks.got, to.href) : '';
}

// ---------- the age hop (owner's aim, 27 Dec 2026: a child cannot stumble onto a page for adults) ----------
// A browser keeps each site's storage apart, so malign.io's age group is unknown on Pip's other sites. A page for
// adults therefore asks malign.io once a day: it sends the visitor to malign.io/age-answer.html, which sends them
// straight back with the kept age group after the #. The answer holds the age group alone, or "none". It goes only
// to Pip's own sites, and no server reads it: a # part never leaves the browser. malign.io stays the one place that
// decides: a young age kept here is asked again on every visit, so *Forget this* or a passport opened there counts here
// too, and a link with a made-up answer shuts nobody out for good.
export const AGE_ANSWER = 'https://malign.io/age-answer.html';
const HOP = /^#pip-age-(kids|teens|youngadults|adults|none)(?:~([\w-]{1,60}))?$/;

/** What a page for adults does on arrival.
 * @param {{ hash: string, kept: string | null, asked: boolean, here: string }} now `here` is the page's whole address
 * @returns {{ keep: string | null, clean: boolean, back: string, go: string }} back: the place on the page to restore (#games); keep: an age group to keep on this site, '' to forget the
 *   one kept here, or null to leave it; clean: remove the answer from the address; go: an address to leave for, or '' to stay */
export function ageHop({ hash, kept, asked, here }) {
  const found = HOP.exec(hash), answer = found?.[1] || '', back = found?.[2] ? '#' + found[2] : '';
  const young = (/** @type {string | null} */ age) => age === 'kids' || age === 'teens';
  if (young(answer)) return { keep: answer, clean: true, back, go: 'https://malign.io/' };
  if (answer) return { keep: young(kept) ? '' : null, clean: true, back, go: '' };
  return { keep: null, clean: false, back: '', go: asked && !young(kept) ? '' : AGE_ANSWER + '?to=' + encodeURIComponent(here) };
}

/** Pip's other sites (the garden, the workshop, the shops): the profile is made on malign.io, so a device that has
 * none there is sent to malign.io to finish it (owner, 27 Dec 2026). Asked once a day, so malign.io stays the one place
 * that decides. On a page for adults a young answer goes back to Mars, as in ageHop.
 * The garden and the workshop ask for the boarding pass too (`pass`). malign.io sends it only when asked, so an older copy
 * of this file never gets an answer it cannot read. The makers' pages are for everyone (`open`): they learn the age
 * group, so a young device stays young there, but a visitor without a profile stays and reads.
 * @param {{ hash: string, kept: string | null, asked: boolean, here: string, adults: boolean, pass?: boolean, open?: boolean }} now
 * @returns {{ keep: string | null, clean: boolean, back: string, go: string }} as ageHop */
export function profileHop({ hash, kept, asked, here, adults, pass = false, open = false }) {
  const found = HOP.exec(hash), answer = found?.[1] || '', back = found?.[2] ? '#' + found[2] : '';
  if (answer === 'none') return { keep: '', clean: true, back, go: open ? '' : 'https://malign.io/' };
  if (answer) return { keep: answer, clean: true, back, go: adults && (answer === 'kids' || answer === 'teens') ? 'https://malign.io/' : '' };
  // A young age kept on a page for adults is asked again on every visit: it never opens the page, and malign.io can lift it.
  const settled = asked && (kept || open) && !(adults && (kept === 'kids' || kept === 'teens'));
  return { keep: null, clean: false, back: '', go: settled ? '' : AGE_ANSWER + '?to=' + encodeURIComponent(here) + (pass ? '&pass=1' : '') };
}
