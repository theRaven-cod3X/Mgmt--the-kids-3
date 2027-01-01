// One look for every site: the game's top bar, wave and bottom bar (shell.css, shell.js) on each of Pip's pages,
// the same file in both folders, in the game's own colours, and never a way from a kids' page to the adults' game.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { AGES, MATCH, marsTopic, siteView, topicFor, viewFor, viewLink, largerLink, returnStop, ravenMap, ravenFlight } from '../crossroads/navigation.js';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const PAGES = ['crossroads/index.html', 'crossroads/roadmap.html', 'crossroads/map.html', 'crossroads/community.html', 'playground/kids.html', 'playground/teens.html', 'playground/shop.html', 'playground/community.html'];

test('every page of Pip’s sites wears the game’s shell, and both folders hold the same shell', () => {
  for (const f of ['shell.css', 'shell.js', 'navigation.js', 'ring.svg', 'flight.svg']) assert.equal(read(`crossroads/${f}`), read(`playground/${f}`), f);
  assert.equal(read('public/flight.svg'), read('crossroads/flight.svg'));
  assert.match(read('crossroads/flight.svg'), /<title>Nikola Tesla/);
  for (const page of PAGES) {
    const html = read(page);
    assert.match(html, /<link rel="stylesheet" href="shell\.css">/, page);
    assert.match(html, /<script type="module" src="shell\.js"><\/script>/, page);
    assert.ok(html.indexOf('shell.js') < html.lastIndexOf('<script type="module"'), `${page}: the shell is built before the page's own script runs`);
  }
});

