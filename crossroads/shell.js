// The shell: builds the game's top bar, wave and bottom bar on every one of Pip's sites (shell.css).
// One file, copied as it is into crossroads/ and playground/. It sends nothing and keeps three words on the device, each
// only after a tap: night or cream (key pip.theme), Christmas on or off (pip.christmas) and the language chosen with
// the flag button (pip.language), so they follow you from page to page.
// Explore reuses each site's map and adds shared music and wayfinding. Pages without a map get Pip's own places.
// On top of that, the same for every site: the age switch (who's flying?), a short flight
// between places, a flight map with Pip's ship where you are, and the credits.
import { leave } from './screens.js';
import { saucer } from './pip-help.js';
import { WORDS } from './site-words.js';
import { FLAG_NAMES, addressIn, addressLanguage, carryLanguage, inLanguage, languageFlag, languageServed, plainPath } from './flags.js';
import { AGES, MATCH, GAMES, isGames, isGarden, isMakers, looksToMars, isPassportHome, tripStart, MAKERS, stopPath, marsTopic, landPass, isMark, packMarks, readMarks, marksTrip, AGE_ANSWER, nameWords, profileHop, readPass, siteView, topicFor, viewFor, viewLink, largerLink, returnStop, ravenMap, ravenFlight, destination, stopPicture, sameBook, GAME_PICTURES, LITTLE_GAMES } from './navigation.js';

// Balanced Family, the game night, the party and the page of all games live on malign.tech/games/, in the same way.
const playRoom = isGames(location.hostname, location.pathname), play = playRoom ? GAMES : 'https://malign.io/';
const FAMILY = play + 'family.html';
const ALL_GAMES = playRoom ? GAMES : play + 'games.html';
// The passport, the music, the artists and the heroes live on malign.me/makers/. malign.io forwards their addresses there,
// so a link from any other page stays as it was and works before and after the server's rules change. These pages name each
// other directly.
const stop = isPassportHome(location.hostname, location.pathname) ? MAKERS : 'https://malign.io/';
const MUSIC = stop + 'music.html';
const ARTISTS = stop + 'artists.html';
const GALLERY = stop + 'heroes.html';
const PASSPORT = stop + 'passport.html';
const SHORT = { '⭐': 'Heroes', '✨': 'Muses', '🎵': 'Music' };
const PLACES = [
  ['https://malign.io', '🪐', 'Mars'], [MUSIC, '🎵', SHORT['🎵']], [ARTISTS, '🎧', 'Artists'],
  ['https://malign.tech/garden/', '🌱', 'Garden'], ['https://malign.tech', '🔧', 'Workshop'], ['https://malign.shop', '🛍️', 'Shop'],
  [FAMILY, '💞', 'Family'], [ALL_GAMES, '🎮', 'Pip’s games'],
  ['https://malign.io/roadmap.html', '🧭', 'Journey'], ['https://malign.io/map.html', '🗺️', 'Map'], ['https://malign.io/community.html', '💬', 'Community'],
  [GALLERY, '⭐', SHORT['⭐']], ['https://malign.me/makers/muses.html', '✨', SHORT['✨']],
];
const cls = document.body.classList;
const page = stopPath(location.pathname);
const makers = isMakers(location.hostname, location.pathname);
// Which of the project's maps belongs here: the makers' pages are for everyone, and the garden keeps the kids' map.
const mapHost = makers || playRoom ? 'malign.io' : isGarden(location.hostname, location.pathname) ? 'malign.me' : location.hostname;
const native = siteView(location.hostname, cls, location.pathname);
const home = !!document.querySelector('.sky');
// The separately served catalogue provides its own adult links. Preferences only adjust its layout.
const bookshop = !native && cls.contains('bookshop');
const shopView = bookshop ? 'adults' : '';
// Bigger and slower, the game's own setting, arrives as ?slow=1 on the shared pages and in the bookshop.
const larger = !native && new URLSearchParams(location.search).get('slow') === '1';
// It moves nothing, so a page left in it, or for it, does not melt into the next (lands.css).
addEventListener('pageswap', (event) => {
  const next = event.activation?.entry?.url;
  if (larger || (next && new URL(next).searchParams.get('slow') === '1')) event.viewTransition?.skipTransition();
});
const sized = (/** @type {string} */ href) => larger ? largerLink(href) : href;
const family = page === '/family.html';
function currentStop() {
  if (home) return ['Pip on Mars', 'https://malign.io', '🪐'];
  if (page === '/pip-books.html') return ['Pip’s little books', '', '📚'];
  if (/talk\.html$/.test(page)) return ['Pip’s talk corner', '', '💬'];
  if (cls.contains('kids')) return ['Pip’s garden', 'https://malign.tech/garden/', '🌱'];
  if (cls.contains('teens')) return ['Pip’s workshop', 'https://malign.tech', '🔧'];
  if (bookshop) return ['Pip’s bookshop', '', '📚'];
  if (cls.contains('shop')) return [native ? 'Pip’s idea box' : 'Pip’s shop', 'https://malign.shop', '🛍️'];
  if (cls.contains('community')) return ['Pip’s community', '', '💬'];
  if (page === '/games.html') return ['Pip’s games', ALL_GAMES, '🎮'];
  if (page === '/party.html') return ['Pip’s birthday party', play + 'party.html', '🎂'];
  if (page === '/rooftop.html') return ['Pip’s rooftop', 'https://malign.io/rooftop.html', '🌇'];
  if (family) return ['Balanced Family', FAMILY, '💞'];
  if (page === '/game-night.html') return ['Family game night', play + 'game-night.html', '🎲'];
  if (page === '/classroom.html') return ['Pip in the classroom', 'https://malign.io/classroom.html', '🏫'];
  if (page === '/map.html') return ['Pip’s map', 'https://malign.io/map.html', '🗺️'];
  if (/^\/muse/.test(page)) return ['The muses', 'https://malign.me/makers/muses.html', '✨'];
  if (/^\/hero/.test(page)) return ['Unsung Heroes', GALLERY, '⭐'];
  if (page === '/music.html') return ['Heart and Soul', MUSIC, '🎵'];
  if (page === '/artists.html') return ['To the artists', ARTISTS, '🎵'];
  if (page === '/community.html') return ['Pip’s community', 'https://malign.io/community.html', '💬'];
  return ['Pip’s journey', 'https://malign.io/roadmap.html', '🧭'];
}
const where = currentStop();
const reduced = matchMedia('(prefers-reduced-motion: reduce), (forced-colors: active)');
/** @param {string} tag @param {Record<string, string>} attrs @param {(Node | string)[]} [kids] */
const el = (tag, attrs, kids = []) => { const n = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); n.append(...kids); return n; };
/** An SVG drawing from the page's own markup (Pip's ship), as one node. @param {string} viewBox @param {string} inner @param {string} className */
const drawing = (viewBox, inner, className) => { const box = document.createElement('span'); box.innerHTML = `<svg class="${className}" viewBox="${viewBox}" aria-hidden="true" focusable="false">${inner}</svg>`; return /** @type {Node} */ (box.firstChild); };
const ship = (/** @type {string} */ className) => drawing('-52 -42 104 78', saucer(), className);

// Read and keep one word on this device; without a key it is night or cream.
const THEME = 'pip.theme';
const saved = (/** @type {string} */ k = THEME) => { try { return globalThis.localStorage?.getItem(k); } catch { return null; } };
const keep = (/** @type {string} */ v, /** @type {string} */ k = THEME) => { try { if (v) globalThis.localStorage?.setItem(k, v); else globalThis.localStorage?.removeItem(k); } catch { /* private mode keeps it for the page */ } };

