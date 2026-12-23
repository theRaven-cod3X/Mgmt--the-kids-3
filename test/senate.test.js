// The Senate's pages: one chamber page and one page per seat, each leading to the field's forum room and its place in
// the wiki, written from public/senate.js and translated into every language the game speaks.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SEATS } from '../public/governance.js';
import { SITES } from '../public/config.js';
import { inEveryLanguage } from '../public/i18n.js';
import { SENATE_WORDS, english, h, senateLinks, senateParts, senatorFile, senatorParts, toHtml } from '../public/senate.js';
import { demos } from '../scripts/community-demo.mjs';
import { behindDoor } from './support/age-door.js';

const read = (/** @type {string} */ f) => readFileSync(new URL(`../public/${f}`, import.meta.url), 'utf8');

test('a page for the Senate and one for each of the 27 seats, written by the generator and up to date', () => {
  const pages = demos();
  assert.equal(SEATS.length, 27);
  for (const file of ['senate.html', ...SEATS.map((s) => senatorFile(s.key))]) {
    assert.ok(pages[file], file);
    assert.equal(read(file), pages[file], `${file} is older than public/senate.js: run node scripts/community-demo.mjs`);
  }
  const index = read('senate.html');
  for (const seat of SEATS) assert.match(index, new RegExp(`href="senator-${seat.key}\\.html"`), seat.key);
});

test('each senator page links to its forum room, its wiki entry, the Charter, the DAO hub and its neighbours', () => {
  for (const [i, seat] of SEATS.entries()) {
    const page = read(senatorFile(seat.key));
    assert.match(page, new RegExp(`data-seat="${seat.key}"`));
    assert.match(page, new RegExp(`href="forum\\.html#room-${seat.key}"`), seat.key);
    assert.match(page, new RegExp(`href="wiki\\.html#field-${seat.key}"`), seat.key);
    assert.match(page, /href="wiki\.html#charter"/);
    assert.match(page, new RegExp(`href="dao\\.html#senate-${seat.key}"`));
    assert.match(page, new RegExp(`href="${seat.patron ? `patron-${seat.key}` : 'patrons'}\\.html"`));
    const next = SEATS[(i + 1) % SEATS.length], prev = SEATS[(i + SEATS.length - 1) % SEATS.length];
    assert.match(page, new RegExp(`class="p-next" href="senator-${next.key}\\.html"`));
    assert.match(page, new RegExp(`class="p-prev" href="senator-${prev.key}\\.html"`));
  }
});

test('the forum rooms and the wiki lead back to the senators', () => {
  const forum = read('forum.html'), wiki = read('wiki.html');
  for (const seat of SEATS) {
    assert.match(forum, new RegExp(`href="senator-${seat.key}\\.html"`), seat.key);
    assert.match(wiki, new RegExp(`href="senator-${seat.key}\\.html"`), seat.key);
  }
  assert.match(read('community.html'), /href="senate\.html"/);
  assert.match(read('dao.html'), /href="senate\.html"/);
});

test('closed, the links stay on this site; open, they go to the live Discourse rooms and the MediaWiki', () => {
  assert.deepEqual(senateLinks('law', false), { room: 'forum.html#room-law', wiki: 'wiki.html#field-law', charter: 'wiki.html#charter', hub: 'dao.html#senate-law' });
  const live = senateLinks('law', true);
  assert.equal(live.room, `${SITES.forum}/c/room-law`);
  assert.ok(live.wiki.startsWith(`${SITES.wiki}/wiki/`));
  assert.equal(live.charter, `${SITES.wiki}/wiki/Charter/Part_III`);
  assert.equal(senateLinks(null, true).room, `${SITES.forum}/categories`);
  const parts = toHtml(h('div', {}, ...senatorParts('law', english, true)));
  assert.match(parts, /href="https:\/\/forum\.gameoflife\.digital\/c\/room-law" class="btn primary" rel="noreferrer"/);
  assert.doesNotMatch(parts, /open soon/);
});

test('every sentence of the Senate’s pages and every seat’s name speaks all 35 languages', () => {
  for (const text of [...Object.values(SENATE_WORDS), ...SEATS.map((s) => s.name)]) {
    const all = /** @type {Record<string, string>} */ (inEveryLanguage(text));
    assert.equal(Object.keys(all).length, 35, text);
    for (const [code, said] of Object.entries(all)) {
      const holes = (/** @type {string} */ s) => (s.match(/\{\w+\}/g) || []).sort().join();
      assert.equal(holes(said), holes(text), `${code}: ${text}`);
    }
  }
});

test('the pages are text only: escaped, no forms, nothing kept or sent, adults only', () => {
  assert.equal(toHtml(h('p', { title: '"x"' }, '<b>&')), '<p title="&quot;x&quot;">&lt;b&gt;&amp;</p>');
  for (const part of senateParts()) assert.equal(typeof part === 'string' || typeof part.tag === 'string', true);
  const script = read('senate-page.js') + read('senate.js');
  assert.doesNotMatch(script, /innerHTML|localStorage|sessionStorage|document\.cookie|fetch\(|sendBeacon|XMLHttpRequest/);
  for (const file of ['senate.html', senatorFile('future')]) {
    const page = read(file);
    assert.doesNotMatch(behindDoor(page), /<form|<input|<textarea|<iframe/);
    assert.match(page, /These pages are for adults, 18 and over/);
    assert.match(page, /R\.P\.T\.P 🙏❤️/);
    for (const never of ['Olympic', 'Olympiad', 'torch', 'flame', 'rings']) assert.equal(page.includes(never), false, never);
  }
});