test('the shell uses the game’s colours and name, and leads only to Pip’s own places', () => {
  const css = read('playground/shell.css'), js = read('playground/shell.js'), game = read('public/styles.css');
  // Pip's lands: the shell and the game take their colours from the same places, written by scripts/lands.mjs.
  const lands = read('public/lands.css');
  const places = lands.match(/^\[data-place="\w+"\] \{.*$/gm);
  assert.equal(places?.length, 12, 'a land for each place');
  // The dukát's place is for adults, on the game's own site: the shared shell never carries it.
  assert.doesNotMatch(css, /data-place="mint"/);
  for (const place of places.filter((p) => !p.includes('"mint"'))) assert.ok(css.includes(place), place.slice(0, 40));
  assert.match(css, /--rv-paper: var\(--pl-word\)/);
  assert.match(game, /--ink: var\(--pl-word\)/);
  assert.match(js, /PIP the Bot LLM/);
  assert.doesNotMatch(js, /Violet Night|Violent Night/, 'the old names stay retired');
  assert.doesNotMatch(js, /gameoflife\.digital/, 'no link to the adults’ game from the shell');
  assert.doesNotMatch(js, /fetch\(|sessionStorage|cookie/, 'the shell sends nothing');
  assert.deepEqual(js.match(/localStorage\??\.\w+\([^)]*/g), ['localStorage?.getItem(k', 'localStorage?.setItem(k, v', 'localStorage?.removeItem(k'], 'the shell keeps only the look');
  assert.deepEqual([...new Set(js.match(/'pip\.\w+'/g))], ["'pip.theme'", "'pip.asked'", "'pip.place'", "'pip.age'", "'pip.pass'", "'pip.marks'", "'pip.christmas'", "'pip.language'"], 'night or cream, Christmas on or off, the language picked with the flag, the age group, that this visit asked malign.io for it, the place on the page while it does, the boarding pass, and which games its pilot has played here, yes or no');
  assert.equal(js.match(/keep\([^)]*'pip\.age'\)/g)?.length, 1, 'the shell writes the age group in one place only: a young answer on a page for adults');
  assert.match(js, /const kept = saved\('pip\.age'\)/);
  assert.match(js, /if \(youngDevice && \/adults\$\|\^seniors\$\/\.test\(age\)\) age = kept;/, 'a young device never takes a grown-up view from the address');
  assert.match(read('playground/playground.css'), /--paper: #FBF6EA; --ink: #1E2A44/);
});

test('the garden and the workshop speak the game’s words', () => {
  for (const f of ['playground/kids.html', 'playground/teens.html']) assert.match(read(f), />Wake it up<\/button>/, f);
});

test('who’s flying? four ages on every site; young adults and adults only ever through Mars', () => {
  const js = read('playground/shell.js');
  assert.deepEqual(AGES.map(({ key }) => [key, MATCH.home[key][0]]), [['kids', 'https://malign.tech/garden/'], ['teens', 'https://malign.tech'], ['youngadults', 'https://malign.io/#youngadults'], ['adults', 'https://malign.io/#adults']]);
  assert.match(js, /a\.key === 'youngadults' \|\| a\.key === 'adults'/, 'a padlock on a kids’ or teens’ page');
  // Mars only lights the path: nothing flies, and nothing opens, until someone taps it.
  const mars = read('crossroads/crossroads.js'), wait = mars.slice(mars.indexOf('function waitOn'), mars.indexOf("addEventListener('hashchange', waitOn)"));
  assert.ok(wait.length > 0); assert.doesNotMatch(wait, /fly\(|location\.assign|\.click\(\)/);
});

test('a pilot with a passport is greeted by name and flies at once only on their own tap, by the younger age group', () => {
  const mars = read('crossroads/crossroads.js'), page = read('crossroads/index.html'), css = read('crossroads/crossroads.css');
  assert.match(page, /id="welcome"[^>]* hidden>/);
  assert.match(mars, /\$\('welcome-fly'\)\.addEventListener\('click',[\s\S]{0,120}ageToTrust\(keptAge\(\),/);
  assert.equal((mars.match(/fly\(index,true\)/g) || []).length, 1, 'no other way straight to the countdown');
  assert.match(css, /:is\(#doorstep, #welcome\) \.bubble \{ color:#131A45; \}/, 'dark words on the white bubble');
});

test('Mars opens directly into the scene, arrivals keep the page interactive and the opening replays on request', () => {
  const js = read('playground/shell.js'), css = read('playground/shell.css');
  assert.match(js, /calm = \(\) => reduced\.matches \|\| larger;/);
  assert.match(js, /!calm\(\).*entry\.type === 'navigate'.*flight \|\| \(entrance && !location\.hash\)/, 'reloads, history and deep links keep their destination');
  assert.match(js, /if \(!home && !calm\(\)[^\n]+entry\.type === 'navigate'/);
  assert.match(js, /cls\.add\('vn-arriving'\)/);
  assert.match(css, /\.vn-warp \{[^}]*pointer-events: none/);
  assert.match(js, /class: 'vn-warp-ship', src: 'flight\.svg'/);
  assert.equal((js.match(/openScene\(\)/g) || []).length, 2, 'only a definition and a replay button');
  assert.match(js, /opening\.addEventListener\('click', [^\n]+openScene\(\)/);
  assert.match(js, /card\.showModal\(\)/);
  assert.match(js, /'vn-intro-skip', autofocus: '' .*'Close' : 'Skip'/);
  assert.match(js, /R\.P\.T\.P presents/); assert.match(js, /Pip the Bot is coming\./);
  assert.match(js, /reduced\.addEventListener\('change', close\)/);
  assert.match(js, /addEventListener\('pagehide', cancelDeparture\)/);
  assert.match(css, /@media \(prefers-reduced-motion: no-preference\) \{\s+body:not\(\.vn-larger\) \.vn-pilot/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{ \.vn-warp \{ display: none; \}/);
});

test('the shell respects native and scene-owned links, and a pending departure cannot replace a newer choice', () => {
  const js = read('crossroads/shell.js');
  const flight = js.slice(js.indexOf('// ---------- the flight'), js.indexOf('const shared ='));
  for (const guard of ['e.defaultPrevented', 'e.ctrlKey', 'e.metaKey', 'e.shiftKey', 'e.altKey', 'e.button !== 0',
    'a.target', "a.hasAttribute('download')", "a.closest('.sky, .paths')", 'a.href !== original', '!a.isConnected',
    "cls.contains('flying')", 'location.href !== source', 'calm()']) assert.ok(flight.includes(guard), guard);
  for (const event of ['pagehide', 'hashchange', 'popstate', 'click']) assert.ok(flight.includes(`addEventListener('${event}', cancelDeparture`));
  assert.match(flight, /event\.key === 'Escape'\) cancelDeparture\(\)/);
  assert.match(flight, /const label = destination\(to\)/);
  assert.match(flight, /routeName\.textContent = label/);
  assert.doesNotMatch(flight, /\.innerHTML|\.localStorage|\.sessionStorage/);
});

test('credits keep their order and can be read, paused, replayed or closed without leaving the page', () => {
  const js = read('playground/shell.js'), css = read('playground/shell.css');
  const roll = js.slice(js.indexOf('const ROLL'), js.indexOf('// ---------- the visitor\'s language'));
  assert.match(roll, /John Conway, 1970[\s\S]*SAUL[\s\S]*R\.P\.T\.P 🙏❤️[\s\S]*After the credits[\s\S]*Beep: …I bet the other way\./);
  assert.doesNotMatch(roll, /https?:|gameoflife|location\.assign|\.click\(/, 'no independent URLs or automatic departures in the credits');
  assert.match(css, /\.vn-roll-window \{[^}]*overflow-y: auto/);
  assert.match(roll, /'vn-roll-window', role: 'region', tabindex: '0'/);
  assert.match(roll, /'pointerdown', 'wheel', 'focus', 'keydown'.*reader\.addEventListener\(event, pause/);
  assert.match(roll, /frame \|\| calm\(\) \|\| document\.hidden/);
  assert.match(roll, /cancelAnimationFrame\(frame\)/);
  assert.match(roll, /'Back to top' : 'Replay'/);
  assert.match(roll, /creditsButton\.focus\(/);
});

test('the last credit invites readers to an existing Heroes stop and keeps youth credits link-free', () => {
  const js = read('crossroads/shell.js'), css = read('crossroads/shell.css');
  assert.match(js, /const GALLERY = stop \+ 'heroes\.html'/);
  assert.match(js, /const heroStop = !native && links\.find\(a => a\.href === GALLERY\)/);
  const roll = js.slice(js.indexOf('const ROLL'), js.indexOf('// ---------- the visitor\'s language'));
  assert.match(roll, /Beep: …I bet the other way\.[\s\S]*const invitation = heroStop && el\('a'/);
  assert.match(roll, /age === 'kids' \|\| age === 'teens'[\s\S]*invitation\.remove\(\)[\s\S]*else \{\s*invitation\.setAttribute\('href', heroStop\.href\)/);
  assert.match(roll, /addEventListener\('hashchange', syncMotion\)/);
  assert.match(roll, /removeEventListener\('hashchange', syncMotion\)/);
  assert.match(css, /prefers-reduced-motion: no-preference[^{}]*\{\s*body:not\(\.vn-larger\) \.vn-lit \.vn-roll-stars/);
});

test('Pip’s map: one island for each age, and the kids’ and teens’ islands lead only to their own places', () => {
  const html = read('crossroads/map.html');
  assert.doesNotMatch(html, /seniors/i);
  for (const id of ['everyone', 'kids', 'teens', 'adults']) assert.match(html, new RegExp(`<section class="m-island" id="${id}"`), id);
  for (const id of ['kids', 'teens']) {
    const island = html.slice(html.indexOf(`id="${id}"`), html.indexOf('</section>', html.indexOf(`id="${id}"`)));
    assert.doesNotMatch(island, /gameoflife\.digital|github/, id);
  }
  assert.match(read('playground/shell.js'), /'https:\/\/malign\.io\/map\.html', '🗺️', 'Map'/);
});

test('the game’s menu has the same four ages, and Bigger and slower stays a setting for anyone', () => {
  const app = read('public/app.js');
  assert.match(app, /class: 'nav-age', href: youthDestination\(route, 'kids'\)/);
  assert.match(app, /class: 'nav-age', href: youthDestination\(route, 'teens'\)/);
  assert.match(app, /class: 'nav-age', href: rooftopPage\(slowNow\)/);
  assert.match(app, /class: 'nav-age', type: 'button', 'aria-pressed': 'true', onclick: stay \}, ageFace\('🎮', t\('Adults'\)\)/);
  assert.equal(app.match(/class: 'nav-age',/g).length, 4);
  assert.match(app, /class: 'setting' \}, \[el\('span', \{ class: 'label', text: t\('Bigger and slower'\)/);
});

test('the shell: a stop for the heroes, muses and music, a landing that says where Pip came from, and a scene after the credits', () => {
  const js = read('crossroads/shell.js');
  assert.equal(js, read('playground/shell.js'), 'one shell, copied as it is');
  assert.match(js, /const SHORT = \{ '⭐': 'Heroes', '✨': 'Muses', '🎵': 'Music' \}/);
  assert.match(js, /: `landed-\$\{Math\.max\(0, FROM\.indexOf\(where\[2\]\)\)\}/, 'a flight carries only the picture of where it started, and the view, in the address');
  assert.match(js, /const flight = \/\^#landed\(\?:-\(\\d\+\)\)\?\(\?:-\(\?:kids\|teens\|youngadults\|adults\|seniors\)\)\?\$\//, 'the plain #landed still lands');
  assert.match(js, /After the credits/);
  assert.doesNotMatch(js, /sessionStorage|document\.cookie/, 'nothing else is kept');
});

test('the view drawer: the four ages at the bottom of every page, each leading to the matching page, grown-ups only through Mars', () => {
  const js = read('crossroads/shell.js');
  assert.match(js, /class: 'vn-view-open'/);
  assert.match(js, /const actions = \[music, explore, viewButton, creditsButton\]/);
  assert.match(js, /const hud = el\('footer', \{ class: 'vn-hud' \}, actions\)/);
  // Lovable's drawer (16 Dec 2026): a modal sheet over the page, the page behind inert, Tab kept inside, the padlock explained
  assert.match(js, /role: 'dialog', 'aria-modal': 'true'/);
  assert.match(js, /n\.inert = open/);
  assert.match(js, /e\.key !== 'Tab'/);
  assert.match(js, /Grown-ups go through Mars first\./);
  assert.match(js, /document\.body\.append\(hud, scrim\)/);
  assert.match(js, /panel\.querySelector\('a\[aria-current\]'\) \|\| panel\.querySelector\('a'\)/);
  for (const topic of ['talk', 'community', 'shop', 'map', 'home', 'books']) {
    assert.deepEqual(Object.keys(MATCH[topic]), ['kids', 'teens', 'youngadults', 'adults']);
    for (const age of ['youngadults', 'adults']) assert.equal(new URL(MATCH[topic][age][0]).origin, 'https://malign.io');
  }
  const mars = read('crossroads/crossroads.js');
  assert.match(mars, /export const AIMS = \{/);
  assert.match(mars, /Choose \$\{PATHS\[i\]\.name\} for \$\{matched\[1\]\}/, 'Pip only waits: a grown-up chooses the path');
});

test('Explore groups every existing map link once and keeps the age chooser out of the tab order', () => {
  const shell = read('crossroads/shell.js');
  const groups = shell.slice(shell.indexOf('const groups = ['), shell.indexOf('];', shell.indexOf('const groups = [')));
  // Only the links in each list count, not its heading: Community is both.
  const stops = [...groups.matchAll(/, \[([^\]]*)\]\]/g)].flatMap(([, list]) => [...list.matchAll(/'([^']+)'/g)].map(([, name]) => name));
  const maps = ['kids', 'teens', 'kids-talk', 'teens-talk', 'pip-books', 'community', 'shop', 'ideas'].map((file) => 'playground/' + file + '.html');
  for (const file of [...maps, 'shop-adults/catalogue.html']) {
    const map = read(file).split('<nav class="map"')[1].split('</nav>')[0];
    for (const [, name] of map.matchAll(/>([^<>]+)<\/a>/g)) {
      assert.equal(stops.filter((stop) => stop === name).length, 1, file + ' ' + name);
    }
  }
  assert.match(shell, /section\.append\(a\)/, 'move the site’s own links into Explore');
  assert.match(shell, /route\.hidden = !browsing;\s+agePanel\.hidden = browsing/);
  assert.match(shell, /filter\(\(n\) => !n\.closest\('\[hidden\]'\)/);
  assert.match(shell, /if \(link\.getAttribute\('aria-current'\) === 'page'\) e\.preventDefault\(\)/, 'keep unfinished work on this page');
  assert.match(shell, /shop\.textContent = young \? 'Idea box' : 'Shop'/);
});

test('Explore offers the kids’ bookshelf once and removes the shortcut when the shared view changes', () => {
  const shell = read('crossroads/shell.js');
  assert.equal(MATCH.books.kids[0], 'https://malign.me/pip-books.html');
  for (const page of ['kids', 'kids-talk', 'pip-books', 'ideas', 'community']) {
    const map = read('playground/' + page + '.html').split('<nav class="map"')[1].split('</nav>')[0];
    const builtIn = (map.match(/href="(?:https:\/\/malign\.me\/)?pip-books\.html"/g) || []).length;
    assert.equal(builtIn, ['ideas', 'community'].includes(page) ? 0 : 1, page);
  }
  assert.ok(shell.includes(`!bookshop && native !== 'teens' && !route.querySelector('a[href$="pip-books.html"]')`));
  assert.match(shell, /href: MATCH\.books\.kids\[0\]/);
  const update = shell.slice(shell.indexOf('function showView()'), shell.indexOf('const mapURL ='));
  assert.match(update, /age !== 'kids'[\s\S]*document\.activeElement === extraBooks[\s\S]*extraBooks\.remove\(\)/);
  assert.match(update, /!extraBooks\.parentElement\) booksGroup\?\.append\(extraBooks\)/);
});

test('Music is a real link in every view and returns to Play without starting a tune', () => {
  const shell = read('crossroads/shell.js');
  assert.match(shell, /const stop = isPassportHome\(location\.hostname, location\.pathname\) \? MAKERS : 'https:\/\/malign\.io\/';\nconst MUSIC = stop \+ 'music\.html'/);
  const action = shell.slice(shell.indexOf('const music = '), shell.indexOf('const explore = '));
  assert.match(action, /el\('a', \{ class: 'vn-music', href: MUSIC/);
  assert.match(action, /document\.getElementById\('play'\)\?\.focus\(\)/);
  assert.doesNotMatch(action, /\.(play|click)\(/);
  for (const { key } of AGES) {
    assert.equal(viewLink('https://malign.io/music.html', key), 'https://malign.io/music.html#view-' + key);
  }
});

test('the game site’s community pages: the same view switch, with no script, kids and teens sent to their own talk corners', () => {
  for (const f of ['public/forum.html', 'public/wiki.html', 'public/community.html', 'public/patrons.html', 'public/patron-law.html']) {
    const html = read(f);
    if (f === 'public/forum.html' || f === 'public/wiki.html') {
      assert.match(html, /<nav class="views demo-views"/, f);
      assert.match(html, /<button [^>]*popovertarget="reading-views"/, f);
      assert.match(html, /id="reading-views" popover="auto"/, f);
    } else assert.match(html, /<details class="views">/, f);
    assert.match(html, /href="views\.css"/, f);
  }
  const forum = read('public/forum.html');
  assert.match(forum, /<a class="views-age" href="https:\/\/malign\.me\/kids-talk\.html">/);
  assert.match(forum, /<a class="views-age" href="https:\/\/malign\.tech\/teens-talk\.html">/);
});

test('a trail of crumbs on pages under another, and pages in a row turn with the arrow keys or a swipe', () => {
  const js = read('crossroads/shell.js');
  assert.match(js, /el\('nav', \{ class: 'vn-crumbs', 'aria-label': 'You are here' \}/);
  assert.match(js, /\[\['🌱 Pip’s garden', 'https:\/\/malign\.tech\/garden\/'\], \['💬 Talk corner', ''\]\]/, 'the kids’ trail stays in the garden');
  assert.match(js, /e\.key === 'ArrowLeft'/);
  assert.match(read('crossroads/muse-gaia.html'), /href="https:\/\/malign\.io\/#adults-earth"/);
  assert.match(read('public/patron-earth.html'), /href="https:\/\/malign\.me\/makers\/muse-gaia\.html"/, 'and back again');
});

test('the patrons turn like a book and show their trail; the books get the view switch; the map’s drawer follows the island', () => {
  const law = read('public/patron-law.html');
  assert.match(law, /<nav class="p-crumbs" aria-label="You are here">/);
  assert.match(law, /<script type="module" src="turn\.js"><\/script>/);
  assert.doesNotMatch(read('public/turn.js'), /fetch\(|localStorage|sessionStorage|cookie/, 'it keeps nothing and sends nothing');
  const books = read('public/books.html');
  assert.match(books, /<a class="views-age" href="https:\/\/malign\.me\/pip-books\.html">/);
  assert.match(books, /<a class="views-age" href="https:\/\/malign\.tech">/);
  assert.match(read('crossroads/shell.js'), /addEventListener\('hashchange', showView\)/);
});

test('Back goes one step up the trail, and the keyboard’s first stop skips both bars', () => {
  const js = read('crossroads/shell.js');
  assert.match(js, /const up = trail\.length > 1 \? trail\[trail\.length - 2\] : null;/);
  assert.match(js, /el\('a', \{ class: 'vn-skip', href: `#\$\{main\.id\}` \}, \['Skip to the page'\]\)/);
  assert.match(read('crossroads/shell.css'), /\.vn-skip:focus \{ transform: none;/);
});

test('the host and page outrank any fragment, and shared views change only the suggested path', () => {
  const plain = { contains: () => false };
  for (const [view, domain] of [['kids', 'malign.me'], ['teens', 'malign.tech']]) {
    for (const host of [domain, 'www.' + domain, 'shop.' + domain]) {
      const own = siteView(host, plain);
      assert.equal(own, view);
      for (const hash of ['', '#adults', '#seniors-shop', '#view-adults', '#landed-2-seniors', '#view-kids', '#view-teens']) {
        assert.equal(viewFor(own, '/', hash), view);
      }
    }
    const map = viewLink('https://malign.io/map.html', view);
    assert.equal(map, 'https://malign.io/map.html#' + view);
    const journey = viewLink('https://malign.io/roadmap.html', view);
    assert.equal(journey, 'https://malign.io/roadmap.html#view-' + view);
    assert.equal(viewFor('', '/map.html', new URL(map).hash), view);
    assert.equal(viewFor('', '/roadmap.html', new URL(journey).hash), view);
    assert.equal(viewFor('', '/music.html', '#landed-1-' + view), view);
    assert.equal(viewLink('https://malign.shop/', view), 'https://shop.' + domain);
    assert.equal(viewLink('https://malign.io/community.html', view), MATCH.community[view][0]);
    assert.equal(viewLink('https://malign.io/roadmap.html#next-title', view), 'https://malign.io/roadmap.html#next-title');
    assert.equal(viewLink('https://malign.io/#adults-shop', view), 'https://malign.io/#adults-shop');
    assert.equal(viewLink('https://other.invalid/', view), 'https://other.invalid/');
  }
  assert.equal(siteView('othermalign.me', plain), '');
  assert.equal(viewFor('', '/map.html', '#adults-unknown'), '');
  assert.equal(viewFor('', '/roadmap.html', '#kids'), '');
  assert.equal(topicFor('/map.html', false), 'map');
  assert.equal(topicFor('/roadmap.html', false), 'home');
  assert.equal(topicFor('/pip-books.html', false), 'books');
  assert.equal(topicFor('/teens-talk.html', false), 'talk');
  assert.equal(topicFor('/community.html', true), 'community');
  assert.equal(topicFor('/', true), 'shop');
});

test('direct, shared and new-tab journeys use safe links even before scripts load', () => {
  for (const page of ['kids', 'teens', 'kids-talk', 'teens-talk', 'pip-books', 'community']) {
    const html = read('playground/' + page + '.html');
    assert.doesNotMatch(html, /gameoflife\.digital|https:\/\/malign\.shop|#donate|github\.com/, page);
    const domain = page.startsWith('teens') ? 'tech' : 'me';
    assert.ok(html.includes('href="https://shop.malign.' + domain + '"'), page);
  }
  for (const page of ['map.html', 'community.html', 'roadmap.html', 'journey.js', 'community.js', 'navigation.js']) {
    assert.doesNotMatch(read('crossroads/' + page), /gameoflife\.digital|#donate/, page);
  }
  const map = read('crossroads/map.html');
  for (const target of ['#adults', '#adults-books', '#adults-community', '#adults-shop']) {
    assert.ok(map.includes('href="./' + target + '"'), target);
  }
  assert.match(read('crossroads/shell.js'), /addEventListener\('pageshow', showView\)/);
});

test('shared views keep each return path, including the catalogue and patron destinations through Mars', () => {
  for (const [view, host] of [['kids', 'malign.me'], ['teens', 'malign.tech']]) {
    assert.equal(returnStop(view)[1], view === 'kids' ? 'https://malign.tech/garden/' : 'https://' + host);
    assert.equal(viewLink('https://malign.io/community.html', view), 'https://' + host + '/community.html');
    assert.equal(viewLink('https://malign.io/music.html', view), 'https://malign.io/music.html#view-' + view);
  }
  assert.equal(viewFor('', '/roadmap.html', '#kids-title'), 'kids');
  for (const hash of ['#teens', '#view-teens', '#landed-2-teens']) assert.equal(viewFor('', '/', hash), 'teens');
  assert.match(read('crossroads/crossroads.js'), /\['#adults', 'the adults path on Mars'\] : \['#youngadults', /);
  assert.equal(returnStop('adults')[1], 'https://malign.io/#adults');
  assert.equal(viewLink('https://malign.shop/', 'adults'), 'https://malign.io/#adults-shop');
  for (const topic of ['music', 'earth']) assert.equal(viewLink('https://malign.io/#adults-' + topic, 'adults'), 'https://malign.io/#adults-' + topic);
  assert.equal(returnStop('https://other.invalid/')[1], 'https://malign.io/');
  assert.equal(viewLink('https://other.invalid/#adults-music', 'adults'), 'https://other.invalid/#adults-music');
  const mars = read('crossroads/crossroads.js'), map = read('crossroads/map.html');
  for (const route of ['shop', 'books', 'community', 'talk', 'guide']) {
    for (const age of ['youngadults', 'adults']) assert.ok(map.includes('./#' + age + '-' + route), age + ' ' + route);
  }
  for (const visit of ['shop.gameoflife.digital', 'gameoflife.digital/books.html', 'gameoflife.digital/forum.html#adults', 'gameoflife.digital/wiki.html']) {
    assert.ok(mars.includes("grownUps('https://" + visit + "'"), visit);
  }
});

test('young adults keep their own view, their rooftop and the grown-ups’ topics, and never a kids’ page', () => {
  for (const hash of ['#youngadults', '#youngadults-shop', '#view-youngadults', '#landed-2-youngadults']) assert.equal(viewFor('', '/', hash), 'youngadults', hash);
  assert.equal(viewFor('', '/rooftop.html', ''), 'youngadults');
  assert.equal(marsTopic('#youngadults-books'), 'books');
  assert.equal(returnStop('youngadults')[1], 'https://malign.io/#youngadults');
  assert.equal(viewLink('https://malign.io/music.html', 'youngadults'), 'https://malign.io/music.html#view-youngadults');
  assert.equal(viewLink('https://malign.shop/', 'youngadults'), 'https://malign.io/#youngadults-shop');
  // The young sites are for children: their pages never link to the rooftop by themselves.
  for (const page of ['kids', 'teens', 'kids-talk', 'teens-talk', 'ideas', 'shop', 'community']) assert.doesNotMatch(read('playground/' + page + '.html'), /rooftop/, page);
});

test('the rooftop keeps to games, first times, books and people: no coins, no storage, and help when it is too heavy', () => {
  const page = read('crossroads/rooftop.html');
  assert.doesNotMatch(page, /\b(?:wallet|crypto|coins?|token|NFT|DUKT|dukát|Senate|price)\b/i);
  assert.equal((page.match(/<details name="first">/g) || []).length, 6);
  assert.match(page, /Call 112 or your local emergency number/);
  assert.match(page, /The big game asks for your birth year first/);
  assert.match(page, /href="https:\/\/malign\.me\/pip-books\.html#age-18" rel="noreferrer"/);
});

test('an old seniors address opens the same page for adults, and Bigger and slower travels as a setting', () => {
  for (const hash of ['#seniors', '#seniors-shop', '#view-seniors', '#landed-2-seniors']) assert.equal(viewFor('', '/', hash), 'adults', hash);
  assert.equal(viewFor('', '/map.html', '#seniors'), 'adults');
  assert.equal(viewFor('', '/music.html', '#view-seniors'), 'adults');
  assert.equal(marsTopic('#seniors-books'), 'books');
  assert.equal(viewLink('https://malign.io/music.html', 'seniors'), 'https://malign.io/music.html', 'no page offers the old view again');
  for (const [from, to] of [
    ['https://malign.io/map.html#adults', 'https://malign.io/map.html?slow=1#adults'],
    ['https://gameoflife.digital/#games', 'https://gameoflife.digital/?slow=1#games'],
    ['https://shop.gameoflife.digital', 'https://shop.gameoflife.digital/?slow=1'],
  ]) assert.equal(largerLink(from), to);
  for (const other of ['https://malign.me', 'https://shop.malign.tech/', 'https://malign.shop/', 'https://gameoflife.digital.example/', 'http://malign.io/']) assert.equal(largerLink(other), other);
});

test('one visible Pip announcement per entrance and useful local options on the youth community page', () => {
  for (const page of ['crossroads/index.html', 'playground/kids.html', 'playground/teens.html', 'playground/shop.html', 'playground/ideas.html', 'playground/community.html', 'shop-adults/catalogue.html']) {
    assert.equal(read(page).split('Pip the Bot is here to help.').length, 2, page);
  }
  const community = read('playground/community.html');
  assert.doesNotMatch(community, /guardian|forum|wiki|gameoflife\.digital|<input|<form|<textarea/);
  for (const view of ['kids', 'teens']) {
    assert.ok(community.includes(MATCH.talk[view][0]));
    assert.ok(community.includes(MATCH.shop[view][0]));
  }
});

test('the script-free crossroads starts with youth links and a closed adult disclosure', () => {
  const block = read('crossroads/index.html').split('<noscript>')[1].split('</noscript>')[0];
  const [first, more] = block.split('<details>');
  assert.ok(first.includes('https://malign.tech/garden/') && first.includes('https://malign.tech'));
  assert.doesNotMatch(first, /gameoflife\.digital/);
  assert.match(more, /<summary>[^<]+18\+[^<]*<\/summary>/);
  assert.doesNotMatch(more.split('</details>')[1], /gameoflife\.digital/);
});

test('Pip is coming to each age group and the youth answers work without a chat service', async () => {
  const { pipTopic } = await import('../public/pip-chat.js');
  // The entrances greet with Pip's help; the game and the sites' opening keep the announcement.
  for (const page of ['crossroads/index.html', 'playground/kids.html', 'playground/teens.html',
    'playground/shop.html', 'playground/ideas.html', 'shop-adults/catalogue.html']) {
    assert.ok(read(page).includes('Pip the Bot is here to help.'), page);
  }
  for (const page of ['public/app.js', 'crossroads/shell.js', 'playground/shell.js']) {
    assert.ok(read(page).includes('Pip the Bot is coming.'), page);
  }
  for (const age of ['kids', 'teens']) {
    const page = read('playground/' + age + '-talk.html');
    assert.ok(page.includes('<summary>' + pipTopic('name').question + '</summary><p>' + 'I’m Pip the Bot, an AI from Mars. I’ve just landed on Earth!</p>'));
    assert.doesNotMatch(page, /<form|<input|<textarea|\/api\/pip|openai|firebase|gameoflife\.digital/i);
  }
});

test('Mars keeps the chosen topic across adult views and offers age-appropriate alternatives', () => {
  const youth = {
    books: ['https://malign.me/pip-books.html', 'https://malign.tech'],
    shop: ['https://shop.malign.me', 'https://shop.malign.tech'],
    talk: ['https://malign.me/kids-talk.html', 'https://malign.tech/teens-talk.html'],
    community: ['https://malign.me/community.html', 'https://malign.tech/community.html'],
    guide: ['https://malign.io/map.html#kids', 'https://malign.io/map.html#teens'],
    music: ['https://malign.io/music.html#view-kids', 'https://malign.io/music.html#view-teens'],
    earth: ['https://malign.me/makers/muse-gaia.html#view-kids', 'https://malign.me/makers/muse-gaia.html#view-teens'],
  };
  assert.equal(marsTopic('#books'), 'books');
  assert.equal(viewFor('', '/', '#books'), '');
  for (const [topic, [kids, teens]] of Object.entries(youth)) {
    for (const age of ['adults', 'seniors']) {
      const matched = MATCH[marsTopic('#' + age + '-' + topic)];
      assert.equal(matched.kids[0], kids);
      assert.equal(matched.teens[0], teens);
      assert.equal(matched.adults[0], 'https://malign.io/#adults-' + topic);
    }
  }
  for (const hash of ['', '#adults', '#view-seniors', '#kids-shop', '#teens-guide', '#adults-map',
    '#seniors-constructor', '#adults-__proto__', '#adults-talk?to=elsewhere', '#seniors-shop/more']) {
    assert.equal(marsTopic(hash), '', hash);
  }
});

test('Raven stays on the native youth edition and only the catalogue supplies an adult project map', () => {
  for (const age of ['', 'adults', 'seniors', 'constructor', 'kids', 'teens']) {
    for (const base of ['malign.me', 'malign.tech']) {
      assert.equal(ravenMap(base,age),'https://raven.' + base + '/');
      assert.equal(ravenMap('www.' + base,age),'https://raven.' + base + '/');
      assert.equal(ravenMap('shop.' + base,age),'https://raven.' + base + '/#ideas');
    }
    const youth = age === 'kids' ? 'me' : age === 'teens' ? 'tech' : '';
    assert.equal(ravenMap('malign.io',age),'https://raven.malign.' + (youth || 'io') + '/');
    assert.equal(ravenMap('malign.shop',age),'https://raven.malign.' + (youth || 'shop') + '/');
    assert.equal(ravenMap('unknown.example',age),'https://raven.malign.' + (youth || 'io') + '/');
  }
  assert.ok(read('shop-adults/catalogue.html').includes('href="https://raven.gameoflife.digital/"'));
  assert.ok(read('shop-adults/catalogue.js').includes("'crypto.gameoflife.digital'"));
  assert.match(read('playground/shell.js'),/const raven = bookshop \? null/);
});

test('Raven departures use the selected public edition and leave real section anchors alone', () => {
  for (const zone of ['io', 'me', 'tech', 'shop']) {
    const base = 'https://raven.malign.' + zone;
    for (const [path, title] of [['/#ideas', 'Raven map'], ['/author.html#listen', 'About the author'], ['/roadmap.html#stage-03', 'Roadmap']]) {
      const url = new URL(path, base), original = url.href;
      assert.equal(ravenFlight(url), title);
      assert.equal(url.href, original);
    }
  }
  for (const url of ['http://raven.malign.io/', 'https://raven.malign.io.example/', 'https://raven.malign.me:1234/',
    'https://visitor@raven.malign.tech/', 'https://raven.malign.io/?view=kids', 'https://raven.malign.shop/unknown.html',
    'https://raven.gameoflife.digital/']) assert.equal(ravenFlight(new URL(url)), '');
});
