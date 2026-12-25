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

/** A drawing without the empty rows and columns around it, or null when the board is empty. */
export function trimmed(cells: ArrayLike<number>, n: number): string[] | null {
	let [left, right, top, bottom] = [n, -1, n, -1];
	for (let i = 0; i < cells.length; i++) {
		if (!cells[i]) continue;
		const [x, y] = [i % n, Math.floor(i / n)];
		[left, right, top, bottom] = [Math.min(left, x), Math.max(right, x), Math.min(top, y), y];
	}
	if (right < 0) return null;
	return Array.from({ length: bottom - top + 1 }, (_, y) => Array.from({ length: right - left + 1 }, (_, x) => (cells[(top + y) * n + left + x] ? '#' : '.')).join(''));
}

// ---------- the player's own presets ----------
/** How many squares wide and high one can be, and how many there can be. */
export const WIDEST = 64;
export const MOST = 24;
export type Preset = { name: string; rows: string[] };

const isPreset = (p: Partial<Preset> | null): p is Preset =>
	typeof p?.name === 'string' && Array.isArray(p.rows) && p.rows.length > 0 && p.rows.length <= WIDEST && p.rows.every((r) => typeof r === 'string' && r.length === p.rows![0].length && r.length <= WIDEST && /^[.#]+$/.test(r));

/** What was kept, without anything that is no preset. */
export function readPresets(text: string | null): Preset[] {
	try {
		const list: unknown = JSON.parse(text ?? '[]');
		return Array.isArray(list) ? list.filter(isPreset).slice(0, MOST) : [];
	} catch {
		return [];
	}
}