// ---------- the profile hop ----------
// The profile is made on malign.io: the age group, and the passport for those who want one. Each of Pip's other
// sites that wears this shell asks malign.io once a day which age group the device keeps (navigation.js, profileHop):
// the visitor goes to malign.io/age-answer.html and straight back, with the answer after the #. A device with no
// profile is sent to malign.io to finish it. On the grown-ups' bookshop a young device goes back to Mars before the
// page shows. malign.io hears the page alone: its query and # wait on this device, and are back in the address before
// anything below reads it. The garden and the workshop also bring back the boarding pass: the pilot's animal and
// made-up name, kept here (pip.pass) until the next answer, and they ask again after a landing from Mars. Only on the real sites and online; a browser that keeps nothing is never sent anywhere.
const PROFILE_HOSTS = ['malign.me', 'malign.tech', 'malign.shop', 'shop.malign.me', 'shop.malign.tech'];
// A search engine's reader keeps nothing and would be sent to malign.io from every page, so it reads the page as it is.
// Cubot is a make of phone, not a reader.
const reader = /(?:^|[^u])bot|crawl|spider|slurp|preview|lighthouse/i.test(navigator.userAgent);
const passportHome = isPassportHome(location.hostname, location.pathname);
if (passportHome) {
  // The passport's home asks malign.io for the whole passport instead, sealed (passport-trip.js): on arrival from there and
  // once a day. The trip starts on a page of its own and comes back to this one.
  const today = new Date().toISOString().slice(0, 10), now = { host: location.hostname, path: location.pathname, search: location.search, day: saved('pip.trip.day'), today };
  const go = !reader && looksToMars(now) && navigator.onLine !== false, slow = new URLSearchParams(location.search).get('slow') === '1' ? '?slow=1' : '';
  if (location.search !== slow) history.replaceState(history.state, '', location.pathname + slow + location.hash);
  if (go) keep(today, 'pip.trip.day');
  if (go && saved('pip.trip.day') === today) {
    document.documentElement.dataset.leaving = '';
    location.replace(tripStart(location.href));
  }
} else if (!reader && (bookshop || (location.protocol === 'https:' && PROFILE_HOSTS.includes(location.hostname)))) {
  const today = new Date().toISOString().slice(0, 10), carries = /^malign\.(?:me|tech)$/.test(location.hostname);
  // A pilot who lands from Mars may have made, changed or forgotten a passport there a moment ago: ask again.
  const asked = saved('pip.asked') === today && !(carries && /^#landed-0\b/.test(location.hash));
  // A card of the treasure hunt opens on any phone in the house (hunt.js): it asks for no profile. After the answer its place is on the device.
  const hunting = /^#hunt-[1-6]-\d{1,2}$/.test(location.hash) || /^#hunt-[1-6]-\d{1,2}$/.test(saved('pip.place') || '');
  const landed = carries ? landPass(location.hash) : { hash: location.hash, pass: '' };
  const hop = profileHop({ hash: landed.hash, kept: saved('pip.age'), asked, here: location.origin + location.pathname, adults: bookshop, pass: carries, open: makers || playRoom || hunting });
  keep(today, 'pip.asked'); // only the day of the last question, so the hop happens once a day
  if (hop.keep !== null) keep(hop.keep, 'pip.age');
  if (hop.clean) {
    history.replaceState(null, '', location.pathname + (saved('pip.place') || location.search + hop.back));
    keep('', 'pip.place');
    keep(landed.pass, 'pip.pass');
    // malign.io has the marks now. Another pilot's, or a forgotten one's, are not kept here any longer.
    keep('', 'pip.marks.new');
    if (String(readPass(landed.pass)?.name) !== String(readMarks(saved('pip.marks') || '')?.name)) keep('', 'pip.marks');
  }
  if (hop.go && navigator.onLine !== false && saved('pip.asked') === today) {
    if (!hop.clean) keep(location.search + location.hash, 'pip.place'); // until the answer is back, a moment later
    document.documentElement.dataset.leaving = ''; // the garden's own trip waits (garden-move.js)
    location.replace(hop.go + (carries && hop.go.startsWith(AGE_ANSWER) ? saved('pip.marks') || '' : ''));
  }
}

// ---------- who's flying? the age switch ----------
// Four ages, the crossroads' four flight paths. Kids and teenagers have their own sites and go straight there. The
// grown-ups' game is never linked from here: young adults and adults lead to Mars, where Pip waits on that flight path
// and a grown-up taps it. On a kids' or a teenagers' page those two wear a padlock and say so.
const pageTopic = topicFor(page, cls.contains('shop'));
// Mars itself asks who is flying with its four flight cards, so the top bar shows only the answer there.
if (document.getElementById('sky') && !native) document.body.classList.add('vn-mars-home');
const reading = family || cls.contains('journey') && pageTopic === 'home';
let age = viewFor(native || shopView, page, location.hash);
const calm = () => reduced.matches || larger;
const ages = el('nav', { class: 'vn-ages', 'aria-label': 'Who’s flying? Choose an age' }, [
  el('span', { class: 'vn-ages-ask', 'aria-hidden': 'true' }, ['Who’s flying?']),
  ...AGES.map((a) => el('a', { class: 'vn-age', 'data-age': a.key }, [
    el('span', { class: 'vn-age-icon', 'aria-hidden': 'true' }, [a.icon]),
    el('span', { class: 'vn-lock', 'aria-hidden': 'true' }, ['🔒']),
    el('span', { class: 'vn-age-name' }, [a.name])]))]);
const compact = el('button', { type: 'button', class: 'vn-choose', 'data-tip': 'Change the age view', 'aria-haspopup': 'dialog', 'aria-expanded': 'false', 'aria-controls': 'vn-view' });

// ---------- night, cream and Christmas ----------
// Night is every site's default; the moon and sun button turns the pages cream (crossroads/cream.css,
// playground/night.css hold each site's other theme). The choice is the one thing the shell keeps, on this device.
// Christmas (christmas.css: pine green, lights, a Santa hat and snow) comes on by itself from 24 to 31 December,
// and the tree button turns it on or off at any time. A choice lasts until the year ends.
const XMAS = 'pip.christmas';

/** The holidays, in the visitor's own calendar: 24 to 31 December. @param {Date} d */
const christmasTime = (d) => d.getMonth() === 11 && d.getDate() >= 24;
const holidays = (/** @type {Date} */ d) => String(d.getFullYear());
const now = new Date();
const xmasChoice = (saved(XMAS) ?? '').split(':');
let xmas = xmasChoice[0] === holidays(now) ? xmasChoice[1] === 'on' : christmasTime(now);
const themeButton = el('button', { type: 'button', class: 'vn-theme', 'aria-pressed': 'false', 'aria-label': 'Cream pages', 'data-tip': 'Cream pages' }, [el('span', { 'aria-hidden': 'true' }, ['☀️'])]);
const xmasButton = el('button', { type: 'button', class: 'vn-theme vn-xmas-toggle', 'aria-pressed': 'false', 'aria-label': 'Christmas pages', 'data-tip': 'Christmas pages' }, [el('span', { 'aria-hidden': 'true' }, ['🎄'])]);
// The flag of the language the page speaks. It opens the list of languages (at the end of this file).
const flagButton = el('button', { type: 'button', class: 'vn-theme vn-flag', 'aria-label': 'Choose your language', 'data-tip': 'Choose your language', 'aria-haspopup': 'dialog' });
/** @type {HTMLElement | null} */
let snow = null;
function snowfall() {
  if (!document.querySelector('link[data-christmas]')) {
    const dress = el('link', { rel: 'preload', as: 'style', href: new URL('christmas.css', import.meta.url).href, 'data-christmas': '' });
    document.head.append(dress);
    // A sheet still on its way when the page is first shown makes the browser give up the page's transition, so it
    // is fetched at once and put on just after that moment. A hidden page has no such moment.
    const put = () => dress.setAttribute('rel', 'stylesheet');
    if (document.hidden) put(); else requestAnimationFrame(put);
  }
  if (snow) return;
  // Snow here and there: slow flakes, still when motion is turned down.
  const count = innerWidth < 700 ? 22 : 40;
  snow = el('div', { class: 'xmas-snow', 'aria-hidden': 'true' }, Array.from({ length: count }, (_, n) => {
    const big = n % 3 === 0;
    const flake = el('span', { class: 'xmas-flake' }, [big ? '❄' : '•']);
    const r = Math.random;
    flake.style.cssText = `--x:${(r() * 100).toFixed(1)}%;--y:${(8 + r() * 86).toFixed(1)}%;--s:${big ? 12 + r() * 8 : 7 + r() * 6}px;--o:${(0.45 + r() * 0.4).toFixed(2)};`
      + `--d:${(11 + r() * 13).toFixed(1)}s;--w:-${(r() * 24).toFixed(1)}s;--drift:${(r() * 80 - 40).toFixed(0)}px`;
    return flake;
  }));
  document.body.append(snow);
}
/** @param {boolean} cream */
function paint(cream) {
  if (xmas) cream = false; // Christmas is a night look
  cls.toggle('vn-night', !cream); cls.toggle('vn-cream', cream); cls.toggle('vn-xmas', xmas);
  themeButton.setAttribute('aria-pressed', String(cream));
  const name = cream ? 'Night pages' : 'Cream pages';
  themeButton.setAttribute('aria-label', name); themeButton.dataset.tip = name;
  /** @type {HTMLElement} */ (themeButton.firstChild).textContent = cream ? '🌙' : '☀️';
  xmasButton.setAttribute('aria-pressed', String(xmas));
  xmasButton.dataset.tip = xmas ? 'Christmas off' : 'Christmas pages';
  if (xmas) snowfall(); else { snow?.remove(); snow = null; }
}
/** @param {boolean} on */
function keepXmas(on) {
  xmas = on;
  // Outside the holidays, turning it off just forgets the choice, so 24 December still brings it back.
  keep(on || christmasTime(new Date()) ? `${holidays(new Date())}:${on ? 'on' : 'off'}` : '', XMAS);
}
paint(saved() === 'cream');
themeButton.addEventListener('click', () => {
  const cream = !cls.contains('vn-cream');
  if (cream && xmas) keepXmas(false);
  paint(cream); keep(cream ? 'cream' : 'night');
});
xmasButton.addEventListener('click', () => { keepXmas(!xmas); paint(saved() === 'cream'); });
cls.add('has-shell');
// Read it to me (read-aloud.js). A script of its own: a server whose list does not name the file yet loses that button alone.
const reads = document.createElement('script');
reads.type = 'module';
reads.src = 'read-aloud.js';
document.head.append(reads);
// The passport button: a way to the passport page. On malign.io and in its home on malign.me, where the passport is kept, passport-menu.js takes it
// over: it shows the pilot's animal and opens the passport with its stamps in place.
const avatarButton = el('a', { class: 'vn-theme vn-avatar', href: PASSPORT, 'aria-label': 'Passport', 'data-tip': 'Passport' }, [el('span', { 'aria-hidden': 'true' }, ['🪪'])]);
if (passportHome || location.hostname.replace(/^www\./, '') === 'malign.io' || location.pathname.includes('/crossroads/')) {
  const menu = document.createElement('script');
  menu.type = 'module';
  menu.src = 'passport-menu.js';
  document.head.append(menu);
}
// The passport's pages keep a copy for a journey without a connection (offline.js). For a pilot with a passport the games do so too.
if (playRoom && readPass(saved('pip.pass') || '')) {
  const copy = document.createElement('script');
  copy.type = 'module';
  copy.src = 'offline.js';
  document.head.append(copy);
}
// In the garden and the workshop the pilot who came with a boarding pass is greeted by it: the animal on the passport
// button, and the made-up name in the bar at the top.
const pilot = readPass(saved('pip.pass') || ''), landing = native || playRoom;
if (pilot && landing) {
  /** @type {HTMLElement} */ (avatarButton.firstChild).textContent = pilot.animal === undefined ? '🛸' : ['🐀', '🐂', '🐅', '🐇', '🐉', '🐍', '🐎', '🐐', '🐒', '🐓', '🐕', '🐖'][pilot.animal];
  if (pilot.animal !== undefined) document.body.dataset.pilot = String(pilot.animal); // the main game lets it play along (our-world.js)
}
// A game played here is a stamp in that pilot's passport (owner's card, 31 Dec 2026). The game only says which one it was; this
// site keeps a yes for it (pip.marks) and takes it home with the next link to Mars or the passport, or with the daily
// question above. Without a passport nothing is kept and nothing is said.
const PLAYED = { garden: ['🌱', 'Garden'], workshop: ['🔧', 'Workshop'], world: ['🟩', 'Game of Life'], falling: ['🌸', 'Falling Garden'], beat: ['🐾', 'Bonnie’s Beat'], mail: ['💌', 'Mars Mail'], comet: ['☄️', 'Comet Curling'], seed: ['🪴', 'One Seed of Life'], family: ['💛', 'Balanced Family'] };
if (pilot?.name && landing) {
  const { name } = pilot;
  document.addEventListener('pip-played', (event) => {
    const mark = /** @type {CustomEvent<unknown>} */ (event).detail, was = readMarks(saved('pip.marks') || ''), got = was && String(was.name) === String(name) ? was.got : [];
    // Another pilot may have landed in a newer tab: this one's games are nobody's then.
    if (!isMark(mark) || got.includes(mark) || String(readPass(saved('pip.pass') || '')?.name) !== String(name)) return;
    keep(packMarks(name, [...got, mark]), 'pip.marks');
    if (!readMarks(saved('pip.marks') || '')?.got.includes(mark)) return; // a browser that keeps nothing
    keep('1', 'pip.marks.new');
    const home = document.querySelector('dialog[open]:last-of-type') || document.body, notes = el('div', { class: 'pass-notes' }, [el('p', { class: 'pass-earned', role: 'status' }, [
      el('span', { 'aria-hidden': 'true' }, [PLAYED[mark][0]]), el('span', {}, ['New stamp in your passport:']), ' ', el('b', {}, [PLAYED[mark][1]])])]);
    home.append(notes);
    setTimeout(() => notes.remove(), 4200);
    if (!calm() && navigator.userActivation?.hasBeenActive) try { navigator.vibrate?.([30, 40, 60]); } catch { /* a phone that cannot buzz */ }
  });
  document.addEventListener('click', (event) => {
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button !== 0 || !(event.target instanceof Element) || navigator.onLine === false) return;
    const link = event.target.closest('a[href]'), way = link instanceof HTMLAnchorElement && !link.target && saved('pip.marks.new') ? marksTrip(saved('pip.marks') || '', inLanguage(link.href)) : '';
    if (!way) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    keep('', 'pip.marks.new');
    location.assign(way);
  }, true);
}
const names = el('span', { class: 'vn-names' }, [el('span', { class: 'vn-name', dir: 'ltr' }, ['PIP the Bot LLM']), ' ', el('span', { class: 'vn-status' }, [where[0]]),
  ...(pilot?.name && landing ? [' ', el('span', { class: 'vn-traveller', translate: 'no', dir: 'ltr' }, [nameWords(pilot.name)])] : [])]);
const top = el('header', { class: 'vn-top' }, [el('div', { class: 'vn-bar tw:flex tw:items-center tw:justify-between tw:gap-3 tw:mx-auto' }, [
  el('a', { class: 'vn-brand', href: 'https://malign.io', title: 'To the crossroads' }, [el('img', { src: 'ring.svg', alt: '', width: '48', height: '48' }), names]),
  ages, compact, flagButton, xmasButton, themeButton, avatarButton]),
  el('div', { class: 'vn-wave', 'aria-hidden': 'true' })]);

const ownMap = document.querySelector('nav.map');
const route = ownMap instanceof HTMLElement ? ownMap : el('nav', { class: 'map', 'aria-label': 'Pip’s places' });
route.classList.add('vn-places');
if (ownMap) {
  document.querySelector('.map-title')?.remove();
  // The host supplies its own destinations. The map and music are shared across age groups.
  route.append(el('a', { href: ALL_GAMES }, ['Pip’s games']), el('a', { href: FAMILY }, ['Family']), el('a', { href: MUSIC }, ['Music']), el('a', { href: ARTISTS }, ['Artists']), el('a', { href: 'https://malign.io/map.html' }, ['Map']));
  if (native === 'teens') route.append(el('a', { href: 'https://malign.io/roadmap.html' }, ['Journey']));
} else {
  // On a detail page the current section links back to the whole collection.
  for (const [href, , name] of PLACES) {
    const link = el('a', { href }, [name]);
    if (href === where[1]) link.setAttribute('aria-current', /^\/(hero|muse)-/.test(page) ? 'location' : 'page');
    route.append(link);
  }
}
// Only the separately served adult catalogue supplies a map with adult topics.
const raven = bookshop ? null : el('a', { href: ravenMap(mapHost, age), rel: 'noreferrer',
  title: 'Raven project map, roadmap and author' }, ['Raven map']);
