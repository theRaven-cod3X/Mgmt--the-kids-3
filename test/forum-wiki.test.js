// The live forum and wiki: the guide's pages for the wiki (scripts/guide-to-wiki.mjs), the forum's rooms and its DAO
// members' group (scripts/forum-rooms.mjs), and their place in deploy/community-setup.sh. Nothing is sent anywhere.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { guidePages, openPages, plain, parseHtml, textOf, MAIN_PAGE, ROOMS_PAGE, roomSlug } from '../scripts/guide-to-wiki.mjs';
import { forumRooms, forumRoomsRuby, FORUM_GROUP } from '../scripts/forum-rooms.mjs';
import { charterPages, CHARTER_FILE } from '../scripts/charter-to-wiki.mjs';
import { SEATS } from '../public/governance.js';
import { DAO_GROUP } from '../server/oidc.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const GUIDE = readFileSync(path.join(ROOT, 'public', 'wiki.html'), 'utf8');

test('the guide becomes wiki pages: a main page, one page per section, the forum rooms, every inner link landing', () => {
  const pages = guidePages(GUIDE);
  assert.equal(pages[0].title, MAIN_PAGE);
  assert.ok(pages.length >= 10, 'every section of the article');
  assert.equal(new Set(pages.map((p) => p.title)).size, pages.length, 'no title twice');
  const titles = new Set([...pages, ...openPages(), ...charterPages(readFileSync(CHARTER_FILE, 'utf8'))].map((p) => p.title));
  for (const p of pages) {
    for (const [, target] of p.text.matchAll(/\[\[([^\]|]+)(?:\|[^\]]*)?\]\]/g)) if (!target.startsWith('Category:')) assert.ok(titles.has(target), `${p.title} links to ${target}, which the wiki will have`);
    assert.ok(!/<(?!\/?div\b|br>)[a-z]/i.test(p.text), `${p.title} has no HTML left but the note`);
    assert.match(p.text, /is protected, like the \[\[Charter\]\]/, 'says where it comes from');
    assert.ok(!p.text.includes('Demo.'), 'the demo banner stays on the demo');
    for (const [, url] of p.text.matchAll(/\[(https?:\/\/\S+) /g)) assert.match(url, /^https:\/\//, 'only https links');
  }
  const rooms = pages.find((p) => p.title === ROOMS_PAGE);
  assert.ok(rooms);
  for (const seat of SEATS) assert.ok(rooms.text.includes(`https://forum.gameoflife.digital/c/${roomSlug(seat.key)} `), seat.key);
  assert.match(rooms.text, /written by AI/);
  const other = guidePages(GUIDE, { game: 'example.org', forum: 'talk.example.org' });
  assert.ok(other.some((p) => p.text.includes('https://talk.example.org/c/room-')));
});

test('text goes onto the wiki as it is: no markup, no signatures, no templates slip in', () => {
  assert.equal(plain("a [[b]] {{c}} ~~~~ x|y ''z'' <i>"), 'a &#91;&#91;b&#93;&#93; &#123;&#123;c&#125;&#125; &#126;~~~ x&#124;y &#39;&#39;z&#39;&#39; &lt;i&gt;');
  assert.equal(plain("Pip's"), "Pip's", 'one apostrophe is only an apostrophe');
  const tree = parseHtml('<p>a <b>b</b> &amp; <a href="#x">c</a><!-- gone --></p>');
  assert.equal(textOf(tree), 'a b & c');
});

test('the members\' pages are few, open, and ask for nothing personal', () => {
  const pages = openPages();
  assert.ok(pages.some((p) => p.title === 'Players'));
  for (const p of pages.filter((x) => x.title.startsWith('Players'))) assert.match(p.text, /leave out anything personal/);
  assert.ok(pages.some((p) => p.title === 'MediaWiki:Group-dao-member'), 'the wiki names the DAO members\' group');
});

test('the forum: a room per seat, Pip\'s first post marked as AI, and the DAO group filled only from the sign-in', () => {
  const rooms = forumRooms('wiki.gameoflife.digital');
  assert.equal(rooms.length, SEATS.length + 4);
  assert.equal(new Set(rooms.map((r) => r.slug)).size, rooms.length);
  for (const r of rooms) {
    assert.match(r.slug, /^[a-z0-9-]+$/);
    assert.ok(r.name.length <= 50, `${r.name}: Discourse takes 50 characters`);
    assert.match(r.color, /^[0-9A-F]{6}$/);
    if (r.first) assert.match(r.first.raw, /written by AI/, `${r.slug} says who wrote it`);
  }
  assert.match(rooms.find((r) => r.slug === 'help').about, /Never post a password/);
  const ruby = forumRoomsRuby({ wiki: 'wiki.gameoflife.digital' });
  assert.ok(ruby.includes(`"claim": "${DAO_GROUP}"`) && ruby.includes(`"name": "${FORUM_GROUP}"`));
  assert.match(ruby, /public_admission = false/, 'nobody joins the group by asking');
  assert.match(ruby, /next if category/, 'a room is made once, and Pip posts in it once');
  assert.ok(!/#\{/.test(ruby.split("DATA = JSON.parse(<<~'GOL_FORUM_ROOMS_JSON')")[1].split('GOL_FORUM_ROOMS_JSON')[0]), 'the data is read as it is');
  assert.throws(() => forumRoomsRuby({ wiki: 'evil"; system("x")' }));
  const check = spawnSync('ruby', ['-c', '-e', ruby], { encoding: 'utf8' });
  if (!check.error) assert.equal(check.status, 0, check.stderr);
});

test('the setup script fills the forum and the wiki on every run, without overwriting what members wrote', () => {
  const setup = readFileSync(path.join(ROOT, 'deploy', 'community-setup.sh'), 'utf8');
  assert.match(setup, /import_charter\n\s+import_guide/);
  assert.match(setup, /install_forum_theme\n\s+install_forum_rooms/);
  assert.match(setup, /getText\.php" "\$title" > \/dev\/null 2>&1; then/, 'a members\' page is written only when it is missing');
  assert.ok(!/protect\.php[^\n]*\n[^\n]*open-out/.test(setup));
});
