// The brush for the moving pictures (scenes.ts, ui/Scene.svelte). Everything is made of whole squares and moves in steps.
/** One letter for each colour in the rows of a sprite. A dot or a space is empty. */
export const INKS: Record<string, string> = {
	k: '#17213F', w: '#FFFFFF', c: '#EFE6D8', g: '#6BF2C9', G: '#2F9C79', p: '#FFB4A8', r: '#C23B4E', R: '#8F2A3B', o: '#E0643C', y: '#FFC857', Y: '#C98A1E', l: '#FFE9A8',
	b: '#4C8DF0', B: '#2B5C9D', v: '#B65FE0', V: '#6D3A94', n: '#8A4A20', N: '#5F2F12', s: '#8C97BF', S: '#56618F', d: '#2A3566', f: '#F2C49B', t: '#3E9B5F', T: '#256842', i: '#0F1536'
};
export type Sprite = readonly string[];

export type Brush = {
	readonly w: number;
	readonly h: number;
	/** Milliseconds since the picture began. */
	readonly t: number;
	box(x: number, y: number, w: number, h: number, ink: string): void;
	/** Puts a sprite with its lower middle at (x, y), so that figures stand on the ground. */
	put(s: Sprite, x: number, y: number, flip?: boolean): void;
	/** Which of n pictures it is now, when each stays for `ms`. */
	turn(ms: number, n: number, late?: number): number;
	/** Goes from 0 to 1 again and again. */
	round(ms: number, late?: number): number;
};

export function brush(ctx: CanvasRenderingContext2D, w: number, h: number, t: number): Brush {
	const box: Brush['box'] = (x, y, wide, high, ink) => {
		ctx.fillStyle = INKS[ink] ?? ink;
		ctx.fillRect(Math.round(x), Math.round(y), wide, high);
	};
	return {
		w, h, t, box,
		put(s, x, y, flip = false) {
			const wide = s[0].length;
			const [left, top] = [Math.round(x - wide / 2), Math.round(y) - s.length];
			s.forEach((row, j) => {
				// Neighbours of one colour are one rectangle.
				for (let i = 0; i < wide; ) {
					let n = 1;
					while (i + n < wide && row[i + n] === row[i]) n++;
					if (INKS[row[i]]) box(left + (flip ? wide - i - n : i), top + j, n, 1, row[i]);
					i += n;
				}
			});
		},
		turn: (ms, n, late = 0) => Math.floor((t + late) / ms) % n,
		round: (ms, late = 0) => ((t + late) % ms) / ms
	};
}
