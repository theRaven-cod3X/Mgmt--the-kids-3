// Pip asks for help by age: what each kind of page shows on his card and on the journey. Kids and teenagers are asked
// for drawings, songs, ideas, puzzles and code, never for money and never for a name; adults also see the game's donate
// page; Mars and the journey show youth activities only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { choicesFor, ASKS, ASKED, GROUPS, GAMES, PLACES, AUDIENCES, waysFor, pipSays, saucer, shipPicture } from '../crossroads/pip-help.js';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const MONEY = /donat|money|coffee|latte|price|pay(?!ing\b)|buy|€|EUR|USD|crypto|wallet/i;
/** every word a group of ways shows */
const words = (group) => [...group.ways.flatMap((w) => [w.title, w.line]), group.note].join(' ');

test('kids are asked for drawings, songs and ideas on a postcard: never money, never a name, only Pip’s own places', () => {
  const [kids, ...more] = waysFor('kids');
  assert.equal(more.length, 0, 'a kids’ page shows only the kids’ ways');
  assert.deepEqual(kids.ways.map((w) => w.key), ['drawing', 'song', 'idea']);
  assert.doesNotMatch(words(kids).replace(GROUPS.kids.note, ''), MONEY);
  assert.match(GROUPS.kids.note, /never pay/i);
  assert.match(GROUPS.kids.note, /never write your name/i);
  for (const way of kids.ways) {
    assert.ok(!way.money, way.key);
    assert.ok(['garden', 'workshop', 'ideas'].includes(/** @type {string} */ (way.to)), `${way.key} stays in Pip’s own places`);
    assert.doesNotMatch(String(way.href), /gameoflife\.digital|roadmap|github|#donate/, way.key);
  }
  assert.match(kids.ways.find((w) => w.key === 'idea')?.line || '', /grown-up/, 'the postcard can be shown to a grown-up');
  // on the shop, the postcard is right here: the way just closes the card
  assert.ok(waysFor('kids', { here: 'ideas' })[0].ways.every((w) => w.here));
});

test('teenagers: ideas, drawings, songs, puzzles in the workshop and code in the workshop, never money', () => {
  const [teens, ...more] = waysFor('teens');
  assert.equal(more.length, 0);
  assert.deepEqual(teens.ways.map((w) => w.to), ['ideas', 'workshop', 'workshop']);
  assert.match(words(teens), /drawings/); assert.match(words(teens), /songs/); assert.match(words(teens), /puzzles/i);
  assert.match(teens.ways.find((w) => w.key === 'code')?.line || '', /workshop/);
  assert.doesNotMatch(words(teens).replace(GROUPS.teens.note, ''), MONEY);
  assert.ok(teens.ways.every((w) => !w.money && !String(w.href).includes('gameoflife.digital')));
});

test('adults: ideas and feedback, drawings and worlds, songs, code, a donation on the game’s donate page, and later a node', () => {
  const [adults] = waysFor('adults', { links: { life: './' } });
  assert.deepEqual(adults.ways.map((w) => w.key), ['feedback', 'worlds', 'song', 'code', 'donate', 'node']);
  const donate = adults.ways.find((w) => w.money);
  assert.equal(donate?.href, 'https://gameoflife.digital/#donate');
  assert.equal(PLACES.donate, 'https://gameoflife.digital/#donate');
  assert.equal(adults.ways.find((w) => w.key === 'worlds')?.href, './', 'the game on this very site');
  const node = adults.ways.find((w) => w.key === 'node');
  assert.ok(node?.later && node.href === null, 'the node is for later: nowhere to go yet');
  assert.match(GROUPS.adults.note, /only if you want/i, 'no pressure');
  // the only way that costs money is the adults’ donation
  assert.deepEqual(Object.entries(ASKS).flatMap(([g, ways]) => ways.filter((w) => w.money).map((w) => `${g}:${w.key}`)), ['adults:donate']);
});

test('shared pages have no adult game or payment choices', () => {
  const groups = waysFor('everyone');
  assert.deepEqual(groups.map((g) => g.title), ['For kids', 'For teenagers']);
  for (const g of groups) assert.ok(g.ways.every((w) => !w.money && !String(w.href).includes('#donate')), g.group);
  for (const audience of ['kids', 'teens', 'everyone']) {
    const choices = choicesFor(audience), ways = waysFor(audience).flatMap((g) => g.ways);
    for (const { href } of [...choices, ...ways]) assert.match(href, /^https:\/\/(shop\.)?malign\.(me|tech|io)(\/|$)/);
    assert.equal(choices.find((c) => c.key === 'ideas').href, audience === 'teens' ? 'https://shop.malign.tech' : 'https://shop.malign.me');
  }
  for (const g of groups) for (const way of g.ways.filter((w) => w.to === 'ideas')) {
    assert.equal(way.href, g.group === 'kids' ? 'https://shop.malign.me' : 'https://shop.malign.tech');
  }
  assert.deepEqual(Object.keys(ASKED), Object.keys(AUDIENCES), 'every page that lists games also asks');
  assert.throws(() => waysFor(/** @type {any} */ ('pirates')), /No audience/);
});

test('no pressure: no counts, no streaks, no deadlines, and always a “Not now”', () => {
  const all = [...Object.values(ASKS).flat().flatMap((w) => [w.title, w.line]), ...Object.values(GROUPS).map((g) => g.note), pipSays('kids'), pipSays('everyone')].join(' ');
  assert.doesNotMatch(all, /streak|points|score|reward|hurry|last chance|only today|before it’s too late|\d+ (times|people)/i);
  const source = readFileSync(path.join(ROOT, 'crossroads/pip-help.js'), 'utf8');
  assert.match(source, /'Not now'/);
  assert.match(readFileSync(path.join(ROOT, 'crossroads/pip-help.css'), 'utf8'), /\.pip-help-close \{\s*position: sticky/, '“Not now” stays in sight');
});

test('the story: Pip flew from Mars, his home, in his little spaceship; only on the adults’ pages he can’t land it yet', () => {
  for (const audience of /** @type {const} */ (['kids', 'teens', 'adults', 'everyone'])) {
    assert.match(pipSays(audience), /from Mars, my home, in my little spaceship/);
    assert.match(pipSays(audience), audience === 'adults' ? /can’t land on my own/ : /Now I’ve landed on Earth/);
  }
  assert.match(saucer(), /class="pip-ship"/);
  assert.match(shipPicture(), /pip-ship/);
  assert.doesNotMatch(saucer() + shipPicture(), /style=|href=|url\(|<image|<script/, 'a plain drawing: nothing loaded, no inline style (the playground’s CSP)');
  const journey = readFileSync(path.join(ROOT, 'crossroads/journey.js'), 'utf8');
  assert.match(journey, /saucer\(PIP\)/, 'the map shows Pip’s ship');
  assert.match(journey, /waysList\('kids'\)/, 'the kids’ part shows only the kids’ ways');
  assert.match(journey, /waysList\('everyone'/);
  assert.match(journey, /closesCycle\(stage\) \? `To the next cycle’s station/, 'the last station hands its work to the next cycle');
  const page = readFileSync(path.join(ROOT, 'crossroads/roadmap.html'), 'utf8');
  for (const said of ['his little spaceship', 'id="kids-help"', 'id="grown-help"', 'speaks through ChatGPT', 'a voice of his own']) assert.ok(page.includes(said), said);
  assert.equal(GAMES.journey.href, 'https://malign.io/roadmap.html');
});
