// The free board of the Game of Life. It lives outside its screen, so it is still there after a look at another room.
import { lifeOpen, lifeStep, whyNot } from './api.ts';
import { plural } from './words.ts';

const KEEP = 'dukat-life';
const REMEMBERS = 300; // generations looked back for a repetition

/** Two sums over the board, enough to tell two boards apart. */
function mark(cells: Uint8Array) {
	let a = 0x811c9dc5;
	let b = 7;
	for (const c of cells) {
		a = Math.imul(a ^ c, 0x01000193);
		b = (Math.imul(b, 31) + c) | 0;
	}
	return a + ' ' + b;
}

class Life {
	side = $state(64);
	cells = $state.raw<Uint8Array>(new Uint8Array(64 * 64));
	/** For how many generations each square has been alive without a break. */
	ages: Uint16Array = new Uint16Array(64 * 64);
	/** In how many generations each square was alive. */
	heat: Uint32Array = new Uint32Array(64 * 64);
	generation = $state(0);
	alive = $state(0);
	playing = $state(false);
	/** Generations in a second. */
	speed = $state(12);
	ending = $state('');
	/** How often it repeats (1 stands still, 0 is not known yet), and since which generation. */
	every = $state(0);
	settled = $state(0);
	/** Squares alive at the beginning. */
	begun = $state(0);
	wrong = $state('');
	/** A run that is judged ends here, or as soon as it repeats. */
	until = $state(0);
	#start: Uint8Array = new Uint8Array(64 * 64);
	#seen = new Map<string, number>();
	#clock: ReturnType<typeof setTimeout> | undefined;
	#run = 0;

	#keeps: boolean;

	/** Only one board is kept for the next time: the free one. */
	constructor(keeps = false) {
		this.#keeps = keeps;
		if (!keeps) return;
		try {
			const kept = localStorage.getItem(KEEP) ?? '';
			const side = Math.sqrt(kept.length * 4);
			if ([32, 64, 128, 256].includes(side) && /^[0-9a-f]+$/.test(kept)) this.put(Uint8Array.from({ length: side * side }, (_, i) => (parseInt(kept[i >> 2], 16) >> (i & 3)) & 1));
		} catch {
			// then it begins empty
		}
	}

	/** A new beginning: this board is generation 0. */
	put(cells: Uint8Array) {
		this.pause();
		this.side = Math.sqrt(cells.length);
		this.cells = cells;
		this.#start = cells;
		this.ages = Uint16Array.from(cells);
		this.heat = Uint32Array.from(cells);
		this.generation = 0;
		this.alive = cells.reduce((a, b) => a + b, 0);
		this.begun = this.alive;
		this.ending = this.wrong = '';
		this.every = this.settled = 0;
		this.#seen.clear();
		this.#seen.set(mark(cells), 0);
	}
	keep() {
		if (!this.#keeps) return;
		let text = '';
		for (let i = 0; i < this.#start.length; i += 4) text += (this.#start[i] | (this.#start[i + 1] << 1) | (this.#start[i + 2] << 2) | (this.#start[i + 3] << 3)).toString(16);
		localStorage.setItem(KEEP, text);
	}
	set(squares: number[], to: 0 | 1) {
		const cells = this.cells.slice();
		for (const i of squares) cells[i] = to;
		this.put(cells);
	}
	rewind() {
		this.put(this.#start);
	}
	clear() {
		this.put(new Uint8Array(this.side ** 2));
	}
	chance() {
		this.put(Uint8Array.from({ length: this.side ** 2 }, () => (Math.random() < 0.3 ? 1 : 0)));
	}
	/** Another size keeps what is drawn, in the middle. */
	resize(side: number) {
		const cells = new Uint8Array(side * side);
		const move = (side - this.side) / 2;
		this.cells.forEach((c, i) => {
			const [x, y] = [(i % this.side) + move, Math.floor(i / this.side) + move];
			if (c && x >= 0 && y >= 0 && x < side && y < side) cells[y * side + x] = 1;
		});
		this.put(cells);
	}
	async open(text: string) {
		this.put(await lifeOpen(text, this.side));
	}

	/** A judged run is over. */
	over = $derived(this.until > 0 && this.generation > 0 && (this.ending !== '' || this.generation >= this.until));

	/** One generation. Gives false when there is nothing more to see. */
	async step(): Promise<boolean> {
		const before = this.cells;
		const run = this.#run;
		const cells = await lifeStep(before);
		if (before !== this.cells || run !== this.#run) return false; // somebody drew meanwhile
		let alive = 0;
		for (let i = 0; i < cells.length; i++) {
			alive += cells[i];
			this.heat[i] += cells[i];
			this.ages[i] = cells[i] ? Math.min(this.ages[i] + 1, 65535) : 0;
		}
		this.generation++;
		this.alive = alive;
		this.cells = cells;
		if (!alive) {
			this.ending = 'Nothing is alive any more.';
			return false;
		}
		const now = mark(cells);
		const seen = this.#seen.get(now);
		if (seen === undefined) {
			this.#seen.set(now, this.generation);
			if (this.#seen.size > REMEMBERS) this.#seen.delete(this.#seen.keys().next().value!);
			return !this.until || this.generation < this.until;
		}
		const every = this.generation - seen;
		if (!this.ending) [this.every, this.settled] = [every, seen];
		if (!this.ending) this.ending = every === 1 ? 'It stands still now.' : `It repeats every ${plural(every, 'generation', 'generations')} now.`;
		return every > 1 && !this.until;
	}
	play() {
		if (this.playing) return;
		this.playing = true;
		this.wrong = '';
		const run = ++this.#run;
		const go = async () => {
			const began = performance.now();
			let on = false;
			try {
				on = await this.step();
			} catch (e) {
				this.wrong = whyNot(e);
			}
			if (run !== this.#run) return;
			if (!on) return void (this.playing = false);
			this.#clock = setTimeout(go, Math.max(0, 1000 / this.speed - (performance.now() - began)));
		};
		void go();
	}
	pause() {
		clearTimeout(this.#clock);
		this.#run++;
		this.playing = false;
	}
	async once() {
		this.pause();
		try {
			await this.step();
		} catch (e) {
			this.wrong = whyNot(e);
		}
	}
}

export const free = new Life(true);
/** The board for the puzzles and the duel. */
export const trial = new Life();
