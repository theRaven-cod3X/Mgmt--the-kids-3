// A small Game of Life in the window itself, for pictures that move and for Pip's drawing of the day.
// The boards people play on are worked out in Rust (src-tauri/src/life.rs). The rule is the same.

/** One generation on a board of n × n without edges. */
export function step(cells: Uint8Array, n: number) {
	const next = new Uint8Array(n * n);
	for (let y = 0; y < n; y++) {
		const [up, row, down] = [((y + n - 1) % n) * n, y * n, ((y + 1) % n) * n];
		for (let x = 0; x < n; x++) {
			const [left, right] = [(x + n - 1) % n, (x + 1) % n];
			const around = cells[up + left] + cells[up + x] + cells[up + right] + cells[row + left] + cells[row + right] + cells[down + left] + cells[down + x] + cells[down + right];
			next[row + x] = around === 3 || (around === 2 && cells[row + x]) ? 1 : 0;
		}
	}
	return next;
}

export const alive = (cells: Uint8Array) => cells.reduce((a, b) => a + b, 0);

/** A pattern in the middle of an empty board. */
export function place(rows: string[], n: number) {
	const cells = new Uint8Array(n * n);
	const [left, top] = [(n - rows[0].length) >> 1, (n - rows.length) >> 1];
	rows.forEach((r, y) => Array.from(r).forEach((c, x) => (cells[(top + y) * n + left + x] = c === '#' ? 1 : 0)));
	return cells;
}

/** The living squares as one SVG path, so a picture is a single element. */
export function path(cells: Uint8Array, n: number) {
	let d = '';
	cells.forEach((c, i) => {
		if (c) d += `M${i % n} ${Math.floor(i / n)}h1v1h-1z`;
	});
	return d;
}

/** Chance that is the same on every computer for the same word (FNV-1a, then mulberry32). */
export function dice(word: string) {
	let a = 0x811c9dc5;
	for (const c of new TextEncoder().encode(word)) a = Math.imul(a ^ c, 0x01000193);
	return () => {
		a = (a + 0x6d2b79f5) | 0;
		let t = Math.imul(a ^ (a >>> 15), 1 | a);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}
