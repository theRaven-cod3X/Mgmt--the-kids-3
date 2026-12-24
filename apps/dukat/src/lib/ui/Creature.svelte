<script lang="ts">
	// The creature of a level. It lives by the rule of the Game of Life, one generation at a time.
	import { place, path, step } from '#lib/tiny.ts';
	import type { Level } from '#lib/quests.ts';

	type Props = {
		level: Level;
		size: number;
		/** Moves on whenever this changes, such as with every block. Without it, it moves by itself. */
		beat?: number;
		still?: boolean;
	};
	let { level, size, beat, still = false }: Props = $props();

	/** Every picture of its life, once round. A creature that shoots is watched in a clearing, so its shots leave the picture. */
	const films = new Map<string, string[]>();
	function film({ name, rows, side, every }: Level) {
		const known = films.get(name);
		if (known) return known;
		const wide = every === 30 ? 96 : side;
		const cut = (cells: Uint8Array) => {
			const edge = (wide - side) >> 1;
			return edge ? Uint8Array.from({ length: side * side }, (_, i) => cells[(((i / side) | 0) + edge) * wide + (i % side) + edge]) : cells;
		};
		let cells = place(rows, wide);
		// The gun first fires until its shots have crossed the picture.
		if (edgeless(wide, side)) for (let i = 0; i < 60; i++) cells = step(cells, wide);
		const all: string[] = [];
		for (let i = 0; i < every; i++) {
			all.push(path(cut(cells), side));
			cells = step(cells, wide);
		}
		films.set(name, all);
		return all;
	}
	const edgeless = (wide: number, side: number) => wide > side;

	const pictures = $derived(film(level));
	let at = $state(0);
	$effect(() => {
		if (beat === undefined) return;
		at = beat;
	});
	$effect(() => {
		if (still || beat !== undefined || pictures.length < 2 || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
		const t = setInterval(() => (at = at + 1), level.every > 20 ? 110 : 320);
		return () => clearInterval(t);
	});
</script>

<svg class="creature" viewBox="0 0 {level.side} {level.side}" width={size} height={size} shape-rendering="crispEdges" role="img" aria-label={level.name}><path d={pictures[at % pictures.length]} fill="currentColor" /></svg>
