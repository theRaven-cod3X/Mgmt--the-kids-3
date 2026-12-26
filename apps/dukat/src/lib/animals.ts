// The twelve spirit animals as pixels, and the pictures that they are in.
import { ZODIAC } from '$art/zodiac.js';
import type { Brush } from './pixels.ts';
import { MAN, night, village } from './scenes.ts';

/** The order of the old race (tools/dukat-chain/cmd/dukat-wallet/page/guests.js). */
export const ANIMALS = ['rat', 'ox', 'tiger', 'rabbit', 'dragon', 'snake', 'horse', 'goat', 'monkey', 'rooster', 'dog', 'pig'] as const;
export type Animal = (typeof ANIMALS)[number];
type Side = { wide: number; high: number; /** The colour of each square, seen from the side, row by row from above. */ inks: (string | null)[] };
const sides = new Map<Animal, Side>();
/** The game's own model of small cubes, looked at from the side, so that the animals are the same everywhere. */
export function sideOf(animal: Animal): Side {
	const known = sides.get(animal);
	if (known) return known;
	const m = ZODIAC[animal]();
	const inks: (string | null)[] = [];
	for (let z = m.high - 1; z >= 0; z--)
		for (let x = 0; x < m.wide; x++) {
			let ink: string | null = null;
			for (let y = m.deep - 1; y >= 0 && !ink; y--) {
				const c = m.cubes[(z * m.deep + y) * m.wide + x];
				// What lies further away is darker.
				if (c) ink = `rgb(${m.palette[c - 1].map((v) => Math.round(v * (1 - 0.4 * (1 - (y + 1) / m.deep)))).join()})`;
			}
			inks.push(ink);
		}
	const side = { wide: m.wide, high: m.high, inks };
	sides.set(animal, side);
	return side;
}
/** Draws an animal that stands at (x, y). It walks, or it breathes. */
export function beast(b: Brush, animal: Animal, x: number, y: number, walks: boolean, late = 0) {
	const { wide, high, inks } = sideOf(animal);
	const leg = animal === 'snake' || animal === 'dragon' ? 0 : 3;
	const step = walks ? [0, 1, 0, -1][b.turn(140, 4, late)] : 0;
	const up = walks ? Math.abs(step) : b.turn(700, 2, late);
	const left = Math.round(x - wide / 2);
	for (let j = 0; j < high; j++)
		for (let i = 0; i < wide; i++) {
			const ink = inks[j * wide + i];
			if (!ink) continue;
			const low = high - j <= leg;
			// The legs swing against each other, front and back. The body goes up and down above them.
			const dx = low ? (i < wide / 2 ? step : -step) : leg ? 0 : Math.round(Math.sin(b.t / 260 + i / 4 + late) * 0.6);
			b.box(left + i + (leg ? dx : 0), y - high + j - (low ? 0 : up) + (leg ? 0 : dx), 1, 1, ink);
		}
}

/** All twelve on their way, one behind the other. */
export function parade(b: Brush) {
	const g = night(b), space = 34, long = ANIMALS.length * space;
	ANIMALS.forEach((a, i) => {
		const x = (((b.t / 45 - i * space) % long) + long) % long - 20;
		if (x < b.w + 20) beast(b, a, x, a === 'dragon' ? g - 4 : g, true, i * 200);
	});
}
/** One of them alone, on a piece of the same cloth. */
export function alone(b: Brush, animal: Animal, walks: boolean) {
	const g = night(b, false);
	beast(b, animal, b.w / 2, animal === 'dragon' ? g - 3 : g, walks);
}
/** The mayor of Kocúrkovo and the dog. */
export function stroll(b: Brush) {
	const g = night(b), x = ((b.t / 45) % (b.w + 60)) - 30;
	village(b, g, -24);
	b.put(MAN, x, g - b.turn(180, 2));
	beast(b, 'dog', x - 20, g, true);
}