if (raven) {
  route.append(raven);
  route.append(el('a', { 'data-raven-letter': '', rel: 'noreferrer' }, ['Author']));
  if (!route.querySelector('a[data-raven-roadmap]')) {
    route.append(el('a', { 'data-raven-roadmap': '', rel: 'noreferrer' }, ['Roadmap']));
  }
}
// The garden, talk corner and bookshelf already supply their own link.
// Shared stops and the kids’ idea box use the same fixed youth destination.
const extraBooks = !bookshop && native !== 'teens' && !route.querySelector('a[href$="pip-books.html"]')
  ? el('a', { href: MATCH.books.kids[0], rel: 'noreferrer', 'data-tip': 'Pip’s little books in 32 languages' }, ['Books']) : null;
if (extraBooks) route.append(extraBooks);
// Keep the talk stop in the current age's edition. An adult view on a
// shared page still requires the separate, explicit choice on Mars.
const extraTalk = !bookshop && !route.querySelector('a[href$="-talk.html"]')
  ? el('a', { rel: 'noreferrer' }, ['Talk corner']) : null;
if (extraTalk) route.append(extraTalk);
// The whole list of little games. The adults' catalogue brings the game's own list in its page instead.
/** @type {Map<HTMLAnchorElement, (typeof LITTLE_GAMES)[number]>} */
const games = new Map(bookshop ? [] : LITTLE_GAMES.map((game) => [/** @type {HTMLAnchorElement} */ (el('a', { href: game.href, rel: 'noreferrer' }, [game.name])), game]));
// Keep the page's actual anchors, including their host-specific destinations and later updates.
// Only this presentation changes. The drawer never generates a destination from a label or fragment.
const links = [...route.querySelectorAll('a')];
/** This site's own link to a place, by its name on the map. */
const own = new Map(links.map((a) => [a.textContent?.trim() || '', a]));
// The credits may offer a destination already on this site's map. Youth hosts never get the invitation.
const heroStop = !native && links.find(a => a.href === GALLERY);
/** @type {[string, string[]][]} */
// The same headings in the same order as the menus of the game and of Raven (scripts/site-menu.mjs).
const groups = [
  ['Play', ['Game', 'Pip’s games', 'Leaderboard', 'Garden', 'Workshop', 'Family']],
  ['All of Pip’s games', []],
  ['Discover', ['Mars', 'Map', 'Journey', 'Shop', 'Books']],
  ['Community', ['Community', 'Talk corner', 'Ask Pip together', 'Forum', 'Wiki', 'Heroes', 'Muses']],
  ['DAO', ['DAO', 'DAO chamber', 'Senate', 'The patrons', 'Treasury', 'Tokenomics', 'Wallet', 'Pip’s office']],
  ['Music', ['Music', 'Artists']],
  ['Raven', ['Raven map', 'Roadmap', 'Author']],
];
/** @type {Record<string, string>} */
const pictures = { ...Object.fromEntries(PLACES.map(([, icon, name]) => [name, icon])),
  Books: '📚', 'Talk corner': '💬', Game: '🎲', 'Pip’s games': '🎮', Leaderboard: '🏆', Forum: '🗣️', Wiki: '📖', DAO: '🏛️', 'DAO chamber': '🗳️', Senate: '⚖️', 'The patrons': '🖋️', Treasury: '💰', Tokenomics: '🪙', 'Pip’s office': '💼', 'Ask Pip together': '👻', Wallet: '👛', 'Raven map': '🌌', Roadmap: '🛤️', Author: '✉️' };
// The four maps answer different questions. Keep names short for speech and
// give readers a visible description of each destination before they leave.
/** @type {Record<string, string>} */
const guides = {
  Mars: 'Choose a destination', Map: 'Find a place', Journey: 'Full project timeline',
  'Raven map': 'The illustrated guide', Roadmap: 'The 12-stage story', Author: 'The author’s letter',
};
/** @param {string} name */
const gamePicture = (name) => el('span', { class: 'vn-game', 'aria-hidden': 'true' }, [drawing('0 0 48 48', `<g fill="none" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">${GAME_PICTURES[name]}</g>`, '')]);
// A long page is cut into views (nav.vn-tabs, further down). The menu names the same views first.
const tabs = document.querySelector('nav.vn-tabs');
const tabLinks = /** @type {HTMLAnchorElement[]} */ (tabs ? [...tabs.querySelectorAll('a[href^="#"]')] : []);
/** @type {HTMLAnchorElement[]} */
const tabStops = [];
if (tabLinks.length) {
  const section = el('div', { class: 'vn-stops' }, [el('h3', {}, ['On this page'])]);
  for (const tab of tabLinks) {
    const stop = /** @type {HTMLAnchorElement} */ (el('a', { href: tab.hash, ...('grown' in tab.dataset ? { 'data-grown': '' } : {}) }, [
      el('span', { class: 'vn-game', 'aria-hidden': 'true' }, [tab.querySelector('span')?.textContent || '']),
      el('span', {}, [tab.querySelector('b')?.textContent || ''])]));
    tabStops.push(stop);
    section.append(stop);
  }
  route.append(section);
}
// The doors meant for grown-ups. A device whose kept age group is kids or teenagers does not show them at all
// (showView, shell.css): absent, not padlocked, so there is nothing to be curious about (owner, 27 Dec 2026).
const GROWN_DOORS = ['Forum', 'DAO', 'DAO chamber', 'Senate', 'The patrons', 'Treasury', 'Tokenomics', 'Wallet', 'Pip’s office'];
for (const [heading, labels] of groups) {
  const list = heading === 'All of Pip’s games';
  const section = el('div', { class: 'vn-stops' + (list ? ' vn-play' : '') }, [el('h3', {}, [heading])]);
  if (heading === 'DAO') section.dataset.grownDoor = '';
  for (const name of labels) {
    const a = links.find((link) => link.textContent?.trim() === name);
    if (!a) continue;
    const icon = el('span', { class: 'vn-game', 'aria-hidden': 'true' }, [pictures[name]]);
    const label = el('span', {}, [name]);
    if (name === 'Shop') label.className = 'vn-shop-label';
    if (guides[name]) {
      const id = 'vn-to-' + name.toLowerCase().replace(' ', '-');
      a.setAttribute('aria-label', name);
      a.setAttribute('aria-describedby', id);
      label.append(el('small', { class: 'vn-guide', id }, [guides[name]]));
    }
    a.replaceChildren(icon, label);
    if (GROWN_DOORS.includes(name)) a.dataset.grownDoor = '';
    section.append(a);
  }
  if (list) {
    const own = document.getElementById('game-list');
    if (bookshop && own instanceof HTMLTemplateElement) for (const a of own.content.querySelectorAll('a')) {
      const drawn = a.querySelector('svg');
      if (drawn) a.firstElementChild?.replaceWith(el('span', { class: 'vn-game', 'aria-hidden': 'true' }, [drawn]));
      section.append(a);
    }
    for (const [a, game] of games) {
      a.replaceChildren(gamePicture(game.picture), el('span', {}, [game.name]));
      section.append(a);
    }
  }
  if (section.childElementCount > 1) route.append(section);
}
const booksGroup = extraBooks?.parentElement;
const talkGroup = extraTalk?.parentElement;

// Five labelled controls fit even when the map has many stops. The music link is live before
// any click so a new tab carries the right view. On the music page it focuses Play without playing.
/** @param {string} path */
const symbol = (path) => drawing('0 0 24 24', '<path d="' + path + '" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>', 'vn-symbol');
const music = el('a', { class: 'vn-music', href: MUSIC, title: 'Heart and Soul' }, [
  symbol('M9 17V6L20 3V14M9 10L20 7M9 17a3.5 3 0 1 1-7 0 3.5 3 0 1 1 7 0M20 14a3.5 3 0 1 1-7 0 3.5 3 0 1 1 7 0'), SHORT['🎵']]);
if (page === '/music.html') {
  music.setAttribute('aria-current', 'page');
  music.setAttribute('aria-label', 'Music, go to the player');
  music.addEventListener('click', (e) => {
    if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    document.getElementById('play')?.dispatchEvent(new Event('pip-show', { bubbles: true }));
    document.getElementById('play')?.focus();
  });
}
const explore = el('button', { class: 'vn-explore', type: 'button', 'aria-haspopup': 'dialog', 'aria-expanded': 'false', 'aria-controls': 'vn-view' }, [
  symbol('M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z'), 'Explore']);
const creditsButton = el('button', { class: 'vn-credits-open', type: 'button', 'aria-haspopup': 'dialog', title: 'Credits' }, [
  symbol('M3 8h18v13H3z M3 12h18 M3 8l-1-4 18-3 1 4z M7 4l3 2 M13 3l3 2 M8 8l3 4 M14 8l3 4'), 'Credits']);
// ---------- the Raven look's bar ----------
// Pages with the class rv show the same places in the same order on every site: in the top bar on a wide screen, at
// the foot on a phone or tablet. Only where Play, Shop and Books lead depends on whose page it is, and those links come
// from the site's own map, so a youth page never gains an adults' place. Menu opens the drawer with every place.
const places = cls.contains('rv');
/** @type {HTMLElement[]} the buttons that open the drawer on its places */
const browsers = [explore];
/** @param {boolean} foot */
function placeBar(foot) {
  const here = page === '/pip-books.html' ? 'Books' : page === '/passport.html' ? 'Passport' : cls.contains('shop') ? 'Shop' : home || page === '/map.html' ? 'Mars' : cls.contains('music') ? 'Music'
    : cls.contains('family') || (native && !!document.querySelector('.play-page')) ? 'Play' : '';
  const play = own.get('Game') || (native === 'teens' ? own.get('Workshop') : native === 'kids' ? own.get('Garden') : own.get('Family'));
  /** @type {[string, string, string | null | undefined][]} */
  const stops = [
    ['Mars', 'M4 12a8 8 0 1 1 16 0 8 8 0 1 1-16 0M6 8Q0 11 2 14c3 3 23-5 20-8l-3-1', 'https://malign.io'],
    ['Play', 'M6 4v16l13-8z', play?.getAttribute('href')],
    // The bar at the bottom has no shop: nothing is advertised where the young tap most. The shop stays on the map
    // and in the wide bar. Its place goes to Pip's passport (owner, 27 Dec 2026).
    ...(foot ? [] : /** @type {[string, string, string | null | undefined][]} */ ([
      ['Shop', 'M4 9h16l-1.2 11H5.2zM8 9V7a4 4 0 0 1 8 0v2', native ? `https://shop.malign.${native === 'teens' ? 'tech' : 'me'}` : 'https://malign.shop']])),
    ['Books', 'M12 6Q7 3 2 4v15q5-1 10 2 5-3 10-2V4q-5-1-10 2v15', bookshop ? own.get('Books')?.getAttribute('href') : MATCH.books.kids[0]],
    ...(foot ? /** @type {[string, string, string | null | undefined][]} */ ([
      ['Passport', 'M6 3h12v18H6zM12 13a3 3 0 1 0 0-6 3 3 0 0 0 0 6M9 17h6', 'https://malign.io/passport.html']]) : []),
    ...(foot ? [] : /** @type {[string, string, string | null | undefined][]} */ ([
      ['Music', 'M9 17V6L20 3V14M9 10L20 7M9 17a3.5 3 0 1 1-7 0 3.5 3 0 1 1 7 0M20 14a3.5 3 0 1 1-7 0 3.5 3 0 1 1 7 0', MUSIC],
      ['DAO', 'm2 8 10-5 10 5v1H2zM5 12v6m4.5-6v6m5-6v6m4.5-6v6M3 21h18', own.get('DAO')?.getAttribute('href')]])),
  ];
  const more = el('button', { type: 'button', class: 'vn-more', 'data-tip': 'Explore with Pip', 'aria-haspopup': 'dialog', 'aria-expanded': 'false', 'aria-controls': 'vn-view' }, [
    symbol('M4 6h16M4 12h16M4 18h16'), el('span', {}, ['Menu'])]);
  browsers.push(more);
  return el('nav', { class: 'vn-stopbar', 'aria-label': 'Pip’s places' }, [
    ...stops.flatMap(([name, path, href]) => href ? [el('a', { href: name === here ? location.href : href, rel: 'noreferrer', ...(name === here ? { 'aria-current': 'page' } : {}) }, [symbol(path), el('span', {}, [name])])] : []),
    more]);
}
// ---------- the view drawer ----------
// The age switch again, at the bottom of every page, always in reach: a button that says whose view this is, and a
// drawer with the four ages, each saying where it leads from here.
const viewButton = el('button', { class: 'vn-view-open', type: 'button', 'data-tip': 'Change the age view', 'aria-haspopup': 'dialog', 'aria-expanded': 'false', 'aria-controls': 'vn-view', title: 'Switch the view: kids, teens, young adults or adults' }, [
  symbol('M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M4 21v-1a8 6 0 0 1 16 0v1z'), el('span', { class: 'vn-view-word' }, ['Age'])]);
