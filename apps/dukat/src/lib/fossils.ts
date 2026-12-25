// What a block leaves behind. A block's fingerprint has 256 bits, and that is a board of 16 × 16. It grows by the rule
// of the Game of Life until it comes to rest, and the shapes that are left are its fossils. Everybody who grows the same
// block finds the same ones. They are pictures on this computer: no coins, no NFTs, and nothing on the chain.
import { alive, place, step } from './tiny.ts';

/** The fingerprint lies in the middle of a wider board, so there is room to grow. */
export const FIELD = 48;
/** By then nearly every board has come to rest. */
export const TIME = 400;

/** "one" is how many blocks it takes on average to find one, measured on 20,000 random fingerprints. */
export type Species = { id: string; name: string; says: string; rows: string[]; one: number };
export const SPECIES: Species[] = [
	{ id: 'block', name: 'Block', says: 'Four squares that hold each other. The most common shape there is.', rows: ['##', '##'], one: 1.1 },
	{ id: 'blinker', name: 'Blinker', says: 'Three in a row. It turns with every generation.', rows: ['###'], one: 1.2 },
	{ id: 'beehive', name: 'Beehive', says: 'Six squares around a hollow.', rows: ['.##.', '#..#', '.##.'], one: 1.4 },
	{ id: 'loaf', name: 'Loaf', says: 'A beehive that rose on one side.', rows: ['.##.', '#..#', '.#.#', '..#.'], one: 2.7 },
	{ id: 'boat', name: 'Boat', says: 'Small, and it never leaves the harbour.', rows: ['##.', '#.#', '.#.'], one: 2.8 },
	{ id: 'tub', name: 'Tub', says: 'Four squares around nothing.', rows: ['.#.', '#.#', '.#.'], one: 10 },
	{ id: 'pond', name: 'Pond', says: 'Eight squares, the same from every side.', rows: ['.##.', '#..#', '#..#', '.##.'], one: 12 },
	{ id: 'ship', name: 'Ship', says: 'A boat with a second bow.', rows: ['##.', '#.#', '.##'], one: 13 },
	{ id: 'glider', name: 'Glider', says: 'Still on its way when the time was over.', rows: ['.#.', '..#', '###'], one: 7 },
	{ id: 'longboat', name: 'Long boat', says: 'A boat for one more.', rows: ['##..', '#.#.', '.#.#', '..#.'], one: 37 },
	{ id: 'toad', name: 'Toad', says: 'It breathes in and out.', rows: ['.###', '###.'], one: 50 },
	{ id: 'barge', name: 'Barge', says: 'A long tub.', rows: ['.#..', '#.#.', '.#.#', '..#.'], one: 140 },
	{ id: 'beacon', name: 'Beacon', says: 'Two blocks that flash where they meet.', rows: ['##..', '##..', '..##', '..##'], one: 140 },
	{ id: 'mango', name: 'Mango', says: 'Eight squares, a little out of shape.', rows: ['.##..', '#..#.', '.#..#', '..##.'], one: 360 },
	{ id: 'eater', name: 'Eater', says: 'It swallows gliders and stays as it is.', rows: ['##..', '#.#.', '..#.', '..##'], one: 410 },
	{ id: 'pulsar', name: 'Pulsar', says: 'Forty-eight squares that beat like a star.', rows: ['..###...###..', '.............', '#....#.#....#', '#....#.#....#', '#....#.#....#', '..###...###..', '.............', '..###...###..', '#....#.#....#', '#....#.#....#', '#....#.#....#', '.............', '..###...###..'], one: 1050 }
];

type Cells = [x: number, y: number][];

/** The same word for a shape however it is turned or mirrored, and wherever it lies. */
function word(cells: Cells) {
	const all: string[] = [];
	for (let turn = 0; turn < 8; turn++) {
		const seen = cells.map(([x, y]) => {
			if (turn & 1) x = -x;
			if (turn & 2) y = -y;
			return turn & 4 ? [y, x] : [x, y];
		});
		const [left, top] = [Math.min(...seen.map((c) => c[0])), Math.min(...seen.map((c) => c[1]))];
		all.push(seen.map(([x, y]) => (y - top) * 64 + x - left).sort((a, b) => a - b).join());
	}
	return all.sort()[0];
}

