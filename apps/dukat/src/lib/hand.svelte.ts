// What the player draws with on the boards of their worlds: a shape and a colour. The shapes, the colours and the board to
// draw on are those of the wallet's page.
import { chanceSeed, COLOURS, isColour, PEN, taken } from '../../../../tools/dukat-chain/cmd/dukat-wallet/page/palette.js';
export { COLOURS, costs, inside, KINDS, onChain, PEN } from '../../../../tools/dukat-chain/cmd/dukat-wallet/page/palette.js';
export { easel, lines } from '../../../../tools/dukat-chain/cmd/dukat-wallet/page/easel.js';
export { CORNER, HAND, handCells, handText, onNew } from '../../../../tools/dukat-chain/cmd/dukat-wallet/page/hand.js';

export type Shape = { name: string; rows: string[]; own?: boolean };
/** What the board in use can do. "most" is how many squares there are at most, "zooms" says that the board has small squares to look closer at, and "keep" gives the drawing as a shape. */
export type Table = { most?: number; zooms?: boolean; undo: () => void; canUndo: () => boolean; clear?: () => void; forMe: () => void; keep: () => string[] | null };

/** How close somebody looks at a board, from 1 to "most". "zoom" goes closer, or further away with a number below 1, and 0 shows all. */
export type Look = { level: number; most: number; zoom: (by: number) => void };

const KEEP = 'dukat-colour';
const kept = localStorage.getItem(KEEP);

class Hand {
	shape = $state.raw<Shape>(PEN);
	chance = $state.raw<Shape>(chanceSeed());
	kind = $state<'zodiac' | 'conway' | 'seeds' | 'own'>('zodiac');
	/** The player's colour on this computer. The chain gets the nearest of its three. */
	ink = $state(isColour(kept) ? kept! : COLOURS[0].is);
	another = () => (this.shape = this.chance = chanceSeed());
	/** Takes a colour, unless it is somebody else's or too hard to see. */
	colour(hex: string) {
		if (taken(hex)) return false;
		this.ink = hex;
		localStorage.setItem(KEEP, hex);
		return true;
	}
}
export const hand = new Hand();

/** The boards of one drawing, with everything done to them so far, so that a step can be taken back. */
export class Drawing {
	boards = $state.raw<Uint8Array[]>([]);
	#before = $state.raw<Uint8Array[][]>([]);
	#value = 1; // what a line draws: alive or empty
	readonly sizes: number[];
	constructor(sizes: number[]) {
		this.sizes = sizes;
		this.boards = this.#empty();
	}
	#empty = () => this.sizes.map((n) => new Uint8Array(n * n));
	#keep = () => (this.#before = [...this.#before.slice(-59), this.boards]);
	#change(k: number, squares: number[], v: number) {
		const next = this.boards[k].slice();
		for (const i of squares) next[i] = v;
		this.boards = this.boards.map((b, i) => (i === k ? next : b));
	}
	count = (k: number) => this.boards[k].reduce((a, b) => a + b, 0);
	put(k: number, squares: number[]) {
		this.#keep();
		this.#change(k, squares, 1);
	}
	pen(k: number, squares: number[], first: boolean, most = Infinity) {
		if (first) {
			this.#value = this.boards[k][squares[0]] ? 0 : 1;
			this.#keep();
		}
		this.#change(k, this.#value ? squares.filter((i) => !this.boards[k][i]).slice(0, Math.max(0, most - this.count(k))) : squares, this.#value);
	}
	all(next: Uint8Array[]) {
		this.#keep();
		this.boards = next;
	}
	clear = () => this.all(this.#empty());
	forget() {
		this.#before = [];
		this.boards = this.#empty();
	}
	undo = () => {
		const last = this.#before.at(-1);
		if (last) [this.boards, this.#before] = [last, this.#before.slice(0, -1)];
	};
	canUndo = () => this.#before.length > 0;
}