// The drawer is Lovable's design (its port file public/port/view-drawer.html, 16 Dec 2026): a sheet that rises from
// the bottom over a dimmed page, a modal dialog (the page behind is inert, Tab stays inside, Escape, Close or a tap
// outside closes it and the focus goes back to the button), four cards that each say where they lead, and on a kids'
// or teens' page one line that says why two of them wear a padlock.
const why = el('p', { class: 'vn-view-why', id: 'vn-view-why' }, [el('span', { 'aria-hidden': 'true' }, ['🔒']), ' Grown-ups go through Mars first.']);
const agePanel = el('div', { class: 'vn-age-panel' }, [
  el('ul', { class: 'vn-view-list tw:grid tw:grid-cols-2 tw:gap-3 tw:sm:gap-4' }, AGES.map((a) => el('li', {}, [
    el('a', { class: 'vn-view-age', 'data-age': a.key }, [
      el('span', { class: 'vn-view-age-icon', 'aria-hidden': 'true' }, [a.icon]), el('b', {}, [a.name]),
      el('small', {}, [a.who]), el('span', { class: 'vn-view-to' }),
      el('span', { class: 'vn-view-lock', 'aria-hidden': 'true' }, ['🔒'])])]))),
  why]);
const heading = el('h2', { class: 'vn-view-title', id: 'vn-view-title' }, ['Who’s flying?']);
const hereNow = el('p', { class: 'vn-you-are', id: 'vn-you-are' }, [
  el('span', { 'aria-hidden': 'true' }, [where[2]]), el('span', {}, [where[0]]),
]);
const drawer = el('section', { class: 'vn-view', id: 'vn-view', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'vn-view-title', 'aria-describedby': 'vn-you-are' }, [
  el('div', { class: 'vn-view-head' }, [el('div', {}, [heading, hereNow]), el('button', { class: 'vn-view-close', type: 'button', 'aria-label': 'Close' }, [symbol('M6 6l12 12M18 6L6 18')])]),
  agePanel, route]);
const scrim = el('div', { class: 'vn-view-scrim', hidden: '' }, [drawer]);
/** @type {HTMLElement[]} Only restore elements this drawer made inert. */
const behind = [];
let opener = viewButton;
const openView = (/** @type {boolean} */ open) => {
  const browsing = browsers.includes(opener);
  const panel = browsing ? route : agePanel;
  route.hidden = !browsing;
  agePanel.hidden = browsing;
  heading.textContent = browsing ? 'Menu' : 'Who’s flying?';
  scrim.hidden = !open;
  cls.toggle('vn-view-on', open);
  for (const button of [compact, viewButton, ...browsers]) button.setAttribute('aria-expanded', String(open && button === opener));
  if (open) {
    document.dispatchEvent(new Event('pip-overlay-open')); // a round or a game on the page can stop itself
    for (const n of document.body.children) if (n instanceof HTMLElement && n !== scrim && !n.inert) behind.push(n);
  }
  for (const n of behind) n.inert = open;
  if (open) {
    drawer.scrollTop = 0;
    const head = drawer.querySelector('.vn-view-head');
    if (head) drawer.style.scrollPaddingBlockStart = (head.getBoundingClientRect().height + 8) + 'px';
    const stop = panel.querySelector('a[aria-current]') || panel.querySelector('a');
    if (stop instanceof HTMLElement) stop.focus();
  } else {
    behind.length = 0;
    (opener.offsetWidth ? opener : [viewButton, ...browsers].find((n) => n.offsetWidth) || compact).focus();
  }
};
for (const button of [compact, viewButton, explore]) button.addEventListener('click', () => { opener = button; openView(true); });
/** @type {HTMLElement} */ (drawer.querySelector('.vn-view-close')).addEventListener('click', () => openView(false));
// a choice on this same page (an island of the map) closes the drawer; one elsewhere flies there
drawer.addEventListener('click', (e) => {
  const link = /** @type {Element} */ (e.target).closest('a');
  if (!link || e.defaultPrevented || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || e.button !== 0 || link.target || link.hasAttribute('download')) return;
  if (link.getAttribute('aria-current') === 'page') e.preventDefault(); // keep any unfinished drawing or puzzle
  openView(false);
});
scrim.addEventListener('click', (e) => { if (e.target === scrim) openView(false); });
addEventListener('keydown', (e) => {
  if (scrim.hidden) return;
  if (e.key === 'Escape') { openView(false); return; }
  if (e.key !== 'Tab') return;
  const stops = /** @type {HTMLElement[]} */ ([...drawer.querySelectorAll('a[href], button')].filter((n) => !n.closest('[hidden]')));
  const first = stops[0], last = stops[stops.length - 1];
  if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
});
const actions = [music, explore, viewButton, creditsButton];
if (!home) actions.unshift(el('a', { class: 'vn-back', href: 'https://malign.io', 'aria-label': 'Back to Mars, the crossroads' }, [
  symbol('M11 4 3 12l8 8 M3 12h18'), 'Back']));
const hud = el('footer', { class: 'vn-hud' }, actions);
if (places) {
  // The view has its button in the top bar, Music and Explore are among the places, and the credits close the page.
  top.querySelector('.vn-brand')?.after(placeBar(false));
  hud.replaceChildren(placeBar(true));
  document.querySelector('.foot, .j-foot')?.append(creditsButton);
}
for (const button of [compact, viewButton, ...browsers]) button.addEventListener('click', () => { opener = button; openView(true); });
document.body.prepend(top); document.body.append(hud, scrim);
// Pip on the home screen: a line at the end of the menu. A server with an older list of files has no install.js yet.
if (!bookshop) document.head.append(el('script', { type: 'module', src: 'install.js' }));
// Keep the tributes independently accessible from the crossroads.
if (home) {
  const there = new Set(links.map((a) => a.getAttribute('href')));
  for (const a of document.querySelectorAll('.foot .links a, .foot > a')) {
    const href = a.getAttribute('href') || '';
    if (!/heroes|muses|family/.test(href) && (there.has(href) || there.has(new URL(href, 'https://malign.io/').href))) a.remove();
  }
}
// The page keeps clear of both bars, whatever their height on this screen.
const fit = () => { document.documentElement.style.setProperty('--vn-top', `${top.offsetHeight}px`); document.documentElement.style.setProperty('--vn-hud', `${hud.offsetHeight}px`); };
new ResizeObserver(fit).observe(top); new ResizeObserver(fit).observe(hud); fit();

// Keep Pip's help button in the reading order. On narrow screens the ship stays beside the
// announcement instead of floating over the bottom of the board or the text being read.
addEventListener('DOMContentLoaded', () => {
  const note = document.querySelector('.vn-note');
  const help = document.querySelector('.pip-help-ship');
  if (note && help) note.append(help);
}, { once: true });

// ---------- where you are: a trail of crumbs ----------
// On a page under another (a hero under Pip's heroes, a talk corner under the garden), a short trail at the top of the
// page shows the way back up, a step at a time. The places' own front pages need none.
const title = (document.querySelector('main h1')?.textContent || '').trim();
/** @type {[string, string][]} each step: its words and where it leads ('' for this page) */
const trail = /\/hero-[\w-]+\.html$/.test(page) ? [['🪐 Mars', 'https://malign.io'], ['⭐ Unsung Heroes', GALLERY], [title, '']]
  : /\/muse-[\w-]+\.html$/.test(page) ? [['🪐 Mars', 'https://malign.io'], ['✨ The muses', 'https://malign.me/makers/muses.html'], [title, '']]
  : page === '/artists.html' ? [['🪐 Mars', 'https://malign.io'], ['🎵 Heart and Soul', MUSIC], [title, '']]
  : !native && /\/(heroes|muses|music|map|roadmap|community)\.html$/.test(page) ? [['🪐 Mars', 'https://malign.io'], [`${where[2]} ${where[0]}`, '']]
  : bookshop ? [['🪐 Mars', 'https://malign.io'], ['📚 Bookshop', '']]
  : native && (cls.contains('shop') || cls.contains('community')) ? [native === 'kids' ? ['🌱 Pip’s garden', 'https://malign.tech/garden/'] : ['🔧 Pip’s workshop', 'https://malign.tech'], [where[0], '']]
  : page === '/pip-books.html' ? [['🌱 Pip’s garden', 'https://malign.tech/garden/'], ['📚 Books', '']]
  : /kids-talk\.html$/.test(page) ? [['🌱 Pip’s garden', 'https://malign.tech/garden/'], ['💬 Talk corner', '']]
  : /teens-talk\.html$/.test(page) ? [['🔧 Pip’s workshop', 'https://malign.tech'], ['💬 Talk corner', '']] : [];
const main = document.querySelector('main');
if (trail.length && main) main.prepend(el('nav', { class: 'vn-crumbs', 'aria-label': 'You are here' }, [el('ol', {}, trail.map(([words, href]) =>
  el('li', {}, [href ? el('a', { href }, [words]) : el('span', { 'aria-current': 'page' }, [words])])))]));
// Back goes one step up the trail (a hero back to all the heroes, a talk corner back to the garden), else to Mars.
// Where the bar shows the places instead, the trail's last link is the way back.
const backButton = /** @type {HTMLAnchorElement | null} */ (hud.querySelector('.vn-back'));
const back = backButton || /** @type {HTMLAnchorElement | null} */ ([...document.querySelectorAll('.vn-crumbs a')].pop() ?? null);
const up = trail.length > 1 ? trail[trail.length - 2] : null;
if (backButton && up && up[1] !== 'https://malign.io') { backButton.href = up[1]; backButton.setAttribute('aria-label', `Back to ${up[0].replace(/^\S+ /, '')}`); }
// When the visitor came straight from the page Back leads to, step back in the history instead, so the browser
// restores that screen where they left it: its scroll position and the link they followed. A deep link, a new tab or
// a page reached from elsewhere keeps the ordinary link. Nothing about the visit is kept.
back?.addEventListener('click', (e) => {
  if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || e.button !== 0) return;
  const from = window.navigation?.activation?.from?.url;
  if (!from || !window.navigation?.canGoBack) return;
  const was = new URL(from), to = new URL(back.href);
  if (was.origin !== to.origin || plainPath(was.pathname).replace(/\/index\.html$/, '/') !== plainPath(to.pathname).replace(/\/index\.html$/, '/')) return;
  e.preventDefault();
  history.back();
});
// Coming back that way, put the keyboard on the link the visitor followed, without moving the restored scroll.
const returned = () => {
  const activation = window.navigation?.activation;
  const from = activation?.navigationType === 'traverse' && activation.from?.url;
  if (!from || !main) return;
  const was = new URL(from);
  const link = [...main.querySelectorAll('a[href]')].find((a) => a instanceof HTMLAnchorElement && a.origin === was.origin && plainPath(a.pathname) === plainPath(was.pathname));
  if (link instanceof HTMLElement && !main.contains(document.activeElement)) link.focus({ preventScroll: true });
};
addEventListener('pageshow', returned);
// A first stop for the keyboard: straight past both bars to the page itself.
if (main) {
  if (!main.id) main.id = 'main';
  const skip = el('a', { class: 'vn-skip', href: `#${main.id}` }, ['Skip to the page']);
  skip.addEventListener('click', (e) => { e.preventDefault(); main.setAttribute('tabindex', '-1'); main.focus(); });
  document.body.prepend(skip);
}

