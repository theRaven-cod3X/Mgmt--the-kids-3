// Drawing a land. The tiles are numbered as in src-tauri/src/land.rs.
import { bytes } from './board.ts';
import { apart, continents } from './planet-map.js';
import type { Land } from './types.ts';

export const TILES = ['Deep sea', 'Sea', 'Sand', 'Grass', 'Forest', 'Swamp', 'Rock', 'Snow'];
export const INKS = ['#1C346E', '#305CA0', '#ECD08C', '#6EB050', '#347842', '#5F7350', '#80746C', '#F4F4FA'];
const rgb = INKS.map((ink) => [1, 3, 5].map((i) => parseInt(ink.slice(i, i + 2), 16)));
const LIFE = [255, 122, 176];

/** One pixel for each square. Light falls from the top left. */
export function draw(canvas: HTMLCanvasElement, land: Land, living: boolean) {
	const n = land.side;
	const [tiles, heights, life] = [bytes(land.tiles), bytes(land.heights), bytes(land.life)];
	const ctx = canvas.getContext('2d');
	if (!ctx) return;
	canvas.width = canvas.height = n;
	const picture = ctx.createImageData(n, n);
	for (let i = 0; i < n * n; i++) {
		const above = heights[(((i / n) | 0) + n - 1) % n * n + (((i % n) + n - 1) % n)];
		const light = tiles[i] > 1 ? 1 + Math.max(-0.25, Math.min(0.25, (heights[i] - above) / 40)) : 1;
		const ink = living && life[i] ? LIFE : rgb[tiles[i]].map((v) => v * light);
		picture.data.set([...ink, 255], i * 4); // the array holds nothing above 255
	}
	ctx.putImageData(picture, 0, 0);
}

/** Of many words drawn by lot, the one whose planet has so many continents, as far apart as can be. */
export function farApart(lot: () => string, many: boolean) {
	const fits = (seed: string) => (many ? continents(seed).length >= 6 : continents(seed).length <= 4);
	const seeds = Array.from({ length: 80 }, lot).filter(fits);
	return seeds.sort((a, b) => apart(b) - apart(a))[0] ?? lot();
}

/** How much of the land each kind of ground covers, in whole percent. */
export function shares(tiles: Uint8Array) {
	const sums = TILES.map(() => 0);
	for (const t of tiles) sums[t]++;
	return sums.map((s) => Math.round((s * 100) / tiles.length));
}
