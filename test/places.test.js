// Pip's places for the Christmas launch: the twelve animals of the garden and the shop, the workshop's twelve
// stations, the journey's little game for kids, the community gate while the forum is not open, and the season
// shown on every page. All of it follows the roadmap (crossroads/roadmap.js), and none of it keeps or sends anything.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ANIMALS, cellsOf, fromYear } from '../playground/animals.js';
import { STATIONS, flight, groups, touching, period, shift, same } from '../playground/stations.js';
import { stamp, step, SHAPES } from '../playground/life-toy.js';
import { nextQuestion } from '../crossroads/next-animal.js';
import { STAGES, labelsFor, progress } from '../crossroads/roadmap.js';
import { YEARS, stationOn } from '../crossroads/season.js';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const read = (/** @type {string} */ f) => readFileSync(path.join(ROOT, f), 'utf8');
const N = 16;
const empty = (n = N) => Array(n * n).fill(0);
/** @param {[number, number][]} cells @param {[number, number]} [at] @param {number[]} [base] */
const put = (cells, at = [6, 6], base = empty()) => stamp(base, N, cells, at);
const shape = (/** @type {string} */ key, /** @type {[number, number]} */ at = [6, 6]) => put(SHAPES[key].cells, at);

test('the twelve animals are the roadmap’s, in its order, and each fits Pip’s garden', () => {
  const labels = labelsFor();
  assert.deepEqual(ANIMALS.map((a) => [a.key, a.name, a.emoji]), STAGES.map((s) => [labels[s.id].key, labels[s.id].name, labels[s.id].emoji]));
  for (const a of ANIMALS) {
    assert.ok(a.rows.length <= 8 && a.rows.every((r) => r.length <= 8 && /^[.#]+$/.test(r)), `${a.name} fits 8 by 8`);
    assert.ok(cellsOf(a.rows).length >= 12, `${a.name} is a real drawing`);
    // planted in the garden, every animal starts a story: it changes in the first generation
    const seed = stamp(empty(8), 8, cellsOf(a.rows));
    assert.notDeepEqual(step(seed, 8), seed, `${a.name} grows`);
  }
  // no two animals look the same
  assert.equal(new Set(ANIMALS.map((a) => a.rows.join('/'))).size, 12);
  assert.deepEqual(cellsOf(['#.', '.#']), [[0, 0], [1, 1]]);
});

test('this year’s animal comes first, then the zodiac goes round', () => {
  assert.deepEqual(fromYear('Horse').map((a) => a.name), ['Horse', 'Goat', 'Monkey', 'Rooster', 'Dog', 'Pig', 'Rat', 'Ox', 'Tiger', 'Rabbit', 'Dragon', 'Snake']);
  assert.deepEqual(fromYear('Rat').map((a) => a.name), ANIMALS.map((a) => a.name));
  assert.deepEqual(fromYear(undefined).map((a) => a.name), ANIMALS.map((a) => a.name), 'before 2025, or an unknown year: the usual order');
  for (const y of YEARS) assert.equal(fromYear(y.animal)[0].name, y.animal, `the Year of the ${y.sign} has its animal`);
});

test('the workshop’s twelve stations are the roadmap’s stages: animal, story and phase', () => {
  const labels = labelsFor();
  assert.deepEqual(STATIONS.map((s) => s.id), STAGES.map((s) => s.id));
  STATIONS.forEach((station, i) => {
    const stage = STAGES[i];
    assert.equal(station.animal, labels[stage.id].name, stage.id);
    assert.equal(station.emoji, labels[stage.id].emoji, stage.id);
    assert.deepEqual(station.myth, { name: stage.myth.name, line: stage.myth.line }, `${stage.id} carries its Greek story`);
    assert.ok(station.phase.startsWith(stage.phase), `${stage.id} is in ${stage.phase}`);
    if (stage.phase === 'A0') assert.equal(station.phase, 'A0, the preparation');
    else for (const v of [stage.versions[0], stage.versions[stage.versions.length - 1]]) assert.ok(station.phase.includes(v), `${stage.id} names version ${v}`);
    assert.ok(station.task.length > 20 && station.hint.length > 10, stage.id);
  });
  // where Pip is: the same station on the roadmap, in the season and in the workshop
  for (const day of ['2026-12-24', '2026-12-25']) assert.equal(stationOn(day).at, progress(day).at, day);
  // the stations are puzzles, never crypto: no money word, no chain
  for (const s of STATIONS) assert.doesNotMatch(`${s.task} ${s.hint} ${s.myth.line}`, /crypto|coin|wallet|token|chain|DAO|dukát|NFT|price|buy/i, s.id);
  // checked by the toy's own rules, on the device
  assert.match(read('playground/stations.js'), /^import \{ step, settle, living \} from '\.\/life-toy\.js';$/m);
});

test('every station accepts a right answer and refuses a wrong one, with a reason', () => {
  /** @type {Record<string, number[]>} */
  const right = {
    '01': shape('block'), '02': put([[1, 0], [2, 0], [0, 1], [3, 1], [1, 2], [2, 2]]), '03': shape('pulsar', [1, 1]), '04': shape('blinker'),
    '05': put([[0, 0], [2, 0], [4, 0], [1, 2], [3, 2]]), '06': put([[0, 0], [1, 0], [0, 1]]), '07': shape('glider'), '08': shape('rpent'),
    '09': shape('ship'), '10': put([[0, 0], [1, 0], [2, 0], [1, 2], [0, 3], [1, 3]]), '11': shape('glider'),
    '12': put(SHAPES.blinker.cells, [10, 10], put(SHAPES.block.cells, [9, 2], put(SHAPES.block.cells, [2, 2]))),
  };
  /** @type {Record<string, [number[], RegExp]>} */
  const wrong = {
    '01': [shape('blinker'), /changed after one generation/], '02': [shape('block'), /has 4 squares\. This station needs exactly six/],
    '03': [shape('blinker'), /after 2 generations\. This station needs exactly three/], '04': [shape('block'), /never moves/],
    '05': [shape('rpent'), /touch/], '06': [shape('blinker'), /did not settle/], '07': [shape('block'), /does not fly/],
    '08': [shape('glider'), /At the most, 5 squares/], '09': [shape('glider'), /on the slant/], '10': [shape('block'), /never changed at all/],
    '11': [shape('blinker'), /home after only 2 generations/], '12': [shape('block'), /one group/],
  };
  for (const s of STATIONS) {
    const yes = s.check(right[s.id], N), [board, why] = wrong[s.id], no = s.check(board, N), none = s.check(empty(), N);
    assert.equal(yes.ok, true, `${s.id} ${s.animal}: ${yes.said}`);
    assert.equal(no.ok, false, `${s.id} ${s.animal} refuses`);
    assert.match(no.said, why, `${s.id}: ${no.said}`);
    assert.equal(none.ok, false);
    assert.match(none.said, /The board is empty/);
  }
  // more ways to be wrong, each told kindly
  const pig = STATIONS[11];
  assert.match(pig.check(put(SHAPES.block.cells, [10, 10], put(SHAPES.block.cells, [9, 2], put(SHAPES.block.cells, [2, 2]))), N).said, /nothing moves any more/);
  assert.match(STATIONS[5].check(shape('block'), N).said, /Start with exactly three squares\. Yours has 4 squares/);
  assert.match(STATIONS[7].check(put([[0, 0], [1, 0], [2, 0], [3, 0], [4, 0], [5, 0], [6, 0]]), N).said, /six squares or fewer/);
});

test('the puzzles’ helpers: flight, groups, touching, period', () => {
  assert.deepEqual(flight(shape('glider'), N), { p: 4, dx: 1, dy: 1 });
  const ship = flight(shape('ship'), N);
  assert.ok(ship && ship.p === 4 && (ship.dx === 0 || ship.dy === 0) && Math.abs(ship.dx + ship.dy) === 2, JSON.stringify(ship));
  assert.equal(flight(shape('block'), N), null);
  assert.equal(flight(empty(), N), null);
  // blocks all the way round look the same when moved, but nothing travels: not a flyer
  let row = empty();
  for (let x = 0; x < N; x += 4) row = put(SHAPES.block.cells, [x, 2], row);
  assert.equal(flight(row, N), null);
  assert.deepEqual(shift(shift(shape('glider'), N, 3, -2), N, -3, 2), shape('glider'));
  assert.ok(same(shift(row, N, 4, 0), row));
  assert.equal(groups(row, N), 4);
  assert.equal(groups(put([[15, 0], [0, 0]], [0, 0]), N), 1, 'the board wraps: the two edges touch');
  assert.equal(touching(put([[0, 0], [2, 0]]), N), false);
  assert.equal(touching(put([[0, 0], [1, 1]]), N), true, 'a corner counts');
  assert.equal(period(shape('blinker'), N, 10), 2);
  assert.equal(period(shape('pulsar', [1, 1]), N, 10), 3);
  assert.equal(period(shape('glider'), N, 100), 64, 'round the board and home again');
  assert.equal(period(shape('rpent'), N, 10), 0);
});

test('which animal comes next: three in the zodiac’s order, the fourth to find, and the round goes on after the Pig', () => {
  const animals = STAGES.map((s) => labelsFor()[s.id]);
  const names = animals.map((a) => a.name);
  let seed = 3;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let round = 0; round < 200; round++) {
    const q = nextQuestion(animals, { rand });
    const at = names.indexOf(q.shown[0].name);
    assert.deepEqual(q.shown.map((a) => a.name), [0, 1, 2].map((k) => names[(at + k) % 12]));
    assert.equal(q.answer.name, names[(at + 3) % 12]);
    assert.equal(q.choices.length, 3);
    assert.equal(new Set(q.choices).size, 3, 'three different animals');
    assert.ok(q.choices.includes(q.answer));
    for (const c of q.choices) assert.ok(c === q.answer || !q.shown.includes(c), 'never one already shown');
    assert.notEqual(nextQuestion(animals, { avoid: q.start, rand }).start, q.start, 'the next question is a new one');
  }
  // after the Pig comes the Rat
  const last = nextQuestion(animals, { rand: () => 10 / 12 + 0.01 });
  assert.deepEqual([...last.shown.map((a) => a.name), last.answer.name], ['Dog', 'Pig', 'Rat', 'Ox']);
  assert.throws(() => nextQuestion(animals.slice(0, 3)), /whole parade/);
});

// A very small page, enough for the guardian's gate: elements that hold children, take clicks and take the focus.
class Node {
  /** @param {string} tag */
  constructor(tag) { this.tagName = tag.toUpperCase(); /** @type {any[]} */ this.children = []; /** @type {Record<string, Function[]>} */ this.on = {}; this.textContent = ''; this.className = ''; }
  /** @param {...any} c */ append(...c) { this.children.push(...c); }
  /** @param {...any} c */ replaceChildren(...c) { this.children = [...c]; }
  /** @param {string} type @param {Function} f */ addEventListener(type, f) { (this.on[type] ||= []).push(f); }
  click() { for (const f of this.on.click || []) f({}); }
  focus() { /** @type {any} */ (globalThis).document.activeElement = this; }
  /** @returns {any[]} */ all() { return this.children.flatMap((c) => [c, ...(c instanceof Node ? c.all() : [])]); }
}
const words = (/** @type {Node} */ n) => n.all().map((c) => (typeof c === 'string' ? c : c.textContent)).join(' ');

test('the community gate while the forum is not open: the question still works, then "opening soon", with no link', async () => {
  /** @type {any} */ (globalThis).document = { createElement: (/** @type {string} */ t) => new Node(t), getElementById: () => null, activeElement: null };
  const source = read('playground/community.js');
  assert.equal(source, read('crossroads/community.js'), 'one file, two copies');
  const gate = await import('../playground/community.js');
  assert.equal(gate.OPEN, false, 'hidden until the forum runs');
  const answer = async (/** @type {typeof gate} */ mod, /** @type {boolean} */ rightly, hostname = 'malign.io') => {
    const box = new Node('div');
    box.ownerDocument = { location: { hostname, hash: '#adults-guide' } };
    mod.guardianGate(/** @type {any} */ (box), 0);
    const buttons = box.children[1].children, q = mod.GATE[0];
    assert.match(box.children[0].textContent, /^For grown-ups: What is seven times eight\?$/);
    buttons[rightly ? q.right : (q.right + 1) % 3].click();
    return box;
  };
  // a wrong answer: still the question, and a word for the child
  const wrong = await answer(gate, false);
  assert.equal(wrong.children[2].textContent, 'Not quite. Ask a grown-up to help.');
  assert.equal(wrong.all().filter((n) => n.tagName === 'A').length, 0);
  // the right answer: opening soon, no link anywhere, and the keyboard stays on the message
  const soon = await answer(gate, true);
  assert.match(words(soon), /The forum and the guide are opening soon/);
  assert.equal(soon.all().filter((n) => n.tagName === 'A').length, 0);
  assert.doesNotMatch(JSON.stringify(soon.all().map((n) => n.href || '')), /forum\.|wiki\./);
  assert.equal(/** @type {any} */ (globalThis).document.activeElement, soon.children[0]);
  // even when switched on, both doors lead through the crossroads
  const open = await import(`data:text/javascript,${encodeURIComponent(source.replace('export const OPEN = false;', 'export const OPEN = true;'))}`);
  for (const host of ['malign.me', 'www.malign.me', 'malign.tech', 'shop.malign.tech', 'shop.malign.me', 'malign.shop', 'unknown', '']) {
    const box = await answer(open, true, host);
    assert.equal(box.all().filter(n => n.tagName === 'A').length, 0, host);
    assert.doesNotMatch(words(box), /adults|forum|wiki/i);
    assert.equal(globalThis.document.activeElement, box.children[0]);
  }
  const www = await answer(open, true, 'www.malign.io');
  assert.equal(www.all().filter(n => n.tagName === 'A').length, 2);
  const doors = await answer(open, true);
  assert.equal(globalThis.document.activeElement, doors.children[0]);
  assert.deepEqual(doors.all().filter((n) => n.tagName === 'A').map((a) => a.href), [gate.COMMUNITY.forum, gate.COMMUNITY.wiki]);
});

test('the season is shown, quietly, on every page of the crossroads and of Pip’s places', () => {
  const pages = { 'crossroads/index.html': 'crossroads/crossroads.js', 'crossroads/roadmap.html': 'crossroads/journey.js', 'crossroads/community.html': 'crossroads/community-page.js',
    'playground/kids.html': 'playground/kids.js', 'playground/teens.html': 'playground/teens.js', 'playground/shop.html': 'playground/shop.js', 'shop-adults/catalogue.html': 'playground/shop.js', 'playground/community.html': 'playground/community-page.js' };
  for (const [page, script] of Object.entries(pages)) {
    assert.match(read(page), /<p class="season" id="season"><\/p>/, page);
    assert.match(read(page), new RegExp(`<script type="module" src="${path.basename(script)}">`), page);
    assert.match(read(script), /import \{[^}]*\bseasonLine\b[^}]*\} from '\.\/season\.js';/, script);
    assert.match(read(script), /\('season'\)\)?\.textContent = seasonLine\(\);/, script);
  }
});

