// The same links have to work in a plain release copy without Git or a browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { showViews } from '../public/page-views.js';
import { CURRENT_BOOKS } from '../public/config.js';
import { quizzes } from '../public/book-quiz.js';
import { SEATS } from '../public/governance.js';

const read = file => readFileSync(new URL('../public/' + file, import.meta.url), 'utf8');
const links = text => [...text.matchAll(/href="#([^"]+)"/g)].map(m => m[1]);

test('each guide topic is a destination, with nine Senate fields per group', () => {
  const guide = read('wiki.html');
  const chapters = [...guide.matchAll(/<div data-view="([^"]+)">\s*<h2 id="([^"]+)">/g)];
  const contents = guide.match(/<nav id="contents"[^>]*>([\s\S]*?)<\/nav>/)[1];
  assert.equal(chapters.length, 13);
  assert.deepEqual(links(contents), ['overview', ...chapters.map(([, view, id]) => {
    assert.equal(view, id);
    return id;
  })]);
  const groups = [...guide.matchAll(/<tbody>([\s\S]*?)<\/tbody>/g)]
    .map(([, group]) => [...group.matchAll(/id="field-([^"]+)"/g)].map(m => m[1]));
  assert.deepEqual(groups.map(g => g.length), [9, 9, 9]);
  assert.deepEqual(groups.flat(), SEATS.map(s => s.key));
  assert.deepEqual(links(guide.match(/<nav class="seat-pages"[^>]*>([\s\S]*?)<\/nav>/)[1]), groups.map(g => 'field-' + g[0]));
});

test('each discussion, room and catalogue choice has its own link and a fallback target', () => {
  const forum = read('forum.html'), books = read('books.html');
  const topics = [...forum.matchAll(/<summary id="(topic-[a-z]+)">/g)].map(m => m[1]);
  assert.equal(topics.length, 8);
  const directories = [...forum.matchAll(/<nav data-directory="[^"]+"[^>]*>([\s\S]*?)<\/nav>/g)];
  assert.deepEqual(links(directories[0][1]), topics);
  assert.deepEqual(links(directories[1][1]), SEATS.map(s => 'room-' + s.key));
  const catalogue = books.match(/<nav data-directory="[^"]+"[^>]*>([\s\S]*?)<\/nav>/)[1];
  assert.deepEqual(links(catalogue), CURRENT_BOOKS.map(b => quizzes.some(([key]) => key === b.key) ? 'title-' + b.key : b.key));
  for (const id of [...links(catalogue), ...quizzes.map(([key]) => key)]) assert.ok(catalogue.includes('id="' + id + '"'));
  assert.match(books, /<ul id="level-list"><li>/);
});

// Exercise the actual fragment handler with just the DOM surface it needs.
test('a language address opens only the linked room, including a return to the list and Forward', t => {
  class Part {
    constructor(id, view) { this.id = id; this.dataset = { view }; this.attrs = new Map(); }
    hasAttribute(name) { return this.attrs.has(name); }
    setAttribute(name, value) { this.attrs.set(name, value); }
    removeAttribute(name) { this.attrs.delete(name); }
    toggleAttribute(name, set) { if (set) this.setAttribute(name, ''); else this.removeAttribute(name); }
    getAttribute(name) { return this.attrs.get(name); }
    closest() { return null; }
    contains(target) { return this === target || !!this.children?.includes(target); }
    querySelector() { return this.discussion; }
    matches(name) { return name === '.directory-back'; }
    after() {}
  }
  const pathname = '/de/forum.html', path = { pathname, hash: '#rooms' };
  const rooms = new Part('rooms', 'rooms'), adults = new Part('adults', 'adults');
  const row = new Part('browse'), links = [adults, rooms].map(part => Object.assign(new Part(), { hash: '#' + part.id, pathname }));
  row.setAttribute('data-reading', '');
  row.querySelectorAll = () => links;
  const directory = new Part(), back = new Part(), list = new Part();
  directory.setAttribute('data-directory', 'All rooms');
  directory.previousElementSibling = back;
  list.previousElementSibling = directory;
  const music = new Part('room-music'), games = new Part('room-games');
  rooms.children = list.children = [music, games];
  music.discussion = new Part();
  games.discussion = new Part();
  const body = new Part();
  body.querySelectorAll = () => [adults, rooms];
  const document = {
    body, createElement: () => new Part(), querySelector: () => null,
    getElementById: id => [rooms, music, games, adults].find(p => p.id === id) || null,
    querySelectorAll: selector => ({ 'nav[data-views]': [row], '[data-entries]': [list] }[selector] || []),
  };
  for (const [name, value] of Object.entries({ document, location: path, HTMLElement: Part, HTMLDetailsElement: Part, HTMLTableElement: Part })) {
    const old = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true });
    t.after(() => { if (old) Object.defineProperty(globalThis, name, old); else delete globalThis[name]; });
  }
  for (const [hash, active] of [['#room-music', music], ['#rooms', null], ['#room-music', music], ['#room-%67ames', games]]) {
    path.hash = hash;
    showViews();
    assert.equal(rooms.hasAttribute('hidden'), false);
    assert.ok(adults.hasAttribute('hidden'));
    assert.equal(directory.hidden, !!active);
    assert.equal(back.hasAttribute('hidden'), !active);
    assert.deepEqual(list.children.filter(p => !p.hasAttribute('hidden')), active ? [active] : []);
    if (active) assert.equal(active.discussion.open, true);
  }
  path.hash = '';
  showViews();
  assert.ok(rooms.hasAttribute('hidden'));
  assert.equal(adults.hasAttribute('hidden'), false);
});
