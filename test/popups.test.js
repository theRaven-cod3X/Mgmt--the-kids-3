// Pop-ups and the handbook: where a pop-up goes, and that the handbook in the game and on GitHub say the same.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { placeNear } from '../public/popups.js';
import { HANDBOOK, handbookText } from '../public/handbook.js';
import { inEveryLanguage } from '../public/i18n.js';
import { BOOK } from '../public/book.js';
import { render } from '../scripts/handbook.mjs';

const phone = { width: 390, height: 780 };

test('a pop-up goes above its button when there is room, and its arrow points at the middle of the button', () => {
  const pad = { left: 141, top: 690, width: 108, height: 84 }; // the round button in the bottom bar
  const at = placeNear(pad, { width: 260, height: 60 }, phone);
  assert.equal(at.side, 'above');
  assert.equal(at.top, 690 - 10 - 60);
  assert.equal(at.left, 195 - 130); // centred on the button
  assert.equal(at.arrow, 130);
});

test('a pop-up moves below when there is no room above, or when below is asked for and fits', () => {
  const nav = { left: 20, top: 70, width: 350, height: 44 };
  assert.equal(placeNear(nav, { width: 260, height: 120 }, phone).side, 'below');
  assert.equal(placeNear(nav, { width: 260, height: 120 }, phone).top, 70 + 44 + 10);
  const middle = { left: 100, top: 300, width: 100, height: 40 };
  assert.equal(placeNear(middle, { width: 200, height: 100 }, phone, { prefer: 'below' }).side, 'below');
  assert.equal(placeNear(middle, { width: 200, height: 100 }, phone).side, 'above');
});

test('a pop-up never leaves the screen, and its arrow still points at the button', () => {
  const left = placeNear({ left: 16, top: 600, width: 62, height: 62 }, { width: 280, height: 70 }, phone); // Pip, in the corner
  assert.equal(left.left, 8);
  assert.equal(left.arrow, 16 + 31 - 8);
  const right = placeNear({ left: 257, top: 690, width: 113, height: 84 }, { width: 280, height: 70 }, phone); // the green arrow
  assert.equal(right.left, 390 - 8 - 280);
  assert.equal(right.arrow, 212); // the middle of the arrow button, measured from the pop-up's left edge
  const edge = placeNear({ left: 380, top: 400, width: 10, height: 10 }, { width: 200, height: 50 }, phone);
  assert.ok(edge.arrow <= 200 - 16 && edge.arrow >= 16, 'the arrow stays on the pop-up, away from its round corners');
});

test('a pop-up too tall for either side takes the roomier one and stays on the screen', () => {
  const board = { left: 20, top: 230, width: 350, height: 350 }; // the board: little room above or below
  const at = placeNear(board, { width: 360, height: 220 }, phone, { prefer: 'below' });
  assert.equal(at.side, 'above'); // 212 px above against 182 px below
  assert.ok(at.top >= 8 && at.top + 220 <= 780 - 8);
  const tall = placeNear({ left: 0, top: 0, width: 390, height: 780 }, { width: 360, height: 300 }, phone);
  assert.ok(tall.top >= 8 && tall.top + 300 <= 780 - 8 && tall.left >= 8);
});

test('the handbook names every button once, and lends its words to the tips', () => {
  const items = HANDBOOK.flatMap((c) => c.items);
  assert.ok(items.length >= 25);
  assert.equal(new Set(items.map((i) => i.key)).size, items.length, 'every key is used once');
  for (const item of items) for (const field of ['key', 'icon', 'name', 'text']) assert.ok(item[field], `${item.key || item.name} has no ${field}`);
  for (const key of ['nav.play', 'nav.inbox', 'nav.gallery', 'nav.leaderboard', 'nav.invite', 'nav.donate', 'nav.about', 'corner.language', 'corner.music', 'corner.theme', 'corner.player', 'corner.help', 'corner.settings',
    'bar.prev', 'bar.next', 'bar.skip', 'bar.after', 'bar.end', 'pip.talk', 'pop.hold', 'tile.play', 'tile.open', 'world.grow']) assert.ok(handbookText(key), `the app asks for ${key}`);
  assert.equal(handbookText('no.such.button'), '');
});

test('the public DAO guide, listing and wallet review have distinct names in each language', () => {
  const items = HANDBOOK.flatMap((chapter) => chapter.items);
  const controls = ['member.guide', 'member.check', 'member.review'].map((key) => items.find((item) => item.key === key));
  const names = controls.map((item) => inEveryLanguage(item.name));
  const help = inEveryLanguage(handbookText('member.guide'));
  for (const language of Object.keys(inEveryLanguage('Play'))) {
    const labels = names.map((words) => words[language]?.trim());
    assert.ok(labels.every(Boolean) && help[language]?.trim(), language);
    assert.equal(new Set(labels).size, labels.length, language);
  }
});

test('the little book carries the handbook right after "How to play"', () => {
  const ids = BOOK.map((p) => p.id), at = ids.indexOf('play');
  assert.deepEqual(ids.slice(at + 1, at + 1 + HANDBOOK.length), HANDBOOK.map((c) => 'guide-' + c.id));
  assert.equal(new Set(ids).size, ids.length);
  for (const page of BOOK) assert.ok(page.lines || page.list || page.road || page.guide, `page ${page.id} has something to show`);
});

test('docs/HANDBOOK.md is the handbook of the game (run: node scripts/handbook.mjs)', () => {
  assert.equal(readFileSync(new URL('../docs/HANDBOOK.md', import.meta.url), 'utf8'), render());
});