// ---------- turning the page ----------
// Pages that come in a row (the heroes, the muses) turn like a book: the arrow keys, or a swipe to the side.
const entry = /** @type {PerformanceNavigationTiming | undefined} */ (performance.getEntriesByType('navigation')[0]);
const turn = document.querySelector('.h-bar');
if (turn) {
  // Match a preceding chapter only against this page’s own two links. Keep no
  // history of the reader. A browser without activation data opens in place.
  const activation = window.navigation?.activation;
  if (!calm() && !document.hidden && activation?.navigationType === 'push' && (!location.hash || location.hash.startsWith('#view-'))) {
    const previous = activation.from?.url;
    const source = previous && new URL(previous);
    const visited = (/** @type {string} */ selector) => {
      const link = turn.querySelector(selector);
      return link instanceof HTMLAnchorElement && source && source.origin === location.origin && plainPath(source.pathname) === plainPath(link.pathname);
    };
    if (visited('.h-prev')) cls.add('vn-read-next');
    else if (visited('.h-next')) cls.add('vn-read-prev');
  }
  const go = (/** @type {string} */ which) => { const a = /** @type {HTMLAnchorElement | null} */ (turn.querySelector(which)); if (a) a.click(); };
  addEventListener('keydown', (e) => {
    const t = /** @type {Element} */ (e.target);
    if (e.defaultPrevented || e.repeat || !scrim.hidden || !(t instanceof Element) || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey ||
        t.closest('input, textarea, select, [contenteditable], dialog, .vn-view, audio, video, [role=slider]')) return;
    if (e.key === 'ArrowLeft') go(document.dir === 'rtl' ? '.h-next' : '.h-prev'); else if (e.key === 'ArrowRight') go(document.dir === 'rtl' ? '.h-prev' : '.h-next');
  });
  let x0 = 0, y0 = 0, single = false;
  addEventListener('touchstart', (e) => {
    single = e.touches.length === 1 && e.target instanceof Element && !!e.target.closest('main') &&
      !e.target.closest('a,button,input,textarea,select,dialog,[contenteditable],audio,video');
    if (single) { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }
  }, { passive: true });
  addEventListener('touchcancel', () => { single = false; }, { passive: true });
  addEventListener('touchend', (e) => {
    if (!single || !e.changedTouches.length) return;
    single = false;
    const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0;
    if (e.defaultPrevented || !scrim.hidden || e.touches.length || !(e.target instanceof Element) || !e.target.closest('main')) return;
    if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 2) go((dx < 0) !== (document.dir === 'rtl') ? '.h-next' : '.h-prev');
  }, { passive: true });
  turn.after(el('p', { class: 'vn-turn-hint' }, ['Turn the page with ← and →. On a phone, swipe.']));
}

// ---------- the flight between places ----------
// This is a one-use decoration, never evidence of age. Preserve the actual view for Back and refresh.
const FROM = ['🪐', '🌱', '🔧', '🛍️', '🧭', '🗺️', '💬', '⭐', '✨', '🎵', '📚', '💞'];
const FROM_NAME = ['Mars', 'the garden', 'the workshop', 'the shop', 'the journey', 'the map', 'the community', 'the heroes', 'the muses', 'the music', 'the books', 'Balanced Family'];
const flight = /^#landed(?:-(\d+))?(?:-(?:kids|teens|youngadults|adults|seniors))?$/.exec(location.hash);
const came = flight && flight[1] !== undefined ? Number(flight[1]) : -1;
if (flight) history.replaceState(history.state, '', location.pathname + location.search + (age && !native && !bookshop ? `#view-${age}` : ''));

const departed = el('span', { class: 'vn-port vn-port-start' });
const arriving = el('span', { class: 'vn-port vn-port-end' });
const routeName = el('strong', { class: 'vn-flight-name' });
const originName = el('span', { class: 'vn-flight-from' });
const warp = el('div', { class: 'vn-warp', 'aria-hidden': 'true' }, [
  el('div', { class: 'vn-starfield' }, [
    drawing('0 0 400 148', `
      <g fill="none" stroke-linecap="round">
        <path stroke="#FFD892" stroke-width="2.5" stroke-dasharray="1 9" d="M7 139Q128 141 205 72T391 13"/>
        <path stroke="#B9C9FB" stroke-width="2" d="M36 58l37-21m-43 90 23-13m255-26 47-27m-94 66 25-14M116 46l24-14"/>
        <path stroke="#FFF6C1" stroke-width="3" d="M82 88l15-9m215 42 17-10M132 100l8-5"/>
      </g>
      <path fill="#FFE89B" d="M89 18q2 12 11 13-9 2-11 13-2-11-11-13 9-1 11-13M287 50q2 10 10 11-8 2-10 11-2-9-10-11 8-1 10-11M354 90l2 7 6 2-6 2-2 7-2-7-6-2 6-2Z"/>
      <path stroke="#FFFCDA" stroke-linecap="round" stroke-width="4" d="M56 77h.1M355 32h.1M246 17h.1M135 65h.1M304 78h.1M118 131h.1"/>`, 'vn-trail'),
    departed, arriving,
    el('img', { class: 'vn-warp-ship', src: 'flight.svg', alt: '', width: '120', height: '200' }),
  ]),
  el('div', { class: 'vn-flight-label' }, [originName, routeName]),
]);
document.body.append(warp);

let departure = 0;
const cancelDeparture = () => {
  clearTimeout(departure);
  cls.remove('vn-warping', 'vn-arriving');
};
addEventListener('pagehide', cancelDeparture);
addEventListener('hashchange', cancelDeparture);
addEventListener('popstate', cancelDeparture);
addEventListener('pageshow', event => { if (event.persisted) cancelDeparture(); });
addEventListener('keydown', event => { if (event.key === 'Tab' || event.key === 'Escape') cancelDeparture(); });
addEventListener('wheel', cancelDeparture, { passive: true });
document.addEventListener('visibilitychange', () => { if (document.hidden) cancelDeparture(); });
reduced.addEventListener('change', cancelDeparture);
// A second action (including a native or modified click) always wins over a pending departure.
document.addEventListener('pointerdown', cancelDeparture, true);
document.addEventListener('click', cancelDeparture, true);
/** @param {HTMLAnchorElement} a */
const canFly = a => !a.target && !a.hasAttribute('download') && !a.relList.contains('external') && !a.closest('.sky, .paths');
// A page read at /de/ leads to the other sites in German too. Mars compares its age links itself (crossroads.js).
carryLanguage(link => home && (!!link.dataset.age || !!link.closest('.paths')));
addEventListener('click', e => {
  if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || e.button !== 0 || !(e.target instanceof Element)) return;
  const a = e.target.closest('a[href]');
  if (!(a instanceof HTMLAnchorElement) || !canFly(a)) return;
  if (a.closest('.vn-top, .vn-hud') && (a.href === location.href || a.getAttribute('aria-current') === 'page')) { e.preventDefault(); return; }
  if (a.protocol !== 'https:' || !a.hostname) return;
  const to = new URL(a.href);
  if (to.origin === location.origin && stopPath(to.pathname) === page && to.search === location.search) return;
  // The Mars scene owns the launch. The age switch may call the same youth path, never a different stop.
  if (home && a.dataset.age) {
    if (a.dataset.age === 'kids' || a.dataset.age === 'teens') {
      const path = [...document.querySelectorAll('.paths a.path')].find(link =>
        link instanceof HTMLAnchorElement && (link.href === a.href || link.href === a.href + '#landed-0'));
      if (path instanceof HTMLAnchorElement) { e.preventDefault(); path.click(); }
    }
    return;
  }
  const label = destination(to);
  const targetView = viewFor('', to.pathname, to.hash);
  if (sameBook(new URL(location.href), to)) return;
  if (!label || calm() || document.hidden || cls.contains('flying')) return;
  // Carry only a known display preference. Real anchors (including islands and a pending path on Mars) stay intact.
  if (!ravenFlight(to) && (!to.hash || /^#view-(kids|teens|youngadults|adults|seniors)$/.test(to.hash))) {
    const view = /(^|\.)malign\.(me|tech)$/.test(to.hostname) && !isMakers(to.hostname, to.pathname) && !isGames(to.hostname, to.pathname) ? '' : targetView || age;
    to.hash = to.hostname === 'malign.io' && plainPath(to.pathname) === '/' && view ? view
      : `landed-${Math.max(0, FROM.indexOf(where[2]))}${view ? `-${view}` : ''}`;
  }
  e.preventDefault();
  const original = a.href, source = location.href;
  departed.textContent = where[2];
  arriving.textContent = stopPicture(label);
  routeName.textContent = label;
  originName.textContent = 'Flying to';
  cls.add('vn-warping');
  departure = window.setTimeout(() => {
    if (!a.isConnected || !canFly(a) || a.href !== original || location.href !== source || cls.contains('flying')) return cancelDeparture();
    // Keep the last frame through the navigation. A blocked or interrupted request must still clear it.
    departure = window.setTimeout(cancelDeparture, 650);
    // The final hop is a native link, including the same referrer protection as
    // the menu. A detached link cannot re-enter this document's click handler.
    const next = document.createElement('a');
    next.href = to.href;
    next.rel = 'noreferrer';
    next.click();
  }, 250);
});

