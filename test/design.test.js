// The look of Pip's sites (docs/DESIGN.md), as far as a machine can check it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { PLACES } from '../scripts/lands.mjs';

const read = (/** @type {string} */ path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const sheets = ['crossroads', 'playground'].flatMap((folder) => readdirSync(new URL('../' + folder, import.meta.url)).filter((name) => name.endsWith('.css')).map((name) => folder + '/' + name));

/** @param {string} hex */
const light = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
/** @param {string} a @param {string} b */
const contrast = (a, b) => { const [x, y] = [light(a), light(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

test('what you press is round on Pip’s sites: no rule brings the stepped corners back', () => {
  assert.match(read('crossroads/shell.css'), /--pl-steps: none; --pl-round: var\(--vn-button\);/);
  for (const sheet of sheets) for (const [, body] of read(sheet).matchAll(/\{([^{}]*clip-path: var\(--pl-steps\)[^{}]*)\}/g))
    if (!body.includes('image-rendering')) assert.match(body, /border-radius: /, sheet + ': ' + body.slice(0, 120));
  for (const sheet of sheets) assert.doesNotMatch(read(sheet), /border-radius: 0; clip-path: var\(--pl-steps\)/, sheet);
});

test('the storybook letters stay with the story, not on cards, menus or page titles', () => {
  const shell = read('crossroads/shell.css');
  assert.match(shell, /:is\(main, \.page, \.vn-view, \.vn-language-dialog, \.pip-help-dialog\) :is\(h1, h2, h3, \.vn-view-title, \.pip-help-part\) \{\s*font-family: var\(--vn-title\);/);
  for (const sheet of ['playground/playground.css', 'crossroads/map.css', 'crossroads/classroom.css', 'crossroads/game-night.css', 'crossroads/heroes.css']) assert.doesNotMatch(read(sheet).replace(/@font-face[^}]*\}/g, ''), /Berkshire/, sheet);
});

test('words can be read on every surface, by day and in every age’s night', () => {
  const day = Object.entries(PLACES).map(([name, { day: c }]) => ({ name: name + ' by day', word: '#2B1638', ...c }));
  const shell = read('crossroads/shell.css'), nights = [];
  /** @type {Record<string, string>} */
  let base = {};
  for (const [, block] of shell.matchAll(/\nbody\.rv(?:\[data-place\])?\.vn-night(?:\[data-place\])?[^{]*\{\n((?:  --[\w-]+: [^;]+;\n)+)\}/g)) {
    const own = Object.fromEntries([...block.matchAll(/--(?:pl|vn)-(\w+): (#\w{6});/g)].map((m) => [m[1], m[2]]));
    if (!Object.keys(base).length) base = own;
    nights.push({ ...base, ...own, name: 'night ' + nights.length });
  }
  assert.ok(nights.length >= 4);
  for (const look of /** @type {Record<string, string>[]} */ ([...day, ...nights])) for (const under of ['ground', 'raise', 'well']) for (const ink of ['word', 'quiet', 'hue'])
    assert.ok(contrast(look[ink], look[under]) >= 4.5, `${look.name}: ${ink} on ${under} is ${contrast(look[ink], look[under]).toFixed(2)}`);
});
