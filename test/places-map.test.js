// Pip's place map is a set of ordinary local links first. The interactive view
// shows one island, independently of the twelve stations of the roadmap.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const html = readFileSync(new URL('../crossroads/map.html', import.meta.url), 'utf8');
const parts = new Map(Array.from(html.matchAll(/<section class="m-island" id="(\w+)"([\s\S]*?)<\/section>/g), m => [m[1], m[2]]));
const hrefs = fragment => Array.from(fragment.matchAll(/<a\b[^>]* href="([^"]+)"/g), m => m[1]);

test('the five island selectors, destinations and return links work before the script runs', () => {
  const keys = ['everyone', 'kids', 'teens', 'youngadults', 'adults'];
  assert.deepEqual([...parts.keys()], keys);
  assert.deepEqual(hrefs(html.match(/<nav [^>]+id="islands"[\s\S]*?<\/nav>/)[0]), keys.map(id => '#' + id));
  assert.match(html, /<meta name="referrer" content="no-referrer">/);
  for (const [key, section] of parts) {
    assert.doesNotMatch(section.split('>')[0], /\bhidden\b/);
    assert.ok(section.includes('aria-labelledby="' + key + '-title"'));
    assert.ok(section.includes('id="' + key + '-title" tabindex="-1"'));
    assert.ok(section.includes('href="#islands"'));
    assert.ok(hrefs(section).includes('music.html' + (key === 'everyone' ? '' : '#view-' + key)));
    const edition = { kids: 'me', teens: 'tech' }[key] || 'io';
    const roadmap = 'https://raven.malign.' + edition + '/roadmap.html';
    assert.deepEqual(hrefs(section).filter(href => href.startsWith('https://raven.') && href.endsWith('/roadmap.html')), [roadmap]);
  }
  const places = hrefs(parts.get('everyone'));
  for (const href of ['family.html', 'roadmap.html', 'https://raven.malign.io/', 'https://raven.malign.io/author.html']) assert.ok(places.includes(href));
});

test('each youth island offers only its own destinations and shared music and journey', () => {
  for (const [key, domain] of [['kids', 'malign.me'], ['teens', 'malign.tech']]) {
    const links = hrefs(parts.get(key));
    const home = key === 'kids' ? 'https://malign.tech/garden/' : 'https://' + domain; // every game lives on malign.tech
    assert.ok(links.includes(home));
    assert.ok(links.includes('https://shop.' + domain));
    const local = ['#islands', 'music.html#view-' + key, key === 'kids' ? 'roadmap.html#kids-title' : 'roadmap.html#view-teens'];
    for (const link of links) {
      if (local.includes(link) || link === home) continue;
      const target = new URL(link);
      assert.ok([domain, 'shop.' + domain, 'raven.' + domain].includes(target.hostname), link);
      assert.equal(target.protocol, 'https:');
      assert.equal(target.search, '');
      assert.equal(target.hash, '');
    }
  }
});

test('a visit, a view change and restored history keep one list and its chosen island in sync', async t => {
  const tab = new EventTarget();
  const address = { hash: '#view-kids' };
  const islands = [...parts.keys()].map(id => ({ id, classList: { toggle() {} } }));
  const picks = islands.map(({ id }) => ({ hash: '#' + id, setAttribute(name, value) { this[name] = value; } }));
  class Heading {
    focus() { this.focused = true; }
    scrollIntoView() { this.shown = true; }
  }
  const heading = new Heading();
  const doc = {
    getElementById: id => id === 'm-play' ? null : {}, // the windows have a test of their own (map-lights.test.js)
    querySelectorAll: selector => ({ '.m-island': islands, '.m-pick a': picks, '.m-back': [] })[selector],
    querySelector: selector => selector === '.m-island.lit h2' ? heading : null,
  };
  const globals = { document: doc, HTMLElement: Heading, location: address, addEventListener: tab.addEventListener.bind(tab) };
  for (const [name, value] of Object.entries(globals)) {
    const original = Object.getOwnPropertyDescriptor(globalThis, name);
    t.after(() => original ? Object.defineProperty(globalThis, name, original) : delete globalThis[name]);
    globalThis[name] = value;
  }
  await import('../crossroads/map.js');
  const current = key => {
    assert.deepEqual(islands.filter(el => !el.hidden).map(el => el.id), [key]);
    assert.deepEqual(picks.filter(el => el['aria-current'] === 'true').map(el => el.hash), ['#' + key]);
  };
  current('kids');
  assert.ok(!heading.focused);
  address.hash = '#teens';
  tab.dispatchEvent(new Event('hashchange'));
  current('teens');
  assert.ok(heading.focused && heading.shown);
  for (const [hash, key] of [['#seniors', 'adults'], ['#landed-2-seniors', 'adults'], ['#adults', 'adults'], ['#adults-unknown', 'everyone'], ['', 'everyone']]) {
    address.hash = hash;
    tab.dispatchEvent(new Event('pageshow'));
    current(key);
    assert.equal(address.hash, hash);
  }
});

test('every public reading or play page offers a plain Raven roadmap link, including the no-script fallback', () => {
  for (const dir of ['crossroads','playground','shop-adults','public']) {
    const base = new URL('../' + dir + '/', import.meta.url);
    for (const file of readdirSync(base).filter(name => name.endsWith('.html'))) {
      const body = readFileSync(new URL(file,base),'utf8');
      if (dir === 'public' && ['app-sign-in.html','firebase-access.html','sso.html'].includes(file)) {
        assert.doesNotMatch(body, /href="https:\/\/raven\./, file);
        continue;
      }
      const links = [...body.matchAll(/<a\b[^>]*href="https:\/\/raven\.[^"]+\/roadmap\.html"[^>]*>/g)];
      assert.ok(links.length, dir + '/' + file);
      for (const [link] of links) assert.match(link, /rel="[^"]*noreferrer/, file);
    }
  }
});
