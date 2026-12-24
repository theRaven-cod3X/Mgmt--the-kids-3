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
export const turned = (rows: string[]) => Array.from(rows[0], (_, x) => rows.map((r) => r[x]).reverse().join(''));
