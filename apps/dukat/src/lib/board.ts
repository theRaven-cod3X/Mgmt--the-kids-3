// Drawing a board on a canvas, and the life of a world: every picture of it, any generation between two pictures, and
// who held which square. It shows the same as the wallet's game page (tools/dukat-chain/cmd/dukat-wallet/page/game.js).
import { landUnder, type Kept } from '../../../../tools/dukat-chain/cmd/dukat-wallet/page/lantern-land.js';
export { sidesOf } from '../../../../tools/dukat-chain/cmd/dukat-wallet/page/lantern-land.js';
import { field, PIP_CELL } from './rules.ts';
import type { Film } from './types.ts';
import { t } from './tongue.ts';
import { square } from './words.ts';

export const bytes = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
const alive = (cells: Uint8Array, i: number) => (cells[i >> 3] >> (i & 7)) & 1;

/** "at" says which colour a cell has, or 0, and "strong" how strong it is, from 0 to 1. The board can fill a part of the canvas, from its corner. "mine" is the colour to show for the player's, "beep" says that the fifth side is Beep, and "middle" puts the part into the middle. A "world" from a lantern game gets its land under it, "side" squares wide. */
export function paint(canvas: HTMLCanvasElement, n: number, at: (i: number) => number, part = 1, strong?: (i: number) => number, mine = '', { beep = false, middle = false, world, side = n }: { beep?: boolean; middle?: boolean; world?: Kept; side?: number } = {}) {
	const style = getComputedStyle(canvas);
	const colours = ['--c1', '--c2', '--c3', '--c4', beep ? '--beep' : '--c5'].map((c, i) => parseInt((i < 3 && mine ? mine : style.getPropertyValue(c).trim()).slice(1), 16));
	const ctx = canvas.getContext('2d');
	const small = new OffscreenCanvas(n, n); // one dot a cell, before it is drawn large
	const dots = small.getContext('2d');
	if (!ctx || !dots) return;
	const image = dots.createImageData(n, n);
	for (let i = 0; i < n * n; i++) {
		const c = at(i);
		if (!c) continue;
		const colour = colours[c - 1];
		image.data.set([colour >> 16, (colour >> 8) & 255, colour & 255, strong ? strong(i) * 255 : 255], i * 4);
	}
	dots.putImageData(image, 0, 0);
	const size = canvas.width * part;
	ctx.imageSmoothingEnabled = n > canvas.width; // a wide board on a small picture fades, and loses nothing
	ctx.clearRect(0, 0, canvas.width, canvas.height);
	const edge = middle ? (canvas.width - size) / 2 : 0;
	ctx.drawImage(small, edge, edge, size, size);
	if (n > canvas.width && !edge) stronger(ctx, size);
	if (world) landUnder(ctx, world, side, edge, size);
}

/** A wide board made small is pale, since most of it is empty. This gives its fullest places their whole colour again. */
function stronger(ctx: CanvasRenderingContext2D, size: number) {
	const all = ctx.getImageData(0, 0, size, size);
	const seen: number[] = [];
	for (let i = 3; i < all.data.length; i += 4) if (all.data[i]) seen.push(all.data[i]);
	const full = seen.sort((a, b) => a - b)[Math.floor(seen.length * 0.9)] || 255;
	for (let i = 3; i < all.data.length; i += 4) all.data[i] = Math.min(255, (all.data[i] / full) * 255);
	ctx.putImageData(all, 0, 0);
}

/** So often a world gets wider. Every later round stays on that board. */
export const WIDER = 4;
/** The colour of squares that other solvers drew, and Beep's in a lantern game. 1 to 3 are the player's to choose from. */
export const SOLVERS = 5;
/** How wide a planet is. A world grows no wider. */
export const PLANET = 16384;

/** One board of a world's life, with the generations there are pictures of. */
export type Stage = { side: number; generations: number[]; round: number; own: boolean; /** One of the six boards of a lantern game. */ game?: boolean; picture: (k: number) => Uint8Array };
export type Place = { stage: number; generation: number };
/** What the replay shows, one after the other. Between two boards the old one moves into a corner of the new, or into its middle in a lantern game. */
export type Moment = Place & { stay: number; part?: number };

export const colourOf = (world: Film) => world.lanterns?.color || world.match?.color || Number([...(world.boards?.[0] ?? '')].find((d) => d >= '1' && d <= '3') ?? 3);

