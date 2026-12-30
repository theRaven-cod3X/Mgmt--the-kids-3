// Every site has a page called Community (owner, 15 Dec 2026). On Pip's places for kids and teenagers, and on the
// crossroads, the forum and the guide open only after a guardian's question; the adults' site links straight to them.
import { test } from 'node:test';
import { COIN } from '../public/economy.js';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const read = (/** @type {string} */ f) => readFileSync(path.join(ROOT, f), 'utf8');

test('every site has its community page, and the sites link to it', () => {
  for (const page of ['crossroads/community.html', 'playground/community.html', 'public/community.html']) assert.ok(existsSync(path.join(ROOT, page)), page);
  for (const page of ['playground/kids.html', 'playground/teens.html', 'playground/shop.html', 'crossroads/index.html', 'crossroads/roadmap.html', 'public/books.html', 'public/codes.html']) {
    assert.match(read(page), page === 'playground/kids.html' ? /href="https:\/\/malign\.me\/community\.html"/ : /href="community\.html"/, page);
  }
  assert.match(read('public/sw.js'), /'community\.html', 'community\.js'/);
});

test('the guardian’s gate: one copy, three questions in words, always return to Mars even with a right answer', async () => {
  assert.equal(read('crossroads/community.js'), read('playground/community.js'));
  const { GATE, COMMUNITY, OPEN } = await import('../playground/community.js');
  // hidden until the forum runs (owner, 15 Dec 2026): the gate still asks, and then says the places are opening soon
  // (test/places.test.js runs the gate both ways)
  assert.equal(typeof OPEN, 'boolean');
  assert.match(read('playground/community.js'), /if \(!OPEN\) \{[^}]*The forum and the guide are opening soon/);
  assert.equal(GATE.length, 3);
  const words = { 'seven times eight': 'fifty-six', 'nine times six': 'fifty-four', 'twelve times four': 'forty-eight' };
  for (const q of GATE) {
    const key = Object.keys(words).find((k) => q.ask.includes(k));
    assert.ok(key, q.ask);
    assert.equal(q.answers[q.right], words[/** @type {keyof typeof words} */ (key)]);
    for (const a of q.answers) assert.doesNotMatch(a, /\d/, 'answers in words, not digits');
  }
  assert.deepEqual(COMMUNITY, { forum: 'https://malign.io/#adults-talk', wiki: 'https://malign.io/#adults-guide' });
  // the doors are made only in the function the right answer calls, never in a page's markup
  for (const page of ['playground/community.html', 'crossroads/community.html']) assert.doesNotMatch(read(page), /forum\.|wiki\./, page);
  assert.match(read('playground/community.js'), /if \(i === q\.right\) doors\(box\)/);
});

test('the adults’ community page is hidden until it runs: one switch, “Opening soon” until then, and the doors after', async () => {
  // The page itself never links to the forum or the wiki: until COMMUNITY_OPEN it says the community opens soon.
  const html = read('public/community.html');
  assert.doesNotMatch(html, /href="https:\/\/(?:forum|wiki)\./);
  assert.match(html, /<div id="doors">[\s\S]*Opening soon[\s\S]*<\/div>/);
  assert.match(read('public/community.js'), /import \{ COMMUNITY_OPEN, SITES \} from '\.\/config\.js'/);
  // The doors are made only when the switch is on (community.js, run here with a stand-in for the page).
  const { communityDoors } = await import('../public/community.js');
  const node = (tag) => ({ tag, children: [], append(...c) { this.children.push(...c); } });
  const hrefs = (n) => (typeof n === 'object' && n ? [...(n.href ? [n.href] : []), ...(n.children || []).flatMap(hrefs)] : []);
  globalThis.document = { createElement: node };
  try {
    const box = { children: ['Opening soon'], replaceChildren(...c) { this.children = c; } };
    communityDoors(box, false);
    assert.deepEqual(box.children, ['Opening soon'], 'closed: the card stays, nothing links anywhere');
    communityDoors(box, true);
    assert.deepEqual(box.children.flatMap(hrefs), ['https://forum.gameoflife.digital', 'https://wiki.gameoflife.digital/wiki/Charter', 'https://wiki.gameoflife.digital']);
  } finally { delete globalThis.document; }
  // The game uses the same switch: its community card is behind COMMUNITY_OPEN, for adults only.
  assert.match(read('public/app.js'), /COMMUNITY_OPEN && me && isAdult\(me\) \? card\(/);
});

test('the guide uses the game’s current symbol for the dukát', () => {
  const guide = read('public/wiki.html');
  assert.ok(guide.includes(`the dukát (${COIN.symbol})`));
  assert.ok(guide.includes(`symbol ${COIN.symbol})`));
});
