// One set of destinations for the header, drawer, crumbs and footer. Shared pages always offer the
// same safe content. A fragment only changes the highlighted route and suggested return path.
export const AGES = [
  { key: 'kids', icon: '🌱', name: 'Kids', who: 'under 13' },
  { key: 'teens', icon: '🔧', name: 'Teens', who: '13 to 17' },
  { key: 'adults', icon: '🎮', name: 'Adults', who: '18 and over' },
  { key: 'seniors', icon: '🫖', name: 'Seniors', who: 'bigger and slower' },
];

/** @param {string} host @param {DOMTokenList} classes */
export function siteView(host, classes) {
  if (/(^|\.)malign\.me$/.test(host)) return 'kids';
  if (/(^|\.)malign\.tech$/.test(host)) return 'teens';
  return classes.contains('kids') ? 'kids' : classes.contains('teens') ? 'teens' : '';
}

/** @param {string} native @param {string} page @param {string} hash */
export function viewFor(native, page, hash) {
  if (native) return native;
  const carried = /^#(?:landed(?:-\d+)?-|view-)(kids|teens|adults|seniors)$/.exec(hash);
  if (carried) return carried[1];
  if (page === '/roadmap.html' && hash === '#kids-title') return 'kids';
  if (page === '/map.html') return /^#(kids|teens|adults|seniors)$/.exec(hash)?.[1] || '';
  if (page === '/' || page === '/index.html') return /^#(kids|teens|adults|seniors)(?:-\w+)?$/.exec(hash)?.[1] || '';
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
  return /^#(?:adults|seniors)-(shop|books|talk|guide|community|music|earth)$/.exec(hash)?.[1] || '';
}

// A grown-up chooses a destination on Mars. No automatic navigation from a view change.
/** @type {Record<string, Record<string, [string, string]>>} */
export const MATCH = {
  community: { kids: ['https://malign.me/community.html', 'the garden community'], teens: ['https://malign.tech/community.html', 'the workshop community'],
    adults: ['https://malign.io/#adults-community', 'the community through Mars'], seniors: ['https://malign.io/#seniors-community', 'the community through Mars'] },
  talk: { kids: ['https://malign.me/kids-talk.html', 'their talk corner'], teens: ['https://malign.tech/teens-talk.html', 'their talk corner'],
    adults: ['https://malign.io/#adults-talk', 'the forum through Mars'], seniors: ['https://malign.io/#seniors-talk', 'the forum through Mars'] },
  shop: { kids: ['https://shop.malign.me', 'the kids’ idea box'], teens: ['https://shop.malign.tech', 'the teens’ idea box'],
    adults: ['https://malign.io/#adults-shop', 'the grown-ups’ shop through Mars'], seniors: ['https://malign.io/#seniors-shop', 'the grown-ups’ shop through Mars'] },
  books: { kids: ['https://malign.me/pip-books.html', 'Pip’s little books'], teens: ['https://malign.tech', 'Pip’s workshop'],
    adults: ['https://malign.io/#adults-books', 'the books through Mars'], seniors: ['https://malign.io/#seniors-books', 'the books through Mars'] },
  guide: { kids: ['https://malign.io/map.html#kids', 'the garden map'], teens: ['https://malign.io/map.html#teens', 'the workshop map'],
    adults: ['https://malign.io/#adults-guide', 'the guide through Mars'], seniors: ['https://malign.io/#seniors-guide', 'the guide through Mars'] },
  music: { kids: ['https://malign.io/music.html#view-kids', 'Pip’s music'], teens: ['https://malign.io/music.html#view-teens', 'Pip’s music'],
    adults: ['https://malign.io/#adults-music', 'the patron of music through Mars'], seniors: ['https://malign.io/#seniors-music', 'the patron of music through Mars'] },
  earth: { kids: ['https://malign.io/muse-gaia.html#view-kids', 'Gaia’s story'], teens: ['https://malign.io/muse-gaia.html#view-teens', 'Gaia’s story'],
    adults: ['https://malign.io/#adults-earth', 'the patron of Earth through Mars'], seniors: ['https://malign.io/#seniors-earth', 'the patron of Earth through Mars'] },
  map: { kids: ['https://malign.io/map.html#kids', 'their island'], teens: ['https://malign.io/map.html#teens', 'their island'],
    adults: ['https://malign.io/map.html#adults', 'their island'], seniors: ['https://malign.io/map.html#seniors', 'their island'] },
  home: { kids: ['https://malign.me', 'Pip’s garden'], teens: ['https://malign.tech', 'Pip’s workshop'],
    adults: ['https://malign.io/#adults', 'Mars for adults'], seniors: ['https://malign.io/#seniors', 'Mars for seniors'] },
};

