import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { flightDestination, setupFlights } from '../public/views.js';
import { behindDoor } from './support/age-door.js';

const read = file => readFileSync(new URL('../public/' + file, import.meta.url), 'utf8');
const from = new URL('https://gameoflife.digital/?invite=sample#home');

test('only presentation pages get a flight, and the original links are untouched', () => {
  const letter = new URL('patron-music.html', from);
  assert.equal(flightDestination(letter, new URL('patron-mind.html', from)), false);
  assert.equal(flightDestination(letter, new URL('patrons.html', from)), true);
  for (const href of ['community.html', 'dao.html#senate-music', 'project-guides.html#community', 'books.html#gaia', 'patron-music.html', 'https://raven.gameoflife.digital/author.html', 'forum.html#rooms', 'wiki.html#seats',
    'https://malign.io/map.html#adults', 'https://malign.io/music.html#view-adults', 'https://malign.me',
    'https://shop.malign.tech', 'https://shop.gameoflife.digital/', 'https://wiki.gameoflife.digital/wiki/Charter']) {
    const link = new URL(href, from), original = link.href;
    assert.equal(flightDestination(from, link), true, href);
    assert.equal(link.href, original);
  }
  for (const href of ['#play', 'app-sign-in.html', 'firebase-access.html', '/sso.html', '/api/config', 'https://www.gameoflife.digital/sso.html',
    'books.html?slow=1', 'dao.html?slow=1#senate-music', 'office.html', 'https://malign.io/?slow=1#adults', 'https://malign.io/music.html?slow=1#view-adults',
    'https://malign.io.example/', 'https://outside.example/', 'http://malign.io/', 'https://malign.io:8000/',
    'https://visitor@malign.io/', 'https://malign.me/book.pdf', 'https://malign.io/?invite=sample']) {
    assert.equal(flightDestination(from, new URL(href, from)), false, href);
  }
});

test('the flight observes a regular click, never cancels navigation and clears before Back', () => {
  const handlers = {}, classes = new Set();
  const addEventListener = (name, fn) => { handlers[name] = fn; };
  const body = { addEventListener, classList: {
    add: name => classes.add(name), remove: (...names) => names.forEach(name => classes.delete(name)),
  } };
  let reduced = false, calm = false;
  class Anchor {
    href = 'https://malign.io/music.html#view-adults';
    hostname = 'malign.io';
    target = '';
    relList = { contains: () => false };
    closest() { return this; }
    hasAttribute() { return false; }
  }
  const fixture = { location: from, Element: Anchor, HTMLAnchorElement: Anchor, addEventListener,
    matchMedia: () => ({ matches: reduced }), document: { body, addEventListener, documentElement: { matches: () => calm } } };
  const original = Object.getOwnPropertyDescriptors(globalThis);
  try {
    Object.assign(globalThis, fixture);
    setupFlights();
    const click = (patch = {}) => handlers.click(Object.freeze({ target: new Anchor(), button: 0, ...patch }));
    for (const patch of [{ defaultPrevented: true }, { button: 1 }, { ctrlKey: true }, { metaKey: true }, { altKey: true }, { shiftKey: true },
      { target: Object.assign(new Anchor(), { target: '_blank' }) }, { target: Object.assign(new Anchor(), { hasAttribute: () => true }) }]) click(patch);
    reduced = true; click(); reduced = false;
    calm = true; click(); calm = false;
    assert.deepEqual([...classes], ['flight-ready']);
    click();
    assert.ok(classes.has('flight-out'));
    handlers.pagehide();
    assert.deepEqual([...classes], ['flight-ready']);
  } finally {
    for (const key of Object.keys(fixture)) {
      if (original[key]) Object.defineProperty(globalThis, key, original[key]);
      else delete globalThis[key];
    }
  }
});

test('the offline ship decorates the script-free guide and forum without blocking focus', () => {
  const css = read('styles.css');
  assert.match(read('sw.js'), /'flight\.svg'/);
  assert.match(css, /prefers-reduced-motion: no-preference[^{]*forced-colors: none/);
  assert.match(css, /\.demo-body#larger:not\(:target\)\)::after\s*\{[^}]*pointer-events: none/);
  for (const file of ['forum.html', 'wiki.html']) {
    assert.match(read(file), /class="demo-body" id="larger"/);
    assert.doesNotMatch(behindDoor(read(file)), /<script/);
  }
});
