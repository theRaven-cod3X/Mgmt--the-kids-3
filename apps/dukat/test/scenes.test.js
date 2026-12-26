import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { brush } from '../src/lib/pixels.ts';
import { SCENES, ABOVE } from '../src/lib/scenes.ts';

// A canvas that only remembers whether something was drawn, and with which numbers.
const canvas = () => {
  const seen = { drawn: 0, odd: 0 };
  const note = (...n) => { seen.drawn++; if (n.some((x) => typeof x === 'number' && !Number.isFinite(x))) seen.odd++; };
  return { seen, ctx: new Proxy({}, { get: (_, k) => (k === 'fillStyle' || k === 'globalAlpha' ? 1 : note), set: () => true }) };
};

test('every picture draws at every width and moment', () => {
  for (const [name, draw] of Object.entries(SCENES))
    for (const w of [48, 108, 320])
      for (const t of [0, 90, 2300, 61_000]) {
        const { seen, ctx } = canvas();
        draw(brush(ctx, w, 40, t), 0);
        assert.ok(seen.drawn > 0, `${name} is empty at ${w}`);
        assert.equal(seen.odd, 0, `${name} has a broken number at ${w}, ${t}`);
      }
});

test('every page banner has a page and a picture', () => {
  for (const [route, name] of Object.entries(ABOVE)) {
    assert.ok(SCENES[name], `${route}: no picture ${name}`);
    assert.ok(existsSync(new URL(`../src/routes${route === '/' ? '' : route}/+page.svelte`, import.meta.url)), `${route} is no page`);
  }
});
