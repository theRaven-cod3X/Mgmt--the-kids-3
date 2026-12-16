// One look for every site: the game's top bar, wave and bottom bar (shell.css, shell.js) on each of Pip's pages,
// the same file in both folders, in the game's own colours, and never a way from a kids' page to the adults' game.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const PAGES = ['crossroads/index.html', 'crossroads/roadmap.html', 'crossroads/map.html', 'crossroads/community.html', 'playground/kids.html', 'playground/teens.html', 'playground/shop.html', 'playground/community.html'];

test('every page of Pip’s sites wears the game’s shell, and both folders hold the same shell', () => {
  for (const f of ['shell.css', 'shell.js', 'ring.svg']) assert.equal(read(`crossroads/${f}`), read(`playground/${f}`), f);
  for (const page of PAGES) {
    const html = read(page);
    assert.match(html, /<link rel="stylesheet" href="shell\.css">/, page);
    assert.match(html, /<script type="module" src="shell\.js"><\/script>/, page);
    assert.ok(html.indexOf('shell.js') < html.lastIndexOf('<script type="module"'), `${page}: the shell is built before the page's own script runs`);
  }
});

test('the shell uses the game’s colours and name, and leads only to Pip’s own places', () => {
  const css = read('playground/shell.css'), js = read('playground/shell.js'), game = read('public/styles.css');
  for (const hex of ['#FBF6EA', '#1E2A44', '#1F5FA8', '#E39B1C', '#0F1B3D', '#17254D']) { assert.ok(css.includes(hex), hex); assert.ok(game.includes(hex), `${hex} is the game's`); }
  assert.match(js, /Violent Night/);
  assert.doesNotMatch(js, /gameoflife\.digital/, 'no link to the adults’ game from the shell');
  assert.doesNotMatch(js, /fetch\(|localStorage|sessionStorage|cookie/, 'the shell keeps nothing and sends nothing');
  assert.match(read('playground/playground.css'), /--paper: #FBF6EA; --ink: #1E2A44/);
});

test('the garden and the workshop speak the game’s words', () => {
  for (const f of ['playground/kids.html', 'playground/teens.html']) assert.match(read(f), />Wake it up<\/button>/, f);
});

test('who’s flying? four ages on every site; adults and seniors only ever through Mars', () => {
  const js = read('playground/shell.js');
  const ages = [...js.matchAll(/\{ key: '(\w+)', icon: '[^']+', name: '(\w+)', who: '[^']+', to: '([^']+)' \}/g)].map((m) => [m[1], m[3]]);
  assert.deepEqual(ages, [['kids', 'https://malign.me'], ['teens', 'https://malign.tech'], ['adults', 'https://malign.io/#adults'], ['seniors', 'https://malign.io/#seniors']]);
  assert.match(js, /const locked = young && \(a\.key === 'adults' \|\| a\.key === 'seniors'\)/, 'a padlock on a kids’ or teens’ page');
  // Mars only lights the path: nothing flies, and nothing opens, until someone taps it.
  const mars = read('crossroads/crossroads.js'), wait = mars.slice(mars.indexOf('function waitOn'), mars.indexOf("addEventListener('hashchange', waitOn)"));
  assert.ok(wait.length > 0); assert.doesNotMatch(wait, /fly\(|location\.assign|\.click\(\)/);
});

test('the opening, the flight and the credits keep nothing, and calm mode skips the motion', () => {
  const js = read('playground/shell.js'), css = read('playground/shell.css');
  assert.match(js, /if \(!calm\) \{/, 'no opening card when less motion is asked for');
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{ \.vn-intro, \.vn-warp \{ display: none; \}/);
  assert.match(js, /RTPP presents/); assert.match(js, /John Conway, 1970/);
  const roll = js.slice(js.indexOf('const ROLL'), js.indexOf('let credits'));
  assert.doesNotMatch(roll, /https?:|gameoflife/, 'the credits link nowhere');
});

test('Pip’s map: one island for each age, and the kids’ and teens’ islands lead only to their own places', () => {
  const html = read('crossroads/map.html');
  for (const id of ['everyone', 'kids', 'teens', 'adults', 'seniors']) assert.match(html, new RegExp(`<section class="m-island" id="${id}"`), id);
  for (const id of ['kids', 'teens']) {
    const island = html.slice(html.indexOf(`id="${id}"`), html.indexOf('</section>', html.indexOf(`id="${id}"`)));
    assert.doesNotMatch(island, /gameoflife\.digital|github/, id);
  }
  assert.match(read('playground/shell.js'), /'https:\/\/malign\.io\/map\.html', '🗺️', 'Map'/);
});

test('the game’s menu has the same four ages: kids and teens to their sites, seniors is Bigger and slower', () => {
  const app = read('public/app.js');
  assert.match(app, /el\('a', \{ class: 'nav-age', href: SITES\.kids \}/);
  assert.match(app, /el\('a', \{ class: 'nav-age', href: SITES\.teens \}/);
  assert.match(app, /'aria-pressed': String\(slowNow\), onclick: \(\) => setAge\(true\)/);
});

test('the shell: a stop for the heroes, muses and music, a landing that says where Pip came from, and a scene after the credits', () => {
  const js = read('crossroads/shell.js');
  assert.equal(js, read('playground/shell.js'), 'one shell, copied as it is');
  assert.match(js, /const SHORT = \{ '⭐': 'Heroes', '✨': 'Muses', '🎵': 'Music' \}/);
  assert.match(js, /: `landed-\$\{Math\.max\(0, FROM\.indexOf\(where\[2\]\)\)\}/, 'a flight carries only the picture of where it started, and the view, in the address');
  assert.match(js, /const flight = \/\^#landed\(\?:-\(\\d\+\)\)\?\(\?:-\(\?:kids\|teens\|adults\|seniors\)\)\?\$\//, 'the plain #landed still lands');
  assert.match(js, /After the credits/);
  assert.doesNotMatch(js, /sessionStorage|localStorage|document\.cookie/, 'nothing is kept');
});

test('the view drawer: the four ages at the bottom of every page, each leading to the matching page, grown-ups only through Mars', () => {
  const js = read('crossroads/shell.js');
  assert.match(js, /class: 'vn-view-open'/);
  assert.match(js, /const hud = el\('footer', \{ class: 'vn-hud' \}, home \? \[places, viewButton, creditsButton\]/);
  // Lovable's drawer (16 Dec 2026): a modal sheet over the page, the page behind inert, Tab kept inside, the padlock explained
  assert.match(js, /role: 'dialog', 'aria-modal': 'true'/);
  assert.match(js, /n\.inert = open/);
  assert.match(js, /e\.key !== 'Tab'/);
  assert.match(js, /Grown-ups go through Mars first\./);
  assert.match(js, /document\.body\.append\(hud, scrim\)/);
  const match = js.slice(js.indexOf('const MATCH'), js.indexOf('const dest'));
  for (const topic of ['talk', 'shop', 'map', 'home']) assert.match(match, new RegExp(`${topic}: \\{ kids:`), topic);
  for (const m of match.matchAll(/(adults|seniors): \['([^']+)'/g)) assert.match(m[2], /^https:\/\/malign\.io\//, `${m[1]} goes through Mars or stays on malign.io`);
  const mars = read('crossroads/crossroads.js');
  assert.match(mars, /export const AIMS = \{/);
  assert.match(mars, /Pip waits on the path for \$\{PATHS\[i\]\.name\.toLowerCase\(\)\}\$\{matched/, 'Pip only waits: a grown-up taps the path');
});

test('the game site’s community pages: the same view switch, with no script, kids and teens sent to their own talk corners', () => {
  for (const f of ['public/forum.html', 'public/wiki.html', 'public/community.html', 'public/patrons.html', 'public/patron-law.html']) {
    const html = read(f);
    assert.match(html, /<details class="views">/, f);
    assert.match(html, /href="views\.css"/, f);
  }
  const forum = read('public/forum.html');
  assert.match(forum, /<a class="views-age" href="https:\/\/malign\.me\/kids-talk\.html">/);
  assert.match(forum, /<a class="views-age" href="https:\/\/malign\.tech\/teens-talk\.html">/);
});

test('a trail of crumbs on pages under another, and pages in a row turn with the arrow keys or a swipe', () => {
  const js = read('crossroads/shell.js');
  assert.match(js, /el\('nav', \{ class: 'vn-crumbs', 'aria-label': 'You are here' \}/);
  assert.match(js, /\[\['🌱 Pip’s garden', 'https:\/\/malign\.me'\], \['💬 Talk corner', ''\]\]/, 'the kids’ trail stays in the garden');
  assert.match(js, /e\.key === 'ArrowLeft'/);
  assert.match(read('crossroads/muse-gaia.html'), /href="https:\/\/gameoflife\.digital\/patron-earth\.html"/);
  assert.match(read('public/patron-earth.html'), /href="https:\/\/malign\.io\/muse-gaia\.html"/, 'and back again');
});

test('the patrons turn like a book and show their trail; the books get the view switch; the map’s drawer follows the island', () => {
  const law = read('public/patron-law.html');
  assert.match(law, /<nav class="p-crumbs" aria-label="You are here">/);
  assert.match(law, /<script type="module" src="turn\.js"><\/script>/);
  assert.doesNotMatch(read('public/turn.js'), /fetch\(|localStorage|sessionStorage|cookie/, 'it keeps nothing and sends nothing');
  const books = read('public/books.html');
  assert.match(books, /<a class="views-age" href="https:\/\/shop\.malign\.me">/);
  assert.match(read('crossroads/shell.js'), /if \(topic === 'map'\) \{/);
});

test('Back goes one step up the trail, and the keyboard’s first stop skips both bars', () => {
  const js = read('crossroads/shell.js');
  assert.match(js, /const up = trail\.length > 1 \? trail\[trail\.length - 2\] : null;/);
  assert.match(js, /el\('a', \{ class: 'vn-skip', href: `#\$\{main\.id\}` \}, \['Skip to the page'\]\)/);
  assert.match(read('crossroads/shell.css'), /\.vn-skip:focus \{ transform: none;/);
});

test('the view is carried across sites in the address only, and a carried kids’ or teens’ view locks the grown-ups’ doors', () => {
  const js = read('crossroads/shell.js');
  assert.match(js, /const carried = \/\^#\(\?:landed\(\?:-\\d\+\)\?-\|view-\)\(kids\|teens\|adults\|seniors\)\$\/\.exec\(location\.hash\);/);
  assert.match(js, /const age = native \|\| \(carried \? carried\[1\] : island \? island\[1\] : ''\);/);
  assert.match(js, /const young = age === 'kids' \|\| age === 'teens';/, 'a carried young view is young: Adults and Seniors wear the padlock');
  assert.match(js, /'https:\/\/malign\.shop': 'https:\/\/shop\.malign\.me', 'https:\/\/malign\.io\/community\.html': 'https:\/\/malign\.me\/kids-talk\.html'/);
  assert.match(js, /history\.replaceState\(history\.state, '', location\.pathname \+ location\.search\)/, 'read once and taken off the address');
});

test('the garden and the workshop lead to the map and the journey, in their own view, and the map leads back', () => {
  const js = read('crossroads/shell.js');
  assert.match(js, /\[`https:\/\/malign\.io\/map\.html#\$\{native\}`, '🗺️', 'Map'\]/);
  assert.match(js, /\[`https:\/\/malign\.io\/roadmap\.html#view-\$\{native\}`, '🧭', 'Journey'\]/);
  const map = read('crossroads/map.html');
  for (const back of ['https://malign.me', 'https://malign.tech']) assert.match(map, new RegExp(`href="${back.replace(/\./g, '\\.')}"`), back);
});
