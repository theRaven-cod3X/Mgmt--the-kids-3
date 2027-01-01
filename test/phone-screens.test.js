// On a phone everything that opens is the next screen of the phone, on every one of Pip's sites, and it leaves the way
// it came. The grown-ups' pages keep one bar of places at the bottom.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { leave } from '../public/screens.js';

// Only ids of elements are taken; there is no page here.
Object.assign(globalThis, { HTMLElement: globalThis.HTMLElement ?? class {} });
const read = (/** @type {string} */ file) => readFileSync(new URL('../' + file, import.meta.url), 'utf8');

test('the three sites take a screen away with the same code', () => {
  for (const site of ['crossroads', 'playground']) assert.equal(read(site + '/screens.js'), read('public/screens.js'), site);
  assert.ok(read('deploy/vps-setup.sh').includes('screens.js'), 'the server hands it out');
});

test('a screen goes at once when nothing moves, and after its slide when something does', async () => {
  const screen = (/** @type {{ finished: Promise<unknown> }[]} */ running) => {
    const node = { isConnected: true, inert: false, gone: 0, getAnimations: () => running, querySelectorAll: () => [], removeAttribute() {}, remove() { node.gone++; } };
    return node;
  };
  const still = screen([]);
  leave(/** @type {any} */ (still));
  assert.equal(still.gone, 1);
  let done = () => {};
  const moving = screen([{ finished: new Promise(resolve => { done = () => resolve(null); }) }]);
  leave(/** @type {any} */ (moving));
  assert.equal(moving.gone, 0);
  assert.equal(moving.inert, true, 'a screen on its way out takes no taps');
  done();
  await new Promise(resolve => setTimeout(resolve));
  assert.equal(moving.gone, 1);
});

test('every slide stays under a quarter of a second and out of calm, slow and reduced motion', () => {
  for (const file of ['public/screens.css', 'public/pip-help.css', 'crossroads/shell.css']) {
    const css = read(file);
    const slides = [...css.matchAll(/transition: translate \.(\d+)s/g)];
    assert.ok(slides.length, file);
    for (const [, part] of slides) assert.ok(Number('.' + part) < .25, file);
    assert.match(css, /@starting-style/);
    assert.match(css, /prefers-reduced-motion: no-preference/);
  }
  assert.match(read('public/screens.css'), /:root:not\(\.calm, \.slow\) dialog/);
  assert.match(read('crossroads/shell.css'), /body\.has-shell:not\(\.vn-larger\)/);
});