/** The boards in one part of a world's life. The first part is the game it began with and every wider board. After that each round is a part. */
export function stagesOf(world: Film, part = 0): Stage[] {
	const first = (world.boards ?? []).map((b) => Uint8Array.from(b, Number));
	const player = colourOf(world);
	const game = part ? 0 : (world.lanterns?.rounds.length ?? 0);
	const grown = (world.grown ?? []).map(({ number, side, generations, boards, pip, solvers, own }, at): Stage => ({
		side,
		generations,
		own,
		game: at < game,
		round: at < game ? at + 1 : (number ?? 0) - WIDER + 1,
		picture: (k) => {
			const [all, his, theirs] = [boards[k], pip[k], solvers[k]].map(bytes);
			return Uint8Array.from({ length: side * side }, (_, i) => (!alive(all, i) ? 0 : alive(his, i) ? PIP_CELL : alive(theirs, i) ? SOLVERS : player));
		}
	}));
	return part || game ? grown : [{ side: 32, generations: first.map((_, t) => t), round: 0, own: true, picture: (k) => first[k] }, ...grown];
}

export function replay(stages: Stage[]): Moment[] {
	return stages.flatMap(({ side, generations }, stage) => {
		const all: Moment[] = generations.map((generation, k) => ({ stage, generation, stay: k === generations.length - 1 ? 1200 : side > 32 ? (k ? 50 : 2500) : 220 }));
		if (stage < stages.length - 1) for (let i = 1; i <= 10; i++) all.push({ stage, generation: generations[generations.length - 1], part: 1 - i / 20, stay: 60 });
		return all;
	});
}

/** Walks through the boards of a world, one generation at a time where somebody wants to. */
export class Walk {
	stages: Stage[];
	#color: number;
	#last: (Place & { cells: Uint8Array }) | null = null;
	#held: { stage: number; k: number; times: Uint16Array } | null = null;
	constructor(stages: Stage[], color: number) {
		this.stages = stages;
		this.#color = color;
	}

	last = (stage: number) => this.stages[stage].generations.at(-1) ?? 0;
	/** The picture at this generation, or the one before it. */
	picture = ({ stage, generation }: Place) => this.stages[stage].generations.findLastIndex((t) => t <= generation);

	/** The board at any generation: the picture before it, and the steps from there. */
	at(place: Place) {
		const { stage, generation } = place;
		const { generations, picture } = this.stages[stage];
		const k = this.picture(place);
		if (this.#last?.stage !== stage || this.#last.generation > generation || this.#last.generation < generations[k]) this.#last = { stage, generation: generations[k], cells: picture(k) };
		const more = generation - this.#last.generation;
		if (more) {
			const run = field(this.#last.cells, this.#color);
			run.run(more);
			this.#last = { stage, generation, cells: run.board() };
		}
		return this.#last.cells;
	}

	/** Who held each square longest since this board began, and for how much of the time it was alive. */
	heat(place: Place) {
		const { side, picture } = this.stages[place.stage];
		const [k, n] = [this.picture(place), side * side];
		let held = this.#held;
		if (held?.stage !== place.stage || held.k > k) held = this.#held = { stage: place.stage, k: -1, times: new Uint16Array(n * 6) };
		const { times } = held;
		while (held.k < k) picture(++held.k).forEach((c, i) => c && times[i * 6 + c]++);
		const [who, strong] = [new Uint8Array(n), new Float32Array(n)];
		for (let i = 0; i < n; i++) {
			let [most, all] = [0, 0];
			for (let c = 1; c <= 5; c++) {
				const t = times[i * 6 + c];
				all += t;
				if (t > most) [most, who[i]] = [t, c];
			}
			strong[i] = 0.15 + 0.85 * Math.sqrt(all / (k + 1));
		}
		return { who, strong };
	}

	/** Where the walk is after one step. It crosses from one board to the next. */
	onward({ stage, generation }: Place, step: 1 | -1): Place | null {
		generation += step;
		if (generation < 0) return stage ? { stage: stage - 1, generation: this.last(stage - 1) } : null;
		if (generation > this.last(stage)) return stage < this.stages.length - 1 ? { stage: stage + 1, generation: 0 } : null;
		return { stage, generation };
	}

	words({ stage, generation }: Place, growing = false) {
		const { side, round, own, game } = this.stages[stage];
		const later = round > 1 || game;
		if (growing) return t('The board grows to {0}.', square(side * 2));
		if (game && !generation) return t('Round {0} begins on the {1} board.', round, square(side));
		if (side > 32 && !generation)
			return [
				later ? t('Round {0} begins on the {1} board.', round, square(side)) : t('The board grows to {0}.', square(side)),
				...(this.stages[0].game ? [] : [later ? t('Pip drew the left half of the new squares.') : t('Pip drew the small drawing.'), own ? t('The player drew the rest.') : t('The solver drew the rest, in pink.')])
			].join(' ');
		return [t('Board: {0}', square(side)), ...(later ? [t('Round {0}', round)] : []), t('Generation {0} of {1}', generation, this.last(stage))].join(' · ');
	}
}
