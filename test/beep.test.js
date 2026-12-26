// The match against Beep and the way of a world, on the wallet's page and in the desktop app.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as B from '../tools/dukat-chain/cmd/dukat-wallet/page/beep.js';
import { first, FIRST, nextStep, PLANET, WIDTHS } from '../tools/dukat-chain/cmd/dukat-wallet/page/steps.js';

const roll = (seed) => () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
/** A piece with some life on it, one bit a square. */
const bits = (seed) => { const r = roll(seed); return Uint8Array.from({ length: (B.GROUND * B.GROUND) / 8 }, () => (r() < 0.2 ? 1 << Math.floor(r() * 8) : 0)); };
/** One draw of a player on both boards, and every board until the next draw. "how" draws and gives how many squares are left. */
function drawTwice(board, how) {
  const now = board.slice(), left = how(now, B.INK), plain = B.ahead(now), next = plain.slice();
  how(next, B.INK);
  const later = next.map((v, i) => (v && !plain[i] ? 1 : 0));
  return { now, later, used: B.INK - left, all: B.onward(now, later, B.INK - left) };
}
/** A whole match. */
function match(seed, how) {
  let board = B.ground(bits(seed));
  for (let draw = 0; draw < B.DRAWS; draw++) board = drawTwice(board, how).all.at(-1);
  return board;
}
const byChance = (seed) => { const r = roll(seed); return (board, left) => B.drawFor(board, left, r); };

test('Beep joins at one of the widths that a world really has, before it is a planet', () => {
  assert.deepEqual([WIDTHS[0], WIDTHS.at(-1)], [FIRST, PLANET]);
  assert.ok(WIDTHS.includes(B.BEEP_JOINS) && B.BEEP_JOINS < PLANET);
  assert.equal(B.BEEP_JOINS, 8192);
});

const nextOf = (/** @type {Uint8Array} */ board, generations = B.NEXT) => B.later(board, generations);

test('Pip and Beep draw on the next board only, on free squares, each with up to 5% fewer squares than the player', () => {
  for (let seed = 1; seed <= 12; seed++) {
    const { now, later, used, all } = drawTwice(B.ground(bits(seed)), byChance(seed + 1));
    assert.ok(used > 0 && used <= B.INK && B.held(later, 1) <= B.INK);
    assert.equal(all.length, B.RUN + 1);
    assert.deepEqual(all[0], now, 'nobody answers on the first board');
    // What was there without the second drawing, and what stands there with all three.
    const before = nextOf(now), after = all[B.NEXT], more = (who) => B.held(after, who) - B.held(before, who);
    before.forEach((v, i) => { if (v) assert.equal(after[i], v); });
    const all2 = used + more(B.YOU);
    assert.ok(more(B.YOU) <= B.held(later, 1));
    for (const who of [B.PIP, B.BEEP]) assert.ok(more(who) <= all2 && more(who) >= 0.95 * all2, more(who) + ' of ' + all2);
  }
});

test('the next board is what the first one becomes', () => {
  const board = B.ground(bits(3));
  assert.deepEqual(B.ahead(board), nextOf(board));
  assert.deepEqual(B.onward(board, new Uint8Array(board.length), 0).at(-1), nextOf(board, B.RUN), 'without a drawing it only lives on');
});

test('the same drawings on the same piece always end the same way', () => {
  assert.deepEqual(match(7, byChance(8)), match(7, byChance(8)));
});

test('all three win some matches when the player draws by chance', () => {
  const won = { you: 0, pip: 0, beep: 0, draw: 0 };
  for (let seed = 1; seed <= 40; seed++) won[B.winner(match(seed, byChance(seed + 1)))]++;
  assert.ok(Math.min(won.you, won.pip, won.beep) >= 5, JSON.stringify(won));
});

test('Beep brings chaos: with him the two others have less than without him', () => {
  let less = 0;
  for (let seed = 1; seed <= 20; seed++) {
    const { now, later, used } = drawTwice(B.ground(bits(seed)), byChance(seed + 1)), mine = B.join(nextOf(now), later, B.YOU);
    const pip = B.answer(mine, B.PIP, B.fewer(used)), both = B.answer(pip, B.BEEP, B.fewer(used));
    const left = (board) => { const then = nextOf(board); return B.held(then, B.YOU) + B.held(then, B.PIP); };
    less += left(both) < left(pip) ? 1 : 0;
  }
  assert.ok(less >= 15, less + ' of 20');
});

test('no shape is a sure way to win', () => {
  for (const [name, shape] of Object.entries({ threes: '###', blocks: '##|##', 'r-pentominoes': '.##|##.|.#.', 'a long line': '#'.repeat(36), acorns: '.#.....|...#...|##..###' })) {
    let won = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const r = roll(seed + 99);
      const how = (board, left) => { for (let i = 0; i < 12; i++) left -= B.put(board, shape.split('|'), Math.floor(r() * B.GROUND), Math.floor(r() * B.GROUND), left); return left; };
      won += B.winner(match(seed, how)) === 'you' ? 1 : 0;
    }
    assert.ok(won <= 15, name + ' win ' + won + ' of 20');
  }
});

