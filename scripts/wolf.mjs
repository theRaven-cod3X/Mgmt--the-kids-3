// R.P.T.P's wolf: a wolf's head drawn in square cells, the same cells the Game of Life is made of. It is the mark in the
// footer of Pip's pages. The drawing lives here, as rows of letters; this script writes the picture.
//
//   node scripts/wolf.mjs
//
// It writes brand/wolf/wolf.svg and the same file into crossroads/, playground/ and public/, because each site serves
// only its own folder. test/roadmap.test.js fails when a copy differs from what this script draws.
// The drawing is original, made for this project: it copies no team, brand, film, book or game wolf.
import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// One letter per cell. D dark fur, G grey fur, L light fur, W white ruff and muzzle, A amber eyes; a dot is empty.
// The left half and the middle column; the right half is its mirror.
const HALF = [
  '.D........',
  '.DD.......',
  '.DLD......',
  '.DLLD.....',
  '.DLLGD....',
  '.DLGGGDGGD',
  '.DGGGGGGDD',
  'DGGGGGGGGD',
  'DGGGAAGGGD',
  'DGGDDAGGGL',
  'WDGDGGGGLL',
  '.WWGGGWWLL',
  'W.WWGWWWLL',
  '.W.WWWWWLL',
  '...WWWWWLL',
  '.....WWWLL',
  '......WWLL',
  '......WWNN',
  '.......WNN',
  '........WW',
];
/** The whole head, mirrored from the left half. */
export const WOLF = Object.freeze(HALF.map((row) => row + [...row.slice(0, -1)].reverse().join('')));
export const COLOURS = Object.freeze({ D: '#5E6A8A', G: '#9AA6C4', L: '#C9CFE0', W: '#F4F1E6', A: '#F2A33A', tile: '#1B1446' });

/** The mark: the head on a rounded night-blue tile, so it reads on dark pages and on light ones. N (the nose) is left empty: the tile shows through. */
export function wolfSvg() {
  const w = WOLF[0].length, h = WOLF.length, side = Math.max(w, h) + 3, W = side * 10;
  // one group per colour; each cell is 9 by 9 with a 1-unit gap, on a grid of 10
  const groups = (/** @type {('D' | 'G' | 'L' | 'W' | 'A')[]} */ (['D', 'G', 'L', 'W', 'A'])).map((c) => `<g fill="${COLOURS[c]}">` +
    WOLF.flatMap((row, y) => [...row].map((cell, x) => (cell === c ? `<rect x="${x * 10}" y="${y * 10}" width="9" height="9" rx="2"/>` : ''))).join('') + '</g>');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${W}" role="img"><title>A wolf’s head drawn in square cells</title>` +
    `<rect width="${W}" height="${W}" rx="${Math.round(W * 0.22)}" fill="${COLOURS.tile}"/>` +
    `<g transform="translate(${((side - w) * 5 + 0.5).toFixed(1)} ${((side - h) * 5 + 0.5).toFixed(1)})">${groups.join('')}</g></svg>\n`;
}
export const COPIES = Object.freeze(['brand/wolf/wolf.svg', 'crossroads/wolf.svg', 'playground/wolf.svg', 'public/wolf.svg']);

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  mkdirSync(new URL('../brand/wolf/', import.meta.url), { recursive: true });
  for (const file of COPIES) writeFileSync(new URL(`../${file}`, import.meta.url), wolfSvg());
  console.log(`The wolf is drawn: ${COPIES.join(', ')}.`);
}