// Set real destinations before a click. Never rewrite a link from its previous view, especially after Back.
const shared = [...document.links]
  .filter((a) => (a.hostname === 'malign.io' || a.hostname === 'malign.shop' || isMakers(a.hostname, a.pathname) || isGames(a.hostname, a.pathname)) && (!a.hash || /^#adults-(earth|music)$/.test(a.hash)) && a.getAttribute('aria-current') !== 'page')
  .map((a) => ({ a, href: a.href }));
// The parts of a shared page that speak of the DAO, NFTs or the dukát carry data-grown, and shell.css hides them from
// kids and teenagers. Where nobody has said an age yet they stay hidden too, on every page.
// A step inside the page (#zodiac) says nothing about age, so it changes nothing.
let hideGrown = true;
function showView() {
  // On Mars a change of view keeps the pending stop. Recompute it after Back and fragment changes.
  const topic = (home && marsTopic(location.hash)) || pageTopic;
  // A step to another view of the same page (#listen) names no age, so the one already chosen stays.
  age = viewFor(native || shopView, page, location.hash) || (tabLinks.length && location.hash ? age : '');
  // A young device never takes a grown-up view from the address (malign.io/#adults): the view falls back to the
  // kept age group, so the shop link and the links back to Mars carry no grown-up view to Pip's other sites.
  const kept = saved('pip.age'), youngDevice = kept === 'kids' || kept === 'teens';
  if (youngDevice && /adults$|^seniors$/.test(age)) age = kept;
  // Remove the shortcut from both the page and the tab order on a view change.
  if (extraBooks && age !== 'kids') {
    if (document.activeElement === extraBooks) drawer.querySelector('button')?.focus();
    extraBooks.remove();
  } else if (extraBooks && !extraBooks.parentElement) booksGroup?.append(extraBooks);
  if (extraTalk) {
    if (age) {
      extraTalk.setAttribute('href', sized(MATCH.talk[age][0]));
      if (!extraTalk.parentElement) talkGroup?.append(extraTalk);
    } else {
      if (document.activeElement === extraTalk) drawer.querySelector('button')?.focus();
      extraTalk.remove();
    }
  }
  // Teenagers play the arcade in their own workshop; the garden keeps the gentler rounds.
  for (const [a, game] of games) a.href = age === 'teens' && game.teens || game.href;
  const mapURL = ravenMap(mapHost, age);
  raven?.setAttribute('href', mapURL);
  // A shop map can point at #ideas. Resolve the roadmap from the same fixed edition without that fragment.
  for (const link of document.querySelectorAll('a[data-raven-roadmap]')) {
    if (link instanceof HTMLAnchorElement) link.href = new URL('roadmap.html', mapURL).href;
  }
  for (const link of document.querySelectorAll('a[data-raven-letter]')) {
    if (link instanceof HTMLAnchorElement) link.href = new URL('author.html' + link.hash, mapURL).href;
  }
  // A page's own link to the illustrated guide follows the same edition as the drawer's Raven map.
  for (const link of document.querySelectorAll('a[data-raven-map]')) {
    if (link instanceof HTMLAnchorElement) link.href = mapURL;
  }
  cls.toggle('vn-larger', larger);
  const young = age === 'kids' || age === 'teens';
  if (age) hideGrown = young;
  else if (!location.hash) hideGrown = true;
  // The age group this device keeps (passport-store.js writes it on malign.io) wins over a view asked for in the
  // address: a young device shows no grown-up parts and no grown-up doors, whatever the link says.
  if (youngDevice) hideGrown = true;
  cls.toggle('vn-young-device', youngDevice);
  cls.toggle('vn-no-grown', hideGrown);
  // The chosen view supplies a palette on shared pages too. It is never used to open a route.
  document.body.dataset.edition = age || 'shared';
  const shop = route.querySelector('.vn-shop-label');
  if (shop) shop.textContent = young ? 'Idea box' : 'Shop';
  const now = AGES.find((a) => a.key === age);
  why.hidden = !young || topic === 'map' || reading;
  compact.textContent = `${now?.name || 'Age'} ▾`;
  for (const button of [compact, viewButton]) button.setAttribute('aria-label', now ? `Switch view, currently ${now.name}` : 'Age, switch view');
  for (const link of [music, ...links]) {
    if (link.getAttribute('aria-current') === 'page') link.setAttribute('href', location.href);
  }
  /** @type {HTMLElement} */ (viewButton.querySelector('.vn-view-word')).textContent = now?.name || 'Age';
  for (const a of AGES) {
    const resizeShop = bookshop && larger && a.key === 'adults'; // the way back to the ordinary size
    const mine = a.key === age && !resizeShop && !(pageTopic === 'shop' && !native && !bookshop);
    const locked = !why.hidden && (a.key === 'youngadults' || a.key === 'adults');
    const [to, name] = MATCH[topic][a.key], href = sized(to);
    const note = mine ? 'You are here' : resizeShop ? 'Keep browsing the books' : reading ? 'Stay on this page' : `To ${name}`;
    for (const container of [ages, drawer]) {
      const link = /** @type {HTMLAnchorElement} */ (container.querySelector(`[data-age="${a.key}"]`));
      link.href = mine ? location.href : resizeShop ? '/' : reading ? `#view-${a.key}` : href;
      if (mine) link.setAttribute('aria-current', 'page'); else link.removeAttribute('aria-current');
      if (locked) link.setAttribute('aria-describedby', 'vn-view-why'); else link.removeAttribute('aria-describedby');
      link.classList.toggle('locked', locked);
      /** @type {HTMLElement} */ (link.querySelector('.vn-lock, .vn-view-lock')).hidden = !locked;
      const line = link.querySelector('.vn-view-to');
      if (line) line.textContent = note;
      else {
        link.title = `${a.name}, ${a.who}. ${note}`;
        link.setAttribute('aria-label', link.title);
      }
    }
  }
  for (const { a, href } of shared) {
    const target = sized(viewLink(href, age));
    if (target !== a.href) a.href = target;
  }
  // The first crumb and Back stay in sync after a change of view, refresh or browser history.
  if (!native && trail[0]?.[1] === 'https://malign.io') {
    const [label, to] = returnStop(age), href = sized(to);
    const first = document.querySelector('.vn-crumbs a');
    if (first instanceof HTMLAnchorElement) { first.href = href; first.textContent = label; }
    if (backButton && up === trail[0]) {
      backButton.href = href;
      backButton.setAttribute('aria-label', `Back to ${label.replace(/^\S+ /, '')}`);
    }
  }
}
addEventListener('hashchange', showView);
addEventListener('pageshow', showView);
showView();

// ---------- views of a long page ----------
// Each part of the page says in data-screen which views it belongs to; a part without one shows in all of them. The row
// of links under the title, the menu and the address (#games) choose the view, so Back and a copied link work. Without
// this script there is no row and the whole page shows.
if (tabs instanceof HTMLElement && tabLinks.length && main) {
  /** @param {Element} part */
  const namesOf = (part) => (part.getAttribute('data-screen') || '').split(' ');
  /** The parts around a node that belong to views, from the inside out. @param {Element | null} node */
  const around = (node) => {
    const parts = [];
    for (let part = node?.closest('[data-screen]'); part; part = part.parentElement?.closest('[data-screen]')) parts.push(part);
    return parts;
  };
  const offered = () => tabLinks.filter((tab) => tab.checkVisibility());
  // Where a visit starts. A page for everyone starts a grown-up at the first grown-up view.
  const first = () => { const row = offered(); return ((/adults$/.test(age) && row.find((tab) => 'grown' in tab.dataset)) || row[0])?.hash.slice(1); };
  const nameOf = (/** @type {HTMLAnchorElement} */ tab) => tab.hash.slice(1);
  const onward = /** @type {HTMLAnchorElement} */ (el('a', { class: 'vn-onward' }));
  let shown = '';
  /** @param {string} name */
  const open = (name) => {
    if (name !== shown && shown) document.dispatchEvent(new Event('pip-overlay-open')); // a round in the view left behind can stop itself
    shown = name;
    for (const part of document.querySelectorAll('[data-screen]')) {
      const away = !namesOf(part).includes(name);
      part.classList.toggle('vn-away', away);
      if (!away && part instanceof HTMLDetailsElement) part.open = true; // it is the whole view, so it is not folded
    }
    for (const link of [...tabLinks, ...tabStops]) {
      if (nameOf(link) === name) link.setAttribute('aria-current', 'true'); else link.removeAttribute('aria-current');
    }
    const row = offered(), following = row[row.findIndex((tab) => nameOf(tab) === name) + 1];
    onward.hidden = !following;
    if (following) {
      onward.href = following.hash;
      onward.replaceChildren(...[...following.childNodes].map((n) => n.cloneNode(true)), symbol('M4 12h16m-7-7 7 7-7 7'));
    }
  };
  /** The view that shows a node: this one if it does, else the first that holds every part around it. @param {Element | null} node */
  const viewOf = (node) => {
    const parts = around(node);
    if (!parts.length || parts.every((part) => namesOf(part).includes(shown))) return shown;
    return offered().map(nameOf).find((name) => parts.every((part) => namesOf(part).includes(name))) || shown;
  };
  // The row comes back under the bar when the reader has gone past it; otherwise the page stays where it is. A game that
  // stands above the row (playground.css) comes first.
  const toRow = (always = false) => {
    const above = [...document.querySelectorAll('[data-screen]:not(.vn-away)')].find((part) => part.getBoundingClientRect().bottom <= tabs.getBoundingClientRect().top && part.clientHeight);
    if (above || always || tabs.getBoundingClientRect().top < top.offsetHeight) (above || tabs).scrollIntoView({ block: 'start', behavior: 'instant' });
  };
  const follow = () => {
    let asked = '';
    try { asked = decodeURIComponent(location.hash.slice(1)); } catch { /* a broken address opens the first view */ }
    const row = offered().map(nameOf);
    if (row.includes(asked)) { const moved = asked !== shown; open(asked); if (moved) toRow(true); return; }
    if (/^game-/.test(asked) && row.includes('games')) { open('games'); return; }
    const part = asked ? document.getElementById(asked) : null;
    const name = part && around(part).length && viewOf(part) ? viewOf(part) : asked && row.includes(shown) ? shown : first();
    if (!name || name === shown) return;
    open(name);
    if (part && around(part).length) part.scrollIntoView({ block: 'start', behavior: 'instant' });
  };
  const end = [...main.querySelectorAll('[data-screen]')].filter((part) => !part.parentElement?.closest('[data-screen]')).pop();
  end?.after(onward);
  for (const link of [...tabLinks, ...tabStops, onward]) link.addEventListener('click', (e) => {
    if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    if (tabStops.includes(link)) openView(false); // the menu leaves an answered click alone
    const { hash } = link;
    if (hash !== location.hash) {
      history.pushState(history.state, '', hash);
      dispatchEvent(new HashChangeEvent('hashchange'));
    }
    open(hash.slice(1));
    toRow(link !== onward ? !tabLinks.includes(link) : true);
    if (link === onward) tabLinks.find((tab) => tab.hash === hash)?.focus({ preventScroll: true });
  });
  // A button elsewhere on the page is about to lead to a part of another view: show that view first.
  document.addEventListener('pip-show', (e) => {
    if (!(e.target instanceof Element)) return;
    const name = viewOf(e.target);
    if (name === shown) return;
    open(name);
    if (location.hash !== '#' + e.target.id) history.pushState(history.state, '', '#' + name);
  });
  // A turned phone may offer other views.
  addEventListener('resize', () => { if (!offered().some((tab) => nameOf(tab) === shown)) follow(); });
  addEventListener('hashchange', follow);
  cls.add('vn-viewed');
  follow();
}

// The same little ship that marks the current stop flies from Mars towards a light in the window.
// Only local artwork goes into this SVG. All the words, including the destination, are real text.
function skyline() {
  return drawing('0 0 560 244', `
    <defs>
      <linearGradient id="vn-dusk" x2="0" y2="1">
        <stop stop-color="#161B4D"/><stop offset=".58" stop-color="#483E8D"/><stop offset="1" stop-color="#F59B94"/>
      </linearGradient>
      <radialGradient id="vn-mars" cx=".28" cy=".2" r=".82">
        <stop stop-color="#FFD79A"/><stop offset=".55" stop-color="#F77B52"/><stop offset="1" stop-color="#AB3E58"/>
      </radialGradient>
      <pattern id="vn-lights" width="17" height="25" patternUnits="userSpaceOnUse">
        <rect width="17" height="25" fill="#222559"/><path stroke="#949ADC" stroke-width="5" d="M5 4v5m8 6v5"/>
        <path stroke="#FFBE78" stroke-width="5" d="M5 15v5"/>
      </pattern>
      <path id="vn-star" d="M0-8Q1-1 7 0Q1 1 0 8Q-1 1-7 0Q-1-1 0-8" fill="#FFF2BB"/>
    </defs>
    <rect width="560" height="244" fill="url(#vn-dusk)"/>
    <path d="M19 54h1m17 73h1m25-103h1m63 10h1m14 65h1m31-37h1m9 80h1m35-115h1m23 67h1m56-54h1m39-17h1m54 45h1m20 45h1m36-87h1m26 36h1m49 35h1m-2-75h1" fill="none" stroke="#FFF8CA" stroke-width="2.5" stroke-linecap="round"/>
    <g class="vn-twinkles"><use href="#vn-star" x="30" y="95"/><use href="#vn-star" x="161" y="32"/><use href="#vn-star" x="269" y="121"/>
    <use href="#vn-star" x="402" y="41"/><use href="#vn-star" x="505" y="71"/></g>
    <circle cx="87" cy="79" r="52" fill="#FFB990" opacity=".12"/>
    <circle cx="87" cy="79" r="44" fill="url(#vn-mars)"/>
    <path d="M45 77q16 13 42 4t41-12M59 96q19 5 41-4" stroke="#B74748" stroke-width="8" opacity=".48" fill="none" stroke-linecap="round"/>
    <g fill="#B63F50" opacity=".56"><circle cx="74" cy="57" r="7"/><circle cx="110" cy="65" r="4"/><circle cx="98" cy="106" r="7"/></g>
    <path d="M0 164l34-14 40 14 51-32 64 41 52-28 52 24 61-13 82 25 86-47 38 11v99H0" fill="#443B79"/>
    <path d="M0 184h34v-25h33v41h37v-18h37v-28h39v35h30v-15h49v23h61v-27h37v21h203v53H0" fill="url(#vn-lights)"/>
    <path d="M0 224l47-33 42 25 47-12 63 13 63-17 63 15 71-15 164 30v14H0" fill="#151B40"/>
    <path d="M391 244v-77l78-66 78 66v77" fill="#32254E"/>
    <path d="M401 147v-31h17v18" fill="#201C42"/>
    <path d="M378 174l91-78 91 78" stroke="#151B40" stroke-width="14" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M379 168l90-77 90 77" stroke="#BAA7EE" stroke-width="4" fill="none" stroke-linejoin="round"/>
    <rect class="vn-window-glow" x="427" y="143" width="84" height="91" fill="#FFB463" opacity=".22" rx="14"/>
    <rect x="437" y="153" width="64" height="71" fill="#FFDC88" rx="5"/>
    <path d="M469 152v73m-33-36h66m-73 37h80" stroke="#7D454E" stroke-width="6"/>
    <path class="vn-route" d="M138 77Q244 13 343 109" stroke="#FFF0CF" stroke-width="3" stroke-linecap="round" stroke-dasharray="2 10" fill="none"/>
    <g class="vn-pilot">${saucer()}</g>
    <path class="vn-heart" d="M387 142c-34-23-8-36 0-22 8-14 34-1 0 22" fill="#FF7584" stroke="#FFE5B2" stroke-width="2"/>`, 'vn-skyline');
}

// The longer opening remains available by choice from Credits, including a still in calm mode.
function openScene() {
  const skip = el('button', { type: 'button', class: 'vn-intro-skip', autofocus: '' }, [calm() ? 'Close' : 'Skip']);
  const card = /** @type {HTMLDialogElement} */ (el('dialog', {
    class: 'vn-intro', 'aria-labelledby': 'vn-opening-title', 'aria-describedby': 'vn-coming',
  }, [
    el('p', { class: 'vn-intro-kicker' }, ['R.P.T.P presents']),
    el('h2', { id: 'vn-opening-title', class: 'vn-intro-title' }, ['PIP the Bot LLM']),
    skyline(),
    el('p', { id: 'vn-coming', class: 'vn-intro-line' }, ['Pip the Bot is coming.']),
    el('p', { class: 'vn-intro-place' }, [where[0]]),
    skip,
  ]));
  document.body.append(card);
  card.showModal();
  const close = () => card.close();
  const timer = calm() ? 0 : window.setTimeout(close, 2600);
  card.addEventListener('click', close);
  addEventListener('pagehide', close);
  addEventListener('hashchange', close);
  reduced.addEventListener('change', close);
  card.addEventListener('close', () => {
    clearTimeout(timer);
    removeEventListener('pagehide', close);
    removeEventListener('hashchange', close);
    reduced.removeEventListener('change', close);
    leave(card);
  });
}

// Arrivals never take focus or require dismissal. The scene on Mars always starts immediately.
const entrance = /^\/(?:index\.html|kids\.html|teens\.html|ideas\.html|shop\.html|catalogue\.html)?$/.test(page);
if (!home && !calm() && !document.hidden && (!entry || entry.type === 'navigate') && (flight || (entrance && !location.hash))) {
  departed.textContent = FROM[came] || '✦';
  arriving.textContent = where[2];
  routeName.textContent = where[0];
  originName.textContent = came >= 0 && came < FROM.length && FROM[came] !== where[2] ? `From ${FROM_NAME[came]}` : '';
  cls.add('vn-arriving');
  departure = window.setTimeout(cancelDeparture, 380);
}

// ---------- the credits ----------
// The same roll on every one of Pip's sites, in the game's words (its end credits): who presents it, who made it,
// who stars in it, and thanks. An optional invitation follows the last line on the crossroads.
/** @type {[string, string[]][]} */
const ROLL = [
  ['', ['PIP the Bot LLM']],
  ['Presented by', ['R.P.T.P']],
  ['Created by', ['Life and R.P.T.P']],
  ['Starring', ['Pip, a little ghost from Mars', 'Beep, the robot who always bets the other way', 'The twelve animals of Pip’s journey']],
  ['Rules of life', ['John Conway, 1970']],
  ['Pip’s places', ['🪐 Mars, the crossroads', '🌱 Pip’s garden, for kids', '🔧 Pip’s workshop, for teenagers', '🛍️ Pip’s shop, for ideas', '🧭 Pip’s journey', '🗺️ Pip’s map', '💬 Pip’s talk corners and community']],
  ['The muses', ['SAUL, the maker’s favourite Slovak artist', 'John Conway', 'The Ghost', 'The Mentalist', 'Odin, the All-Father', 'Slovácko', 'Gaia, Mother Earth', 'Tayo, a childhood friend']],
  ['Music', ['Tunes played by a tiny Game of Life, for SAUL']],
  ['Drawn in cells', ['R.P.T.P’s wolf', 'Pip’s ship', 'A symbol for every hero and every muse']],
  ['Built with help from', ['Claude, Codex, Gemini, ChatGPT and other AI helpers']],
  ['Thanks to', ['Everyone who helps Pip']],
  ['', ['Nothing kept. Nothing sent.', 'Made with love, R.P.T.P 🙏❤️']],
];
// The text stays in normal reading order. Moving the scroll position leaves everything available
// to the scrollbar, a finger, keyboard navigation and a screen reader, even after the last line.
creditsButton.addEventListener('click', () => {
  document.dispatchEvent(new Event('pip-overlay-open'));
  const roll = el('div', { class: 'vn-roll' }, [...ROLL.map(([role, lines]) => el('div', { class: 'vn-roll-block' }, [
    ...(role ? [el('h3', { class: 'vn-roll-role' }, [role])] : []), ...lines.map((line) => el('p', { class: role ? 'vn-roll-name' : 'vn-roll-big' }, [line]))])),
    // Pip floats at the end of the roll and sends up three little hearts: thank you for reading.
    el('div', { class: 'vn-roll-block vn-roll-end' }, [el('span', { class: 'vn-roll-thanks', 'aria-hidden': 'true' }, [ship('vn-roll-ship'),
      ...['♥', '♥', '♥'].map((heart, i) => el('span', { class: 'vn-roll-heart', style: `--i:${i}` }, [heart]))]), el('p', { class: 'vn-roll-big' }, ['The end… nearly.']), el('p', { class: 'vn-roll-name' }, ['Pip has landed. The journey goes on.'])]),
    el('div', { class: 'vn-roll-block vn-roll-after' }, [el('h3', { class: 'vn-roll-role' }, ['After the credits']),
      el('p', { class: 'vn-roll-line' }, ['🤖 Beep: I bet there is no next part.']), el('p', { class: 'vn-roll-line' }, ['👻 Pip: There is always a next generation.']),
      el('p', { class: 'vn-roll-line' }, ['🤖 Beep: …I bet the other way.'])])]);
  const reader = el('div', { class: 'vn-roll-window', role: 'region', tabindex: '0', 'aria-label': 'The credits' }, [roll]);
  const toggle = el('button', { type: 'button', class: 'vn-credits-toggle' }, ['Pause']);
  const again = el('button', { type: 'button', class: 'vn-credits-again' }, ['Replay']);
  const opening = el('button', { type: 'button', class: 'vn-credits-opening', 'aria-haspopup': 'dialog' }, ['Opening']);
  const close = el('button', { type: 'button', class: 'vn-credits-close', autofocus: '' }, ['Close']);
  const dialog = /** @type {HTMLDialogElement} */ (el('dialog', { class: 'vn-credits', 'aria-labelledby': 'vn-credits-title' }, [
    el('div', { class: 'vn-credits-head' }, [el('h2', { id: 'vn-credits-title' }, ['Credits']), close]),
    reader, el('div', { class: 'vn-credits-buttons' }, [toggle, again, opening])]));
  const invitation = heroStop && el('a', { class: 'vn-roll-heroes' }, [
    el('span', { class: 'vn-roll-stars', 'aria-hidden': 'true' }, Array.from({ length: 7 }, (_, i) =>
      el('span', { style: `--i:${i}` }, ['✦']))),
    el('span', {}, ['Unsung Heroes ', el('span', { 'aria-hidden': 'true' }, ['→'])]),
    el('small', {}, ['Read Pip’s seven dedications'])]);
  if (invitation) {
    // Let the stars light up when they scroll into view, including on replay and manual scroll.
    reader.addEventListener('scroll', () => {
      invitation.classList.toggle('vn-lit', reader.scrollTop + reader.clientHeight >= reader.scrollHeight - 80);
    });
    if (page === '/heroes.html') invitation.addEventListener('click', e => {
      if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || e.button !== 0) return;
      e.preventDefault();
      dialog.close('gallery');
    });
  }
  let frame = 0;
  const pause = () => {
    cancelAnimationFrame(frame);
    frame = 0;
    toggle.textContent = 'Resume';
  };
  const play = () => {
    if (frame || calm() || document.hidden) return;
    if (reader.scrollTop + reader.clientHeight >= reader.scrollHeight - 1) reader.scrollTop = 0;
    toggle.textContent = 'Pause';
    const start = reader.scrollTop, at = performance.now();
    const tick = (/** @type {number} */ time) => {
      reader.scrollTop = start + Math.max(0, time - at) * 0.032;
      if (reader.scrollTop + reader.clientHeight >= reader.scrollHeight - 1) { pause(); toggle.textContent = 'Play'; }
      else frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
  };
  const syncMotion = () => {
    pause();
    if (calm() && document.activeElement === toggle) reader.focus();
    toggle.hidden = calm();
    again.textContent = calm() ? 'Back to top' : 'Replay';
    // showView updates the real Explore link first, including after Back and fragment changes.
    if (invitation && heroStop) {
      if (age === 'kids' || age === 'teens') {
        if (document.activeElement === invitation) reader.focus();
        invitation.remove();
      } else {
        invitation.setAttribute('href', heroStop.href);
        if (!invitation.isConnected) roll.append(invitation);
      }
    }
  };
  for (const event of ['pointerdown', 'wheel', 'focus', 'keydown']) reader.addEventListener(event, pause, { passive: true });
  if (invitation) invitation.addEventListener('focus', pause);
  toggle.addEventListener('click', () => { if (frame) pause(); else play(); });
  again.addEventListener('click', () => { pause(); reader.scrollTop = 0; if (calm()) reader.focus(); else play(); });
  opening.addEventListener('click', () => { pause(); openScene(); });
  close.addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
  reduced.addEventListener('change', syncMotion);
  addEventListener('hashchange', syncMotion);
  document.addEventListener('visibilitychange', pause);
  dialog.addEventListener('close', () => {
    pause();
    reduced.removeEventListener('change', syncMotion);
    removeEventListener('hashchange', syncMotion);
    document.removeEventListener('visibilitychange', pause);
    leave(dialog);
    const start = dialog.returnValue === 'gallery' && document.querySelector('.h-start');
    if (start instanceof HTMLElement) start.focus();
    else creditsButton.focus({ preventScroll: true });
  });
  document.body.append(dialog);
  dialog.showModal();
  syncMotion();
  play();
});

// ---------- the visitor's language ----------
// The whole page follows the browser's language when the game speaks it, until the visitor picks another one with the
// flag in the top bar or on Pip's doorstep on Mars. An address that starts with a language (/de/) says it first, and
// then its links stay in it. Only that choice is kept, on this device. Nothing is sent: the menu words come with the shell (site-words.js), and the page's own words come from words-<code>.js on this same
// site, which the page loads as a plain script. Both are generated by scripts/site-words.mjs and
// scripts/page-words.mjs. A sentence the files lack stays in English. Composed labels and sentences with numbers or
// names in them are put together from translated parts ({0}, {1} in the English key mark the parts).
const SITE_LANGUAGES = ['de', 'nl', 'da', 'sv', 'cs', 'sk', 'pl', 'uk', 'ru', 'es', 'fr', 'it', 'pt', 'zh', 'ja', 'ar', 'he', 'vi', 'id', 'tr', 'el', 'ro', 'hu', 'fi', 'ko', 'hi', 'bn', 'sw', 'no', 'tl', 'th', 'fa', 'ur', 'ms'];
const ALIASES = /** @type {Record<string, string>} */ ({ nb: 'no', nn: 'no', fil: 'tl', iw: 'he', in: 'id' });
const visitorLanguage = (/** @type {readonly string[]} */ asked) => {
  for (const tag of asked) {
    const base = String(tag || '').toLowerCase().split('-')[0];
    const code = ALIASES[base] || base;
    if (code === 'en') return '';
    if (SITE_LANGUAGES.includes(code)) return code;
  }
  return '';
};
const LANGUAGE = 'pip.language';
const chosenLanguage = saved(LANGUAGE);
const siteLanguage = visitorLanguage(addressLanguage() ? [addressLanguage()] : chosenLanguage && Object.hasOwn(FLAG_NAMES, chosenLanguage) ? [chosenLanguage]
  : navigator.languages?.length ? navigator.languages : [navigator.language]);
/** @param {string} code */
const flagOf = (code) => { const box = el('span', { class: 'vn-flag-picture', 'aria-hidden': 'true' }); box.innerHTML = languageFlag(code); return box; };
flagButton.append(flagOf(siteLanguage || 'en'));
/** The words of one language are loaded with the page, so another language loads the page again: at its own address,
 * or here when the server does not know those addresses yet. @param {string} code */
const speak = async (code) => {
  keep(code, LANGUAGE);
  if (await languageServed(code)) { location.assign(addressIn(code)); return; }
  // Without an address of its own, Pip's doorstep would open again. The choice is made: go on to the rocket.
  if (home && !location.hash) history.replaceState(history.state, '', '#build');
  location.reload();
};
document.addEventListener('pip-language', (e) => { void speak(/** @type {CustomEvent<string>} */ (e).detail); });
flagButton.addEventListener('click', () => {
  document.dispatchEvent(new Event('pip-overlay-open')); // a round on the page can stop itself
  const now = siteLanguage || 'en';
  const list = el('ul', { class: 'vn-languages', translate: 'no' }, Object.entries(FLAG_NAMES).map(([code, name]) => {
    const pick = el('button', { type: 'button', lang: code, 'aria-pressed': String(code === now) }, [flagOf(code), el('bdi', {}, [name])]);
    pick.addEventListener('click', () => { if (code === now) { dialog.close(); return; } dialog.close(); void speak(code); });
    return el('li', {}, [pick]);
  }));
  const close = el('button', { class: 'vn-view-close', type: 'button', 'aria-label': 'Close' }, [symbol('M6 6l12 12M18 6L6 18')]);
  const dialog = /** @type {HTMLDialogElement} */ (el('dialog', { class: 'vn-language-dialog', 'aria-labelledby': 'vn-language-title' }, [
    el('div', { class: 'vn-view-head' }, [el('h2', { class: 'vn-view-title', id: 'vn-language-title' }, ['Choose your language']), close]), list]));
  close.addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
  dialog.addEventListener('close', () => { leave(dialog); flagButton.focus(); }, { once: true });
  document.body.append(dialog);
  dialog.showModal();
  /** @type {HTMLElement} */ (list.querySelector('[aria-pressed="true"]')).focus();
});
/** @param {Record<string, string>} words @param {string} text @returns {string | undefined} */
const sayIn = (words, text) => {
  const key = text.replace(/'/g, '’');
  if (words[key]) return words[key];
  let m;
  if ((m = /^(.+) ▾$/.exec(key))) { const name = sayIn(words, m[1]); return name && `${name} ▾`; }
  if ((m = /^Switch view, currently (.+)$/.exec(key))) { const name = sayIn(words, m[1]); return name && `${words['Switch view']}: ${name}`; }
  if (key === 'Age, switch view') return words.Age && words['Switch view'] && `${words.Age}: ${words['Switch view']}`;
  if ((m = /^Back to (.+)$/.exec(key))) { const name = sayIn(words, m[1]) || sayIn(words, m[1][0].toUpperCase() + m[1].slice(1)); return name && `${words.Back}: ${name}`; }
  if ((m = /^([^,.]+), ([^.]+)\. (.+)$/.exec(key))) {
    const parts = [m[1], m[2], m[3]].map((part) => sayIn(words, part));
    return parts.every(Boolean) ? `${parts[0]}, ${parts[1]}. ${parts[2]}` : undefined;
  }
  if ((m = /^(\P{L}+) (\p{L}.*)$/u.exec(key))) { const name = sayIn(words, m[2]); return name && `${m[1]} ${name}`; }
  return undefined;
};
/** @typedef {{ test: RegExp, said: string }} Pattern */
/** @param {Record<string, string>} page @returns {Pattern[]} */
const patternsOf = (page) => Object.keys(page).filter((key) => /\{\d\}/.test(key) && /\p{L}/u.test(key.replace(/\{\d\}/g, '')))
  .sort((a, b) => b.replace(/\{\d\}/g, '').length - a.replace(/\{\d\}/g, '').length)
  .map((key) => ({ test: new RegExp(`^${key.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\\?\{(\d)\\?\}/g, '(?<p$1>.+?)')}$`, 'su'), said: page[key] }));
// Text that is not a sentence: user input, code, the hidden fallback for browsers without scripts.
// Text in another language already (the book list's own names), and codes, names of files and short capitals (PDF, EN).
const KEEP = 'script, style, noscript, textarea, code, pre, [translate="no"], [contenteditable="true"], body [lang]:not([lang="en"])';
const NOT_WORDS = /^(?:[A-Z]{2,4}|[\w.-]+(?:\/[\w.-]+)+)$/;
const SAID_ATTRIBUTES = ['aria-label', 'title', 'alt', 'placeholder', 'data-tip', 'aria-description', 'aria-valuetext'];
/** @param {string} code @param {Record<string, string>} menu */
const translatePage = (code, menu) => {
  /** @type {Record<string, string>} */
  let page = {};
  /** @type {Pattern[]} */
  let patterns = [];
  /** @type {Map<string, string | undefined>} */
  const known = new Map();
  /** Sentences the files lack, for scripts/check-page-words.cjs. @type {Set<string>} */
  const missing = new Set();
  Object.assign(globalThis, { pipWordsMissing: missing });
  const rtl = ['ar', 'he', 'fa', 'ur'].includes(code);
  /** @param {string} text @param {number} depth @returns {string | undefined} */
  const say = (text, depth = 0) => {
    if (!/\p{L}/u.test(text) || NOT_WORDS.test(text)) return text;
    if (known.has(text)) return known.get(text);
    const flat = text.replace(/\s+/g, ' ');
    let said = page[flat] || page[flat.replace(/'/g, '’')] || sayIn(menu, flat);
    if (!said && depth < 3) {
      for (const { test, said: template } of patterns) {
        const m = test.exec(flat);
        if (!m?.groups) continue;
        const parts = m.groups;
        said = template.replace(/\{(\d)\}/g, (_, i) => sayPart(parts[`p${i}`] || '', depth + 1));
        break;
      }
    }
    if (depth === 0) {
      known.set(text, said);
      // Text a page copies from one translated place to another is already in the visitor's language.
      if (said !== undefined) known.set(said, said);
    }
    return said;
  };
  // A part put into a sentence keeps its spaces, and an emoji or number in front of it: "🐎 The Year of the Fire Horse. ".
  /** @param {string} part @param {number} depth */
  const sayPart = (part, depth) => {
    const [, before = '', core = '', after = ''] = /^(\s*)([\s\S]*?)(\s*)$/.exec(part) || [];
    let said = core && say(core, depth);
    if (said === undefined) {
      const m = /^(\P{L}*?)(\p{L}[\s\S]*)$/u.exec(core);
      const rest = m && m[1] ? say(m[2], depth) : undefined;
      said = rest === undefined ? core : m?.[1] + rest;
    }
    return before + said + after;
  };
  /** @type {WeakMap<Node, string>} */
  const done = new WeakMap();
  /** @param {Text} node */
  const sayNode = (node) => {
    const text = node.nodeValue || '';
    if (done.get(node) === text) return;
    const trimmed = text.trim();
    if (!trimmed || !/\p{L}/u.test(trimmed) || node.parentElement?.closest(KEEP)) return;
    const said = say(trimmed);
    if (said === undefined) { missing.add(trimmed.replace(/\s+/g, ' ')); return; }
    const next = text.replace(trimmed, said);
    done.set(node, next);
    if (next !== text) node.nodeValue = next;
  };
  /** @type {WeakMap<Element, Record<string, string>>} */
  const saidAttributes = new WeakMap();
  /** @param {Element} el @param {string} name */
  const sayAttribute = (el, name) => {
    const value = el.getAttribute(name);
    const before = saidAttributes.get(el) || {};
    if (!value || before[name] === value || !/\p{L}/u.test(value) || el.closest(KEEP)) return;
    const said = say(value.trim());
    if (said === undefined) { missing.add(value.trim()); return; }
    saidAttributes.set(el, { ...before, [name]: said });
    if (said !== value) el.setAttribute(name, said);
  };
  /** @param {Node} root */
  const sayAll = (root) => {
    if (root.nodeType === Node.TEXT_NODE) { sayNode(/** @type {Text} */ (root)); return; }
    if (!(root instanceof Element)) return;
    const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) sayNode(/** @type {Text} */ (n));
    for (const el of [root, ...root.querySelectorAll(SAID_ATTRIBUTES.map((name) => `[${name}]`).join(', '))]) {
      for (const name of SAID_ATTRIBUTES) if (el.hasAttribute(name)) sayAttribute(el, name);
    }
  };
  const sayTitle = () => { const said = say(document.title.trim()); if (said && said !== document.title) document.title = said; };
  const all = () => { sayAll(document.body); sayTitle(); };
  const root = document.documentElement;
  root.lang = code;
  root.dir = rtl ? 'rtl' : 'ltr';
  all();
  // Pages change their words as you play (scores, Pip's answers, the age, the theme): translate those as they change.
  new MutationObserver((changes) => {
    for (const change of changes) {
      if (change.type === 'characterData') sayNode(/** @type {Text} */ (change.target));
      else if (change.type === 'attributes' && change.attributeName) sayAttribute(/** @type {Element} */ (change.target), change.attributeName);
      else change.addedNodes.forEach(sayAll);
    }
  }).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: SAID_ATTRIBUTES });
  const title = document.querySelector('title');
  if (title) new MutationObserver(sayTitle).observe(title, { childList: true, characterData: true, subtree: true });
  // The page's own words: a plain script from this same site that sets PIP_PAGE_WORDS.
  const script = document.createElement('script');
  script.src = `words-${code}.js`;
  script.addEventListener('load', () => {
    page = { ...page, .../** @type {any} */ (globalThis).PIP_PAGE_WORDS };
    patterns = patternsOf(page);
    known.clear();
    missing.clear();
    all();
  });
  document.head.append(script);
  // Pip's 300 questions and answers are only on the talk corner, so only that page loads their words.
  const shelf = document.querySelector('.pip-shelf');
  if (shelf) {
    const talk = document.createElement('script');
    talk.src = `words-talk-${code}.js`;
    talk.addEventListener('load', () => {
      const words = /** @type {any} */ (globalThis).PIP_TALK_WORDS || {};
      if (!Object.keys(words).length) return; // Not translated yet: the answers stay in English.
      page = { ...words, ...page };
      patterns = patternsOf(page);
      known.clear();
      missing.clear();
      all();
      document.querySelector('.pip-machine')?.removeAttribute('hidden');
    });
    document.head.append(talk);
  }
  // Canvas pictures (postcards, the garden's picture) ask for their words here.
  Object.assign(globalThis, { pipSay: (/** @type {string} */ text) => say(text) || text });
};
if (siteLanguage && WORDS[siteLanguage]) translatePage(siteLanguage, WORDS[siteLanguage]);
