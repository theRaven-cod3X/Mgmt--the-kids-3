// Drawing a board on a canvas, and the life of a world as a row of pictures.
import type { Film } from './types.ts';
import { count, square } from './words.ts';

export const bytes = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
export const alive = (cells: Uint8Array, i: number) => (cells[i >> 3] >> (i & 7)) & 1;

/** "at" says which colour a cell has, or 0. The board can fill a part of the canvas, from its corner. */
export function paint(canvas: HTMLCanvasElement, n: number, at: (i: number) => number, part = 1) {
	const style = getComputedStyle(document.documentElement);
	const colours = [1, 2, 3, 4, 5].map((c) => style.getPropertyValue('--c' + c));
	const ctx = canvas.getContext('2d');
	if (!ctx) return;
	const size = (canvas.width * part) / n;
	ctx.clearRect(0, 0, canvas.width, canvas.height);
	for (let i = 0; i < n * n; i++) {
		const c = at(i);
		if (!c) continue;
		ctx.fillStyle = colours[c - 1];
		ctx.fillRect((i % n) * size, Math.floor(i / n) * size, size, size);
	}
}

/** So often a world gets wider. Every later round stays on that board. */
export const WIDER = 4;

export type Moment = { draw: (canvas: HTMLCanvasElement) => void; words: string; stay: number };

/** One part of a world's life, as on the wallet's game page: the game it began with and every wider board, or one later round. */
export function life(world: Film, part = 0): Moment[] {
	const all: Moment[] = [];
	const last = world.boards.length - 1;
	if (!part) world.boards.forEach((board, t) =>
		all.push({ draw: (c) => paint(c, 32, (i) => Number(board[i])), stay: t === last ? 1200 : 220, words: `${square(32)} board · generation ${t} of ${last}` })
	);
	const player = Number([...world.boards[0]].find((d) => d >= '1' && d <= '3') ?? 3);
	let before = (c: HTMLCanvasElement, part?: number) => paint(c, 32, (i) => Number(world.boards[last][i]), part);
	for (const { number, side, generations, boards, pip, solvers, own } of world.grown ?? []) {
		// Whose a square is: 1 to 3 the player, 4 Pip, 5 other solvers. Each picture is worked out when it is shown.
		const at = (k: number) => {
			const [all, his, theirs] = [boards[k], pip[k], solvers[k]].map(bytes);
			return (i: number) => (!alive(all, i) ? 0 : alive(his, i) ? 4 : alive(theirs, i) ? 5 : player);
		};
		const end = generations[generations.length - 1];
		const shrink = before;
		// The world so far moves into a corner of the new board.
		if (!part) for (let step = 1; step <= 10; step++) all.push({ draw: (c) => shrink(c, 1 - step / 20), stay: 60, words: `The board grows to ${square(side)}.` });
		all.push({
			draw: (c) => paint(c, side, at(0)),
			stay: 2500,
			words: `${part ? `Round ${count(number - WIDER + 1)} begins on the ${square(side)} board` : `The board grows to ${square(side)}`}. Pip drew ${part ? 'the left half of the new squares' : 'the small drawing'}, ${own ? 'the player the rest.' : 'the solver the rest, in pink.'}`
		});
		generations.forEach((t, k) =>
			all.push({
				draw: (c) => paint(c, side, at(k)),
				stay: k === boards.length - 1 ? 1200 : 50,
				words: `${square(side)} board · ${part ? `round ${count(number - WIDER + 1)} · ` : ''}generation ${count(t)} of ${count(end)}`
			})
		);
		before = (c, part) => paint(c, side, at(boards.length - 1), part);
	}
	return all;
}
