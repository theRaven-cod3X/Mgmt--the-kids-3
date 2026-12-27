// Your star animal beside Pip. A pilot with a passport sees the animal of their year standing next to Pip on Mars, drawn
// in Game of Life cells like the board Pip carries: the same twelve drawings as the garden's seeds and the workshop's
// badges (playground/animals.js; a test keeps them the same). It hops when a stamp is earned, and the seven stars of
// its constellation (passport-steps.js) shine in the scene's sky. Read from the passport on this device; nothing is sent.

/** The twelve drawings in the passport's order, Rat to Pig. Each '#' is a living cell. */
export const STAR_ANIMALS = Object.freeze([
  ['.....##.','....####','#..####.','.#####..','..#..#..'], // rat
  ['#......#','.#....#.','.######.','.#.##.#.','.######.','..#..#..','..####..'], // ox
  ['##....#.','###....#','########','#.#.#.#.','#######.','.#...#..'], // tiger
  ['.#..#.','.#..#.','.#..#.','.####.','#.##.#','######','.####.'], // rabbit
  ['..#.#...','..####..','.##.####','########','.....###','..#.#...','.#.#.#..'], // dragon
  ['.....###','....#.##','.##.#...','#..#....','#.......','.#####..'], // snake
  ['.....##.','....####','....#..#','#####...','#####...','.#..#...','.#..#...'], // horse
  ['..##....','.#..#...','....###.','....####','#####.#.','#####...','.#..#...'], // goat
  ['..####..','##....##','#.#..#.#','##....##','.#.##.#.','..#..#..','...##...'], // monkey
  ['....#.#.','....###.','#...#.##','##.####.','.#####..','..###...','..#.#...'], // rooster
  ['#....##.','#....###','.#####..','.#####..','.#...#..','.#...#..'], // dog
  ['#......#','.######.','#.####.#','##....##','##.##.##','.##..##.','..####..'], // pig
].map((rows) => Object.freeze(rows)));

const ns = 'http://www.w3.org/2000/svg', CELL = 4.4;
/** @param {string} tag @param {Record<string, string>} attrs */
function svg(tag, attrs) {
  const one = document.createElementNS(ns, tag);
  for (const [name, value] of Object.entries(attrs)) one.setAttribute(name, value);
  return one;
}

/** Draw, or redraw, the animal beside Pip and its stars in the sky. Without an animal both are removed.
 * @param {number | null} animal the passport's animal, 0 to 11 @param {[number, number][]} stars its seven stars in a 300 by 200 sky */
export function showStarAnimal(animal, stars) {
  document.getElementById('companion')?.remove();
  document.getElementById('my-stars')?.remove();
  const pip = document.getElementById('builder'), sky = document.getElementById('stars'), rows = animal === null ? null : STAR_ANIMALS[animal];
  if (!pip || !sky || !rows) return;
  let d = '';
  rows.forEach((row, y) => [...row].forEach((cell, x) => { if (cell === '#') d += `M${x * CELL} ${y * CELL}h${CELL}v${CELL}h-${CELL}z`; }));
  const friend = svg('g', { id: 'companion', transform: `translate(-34 ${86 - rows.length * CELL})` });
  friend.append(svg('path', { d, fill: 'none', stroke: '#101D3F', 'stroke-width': '5', 'stroke-linejoin': 'round' }), svg('path', { d, fill: '#FFCE63' }));
  pip.append(friend);
  const mine = svg('g', { id: 'my-stars', transform: 'translate(10 14) scale(.4)', color: '#FFE9A7' });
  mine.append(svg('path', { d: stars.map(([x, y], i) => (i ? 'L' : 'M') + x + ' ' + y).join('') + 'Z', fill: 'none', stroke: '#FFCE63', 'stroke-width': '2.5', 'stroke-dasharray': '2 9', 'stroke-linecap': 'round', opacity: '.7' }),
    ...stars.map(([x, y]) => svg('use', { href: '#glint', class: 'spark', transform: `translate(${x} ${y}) scale(1.3)` })));
  sky.after(mine);
}
