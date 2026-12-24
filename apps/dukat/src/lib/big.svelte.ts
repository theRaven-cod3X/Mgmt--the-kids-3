// The main game: six rounds on one board that doubles, with Pip, against the world or against Beep. The rules are the
// website's (public/world-rules.js), and the course of a round is as in public/shared-world.js. It lives outside its
// screen, so a game is still there after a look at another room. Nothing goes to the chain.
import { play } from './play.svelte.ts';
import { BEEP_CELL, cellOf, costOf, field, grownBoard, LAST_STEP, OWN_UNITS, patternsOf, PIP_CELL, rivalAdds, rivalDraws, RIVALS, rivalSeed, STEPS, unitOf, weekOf, weekStart, type Field, type Rival, type Unit } from './rules.ts';
import { covered, turned } from './patterns.ts';

const KEEP = 'dukat-units';
const NONE = new Uint8Array(0);
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const have = (cells: Uint8Array, is: number) => cells.reduce((n, c) => n + (c === is ? 1 : 0), 0);

class Big {
	week = $state(weekOf(Date.now()));
	step = $state(0);
	mode = $state<'draw' | 'think' | 'watch' | 'half' | 'result'>('draw');
	who = $state<Rival>('pip');
	/** The player's colour, 1 to 3. */
	color = $state(2);
	/** What lived on from the round before, with its colours. */
	land = $state.raw<Uint8Array>(new Uint8Array(64));
	/** What the player draws in this round, and what Pip or Beep answers. */
	mine = $state.raw<Uint8Array>(weekStart(this.week));
	his = $state.raw<Uint8Array>(new Uint8Array(64));
	/** The world once it runs, and the player's pattern at half-time. */
	board = $state.raw<Uint8Array>(NONE);
	extra = $state.raw<number[]>([]);
	gen = $state(0);
	running = $state(false);
	won = $state(false);
	/** Who won each round so far. */
	rounds = $state<(Rival | 'you' | 'both')[]>([]);
	units = $state<Unit[]>([]);
	#field: Field | null = null;
	/** The generation the field above began at. */
	#from = 0;
	#clock: ReturnType<typeof setTimeout> | undefined;
	#undo: Uint8Array[] = [];
	undos = $state(0);

	constructor() {
		try {
			const kept = JSON.parse(localStorage.getItem(KEEP) ?? '[]') as string[][];
			this.units = kept.slice(0, OWN_UNITS).map((rows, i) => ({ name: 'own', n: i + 1, rows }));
		} catch {
			// then there are none
		}
	}

	now = $derived(STEPS[this.step]);
	left = $derived(this.now.ink - have(this.mine, 1));
	wins = $derived(this.rounds.filter((r) => r === 'you' || r === 'both').length);
	goal = $derived(this.who === 'beep' ? 0 : this.now.goals[this.who]);
	last = $derived(this.step === LAST_STEP);
	/** The patterns that fit on this board. */
	patterns = $derived([...this.units, ...patternsOf(this.wins)].filter((u) => u.rows.length <= this.now.size && u.rows[0].length <= this.now.size));
	/** What is on the board now, with the colours of whose it is. */
	shown = $derived.by(() => {
		if (this.mode === 'draw' || this.mode === 'think') return this.#start();
		if (!this.extra.length) return this.board;
		const cells = this.board.slice();
		for (const i of this.extra) if (!cells[i]) cells[i] = this.color;
		return cells;
	});
	counts = $derived.by(() => {
		const [pip, beep] = [have(this.shown, PIP_CELL), have(this.shown, BEEP_CELL)];
		const all = this.shown.reduce((n, c) => n + (c ? 1 : 0), 0);
		return { all, pip, beep, you: all - pip - beep };
	});

