// Patterns people know by name. '#' is alive. Most are also pieces of the game (public/shared-world.js).
export type Pattern = { name: string; does: string; rows: string[] };
export const PATTERNS: Pattern[] = [
	{ name: 'Glider', does: 'Walks across the board', rows: ['.#.', '..#', '###'] },
	{ name: 'Spaceship', does: 'Flies straight ahead', rows: ['.#..#', '#....', '#...#', '####.'] },
	{ name: 'Big spaceship', does: 'Flies straight ahead', rows: ['...##..', '.#....#', '#......', '#.....#', '######.'] },
	{ name: 'Blinker', does: 'Turns back and forth', rows: ['###'] },
	{ name: 'Toad', does: 'Turns back and forth', rows: ['.###', '###.'] },
	{ name: 'Beacon', does: 'Turns back and forth', rows: ['##..', '##..', '..##', '..##'] },
	{ name: 'Pulsar', does: 'Beats in three steps', rows: ['..###...###..', '.............', '#....#.#....#', '#....#.#....#', '#....#.#....#', '..###...###..', '.............', '..###...###..', '#....#.#....#', '#....#.#....#', '#....#.#....#', '.............', '..###...###..'] },
	{ name: 'Block', does: 'Never changes', rows: ['##', '##'] },
	{ name: 'R-pentomino', does: 'Five squares, much chaos', rows: ['.##', '##.', '.#.'] },
	{ name: 'Acorn', does: 'Grows for thousands of steps', rows: ['.#.....', '...#...', '##..###'] },
	{ name: 'Glider gun', does: 'Fires a glider every 30 steps', rows: ['........................#...........', '......................#.#...........', '............##......##............##', '...........#...#....##............##', '##........#.....#...##..............', '##........#...#.##....#.#...........', '..........#.....#.......#...........', '...........#...#....................', '............##......................'] }
];

/** The same pattern, a quarter turn to the right. */
export const turned = (rows: readonly string[]) => Array.from(rows[0], (_, x) => rows.map((r) => r[x]).reverse().join(''));

/** The squares a pattern covers when its middle is here. The board has no edges. */
export function covered(rows: readonly string[], x: number, y: number, n: number) {
	const [left, top] = [x - (rows[0].length >> 1), y - (rows.length >> 1)];
	return rows.flatMap((r, dy) => Array.from(r).flatMap((c, dx) => (c === '#' ? [((top + dy + n) % n) * n + ((left + dx + n) % n)] : [])));
}
