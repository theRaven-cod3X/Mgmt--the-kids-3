// The match against Beep and the way of a world, on the wallet's page and in the desktop app.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as B from '../tools/dukat-chain/cmd/dukat-wallet/page/beep.js';
import { first, FIRST, nextStep, PLANET, WIDTHS } from '../tools/dukat-chain/cmd/dukat-wallet/page/steps.js';

const roll = (seed) => () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
/** A piece with some life on it, one bit a square. */
const bits = (seed) => { const r = roll(seed); return Uint8Array.from({ length: (B.GROUND * B.GROUND) / 8 }, () => (r() < 0.2 ? 1 << Math.floor(r() * 8) : 0)); };
const drawn = (seed) => { const board = B.ground(bits(seed)); B.drawFor(board, B.INK, roll(seed + 1)); return board; };

test('Beep joins at one of the widths that a world really has, before it is a planet', () => {
  assert.deepEqual([WIDTHS[0], WIDTHS.at(-1)], [FIRST, PLANET]);
  assert.ok(WIDTHS.includes(B.BEEP_JOINS) && B.BEEP_JOINS < PLANET);
  assert.equal(B.BEEP_JOINS, 8192);
});

test('nobody draws over what lives, and Beep never uses more squares than the player', () => {
  for (let seed = 1; seed <= 12; seed++) {
    const wild = B.ground(bits(seed)), mine = drawn(seed), both = B.answer(mine), used = B.held(mine, B.YOU), his = B.held(both, B.BEEP);
    assert.ok(used > 0 && used <= B.INK, String(used));
    assert.ok(his > 0 && his <= used, his + ' of ' + used);
    wild.forEach((v, i) => { if (v) assert.equal(both[i], B.WILD); });
    mine.forEach((v, i) => { if (v) assert.equal(both[i], v); });
  }
});

test('the same drawing on the same piece always ends the same way', () => {
  const ends = [1, 2].map(() => B.life(B.answer(drawn(7))).to(B.RUN));
  assert.deepEqual(ends[0], ends[1]);
});

test('both sides win some matches when the player draws by chance', () => {
  const won = { you: 0, beep: 0, draw: 0 };
  for (let seed = 1; seed <= 40; seed++) won[B.winner(B.life(B.answer(drawn(seed))).to(B.RUN))]++;
  assert.ok(won.you >= 5 && won.beep >= 5, JSON.stringify(won));
});

test('no drawing is a sure way to beat Beep', () => {
  const recipes = { 'three in a row': ['###', 1], 'many threes': ['###', 20], blocks: ['##|##', 15], 'r-pentominoes': ['.##|##.|.#.', 12], 'one long line': ['#'.repeat(60), 1] };
  for (const [name, [shape, times]] of Object.entries(recipes)) {
    let won = 0;
    for (let seed = 1; seed <= 120; seed++) {
      const board = B.ground(bits(seed)), r = roll(seed + 99);
      for (let i = 0, left = B.INK; i < times; i++) left -= B.put(board, shape.split('|'), Math.floor(r() * B.GROUND), Math.floor(r() * B.GROUND), left);
      won += B.winner(B.life(B.answer(board)).to(B.RUN)) === 'you' ? 1 : 0;
    }
    assert.ok(won <= 96, name + ' wins ' + won + ' of 120');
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
