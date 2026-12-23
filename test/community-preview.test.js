// Static discussion examples. No account, external service, browser or test secret is needed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { seniorLink } from '../public/views.js';
import { step } from '../public/life.js';
import { SEATS } from '../public/governance.js';
import { behindDoor } from './support/age-door.js';

const read = file => readFileSync(new URL('../public/' + file, import.meta.url), 'utf8');

test('only named sections can appear in the no-script reading switch', () => {
  const css = read('demo-topics.css');
  const sections = new Set();
  for (const file of ['forum.html', 'wiki.html']) {
    const html = read(file);
    const main = html.slice(html.indexOf('<main'), html.indexOf('</main>'));
    const ids = [...main.matchAll(/ id="([^"]+)"/g)].map(m => m[1]);
    assert.ok(ids.length > 10);
    assert.equal(new Set(ids).size, ids.length);
    assert.match(html, /href="demo-topics\.css"/);
    assert.match(html, /<button [^>]+popovertarget="reading-views"/);
    assert.doesNotMatch(behindDoor(html), /<script|<input|<form|<textarea|\bcontenteditable\b/i);
    const switcher = html.slice(html.indexOf('<nav class="views demo-views"'));
    const links = [...switcher.matchAll(/href="([^"]+)" data-slow="([01])" data-section="([^"]+)"/g)];
    assert.equal(links.length, ids.length * 2);
    for (const mode of ['0', '1']) {
      const pairs = links.filter(m => m[2] === mode);
      assert.deepEqual(pairs.map(m => m[3]), ids);
      for (const [, href, , section] of pairs) {
        assert.equal(href, '?slow=' + mode + '#' + section, file);
        sections.add(section);
        assert.ok(css.includes('body:has(#' + section + ':target) .view-choice [data-section="' + section + '"]'));
      }
    }
    const current = [...html.matchAll(/<a href="([^"]+)" aria-current="page"/g)].map(m => m[1]);
    assert.deepEqual(current, [file, file + '?slow=1#seniors']);
  }
  for (const seat of SEATS) {
    assert.ok(sections.has('room-' + seat.key));
    assert.ok(sections.has('field-' + seat.key));
  }
  for (const id of ['game', 'seats', 'community', 'privacy']) assert.ok(sections.has(id));
  assert.equal(css.match(/data-section="/g).length, sections.size);
  assert.match(read('sw.js'), /'demo\.css', 'demo-topics\.css'/, 'both stylesheets must be available offline');
});

test('the music example, the room and the rule make a round trip without a submission', () => {
  const community = read('community.html');
  const lesson = community.match(/<section id="proposal"[\s\S]+?<\/section>/)?.[0];
  assert.ok(lesson);
  assert.match(lesson, /fictional proposal/i);
  assert.match(lesson, /a person check the wording/);
  assert.match(lesson, /No answer is collected or saved/);
  assert.equal(lesson.match(/<summary>/g).length, 2);
  assert.doesNotMatch(behindDoor(community), /<form|<input|<textarea|mailto:|joining needs|contenteditable/i);
  const origin = 'https://gameoflife.digital';
  for (const [file, section] of [['forum.html', 'room-music'], ['wiki.html', 'game']]) {
    const preview = read(file);
    assert.match(preview, /Read-only for adults/);
    assert.doesNotMatch(preview, /sign in once|Start a topic here/i);
    assert.ok(lesson.includes('href="' + file + '#' + section + '"'));
    assert.ok(preview.includes('id="' + section + '"'));
    assert.match(preview, /href="community\.html#proposal"/);
    assert.equal(seniorLink(new URL(file + '#' + section, origin), origin), origin + '/' + file + '?slow=1#' + section);
    assert.equal(seniorLink(new URL('community.html#proposal', origin), origin), origin + '/community.html?slow=1#proposal');
  }
  const guide = read('wiki.html');
  assert.match(guide, /<nav class="w-tabs(?: tw:[a-z0-9:-]+)*"[^>]+>.*href="forum\.html#rooms"/);
  const forum = read('forum.html');
  const rooms = [...forum.matchAll(/<li id="room-([a-z]+)">([\s\S]*?)<\/details><\/li>/g)];
  assert.equal(rooms.length, SEATS.length);
  for (const [i, [, key, room]] of rooms.entries()) {
    assert.equal(key, SEATS[i].key);
    const name = SEATS[i].name.replaceAll('&', '&amp;');
    assert.ok(guide.includes('href="forum.html#room-' + key + '" aria-label="Talk about ' + name + '">' + name + '</a></th>'));
    assert.match(room, /href="#rooms"/);
    assert.match(room, /href="wiki\.html#seats"/);
    if (key === 'music') assert.match(room, /href="community\.html#proposal"/);
  }
  assert.match(guide, /An empty square with exactly three living neighbours comes alive/);
  for (const id of ['places', 'dukat', 'seats', 'stations', 'community']) {
    assert.ok(guide.includes('class="w-table" role="region" aria-labelledby="' + id + '" tabindex="0"'));
  }
  assert.equal(guide.match(/<table\b/g).length, guide.match(/class="w-table"/g).length);
  assert.match(read('pip-help.js'), /const bubble = 'Play with me'/);
});

test('the adult desk, public guides and office lead to the DAO, with one round trip per Senate field', () => {
  for (const page of ['community.html', 'forum.html', 'wiki.html', 'office.html']) {
    const nav = read(page).match(/<nav class="pip-sites [^>]*>([\s\S]*?)<\/nav>/)?.[1];
    assert.ok(nav?.includes('href="dao.html"'), page);
  }
  const forum = read('forum.html'), guide = read('wiki.html');
  for (const html of [forum, guide]) assert.match(html, /href="dao\.html\?slow=1"/);
  const rows = [...guide.matchAll(/<tr id="field-([a-z]+)"[^>]*>(.*?)<\/tr>/g)];
  const rooms = [...forum.matchAll(/<li id="room-([a-z]+)">([\s\S]*?)<\/details><\/li>/g)];
  assert.deepEqual(rows.map(row => row[1]), SEATS.map(seat => seat.key));
  assert.deepEqual(rooms.map(room => room[1]), SEATS.map(seat => seat.key));
  const links = html => Array.from(html.matchAll(/href="((?:forum|wiki|dao)\.html#(?:room|field|senate)-[a-z]+)"/g), m => m[1]).sort();
  for (const [index, { key }] of SEATS.entries()) {
    const desk = 'dao.html#senate-' + key;
    assert.deepEqual(links(rows[index][2]), [desk, 'forum.html#room-' + key]);
    assert.deepEqual(links(rooms[index][2]), [desk, 'wiki.html#field-' + key]);
  }
});

test('the three squares in the music illustration wake exactly the square marked with a note', () => {
  const illustration = read('community.html').match(/<div class="lesson-example">[\s\S]*?<\/svg>/)?.[0];
  assert.ok(illustration);
  // Locate the four drawn cells in the 3×3 detail of a larger, otherwise empty board.
  const cells = [...illustration.matchAll(/<rect x="(\d+)" y="(\d+)"/g)].map(([, x, y]) => {
    const col = (Number(x) - 3) / 32, row = (Number(y) - 3) / 32;
    assert.ok([col, row].every(v => [0, 1, 2].includes(v)));
    return (row + 1) * 5 + col + 1;
  });
  assert.equal(cells.length, 4);
  const mark = cells.pop();
  assert.equal(mark, 12);
  const before = new Uint8Array(25);
  for (const cell of cells) before[cell] = 1;
  const after = step(before, 5);
  assert.deepEqual([...after.keys()].filter(i => after[i] && !before[i]), [mark]);
});

test('forum category cards reach topics and both reading pages have working local shortcuts', () => {
  const forum = read('forum.html');
  const categories = [...forum.matchAll(/<li class="f-cat-([a-z]+)"><a href="#(topic-[a-z]+)">/g)];
  assert.deepEqual(categories.map(m => m[1]), ['news', 'game', 'places', 'dao', 'ideas', 'help']);
  for (const [, category, target] of categories) {
    assert.equal(target, 'topic-' + category);
    assert.ok(forum.includes('<summary id="' + target + '">'));
  }
  for (const [html, hub] of [[forum, 'browse'], [read('wiki.html'), 'contents']]) {
    const ids = new Set([...html.matchAll(/ id="([^"]+)"/g)].map(m => m[1]));
    for (const [, target] of html.matchAll(/href="#([^"]+)"/g)) assert.ok(ids.has(target), target);
    for (const kind of ['skip', 'back']) assert.ok(html.includes('class="demo-' + kind + '" href="#' + hub + '"'));
    assert.match(html, new RegExp('<nav id="' + hub + '"[^>]* tabindex="-1">'));
  }
});
