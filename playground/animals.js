// The twelve animals of the zodiac, drawn in Game of Life cells: the seeds of Pip's garden, the stickers of Pip's
// shop and the badges of the workshop's twelve stations. They follow Pip's journey (crossroads/roadmap.js): the same
// animals, in the same order, with the same pictures (a test checks it). Pure: nothing is kept and nothing is sent.

/** @typedef {{ key: string, name: string, emoji: string, rows: readonly string[] }} Animal */

// Each '#' is a living cell. Every drawing fits Pip's garden, eight squares by eight.
/** @type {readonly Readonly<Animal>[]} */
export const ANIMALS = Object.freeze([
  { key: 'rat', name: 'Rat', emoji: '🐀', rows: ['.....##.', '....####', '#..####.', '.#####..', '..#..#..'] },
  { key: 'ox', name: 'Ox', emoji: '🐂', rows: ['#......#', '.#....#.', '.######.', '.#.##.#.', '.######.', '..#..#..', '..####..'] },
  { key: 'tiger', name: 'Tiger', emoji: '🐅', rows: ['##....#.', '###....#', '########', '#.#.#.#.', '#######.', '.#...#..'] },
  { key: 'rabbit', name: 'Rabbit', emoji: '🐇', rows: ['.#..#.', '.#..#.', '.#..#.', '.####.', '#.##.#', '######', '.####.'] },
  { key: 'dragon', name: 'Dragon', emoji: '🐉', rows: ['..#.#...', '..####..', '.##.####', '########', '.....###', '..#.#...', '.#.#.#..'] },
  { key: 'snake', name: 'Snake', emoji: '🐍', rows: ['.....###', '....#.##', '.##.#...', '#..#....', '#.......', '.#####..'] },
  { key: 'horse', name: 'Horse', emoji: '🐎', rows: ['.....##.', '....####', '....#..#', '#####...', '#####...', '.#..#...', '.#..#...'] },
  { key: 'goat', name: 'Goat', emoji: '🐐', rows: ['..##....', '.#..#...', '....###.', '....####', '#####.#.', '#####...', '.#..#...'] },
  { key: 'monkey', name: 'Monkey', emoji: '🐒', rows: ['..####..', '##....##', '#.#..#.#', '##....##', '.#.##.#.', '..#..#..', '...##...'] },
  { key: 'rooster', name: 'Rooster', emoji: '🐓', rows: ['....#.#.', '....###.', '#...#.##', '##.####.', '.#####..', '..###...', '..#.#...'] },
  { key: 'dog', name: 'Dog', emoji: '🐕', rows: ['#....##.', '#....###', '.#####..', '.#####..', '.#...#..', '.#...#..'] },
  { key: 'pig', name: 'Pig', emoji: '🐖', rows: ['#......#', '.######.', '#.####.#', '##....##', '##.##.##', '.##..##.', '..####..'] },
].map((a) => Object.freeze({ ...a, rows: Object.freeze([...a.rows]) })));

/** The living cells of a drawing, as [x, y] from its top left corner. @param {readonly string[]} rows @returns {[number, number][]} */
export const cellsOf = (rows) => rows.flatMap((row, y) => [...row].flatMap((c, x) => (c === '#' ? [/** @type {[number, number]} */ ([x, y])] : [])));

/**
 * The twelve, starting with the animal of the year (the season's animal) and going on round the zodiac.
 * An animal the list does not know leaves the order as it is.
 * @param {string | undefined} name
 */
export function fromYear(name) {
  const at = Math.max(0, ANIMALS.findIndex((a) => a.name === name));
  return [...ANIMALS.slice(at), ...ANIMALS.slice(0, at)];
}

/**
 * A drawing as a small picture, for a button or a sticker. Colours come from the page's own style sheet.
 * @param {readonly string[]} rows @param {string} [className]
 */
export function animalSvg(rows, className = 'animal-cells') {
  const size = 10, w = Math.max(...rows.map((r) => r.length)), h = rows.length;
  const cells = cellsOf(rows).map(([x, y]) => `<rect x="${x * size + 1}" y="${y * size + 1}" width="${size - 2}" height="${size - 2}" rx="2"/>`);
  return `<svg class="${className}" viewBox="0 0 ${w * size} ${h * size}" aria-hidden="true" focusable="false">${cells.join('')}</svg>`;
}

/**
 * Draws an animal on a canvas: a round sticker with the animal in cells, centred on (cx, cy).
 * @param {CanvasRenderingContext2D} g @param {Readonly<Animal>} animal @param {number} cx @param {number} cy @param {number} r
 * @param {{ paper?: string, ink?: string, edge?: string }} [colours]
 */
export function drawSticker(g, animal, cx, cy, r, { paper = '#FFFFFF', ink = '#1F7A45', edge = '#1E2A44' } = {}) {
  g.save();
  g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fillStyle = paper; g.fill();
  g.lineWidth = Math.max(2, r / 12); g.strokeStyle = edge; g.stroke();
  const w = Math.max(...animal.rows.map((row) => row.length)), h = animal.rows.length;
  const cell = (r * 1.25) / Math.max(w, h), x0 = cx - (w * cell) / 2, y0 = cy - (h * cell) / 2;
  g.fillStyle = ink;
  for (const [x, y] of cellsOf(animal.rows)) g.fillRect(x0 + x * cell + cell * 0.08, y0 + y * cell + cell * 0.08, cell * 0.84, cell * 0.84);
  g.restore();
}