/** Make the actual link carry the view, so Copy Link, a new tab and the keyboard all agree.
 * Keep specific destinations such as a section of the roadmap or an adult's choice on Mars.
 * @param {string} href Absolute address @param {string} view */
export function viewLink(href, view) {
  if (!Object.hasOwn(MATCH.home, view)) return href;
  const to = new URL(href);
  if (view === 'seniors' && to.origin === 'https://malign.io' && to.pathname === '/' && /^#adults-(earth|music)$/.test(to.hash)) {
    to.hash = to.hash.replace('adults', 'seniors');
    return to.href;
  }
  if (to.hash || to.protocol !== 'https:') return href;
  const young = view === 'kids' || view === 'teens';
  if (to.hostname === 'malign.shop' && to.pathname === '/') return MATCH.shop[view][0];
  if (to.hostname !== 'malign.io') return href;
  if (young && to.pathname === '/community.html') return MATCH.community[view][0];
  to.hash = to.pathname === '/' || to.pathname === '/map.html' ? view : `view-${view}`;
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
  const host = to.hostname.replace(/^www\./, '');
  if (to.port || to.username || to.password || to.search || !/^(?:malign\.(?:io|me|tech|shop)|shop\.malign\.(?:me|tech))$/.test(host)) return '';
  if (/^\/(?:index\.html)?$/.test(to.pathname)) {
    if (host === 'malign.io') return 'Pip on Mars';
    if (host === 'malign.me') return 'Pip’s garden';
    if (host === 'malign.tech') return 'Pip’s workshop';
    return host === 'malign.shop' ? 'Pip’s shop' : 'Pip’s idea box';
  }
  if (/^\/hero(?:es|-[a-z-]+)\.html$/.test(to.pathname)) return 'Unsung Heroes';
  if (/^\/muse(?:s|-[a-z-]+)\.html$/.test(to.pathname)) return 'The muses';
  if (/^\/(?:kids|teens)-talk\.html$/.test(to.pathname)) return 'Pip’s talk corner';
  switch (to.pathname) {
    case '/family.html': return 'Balanced Family';
    case '/music.html': return 'Heart and Soul';
    case '/artists.html': return 'To the artists';
    case '/roadmap.html': return 'Pip’s journey';
    case '/pip-books.html': return 'Pip’s little books';
    case '/map.html': return 'Pip’s map';
    case '/community.html': return 'Pip’s community';
    default: return '';
  }
}

// The painted stops on the flight path are a fixed legend. Keep the same symbol at both ends.
/** @type {ReadonlyMap<string, string>} */
const pictures = new Map([
  ['Pip on Mars', '🪐'], ['Pip’s garden', '🌱'], ['Pip’s workshop', '🔧'],
  ['Pip’s shop', '🛍️'], ['Pip’s idea box', '🛍️'], ['Pip’s bookshop', '📚'],
  ['Pip’s journey', '🧭'], ['Pip’s map', '🗺️'], ['Pip’s community', '💬'],
  ['Pip’s talk corner', '💬'], ['Unsung Heroes', '⭐'], ['The muses', '✨'],
  ['Heart and Soul', '🎵'], ['To the artists', '🎵'], ['Music for SAUL', '🎵'], ['Pip’s little books', '📚'], ['Balanced Family', '💞'],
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
  if (from.origin !== to.origin || from.pathname === to.pathname || to.search || to.username || to.password) return false;
  const collections = [/^\/hero(?:es|-[a-z-]+)\.html$/, /^\/muse(?:s|-[a-z-]+)\.html$/, /^\/(?:music|artists)\.html$/];
  return collections.some(book => book.test(from.pathname) && book.test(to.pathname));
}