test('every grown-ups’ page carries the same places, pinned to the bottom of a phone', () => {
  for (const page of ['dao', 'office', 'books', 'support', 'community', 'codes', 'project-guides', 'forum', 'wiki', 'patrons', 'patron-music', 'senate', 'senator-law']) {
    assert.match(read(`public/${page}.html`), /<nav class="pip-sites /, page);
  }
  for (const sheet of ['public/views.css', 'public/dao.css', 'raven/common/raven.css']) {
    assert.match(read(sheet), /body nav\.pip-sites \{\s*position: fixed;/, sheet);
  }
});

test('a letter names its direction for the next page and leaves no trace in the address', () => {
  const code = read('public/turn.js');
  assert.match(code, /to\.hash = link\.classList\.contains\('p-next'\) \? 'next' : 'previous'/);
  assert.match(code, /history\.replaceState\(null, '', location\.pathname \+ location\.search\)/);
  assert.doesNotMatch(code, /Storage|cookie/);
});

test('the round letters come with every page that asks for them', () => {
  for (const file of ['public/styles.css', 'public/project-guides.css', 'public/chamber.css', 'crossroads/shell.css', 'playground/shell.css']) {
    const css = read(file);
    for (const face of ['Fredoka', 'Nunito']) assert.match(css, new RegExp(`@font-face\\s*\\{[^}]*font-family: ?['"]?${face}`), file + ' ' + face);
  }
});

test('a whole screen has no cut corners, and a question and Pip’s help take the colours of their place', () => {
  assert.match(read('public/screens.css'), /clip-path: none;/);
  for (const sheet of ['crossroads/shell.css', 'playground/shell.css', 'public/lands.css']) {
    assert.match(read(sheet), /\.pip-help-dialog\.pip-help-dialog, [^{]+dialog#new-circle \{[^}]*background: var\(--pl-ground\); color: var\(--pl-word\)/, sheet);
  }
});

test('on a phone the languages and the four ages are screens, each with a way to close it', () => {
  assert.match(read('public/app.js'), /reopenLanguages\(event, false\)/);
  assert.match(read('public/views.css'), /\.views-panel:is\(\.views-panel, #ages\) \{\s*position: fixed; z-index: 60; inset: 0;/);
  for (const page of ['forum', 'wiki']) assert.match(read(`public/${page}.html`), /class="views-close" popovertarget="reading-views" popovertargetaction="hide" aria-label="Close"/, page);
});

test('every bottom bar on a phone has five stops, and the stop left out is in the menu', () => {
  const css = read('public/views.css');
  assert.match(css, /grid-template-columns: repeat\(5, minmax\(0, 1fr\)\)/);
  assert.match(css, /@supports selector\(:popover-open\) \{ body nav\.pip-sites > a\.pip-wide \{ display: none; \} \}/);
  for (const page of ['public/dao.html', 'public/forum.html', 'public/senate.html', 'raven/adults/index.html', 'raven/garden/index.html', 'raven/workshop/index.html']) {
    const nav = read(page).match(/<nav class="pip-sites [\s\S]*?<\/nav>/)?.[0] || '';
    const [bar, menu] = [nav.slice(0, nav.indexOf('<button')), nav.slice(nav.indexOf('<button'))];
    const stops = [...bar.matchAll(/<a href="([^"]+)"( class="pip-wide")?/g)];
    assert.equal(stops.length, 5, page);
    const wide = stops.filter(stop => stop[2]);
    assert.equal(wide.length, 1, page);
    assert.ok(menu.includes(`href="${wide[0][1]}"`), page + ' keeps ' + wide[0][1] + ' in the menu');
  }
});

test('the small games wear the colours of the place they open in', () => {
  const css = read('playground/youth-arcade.css');
  assert.match(css, /\.youth-game \{[^}]*background: var\(--pl-ground\)/);
  assert.match(css, /\.kids :is\(\.youth-game, \.yg-card\)/);
  assert.doesNotMatch(css, /border-radius: (?!0|var\(--pl-round, 0\))/);
});

test('one page melts into the next in under a quarter of a second, never with reduced motion or behind a flight', () => {
  for (const sheet of ['crossroads/shell.css', 'playground/shell.css', 'public/lands.css']) {
    const css = read(sheet), from = css.indexOf('@media screen and (prefers-reduced-motion: no-preference) {\n  @view-transition { navigation: auto; }');
    assert.ok(from > 0, sheet);
    assert.equal(css.split('@view-transition').length, 2, sheet + ' asks for it once, inside that rule');
    const block = css.slice(from, css.indexOf('\n}', from));
    for (const [, seconds] of block.matchAll(/animation-duration: (\.\d+)s/g)) assert.ok(Number(seconds) < .25, sheet);
    assert.match(block, /:root:is\(\.slow, \.calm, \.large\) \{ view-transition-name: none; \}/, sheet + ' holds nothing in Bigger and slower');
    for (const line of block.split('\n').filter(l => l.includes('view-transition-name: pip-'))) assert.match(line, /:not\(\.vn-warping, \.vn-arriving/, sheet);
  }
  for (const script of ['public/boot.js', 'crossroads/shell.js', 'playground/shell.js']) {
    assert.match(read(script), /'pageswap'[\s\S]{0,300}get\('slow'\) === '1'\)\) event\.viewTransition\?\.skipTransition\(\)/, script + ' keeps Bigger and slower still');
  }
  // A Christmas sheet still loading at the first picture would call the change off, so it is put on after it.
  assert.match(read('crossroads/shell.js'), /rel: 'preload', as: 'style', href: new URL\('christmas\.css'/);
});