test('a shape needs free squares and enough of them, and the board has no edge', () => {
  const board = new Uint8Array(B.GROUND * B.GROUND), [dot, block] = B.SHAPES;
  assert.equal(B.put(board, block.rows, 0, 0, 3), 0, 'too few left');
  assert.equal(B.held(board, B.YOU), 0);
  assert.equal(B.put(board, block.rows, B.GROUND - 1, B.GROUND - 1, 4), 4);
  assert.equal(board[0], B.YOU, 'it goes on at the other side');
  assert.equal(B.put(board, dot.rows, 0, 0, 9), 0, 'it is taken');
});

test('everybody can practise on the same ready pieces, each with life on it and room to draw', () => {
  for (let place = 0; place < 8; place++) {
    const piece = B.readyGround(place), alive = B.held(piece, B.WILD);
    assert.deepEqual(piece, B.readyGround(place));
    assert.notDeepEqual(piece, B.readyGround(place + 1));
    assert.ok(alive > 60 && alive < 800 && alive + piece.filter((v) => !v).length === B.GROUND ** 2, 'alive: ' + alive);
    const end = Array.from({ length: B.DRAWS }).reduce((board, _, i) => drawTwice(board, byChance(place * 9 + i + 1)).all.at(-1), piece);
    assert.ok(B.held(end, B.YOU) + B.held(end, B.PIP) + B.held(end, B.BEEP) > 0);
  }
});

test('the practice match is the window of the game, and it keeps nothing', () => {
  const read = (name) => readFileSync(new URL('../tools/dukat-chain/cmd/dukat-wallet/page/' + name, import.meta.url), 'utf8');
  // Only what a screen reader calls the board differs: one is a piece of the player's own world.
  const beep = (name) => /<dialog id="beep"[^]*?<\/dialog>/.exec(read(name))[0].replaceAll('the piece of your world', 'the board').replaceAll('the same piece', 'the same board');
  assert.equal(beep('life.html'), beep('game.html'));
  assert.match(read('beep-room.js'), /if \(piece\) keep\(/);
  const app = readFileSync(new URL('../apps/dukat/src/lib/ui/Beep.svelte', import.meta.url), 'utf8');
  assert.match(app, /if \(world\) keep\(/);
});

test('who won is who has the most living squares, and wild ones count for nobody', () => {
  const board = (you, pip, beep) => Uint8Array.from({ length: 100 }, (_, i) => (i < you ? B.YOU : i < you + pip ? B.PIP : i < you + pip + beep ? B.BEEP : B.WILD));
  assert.deepEqual([board(3, 2, 1), board(2, 4, 3), board(1, 2, 3), board(3, 1, 3)].map(B.winner), ['you', 'pip', 'beep', 'draw']);
});

test('a world always has one next step', () => {
  const w = { id: 'a', settled: true, side: 64, generations: 240, next: {} }, wide = { ...w, side: B.BEEP_JOINS };
  const looks = { world: 'a', found: false }, found = { world: 'a', found: true };
  const met = { [B.BEEP_JOINS]: { won: false } };
  for (const [step, ...given] of [
    ['pip', { ...w, settled: false }], ['grow', w], ['stake', { ...w, next: undefined, asked: {} }], ['look', { ...w, asked: {}, stake: '1 DUKT' }],
    ['looking', { ...w, asked: {}, stake: '1 DUKT' }, looks], ['finish', { ...w, asked: {}, stake: '1 DUKT' }, found],
    ['playing', { ...wide, next: undefined, playing: {} }], ['beep', wide], ['grow', wide, null, met], ['grow', { ...wide, side: B.BEEP_JOINS / 2 }],
    ['beep', { ...wide, side: PLANET, next: undefined }, null, met], ['vote', { ...w, side: 512, next: undefined }], ['empty', { ...w, generations: 0, next: undefined }],
    ['join', { ...w, side: PLANET, next: undefined, opens: true, joins: true }, null, { [PLANET]: {} }],
    ['planet', { ...w, side: PLANET, next: undefined, opens: true }, null, { [PLANET]: {} }], ['done', { ...w, side: PLANET, next: undefined }, null, { [PLANET]: {} }],
    ['visit', { ...w, side: PLANET, next: undefined, planet: {} }, null, { [PLANET]: {} }],
    ['planet-look', { ...w, sought: { mine: true } }], ['planet-looking', { ...w, sought: { mine: true } }, { ...looks, planet: true }], ['planet-found', { ...w, sought: { mine: true } }, { ...found, planet: true }],
  ]) assert.equal(nextStep(given[0], given[1] ?? null, given[2] ?? {}), step, step + ' ' + JSON.stringify(given));
});

test('the page opens with the world that needs its player, and then with the widest', () => {
  const worlds = [{ id: 'a', settled: true, side: 64, generations: 1 }, { id: 'b', settled: true, side: 512, generations: 1 }];
  assert.equal(first(worlds, null)?.id, 'b');
  assert.equal(first(worlds, { world: 'a', found: true })?.id, 'a');
  assert.equal(first([], null), undefined);
});
