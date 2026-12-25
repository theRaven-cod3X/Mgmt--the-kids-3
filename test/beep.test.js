// The match against Beep and the way of a world, on the wallet's page and in the desktop app.
import { test } from 'node:test';
import assert from 'node:assert/strict';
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

test('nobody draws over what lives, and Beep never uses more squares than the player, now and next', () => {
  for (let seed = 1; seed <= 12; seed++) {
    const { now, later, used, all } = drawTwice(B.ground(bits(seed)), byChance(seed + 1));
    assert.ok(used > 0 && used <= B.INK && B.held(later, 1) <= B.INK);
    assert.equal(all.length, B.RUN + 1);
    const his = B.held(all[0], B.BEEP);
    assert.ok(his <= used, his + ' of ' + used);
    now.forEach((v, i) => { if (v) assert.equal(all[0][i], v); });
    // What was there one generation before the second drawing, and what stands there with both drawings.
    const before = B.life(all[0]).to(B.NEXT), after = all[B.NEXT];
    before.forEach((v, i) => { if (v) assert.equal(after[i], v); });
    const mine = B.held(after, B.YOU) - B.held(before, B.YOU);
    assert.ok(mine <= B.held(later, 1) && B.held(after, B.BEEP) - B.held(before, B.BEEP) <= mine);
  }
});

test('the next board is what the first one becomes', () => {
  const board = B.ground(bits(3));
  assert.deepEqual(B.ahead(board), B.life(board).to(B.NEXT));
  assert.deepEqual(B.onward(board, new Uint8Array(board.length), 0).at(-1), B.life(board).to(B.RUN), 'without a drawing it only lives on');
});

test('the same drawings on the same piece always end the same way', () => {
  assert.deepEqual(match(7, byChance(8)), match(7, byChance(8)));
});

test('both sides win some matches when the player draws by chance', () => {
  const won = { you: 0, beep: 0, draw: 0 };
  for (let seed = 1; seed <= 40; seed++) won[B.winner(match(seed, byChance(seed + 1)))]++;
  assert.ok(won.you >= 5 && won.beep >= 5, JSON.stringify(won));
});

test('no shape is a sure way to beat Beep', () => {
  for (const [name, shape] of Object.entries({ threes: '###', blocks: '##|##', 'r-pentominoes': '.##|##.|.#.', 'a line': '#'.repeat(10), acorns: '.#.....|...#...|##..###' })) {
    let won = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const r = roll(seed + 99);
      const how = (board, left) => { for (let i = 0; i < 5; i++) left -= B.put(board, shape.split('|'), Math.floor(r() * B.GROUND), Math.floor(r() * B.GROUND), left); return left; };
      won += B.winner(match(seed, how)) === 'you' ? 1 : 0;
    }
    assert.ok(won <= 17, name + ' win ' + won + ' of 20');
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

test('who won is who has more living squares, and wild ones count for nobody', () => {
  const board = (you, beep) => Uint8Array.from({ length: 100 }, (_, i) => (i < you ? B.YOU : i < you + beep ? B.BEEP : B.WILD));
  assert.deepEqual([board(3, 2), board(2, 3), board(2, 2)].map(B.winner), ['you', 'beep', 'draw']);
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
