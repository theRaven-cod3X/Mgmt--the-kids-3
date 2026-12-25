import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chart, weather } from '../tools/dukat-chain/cmd/dukat-wallet/page/sea.js';
import { cellsOf } from '../tools/dukat-chain/cmd/dukat-wallet/page/constellations.js';
import { chapters, constellationOf, STARS, shapeName } from '../tools/dukat-chain/cmd/dukat-wallet/page/sky-book.js';
import fixtures from '../scripts/check-harbour-sky.cjs';

test('the drawn square and touch origin stay together at every edge and density', () => {
  for (const [w, h] of [[296, 260], [366, 464], [352, 272], [950, 494]]) {
    for (const x of [0, 32, 63]) for (const y of [3, 252, 508]) {
      const { cx, cy, size, left, top } = chart(w, h, 64, x, y);
      assert.equal(size, Math.min(w / 64, h / 40));
      assert.ok(left >= 0);
      assert.equal(cx, w / 2 + (x + .5 - 32) * size);
      assert.equal(cy, h * .72);
      assert.ok(Math.abs((y + .5 - top) * size - cy) < 1e-10);
      const dense = chart(w * 3, h * 3, 64, x, y);
      assert.ok(Math.abs(dense.cx - cx * 3) < 1e-10);
      assert.ok(Math.abs(dense.cy - cy * 3) < 1e-10);
    }
  }
});

test('storms use low bits first and only births are forecast, even across a byte boundary', () => {
  const bits = new Uint8Array(10);
  bits[4] = 192;
  bits[5] = 1;
  const { storms, next } = weather(bits, 16, 5);
  const lit = (cells) => [...cells.keys()].filter((i) => cells[i]);
  assert.deepEqual(lit(storms), [38, 39, 40]);
  assert.deepEqual(lit(next), [23, 55]);
  const edge = weather(new Uint8Array([0, 128, 128, 128, 0]), 8, 5);
  assert.deepEqual(lit(edge.next), [22]);
});

test('the star in the book is drawn in the form found, with blank rows intact', () => {
  for (const star of STARS) for (const shape of star.shapes) {
    const found = { [shape]: { day: '2026-12-01', planet: 'Ithaca' } };
    const seen = constellationOf(star.sky, found).filter((s) => s.seen);
    assert.equal(seen.length, 1);
    assert.equal(seen[0].shape, shape);
    assert.equal(seen[0].seen, found[shape]);
    assert.equal(shapeName(cellsOf(seen[0].shape)), shape);
  }
  assert.deepEqual(cellsOf('o//.o'), [[0, 0], [1, 2]]);
  assert.ok(constellationOf('The Gusle', {}).every((s) => !s.shape && !s.seen));
});

test('journal days and lines run newest first without changing the saved order or words', () => {
  const a = { day: '2026-12-01', planet: 'Ithaca', text: 'A task' };
  const b = { day: '2026-12-02', planet: 'Ithaca', text: 'A riddle' };
  const c = { day: b.day, planet: 'Pip', text: 'The hind' };
  assert.deepEqual(chapters(Object.freeze([a, b, c])), [{ day: b.day, entries: [c, b] }, { day: a.day, entries: [a] }]);
  assert.deepEqual(chapters([]), []);
});

test('the browser fixtures can show the sky without a wallet and a voyage through arrival', () => {
  const { memories, replies } = fixtures;
  assert.deepEqual(memories(STARS, 'empty'), {});
  const all = memories(STARS, 'full');
  assert.ok(STARS.every((s) => s.shapes.some((shape) => all['dukat-sky'][shape])));
  const ships = new URL('/api/ships', 'http://localhost');
  const reply = replies('arrival');
  assert.equal(reply('GET', ships).voyage, null);
  ships.searchParams.set('address', 'dukat1mock');
  const trip = reply('GET', ships).voyage;
  assert.equal(Buffer.from(trip.storms, 'base64').length, trip.wide * trip.length / 8);
  assert.equal(trip.over, false);
  assert.equal(reply('POST', new URL('/api/ships/steer', ships), { address: 'dukat1mock', way: 1, times: 1 }).arrived, true);
  assert.throws(() => reply('GET', new URL('/api/other', ships)), /Unexpected door/);
});

test('the harbour and sky load local assets under the wallet page policy', () => {
  const base = new URL('../tools/dukat-chain/cmd/dukat-wallet/page/', import.meta.url);
  const files = new Set(['sail.html', 'sky.html']);
  for (const name of files) {
    const source = readFileSync(new URL(name, base), 'utf8');
    assert.doesNotMatch(source, /<style\b|\sstyle=|\son\w+=["']|<script(?![^>]*\bsrc=)|data:image/i);
    for (const [, file] of source.matchAll(/(?:src="|href="|from '\.\/)([\w.-]+\.(?:css|js|svg|png))["']/g)) {
      if (/\.(css|js)$/.test(file)) files.add(file);
      else assert.ok(readFileSync(new URL(file, base)).length);
    }
  }
  for (const name of ['coast.css', 'sail.css', 'harbour.js', 'sea.js', 'constellations.js']) assert.ok(files.has(name), name);
});
