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

/** What the animal can wear, in the same cells: a colour and its rows. It sits above the first row of the drawing. */
export const WEAR_ART = Object.freeze(/** @type {Record<'hat' | 'crown' | 'star' | 'heart', [string, string[]]>} */ ({
  hat: ['#E5484D', ['..#..', '.###.', '#####']],
  crown: ['#FFFFFF', ['#.#.#', '#####']],
  star: ['#86EFC6', ['.#.', '###', '.#.']],
  heart: ['#FF6FA3', ['#.#', '###', '.#.']],
}));

/** The tiger and the dog lift their tail as high as their head: the middle of the head, in cells from the left. @type {Record<number, number>} */
const HEADS = { 2: 1, 10: 6 };

const ns = 'http://www.w3.org/2000/svg', CELL = 4.4;
/** @param {readonly string[]} rows @param {number} left @param {number} top in cells */
const cells = (rows, left = 0, top = 0) => rows.map((row, y) => [...row].map((cell, x) => cell === '#' ? `M${(x + left) * CELL} ${(y + top) * CELL}h${CELL}v${CELL}h-${CELL}z` : '').join('')).join('');
/** @param {string} tag @param {Record<string, string>} attrs */
function svg(tag, attrs) {
  const one = document.createElementNS(ns, tag);
  for (const [name, value] of Object.entries(attrs)) one.setAttribute(name, value);
  return one;
}

/** One animal in cells, with what it wears above its head: the middle of the drawing's first row for ten of the twelve.
 * @param {number} animal 0 to 11 @param {string} wear @param {string} colour */
export function figure(animal, wear, colour) {
  const rows = STAR_ANIMALS[animal], one = svg('g', {}), d = cells(rows), worn = wear in WEAR_ART ? WEAR_ART[/** @type {keyof typeof WEAR_ART} */ (wear)] : null;
  one.append(svg('path', { d, fill: 'none', stroke: '#101D3F', 'stroke-width': '5', 'stroke-linejoin': 'round' }), svg('path', { d, fill: colour }));
  if (worn) {
    const [hue, art] = worn, top = [...rows[0]].map((cell, x) => cell === '#' ? x : -1).filter((x) => x >= 0);
    const head = HEADS[animal] ?? (top[0] + top[top.length - 1] + 1) / 2;
    const on = cells(art, Math.round(head - art[0].length / 2), -art.length);
    one.append(svg('path', { d: on, fill: 'none', stroke: '#101D3F', 'stroke-width': '5', 'stroke-linejoin': 'round' }), svg('path', { d: on, fill: hue }));
  }
  return one;
}

/** Draw, or redraw, the animal beside Pip and its stars in the sky. Without an animal both are removed.
 * @param {number | null} animal the passport's animal, 0 to 11 @param {[number, number][]} stars its seven stars in a 300 by 200 sky
 * @param {string} [wear] one of the passport's WEARS
 * @param {{ animal: number | null, wear: string }[]} [crew] the other pilots of this device: their animals stand in a row in front, smaller and paler */
export function showStarAnimal(animal, stars, wear = 'none', crew = []) {
  document.getElementById('companion')?.remove();
  document.getElementById('mates')?.remove();
  document.getElementById('my-stars')?.remove();
  const pip = document.getElementById('builder'), sky = document.getElementById('stars'), rows = animal === null ? null : STAR_ANIMALS[animal];
  if (!pip || !sky || !rows || animal === null) return;
  const friend = figure(animal, wear, '#FFCE63');
  friend.id = 'companion';
  friend.setAttribute('transform', `translate(-34 ${86 - rows.length * CELL})`);
  pip.append(friend);
  const others = crew.filter((one) => one.animal !== null && STAR_ANIMALS[one.animal]);
  if (others.length) {
    // Not named "crew": #crew is the address of the age step, and the page would scroll to this row.
    const row = svg('g', { id: 'mates' });
    others.forEach((one, i) => {
      const art = STAR_ANIMALS[/** @type {number} */ (one.animal)], mate = figure(/** @type {number} */ (one.animal), one.wear, '#FFE9A7');
      mate.setAttribute('transform', `translate(${-8 + i * 30} ${104 - art.length * CELL * .62}) scale(.62)`);
      row.append(mate);
    });
    pip.append(row);
  }
  const mine = svg('g', { id: 'my-stars', transform: 'translate(10 14) scale(.4)', color: '#FFE9A7' });
  mine.append(svg('path', { d: stars.map(([x, y], i) => (i ? 'L' : 'M') + x + ' ' + y).join('') + 'Z', fill: 'none', stroke: '#FFCE63', 'stroke-width': '2.5', 'stroke-dasharray': '2 9', 'stroke-linecap': 'round', opacity: '.7' }),
    ...stars.map(([x, y]) => svg('use', { href: '#glint', class: 'spark', transform: `translate(${x} ${y}) scale(1.3)` })));
  sky.after(mine);
}
