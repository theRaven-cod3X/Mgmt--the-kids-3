// A world's own tune. The board is read like a sheet of music: a column is a moment, and a living square is a note, higher
// the higher it lies. The notes are those of a scale of five, so they go together whatever lives. Nothing is recorded or
// loaded: the same world always plays the same tune.

/** Columns are put together until there are so many moments in a bar. */
export const BEATS = 16;
const ROWS = 15;
const SCALE = [0, 2, 4, 7, 9];
/** Never more notes at once than one can hear. */
const VOICES = 4;

export type Note = { step: number; who: number; strong: number };
/** The bar of a board: for each beat its loudest notes. "at" gives the holder of a square, or 0. */
export function bar(cells: ArrayLike<number>, n: number): Note[][] {
	const all: Note[][] = [];
	for (let beat = 0; beat < BEATS; beat++) {
		const [from, to] = [Math.floor((beat * n) / BEATS), Math.max(Math.floor((beat * n) / BEATS) + 1, Math.floor(((beat + 1) * n) / BEATS))];
		const notes: Note[] = [];
		for (let row = 0; row < ROWS; row++) {
			const [top, end] = [Math.floor((row * n) / ROWS), Math.max(Math.floor((row * n) / ROWS) + 1, Math.floor(((row + 1) * n) / ROWS))];
			const who = [0, 0, 0, 0, 0, 0];
			for (let y = top; y < end; y++) for (let x = from; x < to; x++) if (cells[y * n + x]) who[cells[y * n + x]]++;
			const most = Math.max(...who);
			if (most) notes.push({ step: ROWS - 1 - row, who: who.indexOf(most), strong: most / ((end - top) * (to - from)) });
		}
		all.push(notes.sort((a, b) => b.strong - a.strong || a.step - b.step).slice(0, VOICES));
	}
	return all;
}
export const pitch = (step: number) => 130.81 * 2 ** (Math.floor(step / SCALE.length) + SCALE[step % SCALE.length] / 12);
/** Each side has its own voice. */
const VOICE: OscillatorType[] = ['sine', 'triangle', 'triangle', 'triangle', 'square', 'sine'];

export class Tune {
	#ctx: AudioContext;
	#out: GainNode;
	#clock: ReturnType<typeof setInterval>;
	#beat = 0;
	#next: number;
	#bar: Note[][] = [];
	/** "read" gives the board as it is when a bar begins. */
	constructor(read: () => { cells: ArrayLike<number>; n: number }, tempo = 0.2) {
		this.#ctx = new AudioContext();
		this.#out = this.#ctx.createGain();
		this.#out.gain.value = 0.16;
		this.#out.connect(this.#ctx.destination);
		void this.#ctx.resume();
		this.#next = this.#ctx.currentTime + 0.05;
		this.#clock = setInterval(() => {
			while (this.#next < this.#ctx.currentTime + 0.25) {
				if (!(this.#beat % BEATS)) {
					const { cells, n } = read();
					this.#bar = bar(cells, n);
				}
				for (const note of this.#bar[this.#beat % BEATS]) this.#play(note, this.#next, tempo * 2.2);
				this.#beat++;
				this.#next += tempo;
			}
		}, 60);
	}
	#play({ step, who, strong }: Note, at: number, length: number) {
		const [o, g] = [this.#ctx.createOscillator(), this.#ctx.createGain()];
		o.type = VOICE[who] ?? 'sine';
		o.frequency.value = pitch(step);
		const loud = (0.25 + 0.75 * Math.sqrt(strong)) * (o.type === 'square' ? 0.35 : 1);
		g.gain.setValueAtTime(0, at);
		g.gain.linearRampToValueAtTime(loud, at + 0.012);
		g.gain.exponentialRampToValueAtTime(0.001, at + length);
		o.connect(g).connect(this.#out);
		o.start(at);
		o.stop(at + length);
	}
	end() {
		clearInterval(this.#clock);
		void this.#ctx.close();
	}
}
