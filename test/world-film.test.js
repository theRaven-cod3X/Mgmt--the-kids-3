// The film of a finished world: its pictures, and the GIF for browsers that can't write an MP4.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { STEPS, dice, field } from '../public/world-rules.js';
import { lengthOf, pictures, rgb } from '../public/world-film.js';
import { gif } from '../public/gif.js';

/** A plain GIF reader for whole pictures. @param {Uint8Array} b */
function readGif(b) {
  const at = (/** @type {number} */ i) => b[i] | (b[i + 1] << 8), found = [];
  let i = 13 + 48;
  while (b[i] !== 0x3B) {
    if (b[i] === 0x21) { i += 2; while (b[i]) i += b[i] + 1; i++; continue; }
    assert.equal(b[i], 0x2C);
    const many = at(i + 5) * at(i + 7), data = [], out = [];
    i += 11;
    while (b[i]) { data.push(...b.subarray(i + 1, i + 1 + b[i])); i += b[i] + 1; }
    i++;
    /** @type {number[][]} */
    let codes = [];
    let width = 5, bit = 0, before = null;
    for (;;) {
      let code = 0;
      for (let k = 0; k < width; k++, bit++) code |= ((data[bit >> 3] >> (bit & 7)) & 1) << k;
      if (code === 17) break;
      if (code === 16) { codes = Array.from({ length: 18 }, (_, k) => [k]); width = 5; before = null; continue; }
      assert.ok(code <= codes.length, 'a code nobody has named yet');
      const run = codes[code] || [.../** @type {number[]} */ (before), /** @type {number[]} */ (before)[0]];
      out.push(...run);
      if (before && codes.length < 4096) codes.push([...before, run[0]]);
      if (codes.length === 1 << width && width < 12) width++;
      before = run;
    }
    assert.ok(Math.ceil(bit / 8) === data.length, 'nothing is left over');
    assert.equal(out.length, many);
    found.push(Uint8Array.from(out));
  }
  return found;
}

test('a GIF gives back every point, also after its table of codes is full', () => {
  const roll = dice(4), n = 200;
  const list = [new Uint8Array(n * n), Uint8Array.from({ length: n * n }, () => Math.floor(roll() * 16)), Uint8Array.from({ length: n * n }, (_, i) => (i % 7 < 3 ? 1 : 5))];
  const film = gif(n, n, [[0, 0, 0], [255, 255, 255]]);
  for (const one of list) film.add(one, 10);
  const parts = film.end(), bytes = Buffer.concat(parts);
  assert.equal(bytes.subarray(0, 6).toString(), 'GIF89a');
  assert.deepEqual(readGif(bytes), list);
  // Every length around the places where the codes grow by a bit.
  for (let many = 1; many < 400; many++) {
    const row = Uint8Array.from({ length: many }, () => Math.floor(roll() * 16)), small = gif(many, 1, [[0, 0, 0]]);
    small.add(row, 1);
    assert.deepEqual(readGif(Buffer.concat(small.end())), [row], `${many} points`);
  }
});

/** @param {number} many */
function played(many) {
  const roll = dice(9);
  return STEPS.slice(0, many).map(({ size, gens }) => {
    const start = Uint8Array.from({ length: size * size }, () => (roll() < 0.3 ? 2 : 0)), world = field(start, 2);
    world.run(gens / 2);
    const half = world.board();
    half[0] = half[1] = half[2] = 2; // the pattern of half-time
    return { start, half };
  });
}

test('about ten seconds, from the first drawing to the last generation of every round', () => {
  for (let many = 1; many <= 6; many++) {
    const rounds = played(many), list = [...pictures(rounds, 2)];
    assert.equal(list.length, lengthOf(many), `${many} rounds`);
    assert.ok(list.length <= 200);
    assert.deepEqual(list[0].board, rounds[0].start);
    rounds.forEach(({ start, half }, round) => {
      const its = list.filter((p) => p.round === round && !p.end), world = field(half, 2);
      assert.ok(its.length >= 12);
      assert.deepEqual(its[0].board, start);
      world.run(STEPS[round].gens / 2);
      assert.deepEqual(its[its.length - 1].board, world.board(), `round ${round + 1} ends as it was played`);
      assert.equal(its[its.length - 1].gen, STEPS[round].gens);
      assert.ok(its.every((p, i) => !i || p.gen >= its[i - 1].gen));
    });
    assert.ok(list[list.length - 1].end);
  }
});

test('colours', () => { assert.deepEqual(rgb('#24273C'), [0x24, 0x27, 0x3C]); });

test('only the adults’ game offers a film', () => {
  const read = (/** @type {string} */ file) => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
  assert.match(read('public/app.js'), /import\('\.\/world-film\.js'\)/);
  assert.doesNotMatch(read('playground/our-world.js'), /world-film|filmDialog|after:/); // the children's and teenagers' game
  assert.doesNotMatch(read('public/shared-world.js'), /world-film\.js|Make a film/);
});