const N = 20;
const listed = (cells: Uint8Array, n: number): Cells => Array.from(cells).flatMap((c, i): Cells => (c ? [[i % n, Math.floor(i / n)]] : []));
/** Every picture of every shape. */
const KNOWN = new Map<string, string>();
for (const s of SPECIES) {
	let cells = place(s.rows, N);
	for (let i = 0; i < 4; i++) {
		KNOWN.set(word(listed(cells, N)), s.id);
		cells = step(cells, N);
	}
}

/** Puts squares together that are no more than "near" apart. The board has no edges. */
function groups(cells: Uint8Array, n: number, near: number, of = listed(cells, n)): Cells[] {
	const left = new Set(of.map(([x, y]) => (((y % n) + n) % n) * n + (((x % n) + n) % n)));
	const all: Cells[] = [];
	for (const [x0, y0] of of) {
		if (!left.delete((((y0 % n) + n) % n) * n + (((x0 % n) + n) % n))) continue;
		const group: Cells = [[x0, y0]];
		for (let i = 0; i < group.length; i++) {
			const [x, y] = group[i];
			for (let dy = -near; dy <= near; dy++) for (let dx = -near; dx <= near; dx++) if (left.delete((((y + dy) % n + n) % n) * n + (((x + dx) % n) + n) % n)) group.push([x + dx, y + dy]);
		}
		all.push(group);
	}
	return all;
}

/** The board that a fingerprint is. */
export function seed(hash: string) {
	if (!/^[0-9a-f]{64}$/i.test(hash)) return null;
	const cells = new Uint8Array(FIELD * FIELD);
	const edge = (FIELD - 16) >> 1;
	for (let i = 0; i < 256; i++) if ((parseInt(hash[i >> 2], 16) >> (3 - (i & 3))) & 1) cells[(edge + (i >> 4)) * FIELD + edge + (i & 15)] = 1;
	return cells;
}

export function found(cells: Uint8Array, n = FIELD) {
	const all: Record<string, number> = {};
	const count = (g: Cells) => {
		const id = KNOWN.get(word(g));
		if (id) all[id] = (all[id] ?? 0) + 1;
		return Boolean(id);
	};
	// Some shapes come apart in one of their pictures, and others lie close together, so the wide look comes first.
	for (const far of groups(cells, n, 3)) if (!count(far)) for (const wide of groups(cells, n, 2, far)) if (!count(wide)) groups(cells, n, 1, wide).forEach(count);
	return all;
}

/** Grows a block to its end and says what is left. "boards" keeps every picture. */
export function dig(hash: string, boards?: Uint8Array[]) {
	let cells = seed(hash);
	if (!cells) return null;
	let before: Uint8Array | null = null;
	let generation = 0;
	boards?.push(cells);
	for (; generation < TIME && alive(cells); generation++) {
		const next = step(cells, FIELD);
		const rests = before && next.every((c, i) => c === before![i]);
		[before, cells] = [cells, next];
		boards?.push(cells);
		if (rests) break;
	}
	return { finds: found(cells), generation, rest: cells };
}

/** Milliseconds from one generation to the next on the screen, and how long the fingerprint itself stays before the first. */
export const PACE = 45;
export const FIRST = 600;
/** How long a block that has come to rest stays before the next one takes its place. */
export const LOOK = 5000;
/** A block that has been dug through: "ends" is the last generation of its picture. */
export type Stone = { height: number; hash: string; ends: number };
/** The block that is on show, and since when. The picture follows the clock, so it goes on whichever room is open. */
export type Show = Stone & { since: number };

/** The generation that a picture has reached at a moment. */
export const reached = (since: number, ends: number, now: number) => Math.min(ends, Math.max(0, Math.floor((now - since - FIRST) / PACE)));
/** What is on show now. Every block has its turn. Only who falls far behind goes on with the newest one.
 * A turn that begins in the future is over: the clock was set back. */
export function turn(show: Show | null, stones: Stone[], now: number): Show | null {
	if (show && now >= show.since && now < show.since + FIRST + show.ends * PACE + LOOK) return show;
	const later = stones.filter((s) => !show || s.height > show.height);
	const next = show && later.length <= 3 ? later[0] : later.at(-1);
	return next ? { ...next, since: now } : show;
}

/** The rarest of some finds. */
export const rarest = (finds: Record<string, number>) => SPECIES.filter((s) => finds[s.id]).sort((a, b) => b.one - a.one)[0] ?? null;
