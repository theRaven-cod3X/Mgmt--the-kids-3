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

export type Moment = { draw: (canvas: HTMLCanvasElement) => void; words: string; stay: number };

/** The game it began with, and every bigger board after it, as on the wallet's game page. */
export function life(world: Film): Moment[] {
	const all: Moment[] = [];
	const last = world.boards.length - 1;
	world.boards.forEach((board, t) =>
		all.push({ draw: (c) => paint(c, 32, (i) => Number(board[i])), stay: t === last ? 1200 : 220, words: `${square(32)} board · generation ${t} of ${last}` })
	);
	let before = (c: HTMLCanvasElement, part?: number) => paint(c, 32, (i) => Number(world.boards[last][i]), part);
	for (const { side, generations, boards } of world.grown ?? []) {
		const cells = boards.map(bytes);
		const end = generations[generations.length - 1];
		const shrink = before;
		// The world so far moves into a corner of the new board.
		for (let step = 1; step <= 10; step++) all.push({ draw: (c) => shrink(c, 1 - step / 20), stay: 60, words: `The board grows to ${square(side)}.` });
		const old = (i: number) => i % side < side / 2 && i < (side * side) / 2;
		all.push({
			draw: (c) => paint(c, side, (i) => (alive(cells[0], i) ? (old(i) ? 3 : 5) : 0)),
			stay: 2500,
			words: `The board grows to ${square(side)}. The solver’s new squares are pink.`
		});
		generations.forEach((t, k) =>
			all.push({
				draw: (c) => paint(c, side, (i) => (alive(cells[k], i) ? 3 : 0)),
				stay: k === cells.length - 1 ? 1200 : 50,
				words: `${square(side)} board · generation ${count(t)} of ${count(end)}`
			})
		);
		before = (c, part) => paint(c, side, (i) => (alive(cells[cells.length - 1], i) ? 3 : 0), part);
	}
	return all;
}