test('Pip’s journey: a part for kids first, with no money or chain words, then a clear part for grown-ups', () => {
  const page = read('crossroads/roadmap.html');
  const kidsAt = page.indexOf('<section class="j-kids"'), grownAt = page.indexOf('<section class="j-grown"');
  assert.ok(kidsAt > 0 && grownAt > kidsAt);
  assert.match(page.slice(kidsAt, grownAt), /<h2 class="j-part" id="kids-title">For kids<\/h2>/);
  assert.match(page.slice(grownAt), /^<section class="j-grown"[^>]* aria-labelledby="grown-title" data-grown>\s*<h2 class="j-part" id="grown-title">For grown-ups<\/h2>/);
  for (const id of ['now-title', 'stations-title', 'versions-title', 'calendar-title', 'decisions-title']) assert.ok(page.indexOf(`id="${id}"`) > grownAt, `${id} is for grown-ups`);
  const kids = page.slice(kidsAt, grownAt) + (read('crossroads/journey.js').match(/\$\('kids-say'\)\.textContent = `([^`]+)`/) || ['', ''])[1];
  assert.match(kids, /Pip is a little ghost/);
  assert.doesNotMatch(kids.replace(/<[^>]+>/g, ' '), /crypto|coin|wallet|token|chain|DAO|dukát|NFT|validator|money|price|buy/i);
  // the only place the kids' part points to is Pip's garden
  assert.deepEqual([...page.slice(kidsAt, grownAt).matchAll(/href="([^"]+)"/g)].map((m) => m[1]), ['https://malign.tech/garden/']);
  assert.match(page, /Which animal comes next\?/);
});

test('the garden: picture seeds, a sticker sheet that belongs to the world, and a picture saved on the device', () => {
  const page = read('playground/kids.html'), script = read('playground/kids.js');
  assert.match(page, /The stickers belong to this world\./);
  assert.match(page, /Save a picture of my garden/);
  // no reading needed: every seed is a picture with a name for screen readers; Play has a drawn sign
  assert.match(script, /setAttribute\('aria-label', i === 0 && year \? `Plant the \$\{animal\.name\}, this year’s animal` : `Plant the \$\{animal\.name\}`\)/);
  assert.match(page, /id="play"[^>]*class|class="[^"]*icon-play[^"]*" id="play"/);
  // the picture is made on the canvas and handed to the browser to save: nothing is sent
  assert.match(script, /canvas\.toBlob/);
  assert.match(script, /download: 'my-garden\.png'/);
  // the stickers live in the world, and the world is kept only when the child asks
  assert.match(script, /world\.stickers\.push/);
  assert.match(script, /\$\('keep'\)\.addEventListener\('click'/);
  assert.doesNotMatch(script, /localStorage/, 'only garden-saves.js touches the storage');
});

test('the workshop: no door to the adults’ game, a card for the 18th birthday, and the open code', () => {
  const page = read('playground/teens.html'), script = read('playground/teens.js');
  for (const text of [page, script, read('playground/stations.js')]) assert.doesNotMatch(text, /gameoflife\.digital/);
  const card = page.slice(page.indexOf('<section class="turn-18"'), page.indexOf('</section>', page.indexOf('<section class="turn-18"')));
  assert.match(card, /When you turn 18/);
  assert.match(card, /opens to you on your 18th birthday/);
  assert.doesNotMatch(card, /<a /);
  assert.match(page, /href="life-toy\.js">Read the code<\/a>/);
  assert.match(page, /Solved puzzles stay solved on this device only\. Nothing is sent\./);
  assert.match(page, /id="forget-solved"/);
});

test('the shop: a sticker for the postcard, still nothing to buy for kids, and one green button at a time', () => {
  const page = read('playground/ideas.html'), script = read('playground/ideas.js');
  const kidsShelf = page.slice(page.indexOf('<section id="kids-shelf"'), page.indexOf('</section>', page.indexOf('<section id="kids-shelf"')));
  assert.match(kidsShelf, /<fieldset class="sticker-pick(?: tw:[a-z0-9:-]+)*" id="sticker-pick">/);
  assert.match(script, /drawSticker\(g, sticker\(\)/);
  assert.match(script, /make\.classList\.remove\('go'\)/);
  assert.doesNotMatch(page, /gameoflife\.digital|Buying is not open yet/);
  const catalogue = read('shop-adults/catalogue.html');
  assert.match(catalogue, /Buying is not open yet/);
  assert.match(catalogue, /https:\/\/gameoflife\.digital\/books\.html/);
});

test('Mars’ map: no two stops of an island share a picture', () => {
  const islands = read('crossroads/map.html').split('<section class="m-island').slice(1).map((list) => [...list.split('</section>')[0].matchAll(/<span class="(pl-thumb[^"]*)" data-place="(\w+)"/g)].map((m) => m[1] + ' ' + m[2])).filter((list) => list.length);
  assert.equal(islands.length, 5);
  for (const pictures of islands) assert.deepEqual([...new Set(pictures)], pictures);
});

test('the roadmap keeps the grown-ups’ part from a visitor who has not chosen an age, like every other page', () => {
  for (const site of ['crossroads', 'playground']) {
    const shell = read(site + '/shell.js');
    assert.match(shell, /let hideGrown = true;/);
    assert.match(shell, /else if \(!location\.hash\) hideGrown = true;/);
    assert.doesNotMatch(shell, /const roadmap = /);
  }
});
