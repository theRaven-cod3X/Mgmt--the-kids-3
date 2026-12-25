// Puzzles on the Game of Life board, and the duel with Pip that is new every day. A run is judged by what the board did.
import { alive, dice, step } from './tiny.ts';

/** How a run went. "every" is how often it repeats at the end (1 stands still), and "settled" is when that began. */
export type Run = { squares: number; generation: number; alive: number; every: number; settled: number };
export type Puzzle = {
	id: string;
	name: string;
	goal: string;
	side: 32 | 64;
	/** The most squares you may draw. */
	most: number;
	/** The run ends here, if not before. */
	until: number;
	/** What the stars ask for, and the number for one, two and three of them. */
	says: string;
	stars: [number, number, number];
	judge: (run: Run) => number;
};

/** One star, two or three for a value that should be low or high. */
const low = (v: number, one: number, two: number, three: number) => (v <= three ? 3 : v <= two ? 2 : v <= one ? 1 : 0);
const high = (v: number, one: number, two: number, three: number) => (v >= three ? 3 : v >= two ? 2 : v >= one ? 1 : 0);

export const PUZZLES: Puzzle[] = [
	{ id: 'still', name: 'Statue', goal: 'Draw something that never changes.', side: 32, most: 12, until: 10, says: 'Squares: {0} or fewer', stars: [12, 6, 4], judge: (r) => (r.every === 1 && !r.settled && r.alive ? low(r.squares, 12, 6, 4) : 0) },
	{ id: 'blink', name: 'Heartbeat', goal: 'Draw something that turns back and forth from the start, in two steps.', side: 32, most: 12, until: 10, says: 'Squares: {0} or fewer', stars: [12, 6, 3], judge: (r) => (r.every === 2 && !r.settled ? low(r.squares, 12, 6, 3) : 0) },
	{ id: 'travel', name: 'Round the world', goal: 'Draw something that flies all the way round the board and comes back.', side: 32, most: 16, until: 300, says: 'Squares: {0} or fewer', stars: [16, 9, 5], judge: (r) => (r.every >= 32 ? low(r.squares, 16, 9, 5) : 0) },
	{ id: 'goodbye', name: 'Long goodbye', goal: 'Everything has to die, as late as you can make it.', side: 32, most: 8, until: 300, says: 'After generation {0}', stars: [5, 9, 15], judge: (r) => (r.alive ? 0 : high(r.generation, 6, 10, 16)) },
	{ id: 'beat', name: 'Slow beat', goal: 'Let it end in something that repeats, but does not fly. The slower the beat, the better.', side: 32, most: 12, until: 600, says: 'Repeats every {0} generations, or more slowly', stars: [2, 3, 15], judge: (r) => (r.every > 1 && r.every < 32 ? high(r.every, 2, 3, 15) : 0) },
	{ id: 'bang', name: 'Big bang', goal: 'With five squares, fill the board. What is alive in generation 100 counts.', side: 64, most: 5, until: 100, says: 'Squares alive: {0} or more', stars: [12, 40, 100], judge: (r) => high(r.alive, 12, 40, 100) },
	{ id: 'long', name: 'Restless', goal: 'Seven squares. How long can they go without settling down?', side: 64, most: 7, until: 1000, says: 'Generations: {0} or more', stars: [100, 400, 1000], judge: (r) => (r.alive ? high(r.every ? r.settled : r.generation, 100, 400, 1000) : 0) }
];

/** The duel: the same few squares for both, and whoever has more alive at the end wins. */
export const DUEL = { side: 32, most: 12, until: 100 } as const;
const TRIES = 6;

/** What Pip draws on this day: the best of a few drawings by lot. It is the same on every computer. */
export function pip(day: string) {
	const roll = dice('Pip ' + day);
	let best = { cells: new Uint8Array(DUEL.side ** 2), alive: -1 };
	for (let i = 0; i < TRIES; i++) {
		const cells = new Uint8Array(DUEL.side ** 2);
		// All his squares lie close together, or nothing would come of them.
		while (alive(cells) < DUEL.most) cells[(12 + Math.floor(roll() * 7)) * DUEL.side + 12 + Math.floor(roll() * 7)] = 1;
		let end = cells;
		for (let g = 0; g < DUEL.until; g++) end = step(end, DUEL.side);
		if (alive(end) > best.alive) best = { cells, alive: alive(end) };
	}
	return best;
}

/** A day by this computer's own calendar, such as 2026-12-24. */
export const today = (now = new Date()) => [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