	#start() {
		return this.land.map((c, i) => c || (this.mine[i] ? this.color : this.his[i] ? cellOf(this.who) : 0));
	}
	#remember() {
		this.#undo.push(this.mine);
		if (this.#undo.length > 50) this.#undo.shift();
		this.undos = this.#undo.length;
	}
	#forget() {
		this.#undo = [];
		this.undos = 0;
	}
	undo() {
		const before = this.#undo.pop();
		if (before && this.mode === 'draw') this.mine = before;
		this.undos = this.#undo.length;
	}

	/** A hand begins to draw. Everything until it is lifted is taken back at once. */
	begins() {
		if (this.mode === 'draw') this.#remember();
	}
	/** Draws or rubs out, on free ground only. Says false when there are too few squares left. */
	put(squares: number[], to: 0 | 1, whole = false) {
		if (this.mode === 'half') {
			this.extra = squares.filter((i) => !this.board[i]);
			return true;
		}
		if (this.mode !== 'draw') return true;
		const mine = this.mine.slice();
		const free = squares.filter((i) => !this.land[i] && mine[i] !== to);
		if (to && whole && free.length > this.left) return false;
		const some = to ? free.slice(0, this.left) : free;
		for (const i of some) mine[i] = to;
		if (some.length) this.mine = mine;
		return some.length === free.length;
	}
	clear() {
		this.#remember();
		this.mine = new Uint8Array(this.mine.length);
	}
	/** Fills the board by chance with patterns, as many as there are squares for. */
	chance() {
		this.clear();
		const n = this.now.size;
		const all = this.patterns.filter((u) => costOf(u.rows) <= Math.max(6, this.now.ink / 4));
		const mine = this.mine.slice();
		let left = this.now.ink;
		for (let look = 0; look < 400 && left > 2; look++) {
			let { rows } = all[Math.floor(Math.random() * all.length)];
			for (let k = Math.floor(Math.random() * 4); k > 0; k--) rows = turned(rows);
			const spots = covered(rows, Math.floor(Math.random() * n), Math.floor(Math.random() * n), n);
			if (spots.length > left || spots.some((i) => this.land[i] || mine[i])) continue;
			for (const i of spots) mine[i] = 1;
			left -= spots.length;
		}
		this.mine = mine;
	}
	/** Whether the drawing can become a pattern of the player's own. */
	keepable = $derived(this.units.length < OWN_UNITS && Boolean(unitOf(this.mine)));
	keep() {
		const rows = unitOf(this.mine);
		if (!rows || !this.keepable) return;
		this.units.push({ name: 'own', n: this.units.length + 1, rows });
		this.#store();
	}
	drop(unit: Unit) {
		this.units = this.units.filter((u) => u.n !== unit.n).map((u, i) => ({ ...u, n: i + 1 }));
		this.#store();
	}
	#store() {
		localStorage.setItem(KEEP, JSON.stringify(this.units.map((u) => u.rows)));
	}

	ready = $derived(this.mine.some(Boolean) || this.land.some(Boolean));
	#seed = () => rivalSeed(this.week) + this.step;

	/** Pip or Beep draws. The world does not, so its round begins at once. */
	async go() {
		if (this.mode !== 'draw' || !this.ready) return;
		this.#forget();
		this.gen = 0;
		if (this.who !== 'world') {
			this.mode = 'think';
			const drawing = rivalDraws(this.who, this.#start(), this.color, have(this.mine, 1), this.now.gens, this.#seed());
			let his = drawing.next();
			while (!his.done) {
				await new Promise((r) => setTimeout(r)); // the window stays awake
				his = drawing.next();
			}
			this.his = his.value;
			if (!still()) await new Promise((r) => setTimeout(r, 1300)); // time to see what was drawn
		}
		this.#run(this.#start(), 0);
	}
	#run(cells: Uint8Array, from: number) {
		this.board = cells;
		this.extra = [];
		this.mode = 'watch';
		this.#field = field(cells, this.color);
		this.#from = from;
		if (still()) this.skip();
		else this.play();
	}
	/** A long life shows several generations at once, so no half takes much over five seconds. */
	play() {
		if (this.mode !== 'watch' || this.running) return;
		this.running = true;
		const each = Math.max(1, Math.ceil(this.now.gens / 200));
		const pace = this.now.gens > 24 ? 45 : 200;
		const tick = () => {
			const began = performance.now();
			this.#ahead(each);
			if (this.running) this.#clock = setTimeout(tick, Math.max(4, pace - (performance.now() - began)));
		};
		this.#clock = setTimeout(tick, pace);
	}
	pause() {
		clearTimeout(this.#clock);
		this.running = false;
	}
	/** To half-time, or to the end. */
	skip() {
		if (this.mode === 'watch') this.#ahead(this.now.gens);
	}
	#ahead(generations: number) {
		const half = this.now.gens / 2;
		const to = this.gen < half ? half : this.now.gens;
		const run = this.#field;
		if (!run) return;
		run.run(Math.min(generations, to - this.gen));
		this.gen = this.#from + run.gen;
		this.board = run.board();
		if (this.gen < to) return;
		this.pause();
		if (to === half) this.mode = 'half';
		else this.#end();
	}
	/** After half-time: the player's pattern, and one of Pip or Beep. */
	goOn() {
		if (this.mode !== 'half') return;
		const cells = this.shown.slice();
		if (this.who !== 'world') for (const i of rivalAdds(this.who, cells.slice(), this.color, this.now.gens - this.gen, this.#seed())) if (!cells[i]) cells[i] = cellOf(this.who);
		this.#run(cells, this.gen);
	}
	#end() {
		const { all, you, beep } = this.counts;
		this.won = this.who === 'beep' ? you > beep : all >= this.goal;
		this.rounds.push(!this.won ? this.who : this.who === 'pip' ? 'both' : 'you');
		this.mode = 'result';
		if (this.won) play.did('round_' + this.who);
		if (this.last) {
			play.did('planet_round');
			if (this.wins === STEPS.length) play.did('clean_game');
		}
	}
	/** The next board, whoever won. Everything that lives moves on. */
	grow() {
		if (this.mode !== 'result' || this.last) return;
		this.land = grownBoard(this.board);
		this.who = RIVALS[(RIVALS.indexOf(this.who) + 1) % RIVALS.length];
		this.step++;
		this.#fresh(new Uint8Array(this.land.length));
	}
	again() {
		this.pause();
		this.week = weekOf(Date.now());
		this.step = 0;
		this.who = 'pip';
		this.rounds = [];
		this.land = new Uint8Array(64);
		this.#fresh(weekStart(this.week));
	}
	#fresh(mine: Uint8Array) {
		this.#forget();
		this.mine = mine;
		this.his = new Uint8Array(mine.length);
		this.board = NONE;
		this.extra = [];
		this.#field = null;
		this.gen = 0;
		this.won = false;
		this.mode = 'draw';
	}
}

export const big = new Big();
