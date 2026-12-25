// The film of a finished world: its pictures, and the GIF for browsers that can't write an MP4.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { STEPS, dice, field } from '../public/world-rules.js';
import { LAND, PLANET, firstLand } from '../public/planet-map.js';
import { ART, TRIP, groundOf, trip } from '../public/world-film-planet.js';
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
    assert.equal(list.length + 40 + (many === 6 ? TRIP : 0), lengthOf(many), `${many} rounds`);
    assert.ok(list.length <= 160);
    assert.deepEqual(list[0].board, rounds[0].start);
    rounds.forEach(({ start, half }, round) => {
      const its = list.filter((p) => p.round === round), world = field(half, 2);
      assert.ok(its.length >= 12);
      assert.deepEqual(its[0].board, start);
      world.run(STEPS[round].gens / 2);
      assert.deepEqual(its[its.length - 1].board, world.board(), `round ${round + 1} ends as it was played`);
      assert.equal(its[its.length - 1].gen, STEPS[round].gens);
      assert.ok(its.every((p, i) => !i || p.gen >= its[i - 1].gen));
    });
  }
});

test('the last board becomes a land of the planet that the game shows, and the film ends on dry ground there', () => {
  const roll = dice(3), board = Uint8Array.from({ length: LAND * LAND }, () => (roll() < 0.03 ? 2 : 0));
  const work = groundOf(board);
  let now = work.next();
  while (!now.done) now = work.next();
  const { pieces, land, spot } = now.value, near = pieces[3];
  assert.deepEqual(pieces.map((p) => p.step), [64, 16, 4, 1]);
  assert.deepEqual(land, firstLand(pieces[0].tiles));
  assert.deepEqual([near.x, near.y], [land.x, land.y]);
  for (let v = -5; v <= 5; v++) for (let u = -5; u <= 5; u++) assert.ok(near.tiles[(spot.y - land.y + v) * LAND + spot.x - land.x + u] > 1, 'no house stands in water');
  const way = [...trip(now.value)];
  assert.equal(way.length, TRIP);
  assert.equal(way[0].wide, LAND); assert.equal(Math.max(...way.map((p) => p.wide)), PLANET); assert.ok(Math.abs(way[way.length - 1].wide - 22) < 1e-6);
  assert.ok(way.every((p) => p.x - p.wide / 2 >= 0 && p.x + p.wide / 2 <= PLANET && p.y - p.wide / 2 >= 0 && p.y + p.wide / 2 <= PLANET), 'nothing beyond the planet');
});

test('the little pictures are those of the big world game', () => {
  const book = readFileSync(new URL('../tools/dukat-chain/cmd/dukat-wallet/page/art.js', import.meta.url), 'utf8');
  for (const [name, rows] of Object.entries(ART)) assert.ok(book.includes(`  ${name}: ['${rows.join("', '")}'],`), name);
});

test('colours', () => { assert.deepEqual(rgb('#24273C'), [0x24, 0x27, 0x3C]); });

test('only the adults’ game offers a film', () => {
  const read = (/** @type {string} */ file) => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
  assert.match(read('public/app.js'), /import\('\.\/world-film\.js'\)/);
  assert.doesNotMatch(read('playground/our-world.js'), /world-film|filmDialog|after:/); // the children's and teenagers' game
  assert.doesNotMatch(read('public/shared-world.js'), /world-film\.js|Make a film/);
});
