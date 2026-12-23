// The page behind an address that leads nowhere (not-found/, scripts/not-found.mjs). That real Caddy answers with it and
// status 404 on every site is checked in test/domain-routes.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync, readdirSync } from 'node:fs';
import { FLAG_NAMES } from '../public/flags.js';
import { pages } from '../scripts/not-found.mjs';

const dir = new URL('../not-found/', import.meta.url);
const read = (/** @type {string} */ name) => readFileSync(new URL(name, dir), 'utf8');
const script = read('not-found.js');

/** Runs the page's script as a browser would, with only what it may use.
 * @param {{ path?: string, site?: string, kept?: Record<string, string>, languages?: string[], date?: string, dark?: boolean, search?: string }} visit */
function visit({ path = '/nope', site = 'shell', kept = {}, languages = ['en-GB'], date = '2026-07-01T12:00:00', dark = true, search = '' } = {}) {
  /** @type {Set<string>} */
  const classes = new Set(['lost', 'vn-night']), attributes = new Set();
  /** @type {Set<string>} */
  const rootClasses = new Set();
  /** @type {string[]} */
  const sheets = [];
  const parts = /** @type {Record<string, { textContent: string, href: string, setAttribute: (name: string, value: string) => void }>} */ ({});
  for (const name of ['h1', '.lost-says', '.go-on']) parts[name] = { textContent: '', href: '/', setAttribute(_, value) { this.href = value; } };
  const root = { lang: 'en', dir: '', dataset: /** @type {Record<string, string>} */ ({}), classList: { add: (/** @type {string} */ c) => rootClasses.add(c) },
    toggleAttribute: (/** @type {string} */ name, /** @type {boolean} */ on) => { if (on) attributes.add(name); } };
  const now = new Date(date);
  vm.runInNewContext(script, {
    document: { title: '', documentElement: root, querySelector: (/** @type {string} */ s) => parts[s], createElement: () => ({}), head: { append: (/** @type {{ href: string }} */ s) => sheets.push(s.href) },
      body: { dataset: { site }, classList: { toggle: (/** @type {string} */ c, /** @type {boolean} */ on) => { if (on) classes.add(c); else classes.delete(c); } } } },
    localStorage: { getItem: (/** @type {string} */ k) => kept[k] ?? null }, navigator: { languages, language: languages[0] },
    location: { pathname: path, search }, URLSearchParams, Date: function () { return now; }, matchMedia: () => ({ matches: dark }),
  });
  return { root, classes, rootClasses, attributes, sheets, title: parts.h1.textContent, says: parts['.lost-says'].textContent, go: parts['.go-on'].textContent, home: parts['.go-on'].href };
}

test('the pages are the ones scripts/not-found.mjs writes, and each leads only to its own home', () => {
  const written = pages();
  assert.deepEqual(readdirSync(dir).filter((f) => f.endsWith('.html')).sort(), Object.keys(written).sort());
  for (const [name, html] of Object.entries(written)) {
    assert.equal(read(name), html, name + ': run node scripts/not-found.mjs');
    assert.deepEqual([...html.matchAll(/<a [^>]*href="([^"]*)"/g)].map((m) => m[1]), ['/'], name);
    // The address may be /a/b/c, so nothing on the page may be relative, and nothing comes from another site.
    for (const [, to] of html.matchAll(/(?:href|src)="([^"]*)"/g)) assert.match(to, /^\/(?!\/)/, name);
    assert.doesNotMatch(html, /<style|style="|<script(?! src=)/, name + ' has no code of its own inside');
  }
  assert.doesNotMatch(read('not-found.css'), /url\((?!\/[a-z])/);
  assert.doesNotMatch(script, /https?:|fetch\(|setItem|innerHTML/, 'it keeps nothing and sends nothing');
});

test('every language of the sites has its own words, and the script-free page says the English ones', () => {
  const english = visit();
  for (const text of [english.title, english.says, english.go]) assert.ok(read('kids.html').includes('>' + text + '<'), text);
  const seen = new Set();
  for (const code of Object.keys(FLAG_NAMES)) {
    const page = visit({ path: `/${code}/nope` });
    assert.equal(page.root.lang, code);
    assert.equal(page.root.dir, ['ar', 'he', 'fa', 'ur'].includes(code) ? 'rtl' : 'ltr', code);
    assert.equal(page.home, `/${code}/`);
    assert.ok(page.title && page.says && page.go, code);
    seen.add(page.says);
  }
  assert.equal(seen.size, Object.keys(FLAG_NAMES).length);
});

test('the address names the language first, then the choice on this site, then the browser', () => {
  assert.equal(visit({ path: '/de/x', kept: { 'pip.language': 'cs' }, languages: ['fr'] }).root.lang, 'de');
  assert.equal(visit({ kept: { 'pip.language': 'cs' }, languages: ['fr'] }).root.lang, 'cs');
  assert.equal(visit({ site: 'game', kept: { 'gol.lang': '"sk"' }, languages: ['fr'] }).root.lang, 'sk');
  assert.equal(visit({ languages: ['xx', 'nb-NO', 'fr'] }).root.lang, 'no');
  assert.equal(visit({ languages: ['xx'] }).root.lang, 'en');
  assert.equal(visit({ path: '/xx/nope' }).home, '/');
  const raven = visit({ site: 'raven', path: '/de/nope' });
  assert.equal(raven.root.lang, 'de');
  assert.equal(raven.home, '/', 'Raven has no addresses with a language');
});

test('the page keeps the look the site was left in', () => {
  assert.ok(visit({ kept: { 'pip.theme': 'cream' } }).classes.has('vn-cream'));
  assert.equal(visit({ site: 'game', kept: { 'gol.theme': '"day"' } }).root.dataset.theme, 'day');
  assert.equal(visit({ site: 'game', dark: false }).root.dataset.theme, 'day');
  assert.equal(visit({ site: 'game' }).root.dataset.theme, 'night');
  const holidays = visit({ date: '2026-12-24T12:00:00', kept: { 'pip.theme': 'cream' } });
  assert.ok(holidays.classes.has('vn-xmas') && !holidays.classes.has('vn-cream'));
  assert.deepEqual(holidays.sheets, ['/christmas.css']);
  assert.ok(!visit({ date: '2026-12-24T12:00:00', kept: { 'pip.christmas': '2026:off' } }).classes.has('vn-xmas'));
  assert.ok(visit({ site: 'game', kept: { 'gol.christmas': '2026:on' } }).attributes.has('data-xmas'));
  assert.deepEqual(visit({ site: 'raven', date: '2026-12-24T12:00:00' }).sheets, []);
  assert.ok(visit({ search: '?slow=1' }).rootClasses.has('slow'));
});
